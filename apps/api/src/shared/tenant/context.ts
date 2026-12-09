import { AsyncLocalStorage } from 'node:async_hooks';
import { Types } from 'mongoose';

interface TenantStore {
  orgId: Types.ObjectId;
}

const storage = new AsyncLocalStorage<TenantStore>();

/**
 * Runs `fn` as one agency. Every tenant-scoped query inside it (and in anything it awaits) is
 * limited to that agency. The agency id comes from the signed session, never from the request.
 */
export const runWithTenant = <T>(orgId: string | Types.ObjectId, fn: () => T): T =>
  storage.run({ orgId: new Types.ObjectId(orgId) }, fn);

/**
 * Like runWithTenant, but for async work: the result is awaited inside the scope.
 * Mongoose queries are lazy, so `runWithTenant(id, () => Model.find())` would run the query
 * after leaving the scope and be refused. Use this whenever the callback returns a query.
 */
export const withTenant = <T>(orgId: string | Types.ObjectId, fn: () => PromiseLike<T>): Promise<T> =>
  storage.run({ orgId: new Types.ObjectId(orgId) }, async () => await fn());

export const currentOrgId =(): Types.ObjectId | undefined => storage.getStore()?.orgId;

/** Thrown when tenant data is touched with no agency set. Failing closed beats leaking. */
export class TenantContextError extends Error {
  constructor() {
    super(
      'No agency in context. Run inside runWithTenant(), or pass { skipTenant: true } for a deliberate cross-agency query.',
    );
    this.name = 'TenantContextError';
  }
}

export const requireOrgId = (): Types.ObjectId => {
  const id = currentOrgId();
  if (!id) throw new TenantContextError();
  return id;
};
