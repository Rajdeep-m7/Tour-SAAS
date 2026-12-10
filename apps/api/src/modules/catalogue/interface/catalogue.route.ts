import { Router, type RequestHandler } from 'express';
import type { ZodError } from 'zod';
import {
  activityInputSchema,
  activityUpdateSchema,
  destinationInputSchema,
  destinationUpdateSchema,
  hotelInputSchema,
  hotelUpdateSchema,
  listCatalogueQuerySchema,
  routeInputSchema,
  routeUpdateSchema,
  vehicleInputSchema,
  vehicleUpdateSchema,
  type ActivityInput,
  type DestinationInput,
  type HotelInput,
  type RouteInput,
  type VehicleInput,
} from '@toursaas/contracts';
import { asyncHandler } from '@/shared/http/asyncHandler';
import { requirePermission } from '@/shared/http/authorize.middleware';
import { parse } from '@/shared/http/validate';
import type { CataloguePresenter } from '../application/services/cataloguePresenter';
import type { CatalogueCrud } from '../application/services/catalogueCrud';
import type { Stored } from '../domain/catalogue.repository.port';

type Parser<T> = { safeParse: (v: unknown) => { success: true; data: T } | { success: false; error: ZodError } };

interface Resource<Input, Dto> {
  crud: CatalogueCrud<Input>;
  create: Parser<Input>;
  update: Parser<Partial<Input>>;
  present: (records: Stored<Input>[]) => Promise<Dto[]>;
}

export interface CatalogueRouteDeps {
  destinations: CatalogueCrud<DestinationInput>;
  hotels: CatalogueCrud<HotelInput>;
  vehicles: CatalogueCrud<VehicleInput>;
  routes: CatalogueCrud<RouteInput>;
  activities: CatalogueCrud<ActivityInput>;
  presenter: CataloguePresenter;
}

/** Mounts list / create / get / update / delete for one catalogue kind. */
function mount<Input, Dto>(router: Router, path: string, r: Resource<Input, Dto>) {
  const id = (req: { params: Record<string, string | string[] | undefined> }) => String(req.params.id);
  const one = async (rec: Stored<Input>) => (await r.present([rec]))[0]!;

  router.get(
    path,
    requirePermission('catalogue', 'read'),
    asyncHandler(async (req, res) => {
      const q = parse(listCatalogueQuerySchema, req.query);
      const { items, total } = await r.crud.list({
        q: q.q,
        active: q.active === undefined ? undefined : q.active === 'true',
        destinationId: q.destination_id,
        extra: Object.fromEntries(
          Object.entries({ star: q.star, town: q.town, kind: q.kind, ac: q.ac, peak: q.peak, vehicle_id: q.vehicle_id }).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]),
        ),
        page: q.page,
        limit: q.limit,
      });
      res.json({ success: true, data: { items: await r.present(items), total, page: q.page, limit: q.limit } });
    }),
  );

  router.post(
    path,
    requirePermission('catalogue', 'add'),
    asyncHandler(async (req, res) => {
      const rec = await r.crud.create(parse(r.create, req.body));
      res.status(201).json({ success: true, data: await one(rec) });
    }),
  );

  router.get(
    `${path}/:id`,
    requirePermission('catalogue', 'read'),
    asyncHandler(async (req, res) => {
      res.json({ success: true, data: await one(await r.crud.get(id(req))) });
    }),
  );

  router.put(
    `${path}/:id`,
    requirePermission('catalogue', 'edit'),
    asyncHandler(async (req, res) => {
      const rec = await r.crud.update(id(req), parse(r.update, req.body));
      res.json({ success: true, data: await one(rec) });
    }),
  );

  router.delete(
    `${path}/:id`,
    requirePermission('catalogue', 'delete'),
    asyncHandler(async (req, res) => {
      await r.crud.remove(id(req));
      res.json({ success: true });
    }),
  );
}

/** /api/catalogue/{destinations,hotels,vehicles,routes,activities} */
export function buildCatalogueRouter(d: CatalogueRouteDeps, authenticate: RequestHandler): Router {
  const router = Router();
  router.use(authenticate);
  const p = d.presenter;

  mount(router, '/destinations', { crud: d.destinations, create: destinationInputSchema, update: destinationUpdateSchema, present: async (rs) => rs.map(p.destination) });
  mount(router, '/hotels', { crud: d.hotels, create: hotelInputSchema, update: hotelUpdateSchema, present: (rs) => p.hotels(rs) });
  mount(router, '/vehicles', { crud: d.vehicles, create: vehicleInputSchema, update: vehicleUpdateSchema, present: async (rs) => rs.map(p.vehicle) });
  mount(router, '/routes', { crud: d.routes, create: routeInputSchema, update: routeUpdateSchema, present: (rs) => p.routes(rs) });
  mount(router, '/activities', { crud: d.activities, create: activityInputSchema, update: activityUpdateSchema, present: (rs) => p.activities(rs) });

  return router;
}
