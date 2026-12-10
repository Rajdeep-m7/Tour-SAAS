import request from 'supertest';
import type { Express } from 'express';
import type { PlanKey, RoleKey } from '@toursaas/contracts';
import {
  ActivityModel,
  DestinationModel,
  HotelModel,
  RouteModel,
  VehicleModel,
} from '@/modules/catalogue/infrastructure/catalogue.schemas';
import { AuditLogModel } from '@/modules/platform/infrastructure/auditLog.schema';
import { PaymentModel } from '@/modules/platform/infrastructure/payment.schema';
import { OtpModel } from '@/modules/identity/infrastructure/otp.schema';
import { NotificationReadModel } from '@/modules/notifications/infrastructure/notificationRead.schema';
import { BookingModel } from '@/modules/bookings/infrastructure/booking.schema';
import { ItineraryModel } from '@/modules/itineraries/infrastructure/itinerary.schema';
import { CustomerModel } from '@/modules/customers/infrastructure/customer.schema';
import { LeadModel } from '@/modules/leads/infrastructure/lead.schema';
import { Counter } from '@/shared/tenant/sequence';
import { MembershipModel } from '@/modules/identity/infrastructure/membership.schema';
import { UserModel } from '@/modules/identity/infrastructure/user.schema';
import { makeCodePrefix } from '@/modules/organizations/application/services/codePrefix';
import { OrganizationModel } from '@/modules/organizations/infrastructure/organization.schema';
import { withTenant } from '@/shared/tenant/context';
import { signSession } from './helpers';

let counter = 0;

export async function makeAgency(name: string, opts: { plan?: PlanKey; planEndsAt?: Date | null } = {}) {
  counter += 1;
  return OrganizationModel.create({
    name,
    slug: `${name.toLowerCase().replace(/\W+/g, '-')}-${counter}`,
    // Real sign-up stores the number prefix when the agency is made, so a later rename does not change it.
    code_prefix: makeCodePrefix(name),
    plan_key: opts.plan ?? 'free',
    plan_ends_at: opts.planEndsAt ?? null,
  });
}

/** A person with a role in an agency, plus a supertest agent already carrying their session cookie. */
export async function personIn(app: Express, orgId: string, role: RoleKey, phoneTail: number) {
  const user = await UserModel.create({ phone_e164: `+9190000${String(phoneTail).padStart(5, '0')}`, name: `${role}-${phoneTail}` });
  await withTenant(orgId, () => MembershipModel.create({ user_id: user._id, role_key: role }));
  const token = await signSession({ userId: user.id as string, orgId });
  const agent = request.agent(app);
  agent.set('Cookie', `session=${token}`);
  return { agent, userId: user.id as string };
}

export async function signedInAs(app: Express, orgId: string, role: RoleKey, phoneTail: number) {
  return (await personIn(app, orgId, role, phoneTail)).agent;
}

/** Empties every collection the tests touch. Tenant models need the opt-out to see all agencies. */
export async function wipeAll() {
  const all = { skipTenant: true };
  await Promise.all([
    OrganizationModel.deleteMany({}),
    UserModel.deleteMany({}),
    MembershipModel.deleteMany({}).setOptions(all),
    CustomerModel.deleteMany({}).setOptions(all),
    LeadModel.deleteMany({}).setOptions(all),
    Counter.deleteMany({}).setOptions(all),
    ItineraryModel.deleteMany({}).setOptions(all),
    BookingModel.deleteMany({}).setOptions(all),
    NotificationReadModel.deleteMany({}).setOptions(all),
    AuditLogModel.deleteMany({}),
    PaymentModel.deleteMany({}),
    OtpModel.deleteMany({}),
    DestinationModel.deleteMany({}).setOptions(all),
    HotelModel.deleteMany({}).setOptions(all),
    VehicleModel.deleteMany({}).setOptions(all),
    RouteModel.deleteMany({}).setOptions(all),
    ActivityModel.deleteMany({}).setOptions(all),
  ]);
}
