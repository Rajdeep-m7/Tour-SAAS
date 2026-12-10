import { AppError } from '@/shared/errors/AppError';
import type { MembershipRepositoryPort } from '../../domain/membership.repository.port';
import type { User } from '../../domain/user.entity';
import type { UserRepositoryPort } from '../../domain/user.repository.port';

export interface PersonRef {
  userId: string;
  name: string | null;
  phone: string;
}

export interface OwnerChange {
  newOwner: PersonRef;
  /** Owners who are now admins. */
  demoted: PersonRef[];
}

const ref = (u: User): PersonRef => ({ userId: u.id, name: u.name, phone: u.phone });

/**
 * Hands an agency to someone else, for when the owner has lost their phone or left. The new owner
 * is a person already in the agency, or a mobile number (who joins as owner). Everyone who was
 * owner becomes an admin, so the agency always has exactly one owner and nobody loses their login.
 */
export class ChangeOwnerUseCase {
  constructor(
    private readonly memberships: MembershipRepositoryPort,
    private readonly users: UserRepositoryPort,
  ) {}

  async execute(orgId: string, target: { userId: string } | { phone: string }): Promise<OwnerChange> {
    const people = await this.memberships.listInAgency(orgId);

    let user: User;
    if ('userId' in target) {
      const found = await this.users.findById(target.userId);
      if (!found || !people.some((m) => m.userId === found.id)) throw AppError.notFound('That person is not in this agency');
      user = found;
    } else {
      user = await this.users.upsertByPhone(target.phone);
    }
    if (user.status === 'disabled') throw AppError.conflict('That person’s account is switched off', 'MEMBER_NOT_ACTIVE');

    const existing = people.find((m) => m.userId === user.id);
    if (existing && existing.status !== 'active') {
      throw AppError.conflict('Switch that person on first, then make them the owner', 'MEMBER_NOT_ACTIVE');
    }
    const owners = people.filter((m) => m.role === 'owner' && m.status === 'active' && m.userId !== user.id);
    if (existing?.role === 'owner' && owners.length === 0) throw AppError.conflict('That person is already the owner', 'ALREADY_OWNER');

    // Promote first, so a failure midway leaves the agency with an owner rather than none.
    if (existing) await this.memberships.setRoleInAgency(orgId, user.id, 'owner');
    else await this.memberships.create({ orgId, userId: user.id, role: 'owner' });

    const demoted: PersonRef[] = [];
    for (const o of owners) {
      await this.memberships.setRoleInAgency(orgId, o.userId, 'admin');
      const u = await this.users.findById(o.userId);
      if (u) demoted.push(ref(u));
    }
    return { newOwner: ref(user), demoted };
  }
}
