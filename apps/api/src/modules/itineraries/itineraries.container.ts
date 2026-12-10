import type { RequestHandler, Router } from 'express';
import type { CataloguePublicContract } from '@/modules/catalogue/catalogue.public';
import type { LeadsPublicContract } from '@/modules/leads/leads.public';
import type { SettingsPublicContract } from '@/modules/settings/settings.public';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import { ProposalService } from './application/services/proposalService';
import { ItineraryService } from './application/services/itineraryService';
import {
  CreateItineraryUseCase, DeleteItineraryUseCase, GetItineraryUseCase, ListItinerariesUseCase, PreviewItineraryUseCase, PriceItineraryUseCase, ShareItineraryUseCase, SharedProposalUseCases, UpdateItineraryUseCase,
} from './application/usecases/itineraries.usecases';
import { MongoItineraryRepository } from './infrastructure/mongoItinerary.adapter';
import { buildItinerariesRouter, buildSharedProposalRouter } from './interface/itineraries.route';
import type { ItinerariesPublicContract } from './itineraries.public';

export interface ItinerariesDeps {
  catalogue: CataloguePublicContract;
  leads: LeadsPublicContract;
  organizations: OrganizationsPublicContract;
  settings: SettingsPublicContract;
  authenticate: RequestHandler;
}
export interface ItinerariesContainer {
  contract: ItinerariesPublicContract;
  buildRouter: () => Router;
  /** The customer's share link (no login). Mounted at /api/share. */
  buildSharedRouter: () => Router;
}

export function buildItinerariesContainer({ catalogue, leads, organizations, settings, authenticate }: ItinerariesDeps): ItinerariesContainer {
  const repo = new MongoItineraryRepository();
  const svc = new ItineraryService(catalogue);
  const proposal = new ProposalService(svc, catalogue, settings);
  const deps = {
    create: new CreateItineraryUseCase(repo, svc, organizations, leads),
    list: new ListItinerariesUseCase(repo, svc),
    get: new GetItineraryUseCase(repo, svc),
    update: new UpdateItineraryUseCase(repo, svc, leads),
    remove: new DeleteItineraryUseCase(repo),
    price: new PriceItineraryUseCase(svc),
    preview: new PreviewItineraryUseCase(repo, proposal),
    share: new ShareItineraryUseCase(repo),
  };
  const shared = new SharedProposalUseCases(repo, proposal);
  const contract: ItinerariesPublicContract = {
    async countByStatus(actor) {
      const c = await repo.countByStatus(actor.role === 'sales' ? actor.userId : undefined);
      return { draft: c.draft ?? 0, shared: c.shared ?? 0, changes_requested: c.changes_requested ?? 0, approved: c.approved ?? 0 };
    },
    async listAnswers(actor, since, limit) {
      const rows = await repo.listAnsweredSince(since, actor.role === 'sales' ? actor.userId : undefined, limit);
      return rows.flatMap((s) =>
        s.response ? [{ id: s.id, code: s.code, customer_name: s.customer_name, action: s.response.action, option_name: s.response.option_name, message: s.response.message, at: s.response.at }] : [],
      );
    },
    async getTripForBooking(actor, id) {
      const s = await repo.findById(id);
      if (!s || (actor.role === 'sales' && s.createdBy !== actor.userId)) return null;
      const d = await svc.detail(s);
      const idx = s.options.length === 1 ? 0 : s.options.findIndex((o) => o.name === s.response?.option_name);
      const end = s.start_date ? new Date(`${s.start_date}T00:00:00Z`) : null;
      end?.setUTCDate(end.getUTCDate() + s.nights);
      return {
        id: s.id, code: s.code, title: s.title, status: s.status, customer_name: s.customer_name, customer_phone: s.customer_phone,
        destination_name: d.destination_name, start_date: s.start_date, end_date: end ? end.toISOString().slice(0, 10) : null,
        nights: s.nights, adults: s.adults, children: s.children_with_bed + s.children_no_bed,
        option_name: idx >= 0 ? (s.options[idx]?.name ?? null) : null,
        total_paise: idx >= 0 ? (d.quote.options[idx]?.total_paise ?? 0) : 0,
        owner_id: s.createdBy,
      };
    },
  };
  return { contract, buildRouter: () => buildItinerariesRouter(deps, authenticate), buildSharedRouter: () => buildSharedProposalRouter(shared) };
}
