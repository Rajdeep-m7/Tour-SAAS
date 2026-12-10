import { AppError } from '@/shared/errors/AppError';
import { normalizePhone } from '@/shared/phone';
import type { Customer, CustomerPatch } from '../../domain/customer.entity';
import type { CustomerRepositoryPort } from '../../domain/customer.repository.port';

export interface CustomerInput {
  name: string;
  phone: string;
  email?: string;
  city?: string;
  notes?: string;
}

export class CreateCustomerUseCase {
  constructor(private readonly customers: CustomerRepositoryPort) {}

  /** Refuses a phone number that is already a customer, naming the existing one. */
  async execute(input: CustomerInput): Promise<Customer> {
    const phone = normalizePhone(input.phone);
    const existing = await this.customers.findByPhone(phone);
    if (existing) throw AppError.conflict(`${existing.name} already has this number`, 'CUSTOMER_EXISTS');
    return this.customers.create({
      name: input.name,
      phone,
      email: input.email ?? '',
      city: input.city ?? '',
      notes: input.notes ?? '',
    });
  }
}

export class FindOrCreateCustomerUseCase {
  constructor(private readonly customers: CustomerRepositoryPort) {}

  /** Same number, same customer. Existing details are never overwritten. */
  async execute(input: CustomerInput): Promise<Customer> {
    const phone = normalizePhone(input.phone);
    const existing = await this.customers.findByPhone(phone);
    if (existing) return existing;
    try {
      return await this.customers.create({
        name: input.name,
        phone,
        email: input.email ?? '',
        city: input.city ?? '',
        notes: input.notes ?? '',
      });
    } catch (err) {
      // Two requests added the same number at once: use the one that won.
      const winner = await this.customers.findByPhone(phone);
      if (winner) return winner;
      throw err;
    }
  }
}

export class ListCustomersUseCase {
  constructor(private readonly customers: CustomerRepositoryPort) {}
  execute(opts: { q?: string; page: number; limit: number }) {
    return this.customers.list(opts);
  }
}

export class GetCustomerUseCase {
  constructor(private readonly customers: CustomerRepositoryPort) {}
  async execute(id: string): Promise<Customer> {
    const c = await this.customers.findById(id);
    if (!c) throw AppError.notFound('Customer not found');
    return c;
  }
}

export class UpdateCustomerUseCase {
  constructor(private readonly customers: CustomerRepositoryPort) {}
  async execute(id: string, patch: CustomerPatch): Promise<Customer> {
    const c = await this.customers.update(id, patch);
    if (!c) throw AppError.notFound('Customer not found');
    return c;
  }
}
