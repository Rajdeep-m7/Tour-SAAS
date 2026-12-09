import { AppError } from '@/shared/errors/AppError';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import type { MembershipRepositoryPort } from '../../domain/membership.repository.port';
import type { TokenSignerPort } from '../../domain/tokenSigner.port';
import type { SessionStarter } from '../services/sessionStarter';

/** For someone in several agencies: picks one. Only an agency they belong to, and only if active. */
export class ChooseAgencyUseCase {
  constructor(
    private readonly tokens: TokenSignerPort,
    private readonly memberships: MembershipRepositoryPort,
    private readonly orgs: OrganizationsPublicContract,
    private readonly sessions: SessionStarter,
  ) {}

  async execute(ticket: string, orgId: string): Promise<{ sessionToken: string }> {
    const claims = await this.tokens.verifyTicket(ticket, 'choose_org');
    if (!claims.user) throw AppError.unauthorized();

    const membership = await this.memberships.findActive(claims.user, orgId);
    const org = membership ? await this.orgs.getById(orgId) : null;
    if (!membership || !org || org.status !== 'active') {
      throw AppError.forbidden('You are not a member of that agency');
    }
    return { sessionToken: await this.sessions.start(claims.user, org.id) };
  }
}
