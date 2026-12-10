import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { customerSchema } from '@toursaas/contracts';
import { createApp } from '@/app';
import { makeAgency, signedInAs, wipeAll } from './factories';

const app = createApp();

beforeEach(wipeAll);

const setup = async () => {
  const org = await makeAgency('Agency');
  return { org, owner: await signedInAs(app, org.id, 'owner', 1) };
};

describe('creating customers', () => {
  it('stores the phone in one canonical form', async () => {
    const { owner } = await setup();
    const res = await owner.post('/api/customers').send({ name: 'Asha Rao', phone: '098765 43210', city: 'Pune' }).expect(201);
    expect(customerSchema.parse(res.body.data)).toMatchObject({ name: 'Asha Rao', phone: '+919876543210', city: 'Pune', email: '' });
  });

  it('the same number in any format is the same customer', async () => {
    const { owner } = await setup();
    await owner.post('/api/customers').send({ name: 'Asha Rao', phone: '9876543210' }).expect(201);
    for (const phone of ['+91 98765 43210', '919876543210', '09876543210']) {
      const res = await owner.post('/api/customers').send({ name: 'Someone Else', phone });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe('CUSTOMER_EXISTS');
      expect(res.body.error.message).toContain('Asha Rao');
    }
  });

  it('two agencies can each have a customer with the same number', async () => {
    const { owner } = await setup();
    const other = await signedInAs(app, (await makeAgency('Other')).id, 'owner', 2);
    await owner.post('/api/customers').send({ name: 'Asha Rao', phone: '9876543210' }).expect(201);
    await other.post('/api/customers').send({ name: 'Asha Rao', phone: '9876543210' }).expect(201);
  });

  it.each([
    ['a number that is too short', { name: 'Asha Rao', phone: '12345' }],
    ['a landline-looking Indian number', { name: 'Asha Rao', phone: '1234567890' }],
    ['a name that is too short', { name: 'A', phone: '9876543210' }],
    ['a bad email', { name: 'Asha Rao', phone: '9876543210', email: 'nope' }],
    ['no body', {}],
  ])('refuses %s', async (_l, body) => {
    const { owner } = await setup();
    const res = await owner.post('/api/customers').send(body);
    expect(res.status).toBe(400);
  });
});

describe('finding customers', () => {
  it('lists newest first, searches name, phone digits, city, and pages', async () => {
    const { owner } = await setup();
    const people = [
      ['Asha Rao', '9876500001', 'Pune'],
      ['Bimal Roy', '9876500002', 'Kolkata'],
      ['Chitra Iyer', '9876500003', 'Chennai'],
    ];
    for (const [name, phone, city] of people) await owner.post('/api/customers').send({ name, phone, city });

    const all = await owner.get('/api/customers').expect(200);
    expect(all.body.data.items.map((c: { name: string }) => c.name)).toEqual(['Chitra Iyer', 'Bimal Roy', 'Asha Rao']);
    expect(all.body.data.total).toBe(3);

    const byName = await owner.get('/api/customers?q=bimal').expect(200);
    expect(byName.body.data.items).toHaveLength(1);
    const byPhone = await owner.get('/api/customers?q=%2B91%2098765%2000003').expect(200);
    expect(byPhone.body.data.items.map((c: { name: string }) => c.name)).toEqual(['Chitra Iyer']);
    const byCity = await owner.get('/api/customers?q=pune').expect(200);
    expect(byCity.body.data.items).toHaveLength(1);

    const page2 = await owner.get('/api/customers?limit=2&page=2').expect(200);
    expect(page2.body.data).toMatchObject({ total: 3, page: 2, limit: 2 });
    expect(page2.body.data.items).toHaveLength(1);
  });

  it('search text is not treated as a pattern', async () => {
    const { owner } = await setup();
    await owner.post('/api/customers').send({ name: 'Asha Rao', phone: '9876543210' });
    const res = await owner.get('/api/customers?q=.*').expect(200);
    expect(res.body.data.items).toHaveLength(0);
  });

  it('never shows another agency customers', async () => {
    const { owner } = await setup();
    const other = await signedInAs(app, (await makeAgency('Other')).id, 'owner', 2);
    const made = await owner.post('/api/customers').send({ name: 'Asha Rao', phone: '9876543210' });
    expect((await other.get('/api/customers').expect(200)).body.data.total).toBe(0);
    await other.get(`/api/customers/${made.body.data.id}`).expect(404);
    await other.put(`/api/customers/${made.body.data.id}`).send({ name: 'Hacked' }).expect(404);
    expect((await owner.get(`/api/customers/${made.body.data.id}`).expect(200)).body.data.name).toBe('Asha Rao');
  });

  it('an unknown or malformed id is a plain 404', async () => {
    const { owner } = await setup();
    await owner.get('/api/customers/507f1f77bcf86cd799439011').expect(404);
    await owner.get('/api/customers/not-an-id').expect(404);
  });
});

describe('editing customers', () => {
  it('changes details but never the phone number', async () => {
    const { owner } = await setup();
    const { body } = await owner.post('/api/customers').send({ name: 'Asha Rao', phone: '9876543210' });
    const ok = await owner.put(`/api/customers/${body.data.id}`).send({ city: 'Goa', notes: 'Prefers beach trips' }).expect(200);
    expect(ok.body.data).toMatchObject({ city: 'Goa', notes: 'Prefers beach trips', phone: '+919876543210' });
    await owner.put(`/api/customers/${body.data.id}`).send({ phone: '9999999999' }).expect(400);
  });
});

describe('who may use customers', () => {
  it('sales can add and edit; operations and accounts can only look', async () => {
    const org = await makeAgency('Agency');
    const sales = await signedInAs(app, org.id, 'sales', 3);
    const ops = await signedInAs(app, org.id, 'operations', 4);
    const made = await sales.post('/api/customers').send({ name: 'Asha Rao', phone: '9876543210' }).expect(201);
    await sales.put(`/api/customers/${made.body.data.id}`).send({ city: 'Goa' }).expect(200);
    await ops.get('/api/customers').expect(200);
    await ops.post('/api/customers').send({ name: 'Bimal Roy', phone: '9876543211' }).expect(403);
    await ops.put(`/api/customers/${made.body.data.id}`).send({ city: 'X' }).expect(403);
  });

  it('needs a session', async () => {
    await request(app).get('/api/customers').expect(401);
    await request(app).post('/api/customers').send({}).expect(401);
  });
});
