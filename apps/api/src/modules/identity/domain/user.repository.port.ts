import type { User } from './user.entity';

export interface UserRepositoryPort {
  findById(id: string): Promise<User | null>;
  findByIds(ids: string[]): Promise<User[]>;
  findByPhone(phone: string): Promise<User | null>;
  /** Returns the person with this number, creating them if new. Safe to call twice at once. */
  upsertByPhone(phone: string): Promise<User>;
  markLoggedIn(id: string, at: Date): Promise<void>;
}
