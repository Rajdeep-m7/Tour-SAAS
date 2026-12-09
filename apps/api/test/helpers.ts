import { env } from '@/config/env';
import { JoseTokenSigner } from '@/modules/identity/infrastructure/joseTokenSigner.adapter';

/** Signs tokens exactly as the running app does, so tests can forge or replay them. */
export const signer = new JoseTokenSigner(env.JWT_SECRET);
export const signSession = signer.signSession.bind(signer);
export const signTicket = signer.signTicket.bind(signer);
export const verifySession = signer.verifySession.bind(signer);
export const verifyTicket = signer.verifyTicket.bind(signer);
