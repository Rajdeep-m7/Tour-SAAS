import {
  ActivityModel, DestinationModel, HotelModel, RouteModel, VehicleModel,
} from '@/modules/catalogue/infrastructure/catalogue.schemas';
import { ItineraryModel } from '@/modules/itineraries/infrastructure/itinerary.schema';
import { nextCode } from '@/shared/tenant/sequence';
import { withTenant } from '@/shared/tenant/context';

const R = (rupees: number) => rupees * 100;
const room = (name: string, cp: number, extra = 0, occ = 3) => ({
  name, max_occupancy: occ, ep_paise: R(cp - 400), cp_paise: R(cp), map_paise: R(cp + 700), ap_paise: R(cp + 1300),
  extra_adult_paise: R(extra || Math.round(cp / 4)), child_with_bed_paise: R(Math.round(cp / 5)), child_no_bed_paise: R(Math.round(cp / 8)),
});

/** A starter catalogue for the demo agencies. Himalaya Escapes gets a full one, Coastal Holidays a small one. */
export async function seedCatalogue(orgId: string, agencyName: string, ownerUserId: string): Promise<void> {
  await withTenant(orgId, async () => {
    if (agencyName === 'Himalaya Escapes') {
      const [sikkim, darj, manali] = await DestinationModel.create([
        { name: 'Sikkim', region: 'East India', best_time: 'March to June, October to December', description: 'Monasteries, mountain lakes and the Kanchenjunga views.',
          stay_points: ['Gangtok', 'Pelling', 'Lachung'], sights: ['Tsomgo Lake', 'Nathula Pass', 'Rumtek Monastery', 'Yumthang Valley'],
          peak_seasons: [{ from: '04-15', to: '06-15' }, { from: '10-01', to: '11-15' }], peak_markup_percent: 20 },
        { name: 'Darjeeling', region: 'East India', best_time: 'March to May, September to November', description: 'Tea gardens and the toy train.',
          stay_points: ['Darjeeling', 'Kalimpong'], sights: ['Tiger Hill', 'Batasia Loop', 'Peace Pagoda'],
          peak_seasons: [{ from: '04-15', to: '06-15' }], peak_markup_percent: 15 },
        { name: 'Manali', region: 'North India', best_time: 'March to June, December to February', description: 'Snow, rivers and mountain passes.',
          stay_points: ['Manali', 'Kasol'], sights: ['Solang Valley', 'Rohtang Pass', 'Hadimba Temple'],
          peak_seasons: [{ from: '12-20', to: '01-05' }, { from: '05-01', to: '06-30' }], peak_markup_percent: 25 },
      ]);
      const [sedan, innova, tempo] = await VehicleModel.create([
        { name: 'Sedan (Dzire)', kind: 'sedan', capacity: 4 },
        { name: 'Innova Crysta', kind: 'suv', capacity: 6 },
        { name: 'Tempo Traveller', kind: 'tempo', capacity: 12 },
      ]);
      const hotels = await HotelModel.create([
        { name: 'Hotel Himalayan Heights', destination_id: sikkim!.id, stay_point: 'Gangtok', star: 4, phone: '03592 200100', address: 'MG Marg, Gangtok', room_types: [room('Deluxe', 4200), room('Suite', 6500, 1500, 4)] },
        { name: 'Mayfair Budget Stay', destination_id: sikkim!.id, stay_point: 'Gangtok', star: 3, room_types: [room('Standard', 2600)] },
        { name: 'Pelling Cloud Resort', destination_id: sikkim!.id, stay_point: 'Pelling', star: 3, room_types: [room('Deluxe', 3400), room('Family', 4800, 1200, 4)] },
        { name: 'Tea Valley Retreat', destination_id: darj!.id, stay_point: 'Darjeeling', star: 4, room_types: [room('Deluxe', 3900)] },
        { name: 'Toy Train Lodge', destination_id: darj!.id, stay_point: 'Darjeeling', star: 3, room_types: [room('Standard', 2400)] },
        { name: 'Snowline Inn', destination_id: manali!.id, stay_point: 'Manali', star: 3, room_types: [room('Deluxe', 3000), room('Family', 4200, 1000, 4)] },
        { name: 'Riverside Cottages', destination_id: manali!.id, stay_point: 'Kasol', star: 2, room_types: [room('Cottage', 1800)] },
      ]);
      const routes = await RouteModel.create([
        { destination_id: sikkim!.id, from_point: 'NJP / Bagdogra', to_point: 'Gangtok', distance_km: 125, duration_hours: 4.5, prices: [{ vehicle_id: sedan!.id, price_paise: R(3500) }, { vehicle_id: innova!.id, price_paise: R(5200) }, { vehicle_id: tempo!.id, price_paise: R(8500) }] },
        { destination_id: sikkim!.id, from_point: 'Gangtok', to_point: 'Pelling', distance_km: 115, duration_hours: 5, prices: [{ vehicle_id: sedan!.id, price_paise: R(3800) }, { vehicle_id: innova!.id, price_paise: R(5600) }] },
        { destination_id: sikkim!.id, from_point: 'Gangtok', to_point: 'Tsomgo Lake and Nathula (day trip)', distance_km: 110, duration_hours: 8, prices: [{ vehicle_id: sedan!.id, price_paise: R(4200) }, { vehicle_id: innova!.id, price_paise: R(6000) }] },
        { destination_id: darj!.id, from_point: 'NJP / Bagdogra', to_point: 'Darjeeling', distance_km: 70, duration_hours: 3, prices: [{ vehicle_id: sedan!.id, price_paise: R(2800) }, { vehicle_id: innova!.id, price_paise: R(4200) }] },
        { destination_id: manali!.id, from_point: 'Chandigarh', to_point: 'Manali', distance_km: 310, duration_hours: 8, prices: [{ vehicle_id: sedan!.id, price_paise: R(6500) }, { vehicle_id: innova!.id, price_paise: R(9500) }, { vehicle_id: tempo!.id, price_paise: R(14000) }] },
      ]);
      const acts = await ActivityModel.create([
        { name: 'Yak safari at Tsomgo', destination_id: sikkim!.id, price_per_person_paise: R(800), duration_hours: 1 },
        { name: 'Cable car ride', destination_id: sikkim!.id, price_per_person_paise: R(150), duration_hours: 1 },
        { name: 'Toy train joy ride', destination_id: darj!.id, price_per_person_paise: R(1500), duration_hours: 2 },
        { name: 'River rafting', destination_id: manali!.id, price_per_person_paise: R(1200), duration_hours: 2, description: 'Grade 2-3 rafting on the Beas.' },
        { name: 'Paragliding at Solang', destination_id: manali!.id, price_per_person_paise: R(3000), duration_hours: 1 },
      ]);
      const day = (title: string, stay: string, route: string[] = [], act: string[] = []) => ({ title, description: '', stay_point: stay, route_ids: route, activity_ids: act });
      const stays = (hotel: string, room: string, nights: number[], meal = 'cp') => nights.map((d) => ({ day: d, hotel_id: hotel, room_name: room, meal_plan: meal }));
      const base = { created_by: ownerUserId, destination_id: sikkim!.id, vehicle_id: sedan!.id, vehicle_count: 1, pricing_mode: 'auto', markup_percent: 15, gst_percent: 5, discount_paise: 0, notes: '' };
      const trips = [
        { ...base, title: 'Sikkim 4N for Asha Rao', customer_name: 'Asha Rao', customer_phone: '+919811100001', start_date: '2027-01-23', nights: 4, adults: 3, rooms: 2, status: 'shared',
          days: [day('Arrival and Gangtok', 'Gangtok', [routes[0]!.id]), day('Gangtok local', 'Gangtok', [], [acts[1]!.id]), day('Tsomgo Lake', 'Gangtok', [routes[2]!.id], [acts[0]!.id]), day('To Pelling', 'Pelling', [routes[1]!.id]), day('Departure', '')],
          options: [
            { name: '3 star', markup_percent: null, stays: [...stays(hotels[1]!.id, 'Standard', [1, 2, 3]), ...stays(hotels[2]!.id, 'Deluxe', [4])] },
            { name: '4 star', markup_percent: null, stays: [...stays(hotels[0]!.id, 'Deluxe', [1, 2, 3]), ...stays(hotels[2]!.id, 'Family', [4])] },
          ] },
        { ...base, title: 'Sikkim winter holiday', customer_name: 'Gita Menon', customer_phone: '+919811100007', start_date: '2026-12-28', nights: 3, adults: 2, rooms: 1, status: 'draft',
          days: [day('Arrival', 'Gangtok', [routes[0]!.id]), day('Gangtok', 'Gangtok'), day('Gangtok', 'Gangtok'), day('Departure', '')],
          options: [{ name: 'Standard', markup_percent: null, stays: stays(hotels[0]!.id, 'Deluxe', [1, 2, 3]) }] },
        { ...base, destination_id: darj!.id, title: 'Darjeeling 3N', customer_name: 'Bimal Roy', customer_phone: '+919811100002', start_date: '2027-01-08', nights: 3, adults: 2, rooms: 1, status: 'approved',
          days: [day('Arrival', 'Darjeeling', [routes[3]!.id]), day('Sightseeing', 'Darjeeling', [], [acts[2]!.id]), day('Sightseeing', 'Darjeeling'), day('Departure', '')],
          options: [{ name: 'Standard', markup_percent: null, stays: stays(hotels[3]!.id, 'Deluxe', [1, 2, 3]) }] },
      ];
      for (const t of trips) await ItineraryModel.create({ ...t, code: await nextCode('itinerary', 'IT') });
    } else if (agencyName === 'Coastal Holidays') {
      const [goa] = await DestinationModel.create([
        { name: 'Goa', region: 'West India', best_time: 'November to February', stay_points: ['Calangute', 'Palolem'], sights: ['Fort Aguada', 'Basilica of Bom Jesus'], peak_seasons: [{ from: '12-20', to: '01-05' }], peak_markup_percent: 30 },
      ]);
      const [sedan] = await VehicleModel.create([{ name: 'Sedan', kind: 'sedan', capacity: 4 }]);
      await HotelModel.create([{ name: 'Palm Beach Resort', destination_id: goa!.id, stay_point: 'Calangute', star: 4, room_types: [room('Deluxe', 5200)] }]);
      await RouteModel.create([{ destination_id: goa!.id, from_point: 'Goa Airport', to_point: 'Calangute', distance_km: 40, duration_hours: 1.5, prices: [{ vehicle_id: sedan!.id, price_paise: R(1800) }] }]);
      await ActivityModel.create([{ name: 'Dolphin cruise', destination_id: goa!.id, price_per_person_paise: R(600), duration_hours: 2 }]);
    }
  });
}
