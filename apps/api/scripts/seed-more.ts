/**
 * ADDS more demo data to the existing "Himalaya Escapes" agency. It never deletes anything,
 * and running it twice does not duplicate rows (everything is matched by name or phone).
 *
 *   pnpm --filter @toursaas/api exec tsx scripts/seed-more.ts
 *
 * Use `pnpm seed` instead if you want to wipe the database and start over.
 */
import mongoose from 'mongoose';
import { env } from '@/config/env';
import { OrganizationModel } from '@/modules/organizations/infrastructure/organization.schema';
import { UserModel } from '@/modules/identity/infrastructure/user.schema';
import { CustomerModel } from '@/modules/customers/infrastructure/customer.schema';
import { LeadModel } from '@/modules/leads/infrastructure/lead.schema';
import { ItineraryModel } from '@/modules/itineraries/infrastructure/itinerary.schema';
import {
  ActivityModel, DestinationModel, HotelModel, RouteModel, VehicleModel,
} from '@/modules/catalogue/infrastructure/catalogue.schemas';
import { nextCode } from '@/shared/tenant/sequence';
import { withTenant } from '@/shared/tenant/context';

const R = (rupees: number) => rupees * 100;
const DAY = 86_400_000;
const days = (n: number) => new Date(Date.now() + n * DAY);
const dateOnly = (n: number) => days(n).toISOString().slice(0, 10);
const room = (name: string, cp: number, extra = 0, occ = 3) => ({
  name, max_occupancy: occ, ep_paise: R(cp - 400), cp_paise: R(cp), map_paise: R(cp + 700), ap_paise: R(cp + 1300),
  extra_adult_paise: R(extra || Math.round(cp / 4)), child_with_bed_paise: R(Math.round(cp / 5)), child_no_bed_paise: R(Math.round(cp / 8)),
});

// Typed loosely on purpose: these are throwaway seed rows, validated by the Mongoose schemas on insert.
type Row = Record<string, unknown> & { id: string };
async function ensure(model: { findOne: (q: object) => PromiseLike<unknown>; create: (d: object) => PromiseLike<unknown> }, match: object, data: object): Promise<Row> {
  return ((await model.findOne(match)) ?? (await model.create({ ...match, ...data }))) as Row;
}

