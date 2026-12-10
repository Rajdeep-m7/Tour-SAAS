export interface Customer {
  id: string;
  name: string;
  /** Canonical form, e.g. +919876543210. The customer's identity inside an agency. */
  phone: string;
  email: string;
  city: string;
  notes: string;
  createdAt: Date;
}

export interface NewCustomer {
  name: string;
  phone: string;
  email: string;
  city: string;
  notes: string;
}

export type CustomerPatch = Partial<Pick<Customer, 'name' | 'email' | 'city' | 'notes'>>;
