import type { Customer, CustomerPatch, NewCustomer } from './customer.entity';

/** Customers of the agency in the current request. Tenant scoping is the adapter's job. */
export interface CustomerRepositoryPort {
  /** Throws a duplicate error if the phone is already on file; callers check first. */
  create(c: NewCustomer): Promise<Customer>;
  findById(id: string): Promise<Customer | null>;
  findByIds(ids: string[]): Promise<Customer[]>;
  findByPhone(phone: string): Promise<Customer | null>;
  /** Newest first. `q` matches name, phone, email or city. */
  list(opts: { q?: string; page: number; limit: number }): Promise<{ items: Customer[]; total: number }>;
  /** Ids of customers matching `q`, for other modules' searches. Capped. */
  searchIds(q: string, cap?: number): Promise<string[]>;
  update(id: string, patch: CustomerPatch): Promise<Customer | null>;
}
