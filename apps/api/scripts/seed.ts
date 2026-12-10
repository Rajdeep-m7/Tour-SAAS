/**
 * Wipes the database named in MONGO_URI and fills it with demo agencies, people and data.
 *
 *   pnpm --filter @toursaas/api seed
 *
 * Demo only: refuses to run when NODE_ENV=production. Add each new module's demo data at the
 * bottom of `seedData` as its slice is built.
 */
import mongoose from 'mongoose';
import type { RoleKey } from '@toursaas/contracts';
import { env } from '@/config/env';
import { MembershipModel } from '@/modules/identity/infrastructure/membership.schema';
import { MongoMembershipRepository } from '@/modules/identity/infrastructure/mongoMembership.adapter';
import { OtpModel } from '@/modules/identity/infrastructure/otp.schema';
import { UserModel } from '@/modules/identity/infrastructure/user.schema';
import { OrganizationModel } from '@/modules/organizations/infrastructure/organization.schema';
import { makeSlug } from '@/modules/organizations/application/services/slug';
import type { AgencyProfileFields } from '@/modules/settings/domain/agencyProfile.entity';
import { AgencyProfileModel } from '@/modules/settings/infrastructure/agencyProfile.schema';
import { CustomerModel } from '@/modules/customers/infrastructure/customer.schema';
import { LeadModel } from '@/modules/leads/infrastructure/lead.schema';
import { withTenant } from '@/shared/tenant/context';
import { Counter } from '@/shared/tenant/sequence';
import { ActivityModel, DestinationModel, HotelModel, RouteModel, VehicleModel } from '@/modules/catalogue/infrastructure/catalogue.schemas';
import { ItineraryModel } from '@/modules/itineraries/infrastructure/itinerary.schema';
import { seedCatalogue } from './seed-catalogue';
import { seedCrm } from './seed-crm';

interface Person {
  phone: string;
  name: string;
}
interface Agency {
  name: string;
  plan: 'free' | 'individual' | 'enterprise';
  /** Paid days left from today; omit on Free. */
  paidDays?: number;
  profile?: Partial<AgencyProfileFields>;
  members: { person: Person; role: RoleKey }[];
}

const P = {
  rajdeep: { phone: '+919000000001', name: 'Rajdeep Mukherjee' },
  anita: { phone: '+919000000002', name: 'Anita Sharma' },
  rahul: { phone: '+919000000003', name: 'Rahul Das' },
  meera: { phone: '+919000000004', name: 'Meera Nair' },
  karan: { phone: '+919000000005', name: 'Karan Mehta' },
  sneha: { phone: '+919000000006', name: 'Sneha Pillai' },
} satisfies Record<string, Person>;

const AGENCIES: Agency[] = [
  {
    name: 'Himalaya Escapes',
    plan: 'individual',
    paidDays: 30,
    profile: {
      phone: '+91 98300 11122',
      email: 'hello@himalayaescapes.example',
      address: '12 Park Street, Kolkata 700016',
      website: 'https://himalayaescapes.example',
      brand_color: '#0F62AB',
      tax_label: 'GST',
      tax_id: '19ABCDE1234F1Z5',
      bank_name: 'State Bank of India',
      account_holder: 'Himalaya Escapes',
      account_number: '31234567890',
      ifsc: 'SBIN0001234',
      upi_id: 'himalaya@sbi',
      inclusions: 'Accommodation on twin sharing\nDaily breakfast and dinner\nPrivate cab for all transfers and sightseeing\nAll permits',
      exclusions: 'Airfare and train fare\nLunch\nPersonal expenses\nAnything not listed under inclusions',
      terms: '50% advance to confirm. Balance 15 days before departure.\nRates are subject to change until booking is confirmed.',
      cancellation_policy: '30+ days before: 90% refund\n15 to 29 days: 50% refund\nWithin 15 days: no refund',
    },
    members: [
      { person: P.rajdeep, role: 'owner' },
      { person: P.anita, role: 'admin' },
      { person: P.rahul, role: 'sales' },
      { person: P.meera, role: 'operations' },
      { person: P.karan, role: 'accounts' },
    ],
  },
  {
    name: 'Coastal Holidays',
    plan: 'free',
    members: [
      { person: P.sneha, role: 'owner' },
      // Rahul belongs to both agencies: signing in as him shows the "choose agency" screen.
      { person: P.rahul, role: 'sales' },
    ],
  },
];

async function seedData(): Promise<void> {
  const memberships = new MongoMembershipRepository();
  const userIds = new Map<string, string>();

  for (const agency of AGENCIES) {
    const org = await OrganizationModel.create({
      name: agency.name,
      slug: makeSlug(agency.name),
      plan_key: agency.plan,
      plan_ends_at: agency.paidDays ? new Date(Date.now() + agency.paidDays * 86_400_000) : null,
    });
    if (agency.profile) {
      await withTenant(org.id as string, () => AgencyProfileModel.create(agency.profile));
    }
    for (const { person, role } of agency.members) {
      let id = userIds.get(person.phone);
      if (!id) {
        const user = await UserModel.create({ phone_e164: person.phone, name: person.name });
        id = user.id as string;
        userIds.set(person.phone, id);
      }
      await memberships.create({ orgId: org.id as string, userId: id, role });
    }
    const ownerPhone = agency.members.find((m) => m.role === 'owner')!.person.phone;
    await seedCrm(org.id as string, agency.name, userIds, userIds.get(ownerPhone)!);
    await seedCatalogue(org.id as string, agency.name, userIds.get(ownerPhone)!);
  }
  // Data for later slices (itineraries, bookings) is added here as each slice lands.
}

async function main(): Promise<void> {
  if (env.NODE_ENV === 'production') throw new Error('Refusing to seed in production');
  if (!env.MONGO_URI) throw new Error('MONGO_URI is not set');
  await mongoose.connect(env.MONGO_URI);
  const name = mongoose.connection.name;
  await mongoose.connection.dropDatabase();
  console.log(`Dropped database "${name}"`);
  // A dropped database loses its indexes; rebuild the unique ones before inserting.
  await Promise.all([OrganizationModel, UserModel, MembershipModel, OtpModel, AgencyProfileModel, CustomerModel, LeadModel, Counter, DestinationModel, HotelModel, VehicleModel, RouteModel, ActivityModel, ItineraryModel].map((m) => m.syncIndexes()));
  await seedData();

  console.log('Seeded. Sign in with any of these numbers (code prints in the API terminal):');
  for (const a of AGENCIES) {
    console.log(`\n  ${a.name} (${a.plan})`);
    for (const m of a.members) console.log(`    ${m.person.phone.padEnd(14)} ${m.role.padEnd(11)} ${m.person.name}`);
  }
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
