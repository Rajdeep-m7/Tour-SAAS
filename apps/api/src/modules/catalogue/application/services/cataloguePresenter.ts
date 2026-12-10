import type {
  ActivityDto,
  ActivityInput,
  DestinationDto,
  DestinationInput,
  HotelDto,
  HotelInput,
  RouteDto,
  RouteInput,
  VehicleDto,
  VehicleInput,
} from '@toursaas/contracts';
import type { CatalogueRepositoryPort, Stored } from '../../domain/catalogue.repository.port';

const UNKNOWN = '(removed)';

/** Turns stored records into what screens need, adding destination and vehicle names. */
export class CataloguePresenter {
  constructor(
    private readonly destinations: CatalogueRepositoryPort<DestinationInput>,
    private readonly vehicles: CatalogueRepositoryPort<VehicleInput>,
  ) {}

  destination = (r: Stored<DestinationInput>): DestinationDto => {
    const { createdAt, ...rest } = r;
    return { ...rest, created_at: createdAt.toISOString() };
  };

  vehicle = (r: Stored<VehicleInput>): VehicleDto => {
    const { createdAt, ...rest } = r;
    return { ...rest, created_at: createdAt.toISOString() };
  };

  private async destinationNames(ids: string[]): Promise<Map<string, string>> {
    const found = await this.destinations.findByIds([...new Set(ids)]);
    return new Map(found.map((d) => [d.id, d.name]));
  }

  async hotels(rs: Stored<HotelInput>[]): Promise<HotelDto[]> {
    const names = await this.destinationNames(rs.map((r) => r.destination_id));
    return rs.map(({ createdAt, ...rest }) => ({
      ...rest,
      created_at: createdAt.toISOString(),
      destination_name: names.get(rest.destination_id) ?? UNKNOWN,
    }));
  }

  async activities(rs: Stored<ActivityInput>[]): Promise<ActivityDto[]> {
    const names = await this.destinationNames(rs.map((r) => r.destination_id));
    return rs.map(({ createdAt, ...rest }) => ({
      ...rest,
      created_at: createdAt.toISOString(),
      destination_name: names.get(rest.destination_id) ?? UNKNOWN,
    }));
  }

  async routes(rs: Stored<RouteInput>[]): Promise<RouteDto[]> {
    const [names, vehicles] = await Promise.all([
      this.destinationNames(rs.map((r) => r.destination_id)),
      this.vehicles.findByIds([...new Set(rs.flatMap((r) => r.prices.map((p) => p.vehicle_id)))]),
    ]);
    const vehicleNames = new Map(vehicles.map((v) => [v.id, v.name]));
    return rs.map(({ createdAt, prices, ...rest }) => ({
      ...rest,
      created_at: createdAt.toISOString(),
      destination_name: names.get(rest.destination_id) ?? UNKNOWN,
      prices: prices.map((p) => ({ vehicle_id: p.vehicle_id, vehicle_name: vehicleNames.get(p.vehicle_id) ?? UNKNOWN, price_paise: p.price_paise })),
    }));
  }
}
