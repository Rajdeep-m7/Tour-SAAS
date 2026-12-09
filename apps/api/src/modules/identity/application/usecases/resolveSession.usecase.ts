import { AppError } from '@/shared/errors/AppError';
import type { AuthContext } from '@/shared/http/authenticate.middleware';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import type { MembershipRepositoryPort } from '../../domain/membership.repository.port';
import type { TokenSignerPort } from '../../domain/tokenSigner.port';
import type { UserRepositoryPort } from '../../domain/user.repository.port';

/**
 * Turns a session token into who is calling. The person, the agency and the membership are
 * re-checked on every request, so removing someone or suspending an agency takes effect at
 * once instead of when their token expires.
 */
export class ResolveSessionUseCase {
  constructor(
    private readonly tokens: TokenSignerPort,
    private readonly users: UserRepositoryPort,
    private readonly orgs: OrganizationsPublicContract,
    private readonly memberships: MembershipRepositoryPort,
  ) {}

  async execute(token: string): Promise<AuthContext> {
    const { userId, orgId } = await this.tokens.verifySession(token);
    const [user, org] = await Promise.all([this.users.findById(userId), this.orgs.getById(orgId)]);
    if (!user || user.status !== 'active' || !org) throw AppError.unauthorized();
    if (org.status !== 'active') throw AppError.forbidden('This agency is suspended', 'ORG_SUSPENDED');

    const membership = await this.memberships.findActive(userId, orgId);
    if (!membership) throw AppError.unauthorized();
    return { userId, orgId, role: membership.role };
  }
}
