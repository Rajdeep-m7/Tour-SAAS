import type { VerifyOtpResponse } from '@toursaas/contracts';
import { AppError } from '@/shared/errors/AppError';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import type { CodeHasherPort } from '../../domain/codeHasher.port';
import type { MembershipRepositoryPort } from '../../domain/membership.repository.port';
import type { OtpRepositoryPort } from '../../domain/otp.repository.port';
import type { TokenSignerPort } from '../../domain/tokenSigner.port';
import type { UserRepositoryPort } from '../../domain/user.repository.port';
import type { SessionStarter } from '../services/sessionStarter';

export const MAX_OTP_ATTEMPTS = 5;

export type LoginResult =
  | { body: Extract<VerifyOtpResponse, { status: 'signed_in' }>; sessionToken: string }
  | { body: Exclude<VerifyOtpResponse, { status: 'signed_in' }>; sessionToken?: undefined };

/**
 * Step 2 of login. A correct code leads to a session, to sign-up (no agency yet), or to a
 * choice of agency (several).
 */
export class CompleteLoginUseCase {
  constructor(
    private readonly otps: OtpRepositoryPort,
    private readonly hasher: CodeHasherPort,
    private readonly users: UserRepositoryPort,
    private readonly memberships: MembershipRepositoryPort,
    private readonly orgs: OrganizationsPublicContract,
    private readonly tokens: TokenSignerPort,
    private readonly sessions: SessionStarter,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async execute(phone: string, code: string): Promise<LoginResult> {
    if (!(await this.codeIsValid(phone, code))) {
      throw AppError.badRequest('That code is wrong or has expired', 'INVALID_CODE');
    }

    const user = await this.users.findByPhone(phone);
    if (user && user.status !== 'active') throw AppError.forbidden('This account is disabled', 'ACCOUNT_DISABLED');

    const memberships = user ? await this.memberships.findActiveAcrossAgencies(user.id) : [];
    const orgs = await this.orgs.findActiveByIds(memberships.map((m) => m.orgId));

    if (!user || orgs.length === 0) {
      return { body: { status: 'needs_signup', ticket: await this.tokens.signTicket('signup', { phone }) } };
    }
    if (orgs.length === 1) {
      return { body: { status: 'signed_in' }, sessionToken: await this.sessions.start(user.id, orgs[0]!.id) };
    }
    return {
      body: {
        status: 'choose_org',
        ticket: await this.tokens.signTicket('choose_org', { user: user.id }),
        orgs: orgs.map((o) => ({ id: o.id, name: o.name })),
      },
    };
  }

  /**
   * Each try is counted atomically before it is compared, so parallel guesses cannot beat the
   * attempt limit, and a correct code is consumed so it works only once.
   */
  private async codeIsValid(phone: string, code: string): Promise<boolean> {
    const record = await this.otps.registerAttempt(phone, this.now(), MAX_OTP_ATTEMPTS);
    if (!record) return false;
    if (!this.hasher.matches(phone, code, record.codeHash)) return false;
    return this.otps.consume(record.id, record.codeHash);
  }
}
