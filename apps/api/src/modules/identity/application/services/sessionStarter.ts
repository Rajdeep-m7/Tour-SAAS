import type { TokenSignerPort } from '../../domain/tokenSigner.port';
import type { UserRepositoryPort } from '../../domain/user.repository.port';

/** Records a sign-in and issues the session token. Shared by every way of getting in. */
export class SessionStarter {
  constructor(
    private readonly users: UserRepositoryPort,
    private readonly tokens: TokenSignerPort,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async start(userId: string, orgId: string): Promise<string> {
    await this.users.markLoggedIn(userId, this.now());
    return this.tokens.signSession({ userId, orgId });
  }
}
