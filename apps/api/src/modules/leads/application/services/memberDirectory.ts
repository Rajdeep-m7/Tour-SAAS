import type { IdentityPublicContract } from '@/modules/identity/identity.public';

export interface Member {
  userId: string;
  name: string;
  active: boolean;
}

/** Who is in the current agency, by user id. One lookup per request. */
export class MemberDirectory {
  constructor(private readonly identity: IdentityPublicContract) {}

  async byUserId(): Promise<Map<string, Member>> {
    const members = await this.identity.listMembers();
    return new Map(
      members.map((m) => [
        m.user_id,
        { userId: m.user_id, name: m.name ?? m.phone ?? 'Team member', active: m.status === 'active' },
      ]),
    );
  }
}
