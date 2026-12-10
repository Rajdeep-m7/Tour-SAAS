import { describe, expect, it } from 'vitest';
import { listAgenciesQuerySchema, platformLoginBodySchema, setPlanBodySchema, suspendBodySchema } from './platform';

describe('setPlanBodySchema', () => {
  it('lets Free have no end date', () => {
    expect(setPlanBodySchema.safeParse({ plan: 'free' }).success).toBe(true);
    expect(setPlanBodySchema.safeParse({ plan: 'free', ends_at: null }).success).toBe(true);
  });
  it('needs an end date for every paid plan', () => {
    for (const plan of ['individual', 'enterprise']) {
      expect(setPlanBodySchema.safeParse({ plan }).success, plan).toBe(false);
      expect(setPlanBodySchema.safeParse({ plan, ends_at: null }).success, plan).toBe(false);
      expect(setPlanBodySchema.safeParse({ plan, ends_at: '2027-03-31' }).success, plan).toBe(true);
    }
  });
  it('wants a plain date, a known plan and nothing extra', () => {
    expect(setPlanBodySchema.safeParse({ plan: 'individual', ends_at: '31-03-2027' }).success).toBe(false);
    expect(setPlanBodySchema.safeParse({ plan: 'gold', ends_at: '2027-03-31' }).success).toBe(false);
    expect(setPlanBodySchema.safeParse({ plan: 'free', extra: 1 }).success).toBe(false);
  });
});

describe('suspendBodySchema', () => {
  it('needs a real reason', () => {
    expect(suspendBodySchema.safeParse({}).success).toBe(false);
    expect(suspendBodySchema.safeParse({ reason: '  x ' }).success).toBe(false);
    expect(suspendBodySchema.safeParse({ reason: 'Payment bounced' }).success).toBe(true);
    expect(suspendBodySchema.safeParse({ reason: 'a'.repeat(301) }).success).toBe(false);
  });
});

describe('listAgenciesQuerySchema', () => {
  it('has paging defaults and caps the page size', () => {
    expect(listAgenciesQuerySchema.parse({})).toEqual({ page: 1, limit: 20, sort: 'newest' });
    expect(listAgenciesQuerySchema.safeParse({ sort: 'random' }).success).toBe(false);
    expect(listAgenciesQuerySchema.safeParse({ ending_in_days: '0' }).success).toBe(false);
    expect(listAgenciesQuerySchema.parse({ ending_in_days: '14' }).ending_in_days).toBe(14);
    expect(listAgenciesQuerySchema.safeParse({ limit: '101' }).success).toBe(false);
    expect(listAgenciesQuerySchema.safeParse({ page: '0' }).success).toBe(false);
  });
  it('knows only real statuses and plans', () => {
    expect(listAgenciesQuerySchema.safeParse({ status: 'suspended', plan: 'free' }).success).toBe(true);
    expect(listAgenciesQuerySchema.safeParse({ status: 'gone' }).success).toBe(false);
    expect(listAgenciesQuerySchema.safeParse({ plan: 'gold' }).success).toBe(false);
  });
});

describe('platformLoginBodySchema', () => {
  it('needs a number and a password', () => {
    expect(platformLoginBodySchema.safeParse({ phone: '9832349168', password: 'x' }).success).toBe(true);
    expect(platformLoginBodySchema.safeParse({ phone: '9832349168', password: '' }).success).toBe(false);
    expect(platformLoginBodySchema.safeParse({ phone: '9832349168' }).success).toBe(false);
    expect(platformLoginBodySchema.safeParse({ password: 'x' }).success).toBe(false);
  });
});
