import { Router, type RequestHandler, type Response } from 'express';
import {
  PLANS,
  adminNoteBodySchema,
  changeOwnerBodySchema,
  renameAgencyBodySchema,
  listAgenciesQuerySchema,
  listAuditQuerySchema,
  listPaymentsQuerySchema,
  platformLoginBodySchema,
  reactivateBodySchema,
  recordPaymentBodySchema,
  setLimitsBodySchema,
  setPlanBodySchema,
  suspendBodySchema,
  type PlanKey,
} from '@toursaas/contracts';
import { env } from '@/config/env';
import { asyncHandler } from '@/shared/http/asyncHandler';
import { ipRateLimit } from '@/shared/http/rateLimit';
import { parse } from '@/shared/http/validate';
import { AppError } from '@/shared/errors/AppError';
import { normalizePhone } from '@/shared/phone';
import type { PlatformTokenPort } from '../domain/audit';
import type {
  ChangeOwnerUseCase,
  GetAgencyUseCase,
  GetOverviewUseCase,
  GetRevenueUseCase,
  ListAgenciesUseCase,
  ListAuditUseCase,
  ListPaymentsUseCase,
  PlatformLoginUseCases,
  ReactivateAgencyUseCase,
  RecordPaymentUseCase,
  RenameAgencyUseCase,
  SetAdminNoteUseCase,
  SetLimitsUseCase,
  SetMemberStatusUseCase,
  SetPlanUseCase,
  SuspendAgencyUseCase,
} from '../application/usecases/platform.usecases';
import { csvFile } from '../application/services/csv';
import { istDay } from '../application/services/wording';

const planLabel = (p: string) => PLANS[p as PlanKey]?.name ?? p;

export const PLATFORM_COOKIE = 'platform_session';

export interface PlatformRouteDeps {
  login: PlatformLoginUseCases;
  list: ListAgenciesUseCase;
  get: GetAgencyUseCase;
  setPlan: SetPlanUseCase;
  suspend: SuspendAgencyUseCase;
  reactivate: ReactivateAgencyUseCase;
  overview: GetOverviewUseCase;
  rename: RenameAgencyUseCase;
  note: SetAdminNoteUseCase;
  memberStatus: SetMemberStatusUseCase;
  revenue: GetRevenueUseCase;
  payments: ListPaymentsUseCase;
  recordPayment: RecordPaymentUseCase;
  limits: SetLimitsUseCase;
  owner: ChangeOwnerUseCase;
  audit: ListAuditUseCase;
  tokens: PlatformTokenPort;
  /** Normalised numbers allowed in. Checked on every request, so removing one locks that person out at once. */
  admins: ReadonlySet<string>;
}

/**
 * /api/platform: the people who run the product. Nothing here accepts an agency session, and an
 * agency never sees these routes.
 */
