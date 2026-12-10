import { Router, type RequestHandler } from 'express';
import {
  addNoteBodySchema,
  changeStatusBodySchema,
  createLeadBodySchema,
  leadListQuerySchema,
  updateLeadBodySchema,
} from '@toursaas/contracts';
import { asyncHandler } from '@/shared/http/asyncHandler';
import { requirePermission } from '@/shared/http/authorize.middleware';
import { parse } from '@/shared/http/validate';
import type {
  AddLeadNoteUseCase,
  ChangeLeadStatusUseCase,
  CreateLeadUseCase,
  DeleteLeadUseCase,
  GetLeadSummaryUseCase,
  GetLeadUseCase,
  ListLeadsUseCase,
  UpdateLeadUseCase,
} from '../application/usecases/leads.usecases';

export interface LeadsRouteDeps {
  create: CreateLeadUseCase;
  list: ListLeadsUseCase;
  get: GetLeadUseCase;
  update: UpdateLeadUseCase;
  changeStatus: ChangeLeadStatusUseCase;
  addNote: AddLeadNoteUseCase;
  remove: DeleteLeadUseCase;
  summary: GetLeadSummaryUseCase;
}

/** /api/leads. Sales staff see only leads they created or were given (see `scopeFor`). */
export function buildLeadsRouter(d: LeadsRouteDeps, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);
  const id = (req: { params: Record<string, string | string[] | undefined> }) => String(req.params.id);

  router.get(
    '/summary',
    requirePermission('leads', 'read'),
    asyncHandler(async (req, res) => {
      res.json({ success: true, data: await d.summary.execute(req.auth!) });
    }),
  );

  router.get(
    '/',
    requirePermission('leads', 'read'),
    asyncHandler(async (req, res) => {
      res.json({ success: true, data: await d.list.execute(req.auth!, parse(leadListQuerySchema, req.query)) });
    }),
  );

  router.post(
    '/',
    requirePermission('leads', 'add'),
    asyncHandler(async (req, res) => {
      res.status(201).json({ success: true, data: await d.create.execute(req.auth!, parse(createLeadBodySchema, req.body)) });
    }),
  );

  router.get(
    '/:id',
    requirePermission('leads', 'read'),
    asyncHandler(async (req, res) => {
      res.json({ success: true, data: await d.get.execute(req.auth!, id(req)) });
    }),
  );

  router.put(
    '/:id',
    requirePermission('leads', 'edit'),
    asyncHandler(async (req, res) => {
      res.json({ success: true, data: await d.update.execute(req.auth!, id(req), parse(updateLeadBodySchema, req.body)) });
    }),
  );

  router.post(
    '/:id/status',
    requirePermission('leads', 'edit'),
    asyncHandler(async (req, res) => {
      res.json({ success: true, data: await d.changeStatus.execute(req.auth!, id(req), parse(changeStatusBodySchema, req.body)) });
    }),
  );

  router.post(
    '/:id/notes',
    requirePermission('leads', 'edit'),
    asyncHandler(async (req, res) => {
      const { text } = parse(addNoteBodySchema, req.body);
      res.status(201).json({ success: true, data: await d.addNote.execute(req.auth!, id(req), text) });
    }),
  );

  router.delete(
    '/:id',
    requirePermission('leads', 'delete'),
    asyncHandler(async (req, res) => {
      await d.remove.execute(req.auth!, id(req));
      res.json({ success: true });
    }),
  );

  return router;
}
