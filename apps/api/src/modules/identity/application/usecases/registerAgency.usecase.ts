import { AppError } from '@/shared/errors/AppError';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import type { MembershipRepositoryPort } from '../../domain/membership.repository.port';
import type { TokenSignerPort } from '../../domain/tokenSigner.port';
import type { UserRepositoryPort } from '../../domain/user.repository.port';
import type { SessionStarter } from '../services/sessionStarter';

/** A new agency: creates the agency and the person, and makes them the owner. */
export class RegisterAgencyUseCase {
  constructor(
    private readonly tokens: TokenSignerPort,
    private readonly orgs: OrganizationsPublicContract,
    private readonly users: UserRepositoryPort,
    private readonly memberships: MembershipRepositoryPort,
    private readonly sessions: SessionStarter,
  ) {}

  async execute(ticket: string, agencyName: string): Promise<{ sessionToken: string }> {
    const claims = await this.tokens.verifyTicket(ticket, 'signup');
    if (!claims.phone) throw AppError.unauthorized();

    const org = await this.orgs.create(agencyName);
    try {
      const user = await this.users.upsertByPhone(claims.phone);
      if (user.status !== 'active') throw AppError.forbidden('This account is disabled', 'ACCOUNT_DISABLED');
      await this.memberships.create({ orgId: org.id, userId: user.id, role: 'owner' });
      return { sessionToken: await this.sessions.start(user.id, org.id) };
    } catch (err) {
      // No transactions on a standalone database, so undo by hand: no half-made agency is left.
      await this.memberships.deleteAllInAgency(org.id);
      await this.orgs.remove(org.id);
      throw err;
    }
  }
}