export function buildPlatformRouter(d: PlatformRouteDeps): Router {
  const router = Router();
  router.use((_req, res, next) => {
    res.set('Cache-Control', 'no-store');
    next();
  });

  const setCookie = (res: Response, token: string) =>
    res.cookie(PLATFORM_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: env.NODE_ENV === 'production',
      maxAge: d.tokens.ttlSeconds * 1000,
      path: '/',
    });

  // --- sign in (no session needed) ---
  router.post('/auth/login', ipRateLimit(20), asyncHandler(async (req, res) => {
    const { phone, password } = parse(platformLoginBodySchema, req.body);
    // A number that cannot be a number is refused like a wrong password, not with a hint.
    let normalised = '';
    try {
      normalised = normalizePhone(phone);
    } catch {
      throw AppError.unauthorized('That number or password is not right', 'INVALID_CREDENTIALS');
    }
    setCookie(res, await d.login.login(normalised, password));
    res.json({ success: true });
  }));

  router.post('/auth/logout', (_req, res) => {
    res.clearCookie(PLATFORM_COOKIE, { path: '/' });
    res.json({ success: true });
  });

  // --- everything below needs a platform session ---
  const authenticate: RequestHandler = asyncHandler(async (req, _res, next) => {
    const token: unknown = req.cookies?.[PLATFORM_COOKIE];
    if (typeof token !== 'string' || !token) throw AppError.unauthorized();
    const phone = await d.tokens.verify(token);
    if (!d.admins.has(phone)) throw AppError.unauthorized();
    req.platformAdmin = { phone };
    next();
  });
  router.use(authenticate);

  router.get('/me', (req, res) => {
    res.json({ success: true, data: { phone: req.platformAdmin!.phone } });
  });

  router.get('/overview', asyncHandler(async (_req, res) => {
    res.json({ success: true, data: await d.overview.execute() });
  }));

  router.get('/agencies', asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.list.execute(parse(listAgenciesQuerySchema, req.query)) });
  }));

  const sendCsv = (res: Response, name: string, body: string) => {
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}-${istDay(new Date())}.csv"` });
    res.send(body);
  };

  // Before /agencies/:id, or "export" would be read as an agency id.
  router.get('/agencies-export', asyncHandler(async (req, res) => {
    const rows = await d.list.all(parse(listAgenciesQuerySchema, req.query));
    sendCsv(res, 'agencies', csvFile(
      ['Agency', 'Number prefix', 'Plan', 'Paid days end', 'Days ran out', 'Status', 'People', 'Last sign-in', 'Joined'],
      rows.map((a) => [a.name, a.code_prefix, planLabel(a.plan), a.plan_ends_at ? istDay(new Date(a.plan_ends_at)) : '', a.plan_expired ? 'Yes' : 'No', a.status, a.members, a.last_login_at ? istDay(new Date(a.last_login_at)) : '', istDay(new Date(a.created_at))]),
    ));
  }));

  router.get('/revenue', asyncHandler(async (_req, res) => {
    res.json({ success: true, data: await d.revenue.execute() });
  }));

  router.get('/payments', asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.payments.execute(parse(listPaymentsQuerySchema, req.query)) });
  }));

  router.get('/payments-export', asyncHandler(async (req, res) => {
    const { org_id } = parse(listPaymentsQuerySchema, req.query);
    const rows = await d.payments.all(org_id);
    sendCsv(res, 'payments', csvFile(
      ['Paid on', 'Agency', 'Amount (₹)', 'Method', 'Reference', 'Plan', 'Days added', 'Paid days end', 'Recorded by'],
      rows.map((p) => [p.paid_on, p.org_name, p.amount_paise / 100, p.method, p.reference, planLabel(p.plan), p.extend_days, istDay(new Date(p.plan_ends_at)), p.recorded_by]),
    ));
  }));

  router.get('/agencies/:id', asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.get.execute(String(req.params.id)) });
  }));

  router.put('/agencies/:id/plan', asyncHandler(async (req, res) => {
    await d.setPlan.execute(req.platformAdmin!.phone, String(req.params.id), parse(setPlanBodySchema, req.body));
    res.json({ success: true, data: await d.get.execute(String(req.params.id)) });
  }));

  router.post('/agencies/:id/suspend', asyncHandler(async (req, res) => {
    await d.suspend.execute(req.platformAdmin!.phone, String(req.params.id), parse(suspendBodySchema, req.body));
    res.json({ success: true, data: await d.get.execute(String(req.params.id)) });
  }));

  router.post('/agencies/:id/reactivate', asyncHandler(async (req, res) => {
    await d.reactivate.execute(req.platformAdmin!.phone, String(req.params.id), parse(reactivateBodySchema, req.body ?? {}));
    res.json({ success: true, data: await d.get.execute(String(req.params.id)) });
  }));

  const agencyId = (req: { params: Record<string, unknown> }) => String(req.params.id);

  router.put('/agencies/:id/name', asyncHandler(async (req, res) => {
    await d.rename.execute(req.platformAdmin!.phone, agencyId(req), parse(renameAgencyBodySchema, req.body));
    res.json({ success: true, data: await d.get.execute(agencyId(req)) });
  }));

  router.put('/agencies/:id/note', asyncHandler(async (req, res) => {
    await d.note.execute(req.platformAdmin!.phone, agencyId(req), parse(adminNoteBodySchema, req.body));
    res.json({ success: true, data: await d.get.execute(agencyId(req)) });
  }));

  router.post('/agencies/:id/payments', asyncHandler(async (req, res) => {
    await d.recordPayment.execute(req.platformAdmin!.phone, agencyId(req), parse(recordPaymentBodySchema, req.body));
    res.json({ success: true, data: await d.get.execute(agencyId(req)) });
  }));

  router.put('/agencies/:id/limits', asyncHandler(async (req, res) => {
    await d.limits.execute(req.platformAdmin!.phone, agencyId(req), parse(setLimitsBodySchema, req.body));
    res.json({ success: true, data: await d.get.execute(agencyId(req)) });
  }));

  router.post('/agencies/:id/owner', asyncHandler(async (req, res) => {
    const body = parse(changeOwnerBodySchema, req.body);
    let target: { userId: string } | { phone: string };
    if (body.user_id) target = { userId: body.user_id };
    else {
      try {
        target = { phone: normalizePhone(body.phone!) };
      } catch {
        throw AppError.badRequest('Enter a valid mobile number', 'VALIDATION');
      }
    }
    await d.owner.execute(req.platformAdmin!.phone, agencyId(req), target);
    res.json({ success: true, data: await d.get.execute(agencyId(req)) });
  }));

  // Switching a person off or on inside an agency.
  for (const [action, to] of [['disable', 'disabled'], ['enable', 'active']] as const) {
    router.post(`/agencies/:id/members/:userId/${action}`, asyncHandler(async (req, res) => {
      await d.memberStatus.execute(req.platformAdmin!.phone, agencyId(req), String(req.params.userId), to);
      res.json({ success: true, data: await d.get.execute(agencyId(req)) });
    }));
  }

  router.get('/audit', asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.audit.execute(parse(listAuditQuerySchema, req.query)) });
  }));

  return router;
}
