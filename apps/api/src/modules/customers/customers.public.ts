export interface CustomerSummary {
  id: string;
  name: string;
  phone: string;
}

/** The only thing another module may import from `customers/`. Call inside an authenticated request. */
export interface CustomersPublicContract {
  /** Same phone number, same customer. Existing details are kept as they are. */
  findOrCreate(input: { name: string; phone: string; email?: string }): Promise<CustomerSummary>;
  getById(id: string): Promise<CustomerSummary | null>;
  /** Unknown ids are simply absent. */
  getMany(ids: string[]): Promise<CustomerSummary[]>;
  /** Ids of customers whose name, phone, email or city match. */
  searchIds(q: string): Promise<string[]>;
}
