import type { ActivityDto, DestinationDto, HotelDto, RouteDto, VehicleDto } from '@toursaas/contracts';

/**
 * The only thing another module may import from `catalogue/`. Call inside an authenticated
 * request. Unknown ids are simply absent from the result.
 */
export interface CataloguePublicContract {
  getDestinations(ids: string[]): Promise<DestinationDto[]>;
  getHotels(ids: string[]): Promise<HotelDto[]>;
  getVehicles(ids: string[]): Promise<VehicleDto[]>;
  getRoutes(ids: string[]): Promise<RouteDto[]>;
  getActivities(ids: string[]): Promise<ActivityDto[]>;
}
