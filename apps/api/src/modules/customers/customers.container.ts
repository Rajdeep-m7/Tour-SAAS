import type { RequestHandler, Router } from 'express';
import {
  CreateCustomerUseCase,
  FindOrCreateCustomerUseCase,
  GetCustomerUseCase,
  ListCustomersUseCase,
  UpdateCustomerUseCase,
} from './application/usecases/customers.usecases';
import type { Customer } from './domain/customer.entity';
import type { CustomerSummary, CustomersPublicContract } from './customers.public';
import { MongoCustomerRepository } from './infrastructure/mongoCustomer.adapter';
import { buildCustomersRouter } from './interface/customers.route';

export interface CustomersDeps {
  authenticate: RequestHandler;
}

export interface CustomersContainer {
  contract: CustomersPublicContract;
  buildRouter: () => Router;
}

const summary = (c: Customer): CustomerSummary => ({ id: c.id, name: c.name, phone: c.phone });

export function buildCustomersContainer({ authenticate }: CustomersDeps): CustomersContainer {
  const repo = new MongoCustomerRepository();
  const create = new CreateCustomerUseCase(repo);
  const findOrCreate = new FindOrCreateCustomerUseCase(repo);
  const list = new ListCustomersUseCase(repo);
  const get = new GetCustomerUseCase(repo);
  const update = new UpdateCustomerUseCase(repo);

  return {
    contract: {
      findOrCreate: async (input) => summary(await findOrCreate.execute(input)),
      getById: async (id) => {
        const c = await repo.findById(id);
        return c ? summary(c) : null;
      },
      getMany: async (ids) => (await repo.findByIds(ids)).map(summary),
      searchIds: (q) => repo.searchIds(q),
    },
    buildRouter: () => buildCustomersRouter({ create, list, get, update }, authenticate),
  };
}
