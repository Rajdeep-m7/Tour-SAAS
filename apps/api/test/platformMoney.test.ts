import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '@/app';
import { MemoryOtpSender } from '@/modules/identity/application/testing/fakes';
import { MembershipModel } from '@/modules/identity/infrastructure/membership.schema';
import { UserModel } from '@/modules/identity/infrastructure/user.schema';
import { OrganizationModel } from '@/modules/organizations/infrastructure/organization.schema';
import { addDays, istDay, monthBefore } from '@/modules/platform/application/services/wording';
import { AuditLogModel } from '@/modules/platform/infrastructure/auditLog.schema';
import { PaymentModel } from '@/modules/platform/infrastructure/payment.schema';
import { withTenant } from '@/shared/tenant/context';
import { makeAgency, personIn, wipeAll } from './factories';

const ADMIN = '+919876500001';
const PASSWORD = 'correct horse battery';
const app = createApp({ otpSender: new MemoryOtpSender(), platformAdminPhones: [ADMIN], platformAdminPassword: PASSWORD });

beforeEach(wipeAll);

async function signInAdmin() {
  const res = await request(app).post('/api/platform/auth/login').send({ phone: ADMIN, password: PASSWORD }).expect(200);
  const cookie = (res.headers['set-cookie'] as unknown as string[]).find((c) => c.startsWith('platform_session='))!;
  const agent = request.agent(app);
  agent.set('Cookie', cookie.split(';')[0]!);
  return agent;
}

const DAY = 86_400_000;
const today = () => istDay(new Date());
const inDays = (n: number) => new Date(Date.now() + n * DAY);
/** The India-time day a stored end moment falls on. */
const dayOf = (iso: string) => istDay(new Date(iso));
const pay = (over: object = {}) => ({ plan: 'individual', amount_paise: 50000, paid_on: today(), method: 'upi', reference: 'UPI123', extend_days: 30, ...over });

