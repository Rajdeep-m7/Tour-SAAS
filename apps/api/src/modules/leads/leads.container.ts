import type { RequestHandler, Router } from 'express';
import type { CustomersPublicContract } from '@/modules/customers/customers.public';
import { AppError } from '@/shared/errors/AppError';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import type { IdentityPublicContract } from '@/modules/identity/identity.public';
import { LeadPresenter } from './application/services/leadPresenter';
import { MemberDirectory } from './application/services/memberDirectory';
import {
  AddLeadNoteUseCase,
  ChangeLeadStatusUseCase,
  CreateLeadUseCase,
  DeleteLeadUseCase,
  GetLeadSummaryUseCase,
  GetLeadUseCase,
  ListLeadsUseCase,
  UpdateLeadUseCase,
} from './application/usecases/leads.usecases';
import { MongoLeadRepository } from './infrastructure/mongoLead.adapter';
import { buildLeadsRouter } from './interface/leads.route';
import type { LeadsPublicContract } from './leads.public';

export interface LeadsDeps {
  customers: CustomersPublicContract;
  identity: IdentityPublicContract;
  organizations: OrganizationsPublicContract;
  authenticate: RequestHandler;
}

export interface LeadsContainer {
  contract: LeadsPublicContract;
  buildRouter: () => Router;
}

export function buildLeadsContainer({ customers, identity, organizations, authenticate }: LeadsDeps): LeadsContainer {
  const repo = new MongoLeadRepository();
  const members = new MemberDirectory(identity);
  const presenter = new LeadPresenter(customers, members);
  const summary = new GetLeadSummaryUseCase(repo);

  const deps = {
    create: new CreateLeadUseCase(repo, customers, members, presenter, organizations),
    list: new ListLeadsUseCase(repo, customers, presenter),
    get: new GetLeadUseCase(repo, presenter),
    update: new UpdateLeadUseCase(repo, members, presenter),
    changeStatus: new ChangeLeadStatusUseCase(repo, members, presenter),
    addNote: new AddLeadNoteUseCase(repo, members, presenter),
    remove: new DeleteLeadUseCase(repo),
    summary,
  };

  return {
    contract: {
      summary: (actor) => summary.execute(actor),
      findVisible: async (actor, id) => {
        try {
          const lead = await deps.get.execute(actor, id);
          return { id: lead.id, code: lead.code, customer: { name: lead.customer.name, phone: lead.customer.phone }, destination: lead.destination };
        } catch (err) {
          if (err instanceof AppError && err.statusCode === 404) return null;
          throw err;
        }
      },
    },
    buildRouter: () => buildLeadsRouter(deps, authenticate),
  };
}