async function seedMore(orgId: string, ownerId: string): Promise<void> {
  await withTenant(orgId, async () => {
    // --- Destinations -----------------------------------------------------------------------
    const dest = async (name: string, data: object) => ensure(DestinationModel, { name }, data);
    const sikkim = await dest('Sikkim', {});
    const manali = await dest('Manali', {});
    const ladakh = await dest('Ladakh', { region: 'North India', best_time: 'June to September', description: 'High passes, blue lakes and monasteries.', stay_points: ['Leh', 'Nubra Valley', 'Pangong'], sights: ['Pangong Lake', 'Khardung La', 'Thiksey Monastery', 'Magnetic Hill'], peak_seasons: [{ from: '06-01', to: '08-31' }], peak_markup_percent: 20 });
    const kerala = await dest('Kerala', { region: 'South India', best_time: 'September to March', description: 'Backwaters, hill tea estates and beaches.', stay_points: ['Munnar', 'Thekkady', 'Alleppey', 'Kovalam'], sights: ['Eravikulam National Park', 'Periyar Lake', 'Alleppey houseboat', 'Kovalam Beach'], peak_seasons: [{ from: '12-15', to: '01-10' }], peak_markup_percent: 25 });
    const andaman = await dest('Andaman', { region: 'Islands', best_time: 'October to May', description: 'White beaches, coral reefs and clear water.', stay_points: ['Port Blair', 'Havelock', 'Neil Island'], sights: ['Radhanagar Beach', 'Cellular Jail', 'Elephant Beach', 'Bharatpur Beach'], peak_seasons: [{ from: '12-15', to: '01-15' }], peak_markup_percent: 30 });
    const meghalaya = await dest('Meghalaya', { region: 'North East India', best_time: 'October to May', description: 'Living root bridges, waterfalls and caves.', stay_points: ['Shillong', 'Cherrapunji', 'Dawki'], sights: ['Double Decker Root Bridge', 'Nohkalikai Falls', 'Dawki river', 'Mawlynnong'], peak_seasons: [{ from: '10-01', to: '11-30' }], peak_markup_percent: 15 });

    // --- Vehicles ---------------------------------------------------------------------------
    const sedan = await ensure(VehicleModel, { name: 'Sedan (Dzire)' }, { kind: 'sedan', capacity: 4 });
    const innova = await ensure(VehicleModel, { name: 'Innova Crysta' }, { kind: 'suv', capacity: 6 });
    const tempo = await ensure(VehicleModel, { name: 'Tempo Traveller' }, { kind: 'tempo', capacity: 12 });
    const xuv = await ensure(VehicleModel, { name: 'Mahindra XUV700' }, { kind: 'suv', capacity: 6 });
    const bus = await ensure(VehicleModel, { name: 'Mini Coach (26 seater)' }, { kind: 'bus', capacity: 26 });
    const price = (v: Row, rupees: number) => ({ vehicle_id: v.id, price_paise: R(rupees) });

    // --- Hotels -----------------------------------------------------------------------------
    const hotel = (name: string, d: Row, stay_point: string, star: number, rooms: ReturnType<typeof room>[], extra: object = {}) =>
      ensure(HotelModel, { name }, { destination_id: d.id, stay_point, star, room_types: rooms, ...extra });
    const leh = await hotel('Hotel Snow Leopard', ladakh, 'Leh', 4, [room('Deluxe', 5200), room('Suite', 7800, 1800, 4)], { phone: '01982 250100', address: 'Fort Road, Leh' });
    await hotel('Ladakh Mountain Lodge', ladakh, 'Leh', 3, [room('Standard', 3200)]);
    const nubra = await hotel('Nubra Desert Camp', ladakh, 'Nubra Valley', 3, [room('Swiss tent', 3800, 1000, 3)]);
    const pangong = await hotel('Pangong Lakeside Camp', ladakh, 'Pangong', 3, [room('Camp tent', 4200, 1200, 3)]);
    const munnar = await hotel('Tea Estate Resort Munnar', kerala, 'Munnar', 4, [room('Deluxe', 4600), room('Premium', 6200, 1400, 4)]);
    const thekkady = await hotel('Periyar Spice Retreat', kerala, 'Thekkady', 3, [room('Deluxe', 3600)]);
    const alleppey = await hotel('Backwater Heritage Homestay', kerala, 'Alleppey', 3, [room('Standard', 3000)]);
    const houseboat = await hotel('Premium Houseboat (1 bedroom)', kerala, 'Alleppey', 4, [room('Houseboat cabin', 9500, 2500, 2)]);
    const kovalam = await hotel('Lighthouse Beach Resort', kerala, 'Kovalam', 4, [room('Sea view', 5400), room('Garden view', 4400)]);
    const portBlair = await hotel('Bay Island Hotel', andaman, 'Port Blair', 4, [room('Deluxe', 4800)]);
    const havelock = await hotel('Havelock Coral Resort', andaman, 'Havelock', 4, [room('Beach cottage', 6800, 1800, 3), room('Garden cottage', 5600)]);
    const neil = await hotel('Neil Island Palms', andaman, 'Neil Island', 3, [room('Standard', 3400)]);
    const shillong = await hotel('Pine Hill Hotel', meghalaya, 'Shillong', 3, [room('Deluxe', 3100)]);
    const cherra = await hotel('Cherrapunji Cloud Inn', meghalaya, 'Cherrapunji', 3, [room('Standard', 2800)]);
    const dawki = await hotel('Dawki Riverside Homestay', meghalaya, 'Dawki', 2, [room('Cottage', 2200)]);
    await hotel('Mall Road Residency', manali, 'Manali', 4, [room('Deluxe', 4400), room('Family', 6000, 1400, 4)]);
    await hotel('Pine Forest Retreat', sikkim, 'Lachung', 3, [room('Deluxe', 3300)]);
    await hotel('Mount Siniolchu Hotel', sikkim, 'Lachung', 4, [room('Deluxe', 4700), room('Suite', 6800, 1600, 4)]);

    // --- Routes -----------------------------------------------------------------------------
    const route = (d: Row, from_point: string, to_point: string, distance_km: number, duration_hours: number, prices: object[]) =>
      ensure(RouteModel, { destination_id: d.id, from_point, to_point }, { distance_km, duration_hours, prices });
    const lehAirport = await route(ladakh, 'Leh Airport', 'Leh hotel', 6, 0.5, [price(sedan, 800), price(innova, 1200), price(tempo, 2000)]);
    const lehNubra = await route(ladakh, 'Leh', 'Nubra Valley via Khardung La', 120, 6, [price(innova, 7500), price(tempo, 11500)]);
    const nubraPangong = await route(ladakh, 'Nubra Valley', 'Pangong Lake', 160, 7, [price(innova, 8500), price(tempo, 12500)]);
    const pangongLeh = await route(ladakh, 'Pangong Lake', 'Leh', 160, 6.5, [price(innova, 8000), price(tempo, 12000)]);
    const cochinMunnar = await route(kerala, 'Cochin Airport', 'Munnar', 130, 4, [price(sedan, 4200), price(innova, 5800), price(tempo, 8500)]);
    const munnarThekkady = await route(kerala, 'Munnar', 'Thekkady', 110, 4, [price(sedan, 3600), price(innova, 5200)]);
    const thekkadyAlleppey = await route(kerala, 'Thekkady', 'Alleppey', 130, 4, [price(sedan, 3800), price(innova, 5400)]);
    const alleppeyKovalam = await route(kerala, 'Alleppey', 'Kovalam', 155, 4.5, [price(sedan, 4400), price(innova, 6200)]);
    const kovalamAirport = await route(kerala, 'Kovalam', 'Trivandrum Airport', 16, 0.75, [price(sedan, 1100), price(innova, 1600)]);
    await route(andaman, 'Port Blair Airport', 'Port Blair hotel', 5, 0.25, [price(sedan, 600), price(innova, 900)]);
    await route(andaman, 'Port Blair', 'Chidiya Tapu and Corbyn\'s Cove', 30, 4, [price(sedan, 1800), price(innova, 2600)]);
    const gauhatiShillong = await route(meghalaya, 'Guwahati Airport', 'Shillong', 100, 3, [price(sedan, 3200), price(innova, 4600), price(xuv, 5200)]);
    const shillongCherra = await route(meghalaya, 'Shillong', 'Cherrapunji', 56, 2, [price(sedan, 2400), price(innova, 3400)]);
    const cherraDawki = await route(meghalaya, 'Cherrapunji', 'Dawki and Mawlynnong', 95, 3.5, [price(sedan, 3400), price(innova, 4800)]);
    await route(meghalaya, 'Dawki', 'Guwahati Airport', 170, 5, [price(sedan, 5200), price(innova, 7400)]);
    await route(manali, 'Manali', 'Rohtang Pass (day trip)', 51, 6, [price(sedan, 3800), price(innova, 5600), price(bus, 11000)]);
    await route(sikkim, 'Gangtok', 'Lachung', 120, 5.5, [price(innova, 6800), price(tempo, 10500)]);

    // --- Activities -------------------------------------------------------------------------
    const act = (name: string, d: Row, rupees: number, duration_hours: number, description = '') =>
      ensure(ActivityModel, { name, destination_id: d.id }, { price_per_person_paise: R(rupees), duration_hours, description });
    const rafting = await act('Zanskar river rafting', ladakh, 2200, 3, 'Sangam to Nimmu stretch.');
    await act('Camel ride in Hunder', ladakh, 600, 1);
    await act('Magnetic Hill and Sangam visit', ladakh, 400, 3);
    const houseboatCruise = await act('Backwater houseboat day cruise', kerala, 1800, 6, 'Lunch included.');
    const kathakali = await act('Kathakali show', kerala, 500, 1.5);
    const spice = await act('Spice plantation walk', kerala, 400, 2);
    await act('Periyar boat ride', kerala, 450, 1.5);
    const scuba = await act('Scuba diving at Havelock', andaman, 3800, 2, 'Beginner dive with instructor.');
    const glass = await act('Glass bottom boat at Elephant Beach', andaman, 900, 2);
    await act('Light and sound show, Cellular Jail', andaman, 300, 1);
    const rootBridge = await act('Double Decker Root Bridge trek', meghalaya, 500, 4, 'About 3,500 steps each way.');
    const dawkiBoat = await act('Dawki boat ride', meghalaya, 700, 1);
    await act('Cave exploring at Mawsmai', meghalaya, 250, 1.5);

    // --- Customers and leads ----------------------------------------------------------------
    const people: [key: string, name: string, phone: string, city: string, email: string][] = [
      ['ishaan', 'Ishaan Khanna', '+919811100011', 'Delhi', 'ishaan.khanna@example.com'],
      ['jaya', 'Jaya Subramanian', '+919811100012', 'Bengaluru', ''],
      ['kabir', 'Kabir Malhotra', '+919811100013', 'Gurugram', 'kabir.m@example.com'],
      ['lata', 'Lata Deshpande', '+919811100014', 'Nagpur', ''],
      ['manish', 'Manish Agarwal', '+919811100015', 'Jaipur', 'manish.agarwal@example.com'],
      ['nisha', 'Nisha Thomas', '+919811100016', 'Thiruvananthapuram', ''],
      ['omkar', 'Omkar Joshi', '+919811100017', 'Pune', ''],
      ['pooja', 'Pooja Bhatt', '+919811100018', 'Lucknow', 'pooja.bhatt@example.com'],
      ['qasim', 'Qasim Ansari', '+919811100019', 'Bhopal', ''],
      ['riya', 'Riya Chatterjee', '+919811100020', 'Kolkata', 'riya.c@example.com'],
    ];
    const cust: Record<string, Row> = {};
    for (const [key, name, phone, city, email] of people) {
      cust[key] = await ensure(CustomerModel, { phone_e164: phone }, { name, city, email });
    }

    type L = [who: string, destination: string, nights: number, adults: number, children: number, budget: number, travelInDays: number, source: string, status: string, followUp: number | null, ageDays: number, notes: string[], lost?: string];
    const leads: L[] = [
      ['ishaan', 'Ladakh', 7, 2, 0, 150000, 70, 'website', 'new', 0, 0, ['Wants Leh, Nubra and Pangong. Travelling in July.']],
      ['jaya', 'Kerala', 6, 2, 1, 110000, 55, 'referral', 'contacted', 1, 2, ['Prefers a houseboat night.', 'Child is 6 years old.']],
      ['kabir', 'Andaman', 6, 2, 0, 135000, 80, 'facebook', 'quoted', 3, 5, ['Honeymoon. Wants scuba.', 'Quote shared on WhatsApp.']],
      ['lata', 'Meghalaya', 5, 4, 0, 95000, 35, 'phone', 'negotiating', 1, 8, ['Family of four.', 'Asking for a lower price on hotels.']],
      ['manish', 'Sikkim', 6, 2, 2, 120000, 28, 'walk_in', 'won', null, 15, ['Confirmed. Advance paid in cash.']],
      ['nisha', 'Kerala', 4, 2, 0, 70000, 18, 'whatsapp', 'contacted', -1, 3, ['Wants Munnar and Alleppey only.']],
      ['omkar', 'Manali', 5, 6, 0, 130000, 22, 'website', 'quoted', 2, 6, ['Group of six friends. Needs a Tempo Traveller.']],
      ['pooja', 'Ladakh', 8, 2, 0, 165000, 95, 'referral', 'new', 2, 1, []],
      ['qasim', 'Andaman', 5, 3, 0, 100000, 60, 'phone', 'lost', null, 20, ['Went with a local operator.'], 'Chose another agency'],
      ['riya', 'Meghalaya', 4, 2, 0, 60000, 40, 'facebook', 'won', null, 12, ['Confirmed. Itinerary approved.']],
      ['ishaan', 'Kerala', 5, 2, 0, 80000, 110, 'website', 'new', 5, 0, []],
      ['kabir', 'Sikkim', 5, 2, 0, 75000, 65, 'whatsapp', 'lost', null, 25, [], 'Dates did not work out'],
    ];
    for (const [who, destination, nights, adults, children, budget, travelInDays, source, status, followUp, ageDays, notes, lost] of leads.sort((a, b) => b[10] - a[10])) {
      const customer = cust[who]!;
      const exists = await LeadModel.findOne({ customer_id: customer.id, destination });
      if (exists) continue;
      const created = days(-ageDays);
      const entries = notes.map((text, i) => ({ kind: 'note' as const, text, by_name: 'Demo user', at: new Date(created.getTime() + (i + 1) * 3_600_000) }));
      if (status !== 'new') entries.push({ kind: 'status' as const, text: `Status: new → ${status}`, by_name: 'Demo user', at: new Date(created.getTime() + 5 * 3_600_000) });
      await LeadModel.create({
        code: await nextCode('lead', 'L'), customer_id: customer.id, destination, nights, adults, children,
        budget_paise: R(budget), travel_date: dateOnly(travelInDays), source, status, lost_reason: lost ?? '',
        assigned_to: ownerId, next_follow_up_at: followUp === null ? null : days(followUp), created_by: ownerId,
        notes: entries, createdAt: created, updatedAt: created,
      });
    }

    // --- Itineraries ------------------------------------------------------------------------
    const day = (title: string, stay_point: string, route_ids: string[] = [], activity_ids: string[] = [], description = '') =>
      ({ title, description, stay_point, route_ids, activity_ids });
    const stays = (h: Row, room_name: string, nights: number[]) => nights.map((d) => ({ day: d, hotel_id: h.id, room_name, meal_plan: 'cp' }));
    const base = { created_by: ownerId, vehicle_count: 1, pricing_mode: 'auto', markup_percent: 15, gst_percent: 5, discount_paise: 0, notes: '', children_with_bed: 0, children_no_bed: 0 };
    const trips = [
      { ...base, title: 'Ladakh 6N for Ishaan Khanna', status: 'draft', customer_name: 'Ishaan Khanna', customer_phone: '+919811100011', destination_id: ladakh.id, vehicle_id: innova.id, start_date: dateOnly(70), nights: 6, adults: 2, rooms: 1,
        days: [day('Arrival in Leh', 'Leh', [lehAirport.id], [], 'Rest day to adjust to the altitude.'), day('Leh local', 'Leh'), day('Leh to Nubra', 'Nubra Valley', [lehNubra.id]), day('Nubra to Pangong', 'Pangong', [nubraPangong.id]), day('Pangong to Leh', 'Leh', [pangongLeh.id]), day('Rafting and sightseeing', 'Leh', [], [rafting.id]), day('Departure', '')],
        options: [{ name: 'Standard', markup_percent: null, stays: [...stays(leh, 'Deluxe', [1, 2, 5, 6]), ...stays(nubra, 'Swiss tent', [3]), ...stays(pangong, 'Camp tent', [4])] }] },
      { ...base, title: 'Kerala 5N for Jaya Subramanian', status: 'shared', customer_name: 'Jaya Subramanian', customer_phone: '+919811100012', destination_id: kerala.id, vehicle_id: innova.id, start_date: dateOnly(55), nights: 5, adults: 2, children_with_bed: 1, rooms: 1,
        days: [day('Arrival and Munnar', 'Munnar', [cochinMunnar.id]), day('Munnar sightseeing', 'Munnar', [], [spice.id]), day('To Thekkady', 'Thekkady', [munnarThekkady.id]), day('To Alleppey', 'Alleppey', [thekkadyAlleppey.id], [houseboatCruise.id]), day('Alleppey to Kovalam', 'Kovalam', [alleppeyKovalam.id], [kathakali.id]), day('Departure', '', [kovalamAirport.id])],
        options: [
          { name: 'Comfort', markup_percent: null, stays: [...stays(munnar, 'Deluxe', [1, 2]), ...stays(thekkady, 'Deluxe', [3]), ...stays(alleppey, 'Standard', [4]), ...stays(kovalam, 'Garden view', [5])] },
          { name: 'Premium', markup_percent: null, stays: [...stays(munnar, 'Premium', [1, 2]), ...stays(thekkady, 'Deluxe', [3]), ...stays(houseboat, 'Houseboat cabin', [4]), ...stays(kovalam, 'Sea view', [5])] },
        ] },
      { ...base, title: 'Andaman 5N for Kabir Malhotra', status: 'shared', customer_name: 'Kabir Malhotra', customer_phone: '+919811100013', destination_id: andaman.id, vehicle_id: sedan.id, start_date: dateOnly(80), nights: 5, adults: 2, rooms: 1,
        days: [day('Arrival in Port Blair', 'Port Blair'), day('To Havelock', 'Havelock'), day('Elephant Beach', 'Havelock', [], [glass.id]), day('Scuba and Radhanagar Beach', 'Havelock', [], [scuba.id]), day('To Neil Island', 'Neil Island'), day('Departure', '')],
        options: [{ name: 'Standard', markup_percent: null, stays: [...stays(portBlair, 'Deluxe', [1]), ...stays(havelock, 'Garden cottage', [2, 3, 4]), ...stays(neil, 'Standard', [5])] }] },
      { ...base, title: 'Meghalaya 4N for Riya Chatterjee', status: 'approved', customer_name: 'Riya Chatterjee', customer_phone: '+919811100020', destination_id: meghalaya.id, vehicle_id: sedan.id, start_date: dateOnly(40), nights: 4, adults: 2, rooms: 1,
        days: [day('Arrival and Shillong', 'Shillong', [gauhatiShillong.id]), day('To Cherrapunji', 'Cherrapunji', [shillongCherra.id], [rootBridge.id]), day('Dawki and Mawlynnong', 'Dawki', [cherraDawki.id], [dawkiBoat.id]), day('Back to Shillong', 'Shillong'), day('Departure', '')],
        options: [{ name: 'Standard', markup_percent: null, stays: [...stays(shillong, 'Deluxe', [1, 4]), ...stays(cherra, 'Standard', [2]), ...stays(dawki, 'Cottage', [3])] }] },
      { ...base, title: 'Meghalaya 5N family trip', status: 'draft', customer_name: 'Lata Deshpande', customer_phone: '+919811100014', destination_id: meghalaya.id, vehicle_id: innova.id, start_date: dateOnly(35), nights: 5, adults: 4, rooms: 2,
        days: [day('Arrival', 'Shillong', [gauhatiShillong.id]), day('Shillong local', 'Shillong'), day('To Cherrapunji', 'Cherrapunji', [shillongCherra.id]), day('Root bridge trek', 'Cherrapunji', [], [rootBridge.id]), day('Dawki', 'Dawki', [cherraDawki.id], [dawkiBoat.id]), day('Departure', '')],
        options: [{ name: 'Standard', markup_percent: null, stays: [...stays(shillong, 'Deluxe', [1, 2]), ...stays(cherra, 'Standard', [3, 4]), ...stays(dawki, 'Cottage', [5])] }] },
    ];
    for (const t of trips) {
      if (await ItineraryModel.findOne({ title: t.title })) continue;
      await ItineraryModel.create({ ...t, code: await nextCode('itinerary', 'IT') });
    }
  });
}

async function main(): Promise<void> {
  if (env.NODE_ENV === 'production') throw new Error('Refusing to seed in production');
  if (!env.MONGO_URI) throw new Error('MONGO_URI is not set');
  await mongoose.connect(env.MONGO_URI);
  const org = await OrganizationModel.findOne({ name: 'Himalaya Escapes' });
  if (!org) throw new Error('No "Himalaya Escapes" agency found. Run `pnpm seed` first.');
  const owner = await UserModel.findOne({ phone_e164: '+919000000001' });
  if (!owner) throw new Error('Owner user +919000000001 not found.');
  await seedMore(org.id as string, owner.id as string);
  console.log('Added more data to Himalaya Escapes (existing rows were left alone).');
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