describe('recording a payment', () => {
  it('moves a Free agency to the paid plan for the days it bought, and keeps the record', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    const res = await admin.post(`/api/platform/agencies/${org.id}/payments`).send(pay()).expect(200);
    const d = res.body.data;

    expect(d.plan).toBe('individual');
    expect(dayOf(d.plan_ends_at)).toBe(addDays(today(), 30));
    expect(d.plan_ends_at).toMatch(/T18:29:59\.999Z$/); // the end of that day in India
    expect(d.payments).toHaveLength(1);
    expect(d.payments[0]).toMatchObject({ org_name: 'Agency', amount_paise: 50000, method: 'upi', reference: 'UPI123', plan: 'individual', extend_days: 30, recorded_by: ADMIN });
    expect(d.payments[0].plan_ends_at).toBe(d.plan_ends_at);
  });

  it('adds to the days still left on the same plan, so paying early loses nothing', async () => {
    const org = await makeAgency('Agency', { plan: 'individual', planEndsAt: inDays(10) });
    const admin = await signInAdmin();
    const d = (await admin.post(`/api/platform/agencies/${org.id}/payments`).send(pay()).expect(200)).body.data;
    expect(dayOf(d.plan_ends_at)).toBe(addDays(istDay(inDays(10)), 30));
  });

  it('starts from today when the days already ran out, or for a different plan', async () => {
    const lapsed = await makeAgency('Lapsed', { plan: 'individual', planEndsAt: inDays(-5) });
    const other = await makeAgency('Other', { plan: 'individual', planEndsAt: inDays(100) });
    const admin = await signInAdmin();
    const a = (await admin.post(`/api/platform/agencies/${lapsed.id}/payments`).send(pay()).expect(200)).body.data;
    expect(dayOf(a.plan_ends_at)).toBe(addDays(today(), 30));
    expect(a.plan_expired).toBe(false);
    const b = (await admin.post(`/api/platform/agencies/${other.id}/payments`).send(pay({ plan: 'enterprise', extend_days: 90 })).expect(200)).body.data;
    expect(b.plan).toBe('enterprise');
    expect(dayOf(b.plan_ends_at)).toBe(addDays(today(), 90));
  });

  it('gives the agency the plan at once, and writes a plain line in the audit log', async () => {
    const org = await makeAgency('Agency');
    const owner = (await personIn(app, org.id, 'owner', 1)).agent;
    const admin = await signInAdmin();
    await admin.post(`/api/platform/agencies/${org.id}/payments`).send(pay({ amount_paise: 150000 })).expect(200);

    expect((await owner.get('/api/settings/plan').expect(200)).body.data.plan.key).toBe('individual');
    const log = (await admin.get('/api/platform/audit').expect(200)).body.data.items[0];
    expect(log.action).toBe('payment_recorded');
    expect(log.summary).toMatch(/^Received ₹1,500 by UPI\. Individual until .+ \(\+30 days\)$/);
    expect(log.note).toBe('Ref UPI123');
  });

  it('does not lift a suspension', async () => {
    const org = await makeAgency('Agency');
    await OrganizationModel.updateOne({ _id: org.id }, { $set: { status: 'suspended' } });
    const admin = await signInAdmin();
    const d = (await admin.post(`/api/platform/agencies/${org.id}/payments`).send(pay()).expect(200)).body.data;
    expect(d.status).toBe('suspended');
  });

  it('treats a blank reference as none and trims a real one', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    await admin.post(`/api/platform/agencies/${org.id}/payments`).send(pay({ reference: '   ' })).expect(200);
    const d = (await admin.post(`/api/platform/agencies/${org.id}/payments`).send(pay({ reference: '  TXN 9  ' })).expect(200)).body.data;
    expect(d.payments.map((p: { reference: string | null }) => p.reference)).toEqual(expect.arrayContaining([null, 'TXN 9']));
  });

  it('refuses a payment that makes no sense, and records nothing', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    const url = `/api/platform/agencies/${org.id}/payments`;
    const bad = async (over: object, status = 400) => { await admin.post(url).send(pay(over)).expect(status); };
    await bad({ amount_paise: 0 });
    await bad({ amount_paise: -5 });
    await bad({ amount_paise: 10.5 });
    await bad({ amount_paise: '500' });
    await bad({ extend_days: 0 });
    await bad({ extend_days: 1096 });
    await bad({ plan: 'free' });
    await bad({ plan: 'gold' });
    await bad({ method: 'bitcoin' });
    await bad({ paid_on: addDays(today(), 2) }); // the future
    await bad({ paid_on: '2030-02-31' }); // not a real day
    await bad({ paid_on: 'yesterday' });
    await bad({ reference: 'x'.repeat(81) });
    await bad({ extra: 1 });
    expect(await PaymentModel.countDocuments()).toBe(0);
    expect(await AuditLogModel.countDocuments()).toBe(0);
    expect((await OrganizationModel.findById(org.id))!.plan_key).toBe('free');
  });

  it('says not found for an unknown agency, and needs a platform session', async () => {
    const admin = await signInAdmin();
    await admin.post('/api/platform/agencies/000000000000000000000000/payments').send(pay()).expect(404);
    const org = await makeAgency('Agency');
    await request(app).post(`/api/platform/agencies/${org.id}/payments`).send(pay()).expect(401);
    expect(await PaymentModel.countDocuments()).toBe(0);
  });
});

