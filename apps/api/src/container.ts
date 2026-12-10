import { env } from '@/config/env';
import { buildDashboardContainer } from '@/modules/dashboard/dashboard.container';
import { buildHealthContainer } from '@/modules/health/health.container';
import type { OtpSenderPort } from '@/modules/identity/domain/otpSender.port';
import { buildIdentityContainer } from '@/modules/identity/identity.container';
import { createOtpSender } from '@/modules/identity/infrastructure/otpSenders.adapter';
import { buildNotificationsContainer } from '@/modules/notifications/notifications.container';
import { buildOrganizationsContainer } from '@/modules/organizations/organizations.container';
import { buildBookingsContainer } from '@/modules/bookings/bookings.container';
import { buildCatalogueContainer } from '@/modules/catalogue/catalogue.container';
import { buildCustomersContainer } from '@/modules/customers/customers.container';
import { buildItinerariesContainer } from '@/modules/itineraries/itineraries.container';
import { buildLeadsContainer } from '@/modules/leads/leads.container';
import { buildSettingsContainer } from '@/modules/settings/settings.container';
import { buildTeamContainer } from '@/modules/team/team.container';

export interface ContainerOptions {
  /** The real login-code sender. Tests pass a fake; production passes the WhatsApp sender. */
  otpSender?: OtpSenderPort;
}

/** Top-level composition root. Add each new module's container here and in `AppContainers`. */
export interface AppContainers {
  health: ReturnType<typeof buildHealthContainer>;
  organizations: ReturnType<typeof buildOrganizationsContainer>;
  identity: ReturnType<typeof buildIdentityContainer>;
  team: ReturnType<typeof buildTeamContainer>;
  settings: ReturnType<typeof buildSettingsContainer>;
  customers: ReturnType<typeof buildCustomersContainer>;
  leads: ReturnType<typeof buildLeadsContainer>;
  catalogue: ReturnType<typeof buildCatalogueContainer>;
  itineraries: ReturnType<typeof buildItinerariesContainer>;
  bookings: ReturnType<typeof buildBookingsContainer>;
  notifications: ReturnType<typeof buildNotificationsContainer>;
  dashboard: ReturnType<typeof buildDashboardContainer>;
}

/**
 * Built bottom-up, by tier: a module is only handed the public contracts of modules below it.
 * The tiers are listed in `.dependency-cruiser.cjs` and checked by `pnpm lint`.
 */
export function buildContainers(options: ContainerOptions = {}): AppContainers {
  const health = buildHealthContainer();
  const organizations = buildOrganizationsContainer();
  const otpSender = options.otpSender ?? createOtpSender(env.NODE_ENV);
  const identity = buildIdentityContainer({ organizations: organizations.contract, otpSender });
  const team = buildTeamContainer({ identity: identity.contract, authenticate: identity.authenticate });
  const settings = buildSettingsContainer({
    organizations: organizations.contract,
    identity: identity.contract,
    authenticate: identity.authenticate,
  });
  const customers = buildCustomersContainer({ authenticate: identity.authenticate });
  const leads = buildLeadsContainer({
    customers: customers.contract,
    identity: identity.contract,
    organizations: organizations.contract,
    authenticate: identity.authenticate,
  });
  const catalogue = buildCatalogueContainer({ authenticate: identity.authenticate });
  const itineraries = buildItinerariesContainer({
    catalogue: catalogue.contract,
    leads: leads.contract,
    organizations: organizations.contract,
    settings: settings.contract,
    authenticate: identity.authenticate,
  });
  const bookings = buildBookingsContainer({ itineraries: itineraries.contract, identity: identity.contract, organizations: organizations.contract, authenticate: identity.authenticate });
  const notifications = buildNotificationsContainer({
    itineraries: itineraries.contract, bookings: bookings.contract, leads: leads.contract, authenticate: identity.authenticate,
  });
  const dashboard = buildDashboardContainer({
    leads: leads.contract, itineraries: itineraries.contract, bookings: bookings.contract, authenticate: identity.authenticate,
  });
  return { health, organizations, identity, team, settings, customers, leads, catalogue, itineraries, bookings, notifications, dashboard };
}
