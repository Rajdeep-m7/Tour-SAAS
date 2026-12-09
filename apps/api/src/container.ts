import { env } from '@/config/env';
import { buildHealthContainer } from '@/modules/health/health.container';
import type { OtpSenderPort } from '@/modules/identity/domain/otpSender.port';
import { buildIdentityContainer } from '@/modules/identity/identity.container';
import { createOtpSender } from '@/modules/identity/infrastructure/otpSenders.adapter';
import { buildOrganizationsContainer } from '@/modules/organizations/organizations.container';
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
  return { health, organizations, identity, team };
}