describe('revenue', () => {
  it('is all zeros on a platform with no payments', async () => {
    const admin = await signInAdmin();
    const r = (await admin.get('/api/platform/revenue').expect(200)).body.data;
    expect(r.paid_agencies).toEqual({ active: 0, lapsed: 0 });
    expect(r.collected).toEqual({ this_month_paise: 0, last_month_paise: 0, total_paise: 0 });
    expect(r.by_month).toHaveLength(6);
    expect(r.by_month.every((m: { paise: number }) => m.paise === 0)).toBe(true);
    expect(r.renewals_this_month).toEqual([]);
    expect(r.lapsed).toEqual([]);
    expect(r.recent_payments).toEqual([]);
  });

  it('adds up money by the day it arrived, month by month', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    const lastMonthDay = `${monthBefore(today(), 1)}-15`;
    const oldDay = `${monthBefore(today(), 9)}-15`; // outside the six-month chart, but in the total
    for (const [paid_on, amount_paise] of [[today(), 100000], [today(), 50000], [lastMonthDay, 70000], [oldDay, 20000]] as const) {
      await admin.post(`/api/platform/agencies/${org.id}/payments`).send(pay({ paid_on, amount_paise })).expect(200);
    }
    const r = (await admin.get('/api/platform/revenue').expect(200)).body.data;
    expect(r.collected).toEqual({ this_month_paise: 150000, last_month_paise: 70000, total_paise: 240000 });
    expect(r.by_month[5]).toEqual({ month: today().slice(0, 7), paise: 150000 });
    expect(r.by_month[4]).toEqual({ month: monthBefore(today(), 1), paise: 70000 });
    expect(r.by_month.map((m: { month: string }) => m.month)).toEqual([5, 4, 3, 2, 1, 0].map((n) => monthBefore(today(), n)));
    expect(r.recent_payments).toHaveLength(4);
    expect(r.recent_payments[0].paid_on).toBe(today());
  });

  it('counts paid agencies that are active and lapsed, and lists renewals due this month', async () => {
    const soon = await makeAgency('Soon', { plan: 'individual', planEndsAt: new Date(Date.now() + 3_600_000) });
    await makeAgency('Far', { plan: 'enterprise', planEndsAt: inDays(400) });
    const gone = await makeAgency('Gone', { plan: 'individual', planEndsAt: inDays(-3) });
    await makeAgency('Free one');
    const admin = await signInAdmin();
    const r = (await admin.get('/api/platform/revenue').expect(200)).body.data;
    expect(r.paid_agencies).toEqual({ active: 2, lapsed: 1 });
    expect(r.renewals_this_month.map((a: { id: string }) => a.id)).toEqual([soon.id]);
    expect(r.lapsed.map((a: { id: string }) => a.id)).toEqual([gone.id]);
    expect(r.lapsed[0].plan_expired).toBe(true);
  });

  it('needs a platform session', async () => {
    await request(app).get('/api/platform/revenue').expect(401);
    await request(app).get('/api/platform/payments').expect(401);
  });
});

describe('payment list', () => {
  it('pages newest first and can be limited to one agency', async () => {
    const a = await makeAgency('Alpha');
    const b = await makeAgency('Beta');
    const admin = await signInAdmin();
    for (let i = 0; i < 3; i++) await admin.post(`/api/platform/agencies/${a.id}/payments`).send(pay({ paid_on: addDays(today(), -i) })).expect(200);
    await admin.post(`/api/platform/agencies/${b.id}/payments`).send(pay({ paid_on: addDays(today(), -10) })).expect(200);

    const all = (await admin.get('/api/platform/payments?limit=2&page=1').expect(200)).body.data;
    expect(all.total).toBe(4);
    expect(all.items.map((p: { paid_on: string }) => p.paid_on)).toEqual([today(), addDays(today(), -1)]);
    const mine = (await admin.get(`/api/platform/payments?org_id=${b.id}`).expect(200)).body.data;
    expect(mine.total).toBe(1);
    expect(mine.items[0].org_name).toBe('Beta');
    expect((await admin.get('/api/platform/payments?org_id=nope').expect(200)).body.data.total).toBe(0);
  });
});

