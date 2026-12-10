import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { agencyProfileSchema, planInfoSchema } from '@toursaas/contracts';
import { createApp } from '@/app';
import { AgencyProfileModel } from '@/modules/settings/infrastructure/agencyProfile.schema';
import { makeAgency, signedInAs, wipeAll } from './factories';

const app = createApp();

beforeEach(async () => {
  await wipeAll();
  await AgencyProfileModel.deleteMany({}).setOptions({ skipTenant: true });
});

describe('agency profile', () => {
  it('a new agency has its name and an empty profile', async () => {
    const org = await makeAgency('Himalaya Escapes');
    const owner = await signedInAs(app, org.id, 'owner', 1);
    const res = await owner.get('/api/settings/agency').expect(200);
    expect(agencyProfileSchema.parse(res.body.data).name).toBe('Himalaya Escapes');
    expect(res.body.data.phone).toBe('');
    expect(res.body.data.tax_label).toBe('');
  });

  it('saves changes, keeps untouched fields, and renames the agency everywhere', async () => {
    const org = await makeAgency('Old Name');
    const owner = await signedInAs(app, org.id, 'owner', 1);

    await owner.put('/api/settings/agency').send({ name: 'New Name', phone: '98765 43210', tax_label: 'GST', tax_id: '19ABCDE1234F1Z5' }).expect(200);
    const second = await owner.put('/api/settings/agency').send({ brand_color: '#0F62AB' }).expect(200);

    expect(second.body.data).toMatchObject({ name: 'New Name', phone: '98765 43210', tax_label: 'GST', brand_color: '#0F62AB' });
    const me = await owner.get('/api/auth/me').expect(200);
    expect(me.body.data.org.name).toBe('New Name');
  });

  it('the tax label is whatever the agency chooses', async () => {
    const org = await makeAgency('Agency');
    const owner = await signedInAs(app, org.id, 'owner', 1);
    const res = await owner.put('/api/settings/agency').send({ tax_label: 'VAT', tax_id: 'AB123' }).expect(200);
    expect(res.body.data).toMatchObject({ tax_label: 'VAT', tax_id: 'AB123' });
  });

  it('two first saves at once leave exactly one profile', async () => {
    const org = await makeAgency('Agency');
    const owner = await signedInAs(app, org.id, 'owner', 1);
    await Promise.all([
      owner.put('/api/settings/agency').send({ phone: '111' }),
      owner.put('/api/settings/agency').send({ email: 'a@b.com' }),
    ]);
    expect(await AgencyProfileModel.countDocuments({}).setOptions({ skipTenant: true })).toBe(1);
  });

  it('an agency never sees or changes another agency profile', async () => {
    const a = await makeAgency('Agency A');
    const b = await makeAgency('Agency B');
    const ownerA = await signedInAs(app, a.id, 'owner', 1);
    const ownerB = await signedInAs(app, b.id, 'owner', 2);

    await ownerA.put('/api/settings/agency').send({ phone: '1111111111', upi_id: 'a@upi' }).expect(200);
    const seenByB = await ownerB.get('/api/settings/agency').expect(200);
    expect(seenByB.body.data).toMatchObject({ name: 'Agency B', phone: '', upi_id: '' });

    await ownerB.put('/api/settings/agency').send({ phone: '2222222222' }).expect(200);
    const seenByA = await ownerA.get('/api/settings/agency').expect(200);
    expect(seenByA.body.data.phone).toBe('1111111111');
  });
});

describe('who may use settings', () => {
  it('owner and admin can read and edit', async () => {
    const org = await makeAgency('Agency');
    const admin = await signedInAs(app, org.id, 'admin', 2);
    await admin.get('/api/settings/agency').expect(200);
    await admin.put('/api/settings/agency').send({ phone: '123' }).expect(200);
    await admin.get('/api/settings/plan').expect(200);
  });

  it.each(['sales', 'operations', 'accounts'] as const)('%s is refused', async (role) => {
    const org = await makeAgency('Agency');
    const person = await signedInAs(app, org.id, role, 3);
    await person.get('/api/settings/agency').expect(403);
    await person.put('/api/settings/agency').send({ phone: '123' }).expect(403);
    await person.get('/api/settings/plan').expect(403);
  });

  it('needs a session', async () => {
    await request(app).get('/api/settings/agency').expect(401);
    await request(app).put('/api/settings/agency').send({ phone: '1' }).expect(401);
    await request(app).get('/api/settings/plan').expect(401);
  });
});

