import type { RequestHandler, Router } from 'express';
import { env } from '@/config/env';
import { createAuthenticate } from '@/shared/http/authenticate.middleware';
import type { OrganizationsPublicContract } from '@/modules/organizations/organizations.public';
import { ChangeOwnerUseCase } from './application/usecases/changeOwner.usecase';
import { ChooseAgencyUseCase } from './application/usecases/chooseAgency.usecase';
import { CompleteLoginUseCase } from './application/usecases/completeLogin.usecase';
import { GetMeUseCase } from './application/usecases/getMe.usecase';
import { ListMembersUseCase } from './application/usecases/listMembers.usecase';
import { RegisterAgencyUseCase } from './application/usecases/registerAgency.usecase';
import { RequestOtpUseCase } from './application/usecases/requestOtp.usecase';
import { ResolveSessionUseCase } from './application/usecases/resolveSession.usecase';
import { SessionStarter } from './application/services/sessionStarter';
import type { OtpSenderPort } from './domain/otpSender.port';
import { HmacCodeHasher } from './infrastructure/hmacCodeHasher.adapter';
import { JoseTokenSigner } from './infrastructure/joseTokenSigner.adapter';
import { MongoMembershipRepository } from './infrastructure/mongoMembership.adapter';
import { MongoOtpRepository } from './infrastructure/mongoOtp.adapter';
import { MongoUserRepository } from './infrastructure/mongoUser.adapter';
import { buildAuthController } from './interface/auth.controller';
import { buildAuthRouter } from './interface/auth.route';
import type { IdentityPublicContract } from './identity.public';

export interface IdentityDeps {
  organizations: OrganizationsPublicContract;
  otpSender: OtpSenderPort;
}

export interface IdentityContainer {
  contract: IdentityPublicContract;
  /** Requires a session and runs the request as that agency. Handed to modules that need it. */
  authenticate: RequestHandler;
  buildRouter: () => Router;
}

export function buildIdentityContainer({ organizations, otpSender }: IdentityDeps): IdentityContainer {
  const users = new MongoUserRepository();
  const memberships = new MongoMembershipRepository();
  const otps = new MongoOtpRepository();
  const hasher = new HmacCodeHasher(env.JWT_SECRET);
  const tokens = new JoseTokenSigner(env.JWT_SECRET);
  const sessions = new SessionStarter(users, tokens);

  const resolveSession = new ResolveSessionUseCase(tokens, users, organizations, memberships);
  const listMembers = new ListMembersUseCase(memberships, users);
  const changeOwner = new ChangeOwnerUseCase(memberships, users);
  const authenticate = createAuthenticate((token) => resolveSession.execute(token));

  const controller = buildAuthController({
    requestOtp: new RequestOtpUseCase(otps, hasher, otpSender),
    completeLogin: new CompleteLoginUseCase(otps, hasher, users, memberships, organizations, tokens, sessions),
    registerAgency: new RegisterAgencyUseCase(tokens, organizations, users, memberships, sessions),
    chooseAgency: new ChooseAgencyUseCase(tokens, memberships, organizations, sessions),
    getMe: new GetMeUseCase(users, organizations),
    sessionTtlSeconds: tokens.sessionTtlSeconds,
  });

  return {
    contract: {
      resolveSession: (token) => resolveSession.execute(token),
      listMembers: () => listMembers.execute(),
      countMembers: (orgIds) => memberships.countActiveByAgency(orgIds),
      setMemberStatus: (orgId, userId, status) => memberships.setStatusInAgency(orgId, userId, status),
      totalMembers: () => memberships.countAllActive(),
      changeOwner: (orgId, target) => changeOwner.execute(orgId, target),
      lastLogins: (orgIds) => memberships.lastLoginByAgency(orgIds),
      memberLastLogins: async (userIds) => {
        const found = await users.findByIds(userIds);
        return Object.fromEntries(found.filter((u) => u.lastLoginAt).map((u) => [u.id, u.lastLoginAt!]));
      },
    },
    authenticate,
    buildRouter: () => buildAuthRouter(controller, authenticate),
  };
}
