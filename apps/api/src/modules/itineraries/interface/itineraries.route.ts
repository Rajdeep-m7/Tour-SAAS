import { Router, type RequestHandler } from 'express';
import { itineraryInputSchema, proposalResponseSchema, itineraryUpdateSchema, listItinerariesQuerySchema } from '@toursaas/contracts';
import { asyncHandler } from '@/shared/http/asyncHandler';
import { ipRateLimit } from '@/shared/http/rateLimit';
import { requirePermission } from '@/shared/http/authorize.middleware';
import { parse } from '@/shared/http/validate';
import type {
  CreateItineraryUseCase, DeleteItineraryUseCase, GetItineraryUseCase, ListItinerariesUseCase, PreviewItineraryUseCase, PriceItineraryUseCase, ShareItineraryUseCase, SharedProposalUseCases, UpdateItineraryUseCase,
} from '../application/usecases/itineraries.usecases';

export interface ItineraryRouteDeps {
  create: CreateItineraryUseCase;
  list: ListItinerariesUseCase;
  get: GetItineraryUseCase;
  update: UpdateItineraryUseCase;
  remove: DeleteItineraryUseCase;
  price: PriceItineraryUseCase;
  preview: PreviewItineraryUseCase;
  share: ShareItineraryUseCase;
}

/** /api/itineraries */
export function buildItinerariesRouter(d: ItineraryRouteDeps, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);
  const id = (req: { params: Record<string, string | string[] | undefined> }) => String(req.params.id);

  router.get('/', requirePermission('itineraries', 'read'), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.list.execute(req.auth!, parse(listItinerariesQuerySchema, req.query)) });
  }));

  router.post('/', requirePermission('itineraries', 'add'), asyncHandler(async (req, res) => {
    res.status(201).json({ success: true, data: await d.create.execute(req.auth!, parse(itineraryInputSchema, req.body)) });
  }));

  // Prices a draft without saving. Declared before "/:id" so "price" is not read as an id.
  router.post('/price', requirePermission('itineraries', 'read'), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.price.execute(parse(itineraryInputSchema, req.body)) });
  }));

  router.get('/:id', requirePermission('itineraries', 'read'), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.get.execute(req.auth!, id(req)) });
  }));

  // What the customer will see. The share link serves the same thing without a login.
  router.get('/:id/preview', requirePermission('itineraries', 'read'), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.preview.execute(req.auth!, id(req)) });
  }));

  // Creates the customer link (or returns the existing one) and marks the itinerary as shared.
  router.post('/:id/share', requirePermission('itineraries', 'edit'), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.share.execute(req.auth!, id(req)) });
  }));

  router.put('/:id', requirePermission('itineraries', 'edit'), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.update.execute(req.auth!, id(req), parse(itineraryUpdateSchema, req.body)) });
  }));

  router.delete('/:id', requirePermission('itineraries', 'delete'), asyncHandler(async (req, res) => {
    await d.remove.execute(req.auth!, id(req));
    res.json({ success: true });
  }));

  return router;
}

/** /api/share: what the customer's link calls. No login; rate-limited per visitor. */
export function buildSharedProposalRouter(u: SharedProposalUseCases): Router {
  const router = Router();
  router.use(ipRateLimit(120));
  const token = (req: { params: Record<string, string | string[] | undefined> }) => String(req.params.token);

  router.get('/:token', asyncHandler(async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.json({ success: true, data: await u.get(token(req)) });
  }));

  router.post('/:token/respond', ipRateLimit(20), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await u.respond(token(req), parse(proposalResponseSchema, req.body)) });
  }));

  return router;
}
