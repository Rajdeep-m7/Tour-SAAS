import type { AgencyProfileDto, UpdateAgencyProfileBody } from '@toursaas/contracts';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import { AppError } from '@/shared/errors/AppError';
import { EMPTY_PROFILE, type AgencyProfileFields } from '../../domain/agencyProfile.entity';
import type { AgencyProfileRepositoryPort } from '../../domain/agencyProfile.repository.port';

export class GetAgencyProfileUseCase {
  constructor(
    private readonly orgs: OrganizationsPublicContract,
    private readonly profiles: AgencyProfileRepositoryPort,
  ) {}

  async execute(orgId: string): Promise<AgencyProfileDto> {
    const org = await this.orgs.getById(orgId);
    if (!org) throw AppError.notFound('Agency not found');
    const saved = await this.profiles.get();
    return { name: org.name, ...EMPTY_PROFILE, ...saved };
  }
}

export class UpdateAgencyProfileUseCase {
  constructor(
    private readonly orgs: OrganizationsPublicContract,
    private readonly profiles: AgencyProfileRepositoryPort,
    private readonly get: GetAgencyProfileUseCase,
  ) {}

  async execute(orgId: string, patch: UpdateAgencyProfileBody): Promise<AgencyProfileDto> {
    const { name, ...fields } = patch;
    if (name !== undefined) await this.orgs.rename(orgId, name);
    if (Object.keys(fields).length > 0) await this.profiles.save(fields as Partial<AgencyProfileFields>);
    return this.get.execute(orgId);
  }
}
