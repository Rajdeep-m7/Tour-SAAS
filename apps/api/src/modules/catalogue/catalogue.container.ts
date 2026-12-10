import type { RequestHandler, Router } from 'express';
import type { Model } from 'mongoose';
import type { ActivityInput, DestinationInput, HotelInput, RouteInput, VehicleInput } from '@toursaas/contracts';
import { CatalogueCrud } from './application/services/catalogueCrud';
import { CataloguePresenter } from './application/services/cataloguePresenter';
import { activityHooks, destinationHooks, hotelHooks, routeHooks, vehicleHooks } from './application/services/references';
import type { CataloguePublicContract } from './catalogue.public';
import { ActivityModel, DestinationModel, HotelModel, RouteModel, VehicleModel } from './infrastructure/catalogue.schemas';
import { MongoCatalogueRepository } from './infrastructure/mongoCatalogue.adapter';
import { buildCatalogueRouter } from './interface/catalogue.route';

export interface CatalogueDeps {
  authenticate: RequestHandler;
}

export interface CatalogueContainer {
  contract: CataloguePublicContract;
  buildRouter: () => Router;
}

type Loose = Model<Record<string, unknown>>;

export function buildCatalogueContainer({ authenticate }: CatalogueDeps): CatalogueContainer {
  const destRepo = new MongoCatalogueRepository<DestinationInput>(DestinationModel as unknown as Loose, {
    searchFields: ['name', 'region'],
    hasDestination: false,
    filters: { peak: (v) => ({ peak_markup_percent: v === 'true' ? { $gt: 0 } : 0 }) },
  });
  const hotelRepo = new MongoCatalogueRepository<HotelInput>(HotelModel as unknown as Loose, {
    searchFields: ['name', 'stay_point'],
    hasDestination: true,
    filters: { star: (v) => ({ star: Number(v) }), town: (v) => ({ stay_point: v }) },
  });
  const vehicleRepo = new MongoCatalogueRepository<VehicleInput>(VehicleModel as unknown as Loose, {
    searchFields: ['name'],
    hasDestination: false,
    filters: { kind: (v) => ({ kind: v }), ac: (v) => ({ ac: v === 'true' }) },
  });
  const routeRepo = new MongoCatalogueRepository<RouteInput>(RouteModel as unknown as Loose, {
    searchFields: ['from_point', 'to_point'],
    hasDestination: true,
    filters: { vehicle_id: (v) => ({ 'prices.vehicle_id': v }) },
  });
  const activityRepo = new MongoCatalogueRepository<ActivityInput>(ActivityModel as unknown as Loose, { searchFields: ['name'], hasDestination: true });

  const presenter = new CataloguePresenter(destRepo, vehicleRepo);
  const destinations = new CatalogueCrud(destRepo, 'Destination', destinationHooks(hotelRepo, routeRepo, activityRepo));
  const hotels = new CatalogueCrud(hotelRepo, 'Hotel', hotelHooks(destRepo));
  const vehicles = new CatalogueCrud(vehicleRepo, 'Vehicle', vehicleHooks(routeRepo));
  const routes = new CatalogueCrud(routeRepo, 'Route', routeHooks(destRepo, vehicleRepo));
  const activities = new CatalogueCrud(activityRepo, 'Activity', activityHooks(destRepo));

  return {
    contract: {
      getDestinations: async (ids) => (await destRepo.findByIds(ids)).map(presenter.destination),
      getHotels: async (ids) => presenter.hotels(await hotelRepo.findByIds(ids)),
      getVehicles: async (ids) => (await vehicleRepo.findByIds(ids)).map(presenter.vehicle),
      getRoutes: async (ids) => presenter.routes(await routeRepo.findByIds(ids)),
      getActivities: async (ids) => presenter.activities(await activityRepo.findByIds(ids)),
    },
    buildRouter: () => buildCatalogueRouter({ destinations, hotels, vehicles, routes, activities, presenter }, authenticate),
  };
}
