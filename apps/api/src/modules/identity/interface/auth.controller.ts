import type { Response } from 'express';
import {
  registerBodySchema,
  requestOtpBodySchema,
  selectOrgBodySchema,
  verifyOtpBodySchema,
} from '@toursaas/contracts';
import { env } from '@/config/env';
import { asyncHandler } from '@/shared/http/asyncHandler';
import { SESSION_COOKIE } from '@/shared/http/authenticate.middleware';
import { parse } from '@/shared/http/validate';
import { normalizePhone } from '../domain/phone.rules';
import type { ChooseAgencyUseCase } from '../application/usecases/chooseAgency.usecase';
import type { CompleteLoginUseCase } from '../application/usecases/completeLogin.usecase';
import type { GetMeUseCase } from '../application/usecases/getMe.usecase';
import type { RegisterAgencyUseCase } from '../application/usecases/registerAgency.usecase';
import type { RequestOtpUseCase } from '../application/usecases/requestOtp.usecase';

export interface AuthControllerDeps {
  requestOtp: RequestOtpUseCase;
  completeLogin: CompleteLoginUseCase;
  registerAgency: RegisterAgencyUseCase;
  chooseAgency: ChooseAgencyUseCase;
  getMe: GetMeUseCase;
  sessionTtlSeconds: number;
}

export function buildAuthController(d: AuthControllerDeps) {
  const setSession = (res: Response, token: string) =>
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: d.sessionTtlSeconds * 1000,
      path: '/',
    });

  return {
    requestOtp: asyncHandler(async (req, res) => {
      const { phone } = parse(requestOtpBodySchema, req.body);
      await d.requestOtp.execute(normalizePhone(phone));
      res.json({ success: true });
    }),

    verifyOtp: asyncHandler(async (req, res) => {
      const { phone, code } = parse(verifyOtpBodySchema, req.body);
      const result = await d.completeLogin.execute(normalizePhone(phone), code);
      if (result.sessionToken) setSession(res, result.sessionToken);
      res.json({ success: true, data: result.body });
    }),

    register: asyncHandler(async (req, res) => {
      const { ticket, agency_name } = parse(registerBodySchema, req.body);
      const { sessionToken } = await d.registerAgency.execute(ticket, agency_name);
      setSession(res, sessionToken);
      res.status(201).json({ success: true });
    }),

    selectOrg: asyncHandler(async (req, res) => {
      const { ticket, org_id } = parse(selectOrgBodySchema, req.body);
      const { sessionToken } = await d.chooseAgency.execute(ticket, org_id);
      setSession(res, sessionToken);
      res.json({ success: true });
    }),

    logout: asyncHandler(async (_req, res) => {
      res.clearCookie(SESSION_COOKIE, { path: '/' });
      res.json({ success: true });
    }),

    me: asyncHandler(async (req, res) => {
      res.json({ success: true, data: await d.getMe.execute(req.auth!) });
    }),
  };
}
