import { Types } from 'mongoose';
import { beforeEach, describe, expect, it } from 'vitest';
import { runWithTenant, TenantContextError } from '@/shared/tenant/context';
import type { WithOrg } from '@/shared/tenant/plugin';
import { Counter, nextCode } from '@/shared/tenant/sequence';

const A = new Types.ObjectId();
const B = new Types.ObjectId();
// Queries are lazy, so they must be awaited inside the scope, as request handlers do.
const asA = <T>(fn: () => PromiseLike<T>): Promise<T> => runWithTenant(A, async () => await fn());
const asB = <T>(fn: () => PromiseLike<T>): Promise<T> => runWithTenant(B, async () => await fn());

beforeEach(async () => {
  await Counter.deleteMany({}).setOptions({ skipTenant: true });
});

describe('tenant plugin: one agency can never reach another', () => {
  it('refuses to query with no agency in context (fails closed)', async () => {
    await expect(Counter.find()).rejects.toThrow(TenantContextError);
    await expect(Counter.findOne({ key: 'x' })).rejects.toThrow(TenantContextError);
    await expect(Counter.countDocuments()).rejects.toThrow(TenantContextError);
    await expect(Counter.deleteMany({})).rejects.toThrow(TenantContextError);
  });

  it('reads only the current agency, even if the filter names another agency', async () => {
    await asA(() => Counter.create({ key: 'secret', seq: 7 }));
    expect(await asA(() => Counter.findOne({ key: 'secret' }))).not.toBeNull();
    expect(await asB(() => Counter.findOne({ key: 'secret' }))).toBeNull();
    // Passing the other agency's id explicitly is overridden, not obeyed.
    expect(await asB(() => Counter.findOne({ key: 'secret', org_id: A }))).toBeNull();
    expect(await asB(() => Counter.find({ org_id: A }))).toHaveLength(0);
  });

  it('cannot update or delete another agency data', async () => {
    await asA(() => Counter.create({ key: 'k', seq: 1 }));
    await asB(() => Counter.updateMany({}, { seq: 999 }));
    await asB(() => Counter.updateOne({ key: 'k' }, { seq: 999 }));
    await asB(() => Counter.deleteMany({}));
    await asB(() => Counter.findOneAndDelete({ key: 'k' }));
    const row = await asA(() => Counter.findOne({ key: 'k' }));
    expect(row?.seq).toBe(1);
  });

  it('scopes aggregations', async () => {
    await asA(() => Counter.create({ key: 'k', seq: 1 }));
    const inB = await asB(() => Counter.aggregate([{ $count: 'n' }]));
    expect(inB).toEqual([]);
    const inA = await asA(() => Counter.aggregate([{ $count: 'n' }]));
    expect(inA[0]?.n).toBe(1);
  });

  it('stamps new records with the current agency and refuses another one', async () => {
    const doc = await asA(() => Counter.create({ key: 'k' }));
    expect(String((doc as unknown as WithOrg).org_id)).toBe(String(A));
    await expect(asA(() => Counter.create({ key: 'k2', org_id: B }))).rejects.toThrow(/different agency/);
    await expect(asA(() => Counter.insertMany([{ key: 'k3', org_id: B }]))).rejects.toThrow(/different agency/);
    await expect(Counter.create({ key: 'k4' })).rejects.toThrow();
  });

  it('cannot move a record to another agency by updating org_id', async () => {
    await asA(() => Counter.create({ key: 'k' }));
    await asA(() => Counter.updateOne({ key: 'k' }, { org_id: B }));
    expect(await asB(() => Counter.findOne({ key: 'k' }))).toBeNull();
    expect(await asA(() => Counter.findOne({ key: 'k' }))).not.toBeNull();
  });

  it('allows a deliberate cross-agency read only with skipTenant', async () => {
    await asA(() => Counter.create({ key: 'k' }));
    await asB(() => Counter.create({ key: 'k' }));
    const all = await Counter.find().setOptions({ skipTenant: true });
    expect(all).toHaveLength(2);
  });
});

describe('nextCode: numbering per agency', () => {
  it('counts up per agency, independently', async () => {
    expect(await asA(() => nextCode('itinerary', 'IT'))).toBe('IT-00001');
    expect(await asA(() => nextCode('itinerary', 'IT'))).toBe('IT-00002');
    expect(await asB(() => nextCode('itinerary', 'IT'))).toBe('IT-00001');
    expect(await asA(() => nextCode('booking', 'BK'))).toBe('BK-00001');
  });

  it('never repeats a number when many are created at once', async () => {
    const codes = await Promise.all(Array.from({ length: 25 }, () => asA(() => nextCode('itinerary', 'IT'))));
    expect(new Set(codes).size).toBe(25);
  });
});
