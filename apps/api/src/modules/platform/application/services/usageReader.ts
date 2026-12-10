import type { AgencyUsageDto } from '@toursaas/contracts';
import type { BookingsPublicContract } from '@/modules/bookings/bookings.public';
import type { ItinerariesPublicContract } from '@/modules/itineraries/itineraries.public';
import type { LeadsPublicContract } from '@/modules/leads/leads.public';
import { withTenant } from '@/shared/tenant/context';

/** Counts are read as the agency's owner would see them, which is "everything in the agency". */
const ALL_OF_IT = { userId: 'platform-admin', role: 'owner' as const };

const sum = (counts: Record<string, number>) => Object.values(counts).reduce((a, b) => a + b, 0);

/**
 * How much an agency uses the product. Each count is taken inside that one agency, through the
 * same public contracts the agency's own dashboard uses, so nothing crosses between agencies.
 */
export class AgencyUsageReader {
  constructor(
    private readonly leads: LeadsPublicContract,
    private readonly itineraries: ItinerariesPublicContract,
    private readonly bookings: BookingsPublicContract,
  ) {}

  read(orgId: string): Promise<AgencyUsageDto> {
    return withTenant(orgId, async () => {
      const [l, i, b] = await Promise.all([
        this.leads.summary(ALL_OF_IT),
        this.itineraries.countByStatus(ALL_OF_IT),
        this.bookings.totals(ALL_OF_IT),
      ]);
      return {
        leads: sum(l.by_status),
        itineraries: sum(i),
        bookings: b.confirmed + b.completed + b.cancelled,
        booked_paise: b.booked_paise,
        collected_paise: b.collected_paise,
      };
    });
  }
}
