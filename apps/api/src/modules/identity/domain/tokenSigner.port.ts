export interface SessionClaims {
  userId: string;
  orgId: string;
}

export type TicketPurpose = 'signup' | 'choose_org';

/**
 * Signs and checks tokens. Every verify throws AppError.unauthorized on any problem
 * (tampered, expired, wrong issuer, wrong purpose), so callers never see why.
 */
export interface TokenSignerPort {
  signSession(claims: SessionClaims): Promise<string>;
  verifySession(token: string): Promise<SessionClaims>;
  /** Short-lived proof that a code was verified, for the next step (sign-up or choosing). */
  signTicket(purpose: TicketPurpose, claims: Record<string, string>): Promise<string>;
  verifyTicket(token: string, purpose: TicketPurpose): Promise<Record<string, string>>;
  readonly sessionTtlSeconds: number;
}
