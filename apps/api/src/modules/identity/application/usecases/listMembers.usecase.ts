import type { TeamMemberDto } from '@toursaas/contracts';
import type { MembershipRepositoryPort } from '../../domain/membership.repository.port';
import type { UserRepositoryPort } from '../../domain/user.repository.port';

/** The people in the agency of the current request. Scoping is done by the tenant plugin. */
export class ListMembersUseCase {
  constructor(
    private readonly memberships: MembershipRepositoryPort,
    private readonly users: UserRepositoryPort,
  ) {}

  async execute(): Promise<TeamMemberDto[]> {
    const members = await this.memberships.listInCurrentAgency();
    const users = await this.users.findByIds(members.map((m) => m.userId));
    const byId = new Map(users.map((u) => [u.id, u]));
    return members.map((m) => ({
      id: m.id,
      user_id: m.userId,
      role: m.role,
      status: m.status,
      phone: byId.get(m.userId)?.phone ?? null,
      name: byId.get(m.userId)?.name ?? null,
    }));
  }
}
