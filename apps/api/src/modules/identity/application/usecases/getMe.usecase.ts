import type { MeResponse } from '@toursaas/contracts';
import { AppError } from '@/shared/errors/AppError';
import type { AuthContext } from '@/shared/http/authenticate.middleware';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import type { UserRepositoryPort } from '../../domain/user.repository.port';

export class GetMeUseCase {
  constructor(
    private readonly users: UserRepositoryPort,
    private readonly orgs: OrganizationsPublicContract,
  ) {}

  async execute(auth: AuthContext): Promise<MeResponse> {
    const [user, org] = await Promise.all([this.users.findById(auth.userId), this.orgs.getById(auth.orgId)]);
    if (!user || !org) throw AppError.unauthorized();
    return {
      user: { id: user.id, phone: user.phone, name: user.name },
      org: { id: org.id, name: org.name, plan: org.plan },
      role: auth.role,
    };
  }
}
