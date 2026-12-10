import type { ActivityInput, DestinationInput, HotelInput, RouteInput, VehicleInput } from '@toursaas/contracts';
import { AppError } from '@/shared/errors/AppError';
import type { CatalogueRepositoryPort } from '../../domain/catalogue.repository.port';
import type { CrudHooks } from './catalogueCrud';

/** Rules about how catalogue kinds point at each other. */

const mustExist = async (repo: CatalogueRepositoryPort<unknown>, ids: string[], what: string) => {
  const unique = [...new Set(ids)];
  if (unique.length === 0) return;
  const found = await repo.findByIds(unique);
  if (found.length !== unique.length) throw AppError.badRequest(`Choose ${what} from your own list`, 'INVALID_REFERENCE');
};

const destinationOf = (destinations: CatalogueRepositoryPort<DestinationInput>) => async (f: { destination_id?: string }) => {
  if (f.destination_id) await mustExist(destinations, [f.destination_id], 'a destination');
};

export const hotelHooks = (destinations: CatalogueRepositoryPort<DestinationInput>): CrudHooks<HotelInput> => ({
  check: destinationOf(destinations),
});

export const activityHooks = (destinations: CatalogueRepositoryPort<DestinationInput>): CrudHooks<ActivityInput> => ({
  check: destinationOf(destinations),
});

export const routeHooks = (
  destinations: CatalogueRepositoryPort<DestinationInput>,
  vehicles: CatalogueRepositoryPort<VehicleInput>,
): CrudHooks<RouteInput> => ({
  check: async (f) => {
    await destinationOf(destinations)(f);
    if (f.prices) await mustExist(vehicles, f.prices.map((p) => p.vehicle_id), 'vehicles');
  },
});

export const destinationHooks = (
  hotels: CatalogueRepositoryPort<HotelInput>,
  routes: CatalogueRepositoryPort<RouteInput>,
  activities: CatalogueRepositoryPort<ActivityInput>,
): CrudHooks<DestinationInput> => ({
  beforeDelete: async (id) => {
    const used = (await Promise.all([hotels, routes, activities].map((r) => r.countReferencing('destination_id', id)))).reduce((a, b) => a + b, 0);
    if (used > 0) {
      throw AppError.conflict('Hotels, routes or activities still use this destination. Remove or move them first, or hide it instead.', 'IN_USE');
    }
  },
});

export const vehicleHooks = (routes: CatalogueRepositoryPort<RouteInput>): CrudHooks<VehicleInput> => ({
  beforeDelete: async (id) => {
    if ((await routes.countReferencing('prices.vehicle_id', id)) > 0) {
      throw AppError.conflict('A route is priced for this vehicle. Remove it from the route first, or hide the vehicle instead.', 'IN_USE');
    }
  },
});