describe('CSV export', () => {
  it('downloads the agencies as a spreadsheet, honouring the filters', async () => {
    await makeAgency('Alpha Tours');
    const paid = await makeAgency('Beta Holidays', { plan: 'individual', planEndsAt: inDays(20) });
    const admin = await signInAdmin();
    const res = await admin.get('/api/platform/agencies-export?plan=individual').expect(200);
    expect(res.headers['content-type']).toMatch(/text\/csv/);
    expect(res.headers['content-disposition']).toMatch(/^attachment; filename="agencies-\d{4}-\d{2}-\d{2}\.csv"$/);
    // eslint-disable-next-line no-irregular-whitespace -- the file starts with a byte-order mark, which is stripped here
    const lines = res.text.replace(/^﻿/, '').trim().split('\r\n');
    expect(lines[0]).toBe('Agency,Number prefix,Plan,Paid days end,Days ran out,Status,People,Last sign-in,Joined');
    expect(lines).toHaveLength(2);
    expect(lines[1]).toContain('Beta Holidays,BET,Individual,' + dayOf(paid.plan_ends_at!.toISOString()) + ',No,active,0,');
  });

  it('never lets a typed name run as a spreadsheet formula, and quotes awkward text', async () => {
    await makeAgency('=HYPERLINK("http://evil.example","click")');
    await makeAgency('Sharma, Rao & "Sons"');
    await makeAgency('+91 Travels');
    const admin = await signInAdmin();
    const text = (await admin.get('/api/platform/agencies-export').expect(200)).text;
    expect(text).toContain(`"'=HYPERLINK(""http://evil.example"",""click"")"`);
    expect(text).toContain('"Sharma, Rao & ""Sons"""');
    expect(text).toContain("'+91 Travels");
    expect(text).not.toMatch(/(^|\r\n)=/);
  });

  it('downloads the payments, and guards the reference column the same way', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    await admin.post(`/api/platform/agencies/${org.id}/payments`).send(pay({ reference: '=1+1', amount_paise: 123450 })).expect(200);
    const res = await admin.get('/api/platform/payments-export').expect(200);
    // eslint-disable-next-line no-irregular-whitespace -- the file starts with a byte-order mark, which is stripped here
    const lines = res.text.replace(/^﻿/, '').trim().split('\r\n');
    expect(lines[0]).toBe('Paid on,Agency,Amount (₹),Method,Reference,Plan,Days added,Paid days end,Recorded by');
    expect(lines[1]).toBe(`${today()},Agency,1234.5,upi,'=1+1,Individual,30,${addDays(today(), 30)},'${ADMIN}`); // the leading + is guarded too
  });

  it('needs a platform session', async () => {
    await request(app).get('/api/platform/agencies-export').expect(401);
    await request(app).get('/api/platform/payments-export').expect(401);
  });
});

