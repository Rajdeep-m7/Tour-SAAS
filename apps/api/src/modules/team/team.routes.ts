import { Router } from 'express';
import { asyncHandler } from '@/shared/errors';
import { authenticate, requirePermission } from '@/modules/auth/auth.middleware';
import { Membership } from '@/modules/memberships/membership.model';
import { User } from '@/modules/users/user.model';

export const teamRouter = Router();
teamRouter.use(authenticate);

/** People in this agency. Scoped by the tenant plugin; there is no org filter to forget here. */
teamRouter.get(
  '/members',
  requirePermission('team', 'read'),
  asyncHandler(async (_req, res) => {
    const memberships = await Membership.find().sort({ createdAt: 1 }).lean();
    const users = await User.find({ _id: { $in: memberships.map((m) => m.user_id) } }).lean();
    const byId = new Map(users.map((u) => [u._id.toString(), u]));
    res.json({
      success: true,
      data: memberships.map((m) => ({
        id: m._id.toString(),
        role: m.role_key,
        status: m.status,
        phone: byId.get(m.user_id.toString())?.phone_e164 ?? null,
        name: byId.get(m.user_id.toString())?.name ?? null,
      })),
    });
  }),
);
