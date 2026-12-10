/** A person, identified by mobile number. One person can belong to several agencies. */
export interface User {
  id: string;
  phone: string;
  name: string | null;
  status: 'active' | 'disabled';
  lastLoginAt: Date | null;
}
