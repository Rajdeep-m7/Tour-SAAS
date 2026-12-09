import { randomBytes } from 'node:crypto';
import { Types } from 'mongoose';
import type { MeResponse, VerifyOtpResponse } from '@toursaas/contracts';
import { AppError, badRequest, forbidden, unauthorized } from '@/shared/errors';
import { withTenant } from '@/shared/tenant/context';
import type { WithOrg } from '@/shared/tenant/plugin';
import { Organization } from '@/modules/organizations/organization.model';
import { User } from '@/modules/users/user.model';
import { Membership } from '@/modules/memberships/membership.model';
import { verifyOtp } from './otp.service';
import { signSession, signTicket, verifyTicket } from './tokens';

export type SignedIn = { sessionToken: string };
export type VerifyResult =
  | { body: Extract<VerifyOtpResponse, { status: 'signed_in' }>; sessionToken: string }
  | { body: Exclude<VerifyOtpResponse, { status: 'signed_in' }>; sessionToken?: undefined };

const slugify = (name: string): string =>
  name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'agency';

const startSession = async (userId: Types.ObjectId, orgId: Types.ObjectId): Promise<string> => {
  await User.updateOne({ _id: userId }, { last_login_at: new Date() });
  return signSession({ userId: userId.toString(), orgId: orgId.toString() });
};

/** Step 2 of login: a correct code leads to a session, a signup, or a choice of agency. */
export const completeOtpLogin = async (phone: string, code: string): Promise<VerifyResult> => {
  if (!(await verifyOtp(phone, code))) {
    throw badRequest('That code is wrong or has expired', 'INVALID_CODE');
  }
  const user = await User.findOne({ phone_e164: phone });
  if (user && user.status !== 'active') throw forbidden('This account is disabled', 'ACCOUNT_DISABLED');

  // Deliberate cross-agency read: we do not know the agency yet.
  const memberships = user
    ? await Membership.find({ user_id: user._id, status: 'active' }).setOptions({ skipTenant: true }).lean<WithOrg[]>()
    : [];
  const orgs = memberships.length
    ? await Organization.find({ _id: { $in: memberships.map((m) => m.org_id) }, status: 'active' })
    : [];

  if (!user || orgs.length === 0) {
    return { body: { status: 'needs_signup', ticket: await signTicket('signup', { phone }) } };
  }
  if (orgs.length === 1) {
    const sessionToken = await startSession(user._id, orgs[0]!._id);
    return { body: { status: 'signed_in' }, sessionToken };
  }
  return {
    body: {
      status: 'choose_org',
      ticket: await signTicket('choose_org', { user: user._id.toString() }),
      orgs: orgs.map((o) => ({ id: o._id.toString(), name: o.name })),
    },
  };
};

/** New agency: creates the agency, the person, and makes them the owner. */
export const registerAgency = async (ticket: string, agencyName: string): Promise<SignedIn> => {
  const claims = await verifyTicket(ticket, 'signup');
  if (!claims.phone) throw unauthorized();

  // Slug is a readable id; a short random suffix keeps equal names apart. Names may repeat.
  const org = await Organization.create({
    name: agencyName,
    slug: `${slugify(agencyName)}-${randomBytes(3).toString('hex')}`,
  });
  try {
    const user = await User.findOneAndUpdate(
      { phone_e164: claims.phone },
      { $setOnInsert: { phone_e164: claims.phone } },
      { upsert: true, new: true },
    );
    if (user.status !== 'active') throw forbidden('This account is disabled', 'ACCOUNT_DISABLED');
    await withTenant(org._id, () => Membership.create({ user_id: user._id, role_key: 'owner' }));
    return { sessionToken: await startSession(user._id, org._id) };
  } catch (err) {
    // No transactions on a standalone database, so undo by hand: no half-made agency is left.
    await Membership.deleteMany({ org_id: org._id }).setOptions({ skipTenant: true });
    await Organization.deleteOne({ _id: org._id });
    throw err;
  }
};

export const chooseAgency = async (ticket: string, orgId: string): Promise<SignedIn> => {
  const claims = await verifyTicket(ticket, 'choose_org');
  if (!claims.user) throw unauthorized();
  const userId = new Types.ObjectId(claims.user);
  const membership = await Membership.findOne({ user_id: userId, org_id: orgId, status: 'active' }).setOptions({
    skipTenant: true,
  });
  const org = membership && (await Organization.findOne({ _id: orgId, status: 'active' }));
  if (!membership || !org) throw forbidden('You are not a member of that agency');
  return { sessionToken: await startSession(userId, org._id) };
};

export const getMe = async (userId: string, orgId: string, role: MeResponse['role']): Promise<MeResponse> => {
  const [user, org] = await Promise.all([User.findById(userId), Organization.findById(orgId)]);
  if (!user || !org) throw new AppError(401, 'UNAUTHORIZED', 'Please sign in');
  return {
    user: { id: user._id.toString(), phone: user.phone_e164, name: user.name ?? null },
    org: { id: org._id.toString(), name: org.name, plan: org.plan_key },
    role,
  };
};
