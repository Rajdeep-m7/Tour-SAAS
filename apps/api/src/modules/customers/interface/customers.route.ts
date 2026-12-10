import { Router, type RequestHandler } from 'express';
import {
  createCustomerBodySchema,
  listQuerySchema,
  updateCustomerBodySchema,
  type CustomerDto,
} from '@toursaas/contracts';
import { asyncHandler } from '@/shared/http/asyncHandler';
import { requirePermission } from '@/shared/http/authorize.middleware';
import { parse } from '@/shared/http/validate';
import type {
  CreateCustomerUseCase,
  GetCustomerUseCase,
  ListCustomersUseCase,
  UpdateCustomerUseCase,
} from '../application/usecases/customers.usecases';
import type { Customer } from '../domain/customer.entity';

const toDto = (c: Customer): CustomerDto => ({
  id: c.id,
  name: c.name,
  phone: c.phone,
  email: c.email,
  city: c.city,
  notes: c.notes,
  created_at: c.createdAt.toISOString(),
});

export interface CustomersRouteDeps {
  create: CreateCustomerUseCase;
  list: ListCustomersUseCase;
  get: GetCustomerUseCase;
  update: UpdateCustomerUseCase;
}

/** /api/customers */
export function buildCustomersRouter(d: CustomersRouteDeps, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);

  router.get(
    '/',
    requirePermission('customers', 'read'),
    asyncHandler(async (req, res) => {
      const query = parse(listQuerySchema, req.query);
      const { items, total } = await d.list.execute(query);
      res.json({ success: true, data: { items: items.map(toDto), total, page: query.page, limit: query.limit } });
    }),
  );

  router.post(
    '/',
    requirePermission('customers', 'add'),
    asyncHandler(async (req, res) => {
      const body = parse(createCustomerBodySchema, req.body);
      res.status(201).json({ success: true, data: toDto(await d.create.execute(body)) });
    }),
  );

  router.get(
    '/:id',
    requirePermission('customers', 'read'),
    asyncHandler(async (req, res) => {
      res.json({ success: true, data: toDto(await d.get.execute(String(req.params.id))) });
    }),
  );

  router.put(
    '/:id',
    requirePermission('customers', 'edit'),
    asyncHandler(async (req, res) => {
      const patch = parse(updateCustomerBodySchema, req.body);
      res.json({ success: true, data: toDto(await d.update.execute(String(req.params.id), patch)) });
    }),
  );

  return router;
}
