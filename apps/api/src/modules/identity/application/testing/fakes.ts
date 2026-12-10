import type { OrganizationsPublicContract, OrganizationSummary } from '@/modules/organizations/organizations.public';
import type { CodeHasherPort } from '../../domain/codeHasher.port';
import type { Membership, NewMembership } from '../../domain/membership.entity';
import type { MembershipRepositoryPort } from '../../domain/membership.repository.port';
import type { OtpRecord } from '../../domain/otp.entity';
import type { OtpRepositoryPort } from '../../domain/otp.repository.port';
import type { OtpSenderPort } from '../../domain/otpSender.port';
import type { SessionClaims, TicketPurpose, TokenSignerPort } from '../../domain/tokenSigner.port';
import type { User } from '../../domain/user.entity';
import type { UserRepositoryPort } from '../../domain/user.repository.port';

let nextId = 1;
const id = () => String(nextId++).padStart(24, '0');

/** Remembers the last code sent to each number. */
export class MemoryOtpSender implements OtpSenderPort {
  readonly sent = new Map<string, string>();
  async sendCode(phoneE164: string, code: string): Promise<void> {
    this.sent.set(phoneE164, code);
  }
}

export class FakeUsers implements UserRepositoryPort {
  readonly rows: User[] = [];
  async findById(i: string) { return this.rows.find((u) => u.id === i) ?? null; }
  async findByIds(ids: string[]) { return this.rows.filter((u) => ids.includes(u.id)); }
  async findByPhone(p: string) { return this.rows.find((u) => u.phone === p) ?? null; }
  async upsertByPhone(p: string) {
    const found = await this.findByPhone(p);
    if (found) return found;
    const u: User = { id: id(), phone: p, name: null, status: 'active', lastLoginAt: null };
    this.rows.push(u);
    return u;
  }
  readonly loggedIn: string[] = [];
  async markLoggedIn(i: string) { this.loggedIn.push(i); }
}

export class FakeMemberships implements MembershipRepositoryPort {
  readonly rows: Membership[] = [];
  /** Set to make the next create() fail, to test undoing a half-made sign-up. */
  failNextCreate = false;
  async create(m: NewMembership) {
    if (this.failNextCreate) { this.failNextCreate = false; throw new Error('boom'); }
    const row: Membership = { id: id(), orgId: m.orgId, userId: m.userId, role: m.role, status: 'active' };
    this.rows.push(row);
    return row;
  }
  async findActive(userId: string, orgId: string) {
    return this.rows.find((r) => r.userId === userId && r.orgId === orgId && r.status === 'active') ?? null;
  }
  async findActiveAcrossAgencies(userId: string) { return this.rows.filter((r) => r.userId === userId && r.status === 'active'); }
  currentOrgId: string | null = null;
  async listInCurrentAgency() { return this.rows.filter((r) => r.orgId === this.currentOrgId); }
  async setStatusInAgency(orgId: string, userId: string, status: 'active' | 'disabled') {
    const r = this.rows.find((x) => x.orgId === orgId && x.userId === userId);
    if (!r) return false;
    r.status = status;
    return true;
  }
  async setRoleInAgency(orgId: string, userId: string, role: Membership['role']) {
    const r = this.rows.find((x) => x.orgId === orgId && x.userId === userId);
    if (!r) return false;
    r.role = role;
    return true;
  }
  async listInAgency(orgId: string) { return this.rows.filter((r) => r.orgId === orgId); }
  async lastLoginByAgency() { return {}; }
  async countAllActive() { return this.rows.filter((r) => r.status === 'active').length; }
  async countActiveByAgency(orgIds: string[]) {
    const out: Record<string, number> = {};
    for (const r of this.rows) if (r.status === 'active' && orgIds.includes(r.orgId)) out[r.orgId] = (out[r.orgId] ?? 0) + 1;
    return out;
  }
  async deleteAllInAgency(orgId: string) {
    for (let i = this.rows.length - 1; i >= 0; i--) if (this.rows[i]!.orgId === orgId) this.rows.splice(i, 1);
  }
}

