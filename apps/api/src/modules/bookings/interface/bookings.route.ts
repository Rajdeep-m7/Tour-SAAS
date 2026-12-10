import { Router, type RequestHandler } from 'express';
import { cancelBookingSchema, createBookingSchema, listBookingsQuerySchema, recordPaymentSchema, updateBookingSchema } from '@toursaas/contracts';
import { asyncHandler } from '@/shared/http/asyncHandler';
import { requirePermission } from '@/shared/http/authorize.middleware';
import { parse } from '@/shared/http/validate';
import type {
  CancelBookingUseCase, CompleteBookingUseCase, CreateBookingUseCase, GetBookingUseCase, ListBookingsUseCase,
  RecordPaymentUseCase, RemovePaymentUseCase, UpdateBookingUseCase,
} from '../application/usecases/bookings.usecases';

export interface BookingRouteDeps {
  create: CreateBookingUseCase;
  list: ListBookingsUseCase;
  get: GetBookingUseCase;
  update: UpdateBookingUseCase;
  pay: RecordPaymentUseCase;
  unpay: RemovePaymentUseCase;
  cancel: CancelBookingUseCase;
  complete: CompleteBookingUseCase;
}

/** /api/bookings */
export function buildBookingsRouter(d: BookingRouteDeps, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);
  const p = (req: { params: Record<string, string | string[] | undefined> }, k: string) => String(req.params[k]);
  const ok = (data: unknown, status = 200) => ({ status, body: { success: true, data } });

  router.get('/', requirePermission('bookings', 'read'), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.list.execute(req.auth!, parse(listBookingsQuerySchema, req.query)) });
  }));

  router.post('/', requirePermission('bookings', 'add'), asyncHandler(async (req, res) => {
    const r = ok(await d.create.execute(req.auth!, parse(createBookingSchema, req.body).itinerary_id), 201);
    res.status(r.status).json(r.body);
  }));

  router.get('/:id', requirePermission('bookings', 'read'), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.get.execute(req.auth!, p(req, 'id')) });
  }));

  router.put('/:id', requirePermission('bookings', 'edit'), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.update.execute(req.auth!, p(req, 'id'), parse(updateBookingSchema, req.body)) });
  }));

  router.post('/:id/payments', requirePermission('bookings', 'edit'), asyncHandler(async (req, res) => {
    res.status(201).json({ success: true, data: await d.pay.execute(req.auth!, p(req, 'id'), parse(recordPaymentSchema, req.body)) });
  }));

  router.delete('/:id/payments/:paymentId', requirePermission('bookings', 'delete'), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.unpay.execute(req.auth!, p(req, 'id'), p(req, 'paymentId')) });
  }));

  router.post('/:id/cancel', requirePermission('bookings', 'edit'), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.cancel.execute(req.auth!, p(req, 'id'), parse(cancelBookingSchema, req.body).reason) });
  }));

  router.post('/:id/complete', requirePermission('bookings', 'edit'), asyncHandler(async (req, res) => {
    res.json({ success: true, data: await d.complete.execute(req.auth!, p(req, 'id')) });
  }));

  return router;
}