describe('validation', () => {
  const bad: [string, Record<string, unknown>][] = [
    ['a name that is too short', { name: 'A' }],
    ['a bad email', { email: 'not-an-email' }],
    ['a colour that is not hex', { brand_color: 'blue' }],
    ['a logo link that is not http(s)', { logo_url: 'javascript:alert(1)' }],
    ['a website that is not http(s)', { website: 'ftp://x.com' }],
    ['a field that does not exist', { org_id: '507f1f77bcf86cd799439011' }],
    ['a value that is not text', { phone: 12345 }],
    ['terms that are far too long', { terms: 'x'.repeat(4001) }],
  ];
  it.each(bad)('refuses %s', async (_label, body) => {
    const org = await makeAgency('Agency');
    const owner = await signedInAs(app, org.id, 'owner', 1);
    const res = await owner.put('/api/settings/agency').send(body);
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION');
  });

  it('accepts clearing a field back to empty', async () => {
    const org = await makeAgency('Agency');
    const owner = await signedInAs(app, org.id, 'owner', 1);
    await owner.put('/api/settings/agency').send({ email: 'a@b.com', brand_color: '#112233' }).expect(200);
    const res = await owner.put('/api/settings/agency').send({ email: '', brand_color: '' }).expect(200);
    expect(res.body.data).toMatchObject({ email: '', brand_color: '' });
  });
});

describe('plan', () => {
  it('Free agency: Free limits, no end date, counts its members', async () => {
    const org = await makeAgency('Agency');
    const owner = await signedInAs(app, org.id, 'owner', 1);
    await signedInAs(app, org.id, 'sales', 2);
    const res = await owner.get('/api/settings/plan').expect(200);
    const info = planInfoSchema.parse(res.body.data);
    expect(info.plan).toMatchObject({ key: 'free', price_per_month_paise: 0 });
    expect(info.plan.limits).toMatchObject({ itineraries_per_month: 5, members: 1 });
    expect(info).toMatchObject({ ends_at: null, days_left: null, expired: false, usage: { members: 2 } });
  });

  it('Individual with days left', async () => {
    const org = await makeAgency('Agency', { plan: 'individual', planEndsAt: new Date(Date.now() + 10.5 * 86_400_000) });
    const owner = await signedInAs(app, org.id, 'owner', 1);
    const info = planInfoSchema.parse((await owner.get('/api/settings/plan').expect(200)).body.data);
    expect(info.plan).toMatchObject({ key: 'individual', price_per_month_paise: 50000 });
    expect(info).toMatchObject({ days_left: 11, expired: false });
  });

  it('paid days that ran out read as Free, checked live', async () => {
    const org = await makeAgency('Agency', { plan: 'individual', planEndsAt: new Date(Date.now() - 1000) });
    const owner = await signedInAs(app, org.id, 'owner', 1);
    const info = planInfoSchema.parse((await owner.get('/api/settings/plan').expect(200)).body.data);
    expect(info.plan.key).toBe('free');
    expect(info).toMatchObject({ expired: true, days_left: 0 });
  });

  it('Enterprise has custom limits', async () => {
    const org = await makeAgency('Agency', { plan: 'enterprise' });
    const owner = await signedInAs(app, org.id, 'owner', 1);
    const info = planInfoSchema.parse((await owner.get('/api/settings/plan').expect(200)).body.data);
    expect(info.plan).toMatchObject({ key: 'enterprise', price_per_month_paise: null });
    expect(info.plan.limits.members).toBeNull();
  });
});
