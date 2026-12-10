import type { Router } from 'express';
import { env } from '@/config/env';
import type { BookingsPublicContract } from '@/modules/bookings/bookings.public';
import type { IdentityPublicContract } from '@/modules/identity/identity.public';
import type { ItinerariesPublicContract } from '@/modules/itineraries/itineraries.public';
import type { LeadsPublicContract } from '@/modules/leads/leads.public';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import { AgencyUsageReader } from './application/services/usageReader';
import {
  ChangeOwnerUseCase,
  GetAgencyUseCase,
  GetOverviewUseCase,
  GetRevenueUseCase,
  ListAgenciesUseCase,
  ListAuditUseCase,
  ListPaymentsUseCase,
  PlatformLoginUseCases,
  ReactivateAgencyUseCase,
  RecordPaymentUseCase,
  RenameAgencyUseCase,
  SetAdminNoteUseCase,
  SetLimitsUseCase,
  SetMemberStatusUseCase,
  SetPlanUseCase,
  SuspendAgencyUseCase,
} from './application/usecases/platform.usecases';
import { MongoAuditLog } from './infrastructure/mongoAuditLog.adapter';
import { MongoPaymentLog } from './infrastructure/mongoPaymentLog.adapter';
import { JosePlatformToken } from './infrastructure/platformToken.adapter';
import { buildPlatformRouter } from './interface/platform.route';

export interface PlatformDeps {
  organizations: OrganizationsPublicContract;
  identity: IdentityPublicContract;
  leads: LeadsPublicContract;
  itineraries: ItinerariesPublicContract;
  bookings: BookingsPublicContract;
  /** Normalised mobile numbers of the platform admins. Empty means nobody can sign in. */
  adminPhones: string[];
  /** The one password for those numbers. Empty means nobody can sign in. */
  adminPassword: string;
}

export function buildPlatformContainer(deps: PlatformDeps): { buildRouter: () => Router } {
  const { organizations, identity, adminPhones, adminPassword } = deps;
  const admins: ReadonlySet<string> = new Set(adminPhones);
  const audit = new MongoAuditLog();
  const payments = new MongoPaymentLog();
  const tokens = new JosePlatformToken(env.JWT_SECRET);
  const usage = new AgencyUsageReader(deps.leads, deps.itineraries, deps.bookings);
  return {
    buildRouter: () =>
      buildPlatformRouter({
        login: new PlatformLoginUseCases(admins, adminPassword, tokens),
        list: new ListAgenciesUseCase(organizations, identity),
        get: new GetAgencyUseCase(organizations, identity, audit, usage, payments),
        revenue: new GetRevenueUseCase(organizations, identity, payments),
        payments: new ListPaymentsUseCase(payments),
        recordPayment: new RecordPaymentUseCase(organizations, payments, audit),
        limits: new SetLimitsUseCase(organizations, audit),
        owner: new ChangeOwnerUseCase(organizations, identity, audit),
        setPlan: new SetPlanUseCase(organizations, audit),
        suspend: new SuspendAgencyUseCase(organizations, audit),
        reactivate: new ReactivateAgencyUseCase(organizations, audit),
        overview: new GetOverviewUseCase(organizations, identity, audit),
        rename: new RenameAgencyUseCase(organizations, audit),
        note: new SetAdminNoteUseCase(organizations, audit),
        memberStatus: new SetMemberStatusUseCase(organizations, identity, audit),
        audit: new ListAuditUseCase(audit),
        tokens,
        admins,
      }),
  };
}