describe('last sign-in', () => {
  it('is empty until someone signs in, then shows the latest among the agency’s people', async () => {
    const org = await makeAgency('Agency');
    const a = await personIn(app, org.id, 'owner', 1);
    const b = await personIn(app, org.id, 'sales', 2);
    const admin = await signInAdmin();
    expect((await admin.get('/api/platform/agencies').expect(200)).body.data.items[0].last_login_at).toBeNull();

    const early = new Date('2026-03-01T10:00:00Z');
    const late = new Date('2026-04-05T09:30:00Z');
    await UserModel.updateOne({ _id: a.userId }, { $set: { last_login_at: early } });
    await UserModel.updateOne({ _id: b.userId }, { $set: { last_login_at: late } });

    const row = (await admin.get('/api/platform/agencies').expect(200)).body.data.items[0];
    expect(row.last_login_at).toBe(late.toISOString());
    const d = (await admin.get(`/api/platform/agencies/${org.id}`).expect(200)).body.data;
    expect(d.last_login_at).toBe(late.toISOString());
    const byUser = Object.fromEntries(d.member_list.map((m: { user_id: string; last_login_at: string }) => [m.user_id, m.last_login_at]));
    expect(byUser[a.userId]).toBe(early.toISOString());
    expect(byUser[b.userId]).toBe(late.toISOString());
  });

  it('ignores people who were switched off, and keeps agencies apart', async () => {
    const one = await makeAgency('One');
    const two = await makeAgency('Two');
    const a = await personIn(app, one.id, 'owner', 1);
    const b = await personIn(app, two.id, 'owner', 2);
    await UserModel.updateOne({ _id: a.userId }, { $set: { last_login_at: new Date('2026-01-01T00:00:00Z') } });
    await UserModel.updateOne({ _id: b.userId }, { $set: { last_login_at: new Date('2026-06-01T00:00:00Z') } });
    await withTenant(one.id, () => MembershipModel.updateOne({ user_id: a.userId }, { $set: { status: 'disabled' } }));

    const admin = await signInAdmin();
    const rows = (await admin.get('/api/platform/agencies?sort=name').expect(200)).body.data.items;
    expect(rows.map((r: { name: string; last_login_at: string | null }) => [r.name, r.last_login_at])).toEqual([
      ['One', null],
      ['Two', '2026-06-01T00:00:00.000Z'],
    ]);
  });

  it('shows up on the overview lists too', async () => {
    const org = await makeAgency('Agency', { plan: 'individual', planEndsAt: inDays(3) });
    const a = await personIn(app, org.id, 'owner', 1);
    await UserModel.updateOne({ _id: a.userId }, { $set: { last_login_at: new Date('2026-05-05T05:00:00Z') } });
    const admin = await signInAdmin();
    const o = (await admin.get('/api/platform/overview').expect(200)).body.data;
    expect(o.ending_soon[0].last_login_at).toBe('2026-05-05T05:00:00.000Z');
  });
});

describe('custom limits', () => {
  const put = (admin: request.Agent, id: string, body: object) => admin.put(`/api/platform/agencies/${id}/limits`).send(body);

  it('shows the plan defaults and no overrides to begin with', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    const d = (await admin.get(`/api/platform/agencies/${org.id}`).expect(200)).body.data;
    expect(d.limits).toEqual({
      effective: { itineraries_per_month: 5, members: 1 },
      overrides: { itineraries_per_month: null, members: null },
      plan_default: { itineraries_per_month: 5, members: 1 },
    });
  });

  it('sets a number or unlimited, and the agency sees it in its own plan screen', async () => {
    const org = await makeAgency('Agency');
    const owner = (await personIn(app, org.id, 'owner', 1)).agent;
    const admin = await signInAdmin();
    const d = (await put(admin, org.id, { itineraries_per_month: 25, members: 'unlimited' }).expect(200)).body.data;
    expect(d.limits.effective).toEqual({ itineraries_per_month: 25, members: null });
    expect(d.limits.overrides).toEqual({ itineraries_per_month: 25, members: 'unlimited' });
    expect(d.limits.plan_default).toEqual({ itineraries_per_month: 5, members: 1 });

    const plan = (await owner.get('/api/settings/plan').expect(200)).body.data.plan;
    expect(plan.limits.itineraries_per_month).toBe(25);
    expect(plan.limits.members).toBeNull();
  });

  it('puts the agency back on the plan when set to null, and logs each change in words', async () => {
    const org = await makeAgency('Agency', { plan: 'individual', planEndsAt: inDays(30) });
    const admin = await signInAdmin();
    await put(admin, org.id, { itineraries_per_month: 250, members: null }).expect(200);
    const back = (await put(admin, org.id, { itineraries_per_month: null, members: 20 }).expect(200)).body.data;
    expect(back.limits.effective).toEqual({ itineraries_per_month: 100, members: 20 });

    const log = (await admin.get('/api/platform/audit').expect(200)).body.data.items;
    expect(log.map((e: { summary: string }) => e.summary)).toEqual([
      'Itineraries a month: 250 to plan default (100). People: plan default (10) to 20',
      'Itineraries a month: plan default (100) to 250',
    ]);
    expect(log[0].action).toBe('limits_changed');
  });

  it('logs nothing when nothing changed', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    await put(admin, org.id, { itineraries_per_month: null, members: null }).expect(200);
    await put(admin, org.id, { itineraries_per_month: 9, members: null }).expect(200);
    await put(admin, org.id, { itineraries_per_month: 9, members: null }).expect(200);
    expect(await AuditLogModel.countDocuments()).toBe(1);
  });

  it('keeps the override after the plan changes, and falls back to Free defaults only where none is set', async () => {
    const org = await makeAgency('Agency', { plan: 'individual', planEndsAt: inDays(-2) }); // days ran out
    const admin = await signInAdmin();
    const d = (await put(admin, org.id, { itineraries_per_month: 40, members: null }).expect(200)).body.data;
    expect(d.limits.effective).toEqual({ itineraries_per_month: 40, members: 1 });
    expect(d.limits.plan_default).toEqual({ itineraries_per_month: 5, members: 1 });
  });

  it('refuses limits that make no sense', async () => {
    const org = await makeAgency('Agency');
    const admin = await signInAdmin();
    const ok = { itineraries_per_month: 5, members: 5 };
    for (const bad of [
      { ...ok, itineraries_per_month: 0 },
      { ...ok, itineraries_per_month: -1 },
      { ...ok, itineraries_per_month: 1.5 },
      { ...ok, itineraries_per_month: 100_001 },
      { ...ok, members: 'lots' },
      { ...ok, members: '5' },
      { itineraries_per_month: 5 },
      { ...ok, extra: 1 },
    ]) {
      await put(admin, org.id, bad).expect(400);
    }
    await put(admin, '000000000000000000000000', ok).expect(404);
    await request(app).put(`/api/platform/agencies/${org.id}/limits`).send(ok).expect(401);
    expect(await AuditLogModel.countDocuments()).toBe(0);
  });

  it('stays private: one agency’s limits never touch another’s', async () => {
    const a = await makeAgency('Alpha');
    const b = await makeAgency('Beta');
    const admin = await signInAdmin();
    await put(admin, a.id, { itineraries_per_month: 99, members: 99 }).expect(200);
    const other = (await admin.get(`/api/platform/agencies/${b.id}`).expect(200)).body.data;
    expect(other.limits.effective).toEqual({ itineraries_per_month: 5, members: 1 });
  });
});

