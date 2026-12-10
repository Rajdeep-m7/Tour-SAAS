import type { AuthContext } from './authenticate.middleware';

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
      /** Set by the platform admin sign-in check. Never present on agency routes. */
      platformAdmin?: { phone: string };
    }
  }
}

export {};
