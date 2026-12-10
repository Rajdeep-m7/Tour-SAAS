import { can, type DashboardDto } from '@toursaas/contracts';
import type { BookingsPublicContract } from '@/modules/bookings/bookings.public';
import type { ItinerariesPublicContract } from '@/modules/itineraries/itineraries.public';
import type { LeadsPublicContract } from '@/modules/leads/leads.public';
import type { AuthContext } from '@/shared/http/authenticate.middleware';

type Actor = Pick<AuthContext, 'userId' | 'role' | 'orgId'>;

/** The numbers on the home screen. Each block is left out (null) when the person's role cannot read that module. */
export class GetDashboardUseCase {
  constructor(
    private readonly leads: LeadsPublicContract,
    private readonly itineraries: ItinerariesPublicContract,
    private readonly bookings: BookingsPublicContract,
  ) {}

  async execute(actor: Actor): Promise<DashboardDto> {
    const [leads, itineraries, bookings, upcoming] = await Promise.all([
      can(actor.role, 'leads', 'read') ? this.leads.summary(actor) : null,
      can(actor.role, 'itineraries', 'read') ? this.itineraries.countByStatus(actor) : null,
      can(actor.role, 'bookings', 'read') ? this.bookings.totals(actor) : null,
      can(actor.role, 'bookings', 'read') ? this.bookings.listUpcoming(actor, 30, 6) : null,
    ]);
    return {
      leads,
      itineraries: itineraries ? { total: Object.values(itineraries).reduce((a, b) => a + b, 0), by_status: itineraries } : null,
      bookings,
      upcoming_tours: upcoming,
    };
  }
}
