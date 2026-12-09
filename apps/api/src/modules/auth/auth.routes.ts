import { Router, type Response } from 'express';
import { ipKeyGenerator, rateLimit } from 'express-rate-limit';
import {
  registerBodySchema,
  requestOtpBodySchema,
  selectOrgBodySchema,
  verifyOtpBodySchema,
} from '@toursaas/contracts';
import { env } from '@/config/env';
import { asyncHandler, parse } from '@/shared/errors';
import { authenticate, SESSION_COOKIE } from './auth.middleware';
import { chooseAgency, completeOtpLogin, getMe, registerAgency } from './auth.service';
import { normalizePhone } from './phone';
import { requestOtp } from './otp.service';
import { SESSION_TTL_SECONDS } from './tokens';

const setSession = (res: Response, token: string) =>
  res.cookie(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: env.NODE_ENV === 'production',
    maxAge: SESSION_TTL_SECONDS * 1000,
    path: '/',
  });

// Per-IP brake on top of the per-number limits in the database (cooldown, attempt cap).
// In-memory, so it is per process; move to a shared store before running several instances.
const limiter = (max: number) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: max,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test',
    keyGenerator: (req) => ipKeyGenerator(req.ip ?? ''),
    message: { success: false, error: { code: 'TOO_MANY_REQUESTS', message: 'Too many tries. Try again later.' } },
  });

export const authRouter = Router();

authRouter.post(
  '/otp/request',
  limiter(20),
  asyncHandler(async (req, res) => {
    const { phone } = parse(requestOtpBodySchema, req.body);
    await requestOtp(normalizePhone(phone));
    res.json({ success: true });
  }),
);

authRouter.post(
  '/otp/verify',
  limiter(30),
  asyncHandler(async (req, res) => {
    const { phone, code } = parse(verifyOtpBodySchema, req.body);
    const result = await completeOtpLogin(normalizePhone(phone), code);
    if (result.sessionToken) setSession(res, result.sessionToken);
    res.json({ success: true, data: result.body });
  }),
);

authRouter.post(
  '/register',
  limiter(10),
  asyncHandler(async (req, res) => {
    const { ticket, agency_name } = parse(registerBodySchema, req.body);
    const { sessionToken } = await registerAgency(ticket, agency_name);
    setSession(res, sessionToken);
    res.status(201).json({ success: true });
  }),
);

authRouter.post(
  '/select-org',
  limiter(30),
  asyncHandler(async (req, res) => {
    const { ticket, org_id } = parse(selectOrgBodySchema, req.body);
    const { sessionToken } = await chooseAgency(ticket, org_id);
    setSession(res, sessionToken);
    res.json({ success: true });
  }),
);

authRouter.post('/logout', (_req, res) => {
  res.clearCookie(SESSION_COOKIE, { path: '/' });
  res.json({ success: true });
});

authRouter.get(
  '/me',
  authenticate,
  asyncHandler(async (req, res) => {
    const { userId, orgId, role } = req.auth!;
    res.json({ success: true, data: await getMe(userId, orgId, role) });
  }),
);
