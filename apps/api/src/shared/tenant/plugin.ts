import { Schema, type MongooseQueryMiddleware, type Query, type Types } from 'mongoose';
import { currentOrgId, requireOrgId } from './context';

/** The field the plugin adds. Mongoose cannot infer it, so documents are typed with this. */
export type WithOrg = { org_id: Types.ObjectId };

/**
 * Per-query opt-out for the few deliberate cross-agency reads (login looks up a person's
 * memberships before any agency is chosen). Use: `Model.find(...).setOptions({ skipTenant: true })`.
 */
declare module 'mongoose' {
  interface QueryOptions {
    skipTenant?: boolean;
  }
  interface AggregateOptions {
    skipTenant?: boolean;
  }
}

const QUERY_OPS: MongooseQueryMiddleware[] = [
  'find',
  'findOne',
  'findOneAndUpdate',
  'findOneAndDelete',
  'findOneAndReplace',
  'updateOne',
  'updateMany',
  'replaceOne',
  'deleteOne',
  'deleteMany',
  'countDocuments',
  'distinct',
];

/**
 * Makes a model belong to one agency.
 *
 * - Adds a required, immutable `org_id`.
 * - Every query is forced to `org_id = <agency in context>`, overriding any `org_id` the caller
 *   put in the filter. With no agency in context the query throws instead of running.
 * - New documents take `org_id` from the context; a different explicit value is refused.
 *
 * Not covered by hooks, so do not use them on tenant models: `estimatedDocumentCount`,
 * `bulkWrite`, `$lookup` into another tenant model, `collection.*`. Use the guarded methods.
 */
export function tenantPlugin(schema: Schema): void {
  schema.add({
    org_id: { type: Schema.Types.ObjectId, ref: 'Organization', required: true, immutable: true, index: true },
  });

  schema.pre(QUERY_OPS, function (this: Query<unknown, unknown>) {
    if (this.getOptions().skipTenant) return;
    this.setQuery({ ...this.getFilter(), org_id: requireOrgId() });
  });

  // 'validate', not 'save': Mongoose checks "required" before save hooks run.
  schema.pre('validate', function () {
    if (!this.isNew) return;
    const doc = this as unknown as { org_id?: Types.ObjectId };
    const ctx = currentOrgId();
    if (!doc.org_id) {
      if (!ctx) throw new Error('Cannot create a tenant record with no agency in context');
      doc.org_id = ctx;
    } else if (ctx && !doc.org_id.equals(ctx)) {
      throw new Error('Cannot create a record for a different agency');
    }
  });

  schema.pre('insertMany', function (next, docs: Array<{ org_id?: unknown }> | { org_id?: unknown }) {
    const ctx = requireOrgId();
    for (const doc of Array.isArray(docs) ? docs : [docs]) {
      if (doc.org_id && String(doc.org_id) !== ctx.toString()) {
        return next(new Error('Cannot create a record for a different agency'));
      }
      doc.org_id = ctx;
    }
    next();
  });

  schema.pre('aggregate', function () {
    if (this.options.skipTenant) return;
    // $geoNear must stay first; none of our tenant models use it.
    this.pipeline().unshift({ $match: { org_id: requireOrgId() } });
  });
}