export class FakeOtps implements OtpRepositoryPort {
  readonly rows = new Map<string, OtpRecord>();
  async findByPhone(p: string) { return this.rows.get(p) ?? null; }
  async save(c: { phone: string; codeHash: string; createdAt: Date; expiresAt: Date }) {
    this.rows.set(c.phone, { id: id(), phone: c.phone, codeHash: c.codeHash, attempts: 0, createdAt: c.createdAt, expiresAt: c.expiresAt });
  }
  async registerAttempt(phone: string, now: Date, max: number) {
    const r = this.rows.get(phone);
    if (!r || r.expiresAt <= now || r.attempts >= max) return null;
    r.attempts += 1;
    return { ...r };
  }
  async consume(recordId: string, hash: string) {
    for (const [phone, r] of this.rows) {
      if (r.id === recordId && r.codeHash === hash) { this.rows.delete(phone); return true; }
    }
    return false;
  }
}

export class FakeHasher implements CodeHasherPort {
  hash(phone: string, code: string) { return `h(${phone}:${code})`; }
  matches(phone: string, code: string, stored: string) { return this.hash(phone, code) === stored; }
}

/** Tokens that are just readable strings, so tests can see what was signed. */
export class FakeTokens implements TokenSignerPort {
  readonly sessionTtlSeconds = 60;
  async signSession(c: SessionClaims) { return `session|${c.userId}|${c.orgId}`; }
  async verifySession(t: string): Promise<SessionClaims> {
    const [kind, userId, orgId] = t.split('|');
    if (kind !== 'session' || !userId || !orgId) throw new Error('bad token');
    return { userId, orgId };
  }
  async signTicket(purpose: TicketPurpose, claims: Record<string, string>) { return `ticket|${purpose}|${JSON.stringify(claims)}`; }
  async verifyTicket(t: string, purpose: TicketPurpose) {
    const [kind, p, json] = t.split('|');
    if (kind !== 'ticket' || p !== purpose || !json) throw new Error('bad ticket');
    return JSON.parse(json) as Record<string, string>;
  }
}

export class FakeOrganizations implements OrganizationsPublicContract {
  readonly rows: OrganizationSummary[] = [];
  async create(name: string) {
    const o: OrganizationSummary = { id: id(), name, plan: 'free', planEndsAt: null, status: 'active', codePrefix: null, createdAt: new Date(), adminNote: null, limitOverrides: { itinerariesPerMonth: null, members: null } };
    this.rows.push(o);
    return o;
  }
  async list(_q: object, page: number, limit: number) {
    return { items: this.rows.slice((page - 1) * limit, page * limit), total: this.rows.length };
  }
  async setPlan(i: string, plan: OrganizationSummary['plan'], endsAt: Date | null) {
    const o = this.rows.find((r) => r.id === i);
    if (o) { o.plan = plan; o.planEndsAt = endsAt; }
  }
  async counts() {
    const byStatus = { active: 0, suspended: 0 };
    const byPlan = { free: 0, individual: 0, enterprise: 0 };
    for (const o of this.rows) { byStatus[o.status] += 1; byPlan[o.plan] += 1; }
    return { total: this.rows.length, byStatus, byPlan };
  }
  async countCreatedSince(since: Date) { return this.rows.filter((o) => o.createdAt >= since).length; }
  async setLimitOverrides(i: string, limitOverrides: OrganizationSummary['limitOverrides']) {
    const o = this.rows.find((r) => r.id === i);
    if (o) o.limitOverrides = limitOverrides;
  }
  async setAdminNote(i: string, note: string | null) {
    const o = this.rows.find((r) => r.id === i);
    if (o) o.adminNote = note;
  }
  async setStatus(i: string, status: OrganizationSummary['status']) {
    const o = this.rows.find((r) => r.id === i);
    if (o) o.status = status;
  }
  async getById(i: string) { return this.rows.find((o) => o.id === i) ?? null; }
  async findActiveByIds(ids: string[]) { return this.rows.filter((o) => ids.includes(o.id) && o.status === 'active'); }
  async rename(i: string, name: string) {
    const o = this.rows.find((r) => r.id === i);
    if (o) o.name = name;
  }
  async getCodePrefix() { return 'AG'; }
  async remove(i: string) {
    const idx = this.rows.findIndex((o) => o.id === i);
    if (idx >= 0) this.rows.splice(idx, 1);
  }
}