describe('changing the owner', () => {
  const post = (admin: request.Agent, id: string, body: object) => admin.post(`/api/platform/agencies/${id}/owner`).send(body);
  const roles = async (admin: request.Agent, id: string) =>
    Object.fromEntries(
      (await admin.get(`/api/platform/agencies/${id}`).expect(200)).body.data.member_list.map((m: { user_id: string; role: string }) => [m.user_id, m.role]),
    );

  it('hands the agency to a person already in it, and the old owner becomes an admin who can still sign in', async () => {
    const org = await makeAgency('Agency');
    const oldOwner = await personIn(app, org.id, 'owner', 1);
    const sales = await personIn(app, org.id, 'sales', 2);
    const admin = await signInAdmin();

    await post(admin, org.id, { user_id: sales.userId }).expect(200);
    expect(await roles(admin, org.id)).toEqual({ [oldOwner.userId]: 'admin', [sales.userId]: 'owner' });
    expect((await sales.agent.get('/api/auth/me').expect(200)).body.data.role).toBe('owner');
    expect((await oldOwner.agent.get('/api/auth/me').expect(200)).body.data.role).toBe('admin');

    const log = (await admin.get('/api/platform/audit').expect(200)).body.data.items[0];
    expect(log.action).toBe('owner_changed');
    expect(log.summary).toBe('Owner changed from owner-1 · +919000000001 to sales-2 · +919000000002');
  });

  it('can name a mobile number: a new person joins as owner', async () => {
    const org = await makeAgency('Agency');
    const oldOwner = await personIn(app, org.id, 'owner', 1);
    const admin = await signInAdmin();
    const d = (await post(admin, org.id, { phone: '98765 43210' }).expect(200)).body.data;
    const owners = d.member_list.filter((m: { role: string }) => m.role === 'owner');
    expect(owners).toHaveLength(1);
    expect(owners[0].phone).toBe('+919876543210');
    expect(d.member_list.find((m: { user_id: string }) => m.user_id === oldOwner.userId).role).toBe('admin');
    expect(d.members).toBe(2);
  });

  it('works when the agency has no active owner at all', async () => {
    const org = await makeAgency('Agency');
    const sales = await personIn(app, org.id, 'sales', 2);
    const admin = await signInAdmin();
    await post(admin, org.id, { user_id: sales.userId }).expect(200);
    expect(await roles(admin, org.id)).toEqual({ [sales.userId]: 'owner' });
    expect((await admin.get('/api/platform/audit').expect(200)).body.data.items[0].summary).toContain('from no owner to');
  });

  it('an existing person by number is promoted, not added twice', async () => {
    const org = await makeAgency('Agency');
    await personIn(app, org.id, 'owner', 1);
    const sales = await personIn(app, org.id, 'sales', 2);
    const admin = await signInAdmin();
    const d = (await post(admin, org.id, { phone: '+919000000002' }).expect(200)).body.data;
    expect(d.member_list).toHaveLength(2);
    expect(d.member_list.find((m: { user_id: string }) => m.user_id === sales.userId).role).toBe('owner');
  });

  it('refuses the sole owner, someone switched off, and anyone from another agency', async () => {
    const org = await makeAgency('Agency');
    const owner = await personIn(app, org.id, 'owner', 1);
    const off = await personIn(app, org.id, 'sales', 2);
    const elsewhere = await makeAgency('Elsewhere');
    const stranger = await personIn(app, elsewhere.id, 'owner', 9);
    await withTenant(org.id, () => MembershipModel.updateOne({ user_id: off.userId }, { $set: { status: 'disabled' } }));
    const admin = await signInAdmin();

    expect((await post(admin, org.id, { user_id: owner.userId }).expect(409)).body.error.code).toBe('ALREADY_OWNER');
    expect((await post(admin, org.id, { user_id: off.userId }).expect(409)).body.error.code).toBe('MEMBER_NOT_ACTIVE');
    expect((await post(admin, org.id, { phone: '+919000000002' }).expect(409)).body.error.code).toBe('MEMBER_NOT_ACTIVE');
    await post(admin, org.id, { user_id: stranger.userId }).expect(404);
    await post(admin, org.id, { user_id: '000000000000000000000000' }).expect(404);

    expect(await roles(admin, org.id)).toEqual({ [owner.userId]: 'owner', [off.userId]: 'sales' });
    expect(await roles(admin, elsewhere.id)).toEqual({ [stranger.userId]: 'owner' });
    expect(await AuditLogModel.countDocuments()).toBe(0);
  });

  it('refuses a body with both or neither, a bad number, or an unknown agency', async () => {
    const org = await makeAgency('Agency');
    const p = await personIn(app, org.id, 'sales', 2);
    const admin = await signInAdmin();
    await post(admin, org.id, {}).expect(400);
    await post(admin, org.id, { user_id: p.userId, phone: '+919876543210' }).expect(400);
    await post(admin, org.id, { phone: '12' }).expect(400);
    await post(admin, org.id, { user_id: p.userId, extra: 1 }).expect(400);
    await post(admin, '000000000000000000000000', { user_id: p.userId }).expect(404);
  });

  it('is only for the platform admin, not even the agency’s own owner', async () => {
    const org = await makeAgency('Agency');
    const owner = await personIn(app, org.id, 'owner', 1);
    const sales = await personIn(app, org.id, 'sales', 2);
    const url = `/api/platform/agencies/${org.id}/owner`;
    await request(app).post(url).send({ user_id: sales.userId }).expect(401);
    await owner.agent.post(url).send({ user_id: sales.userId }).expect(401);
    expect((await sales.agent.get('/api/auth/me').expect(200)).body.data.role).toBe('sales');
  });
});
