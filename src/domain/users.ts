import type { AuditableEntity, InviteId, ISODateString, UserId } from './common.ts';

export type GlobalRole = 'owner' | 'delegated_admin' | 'member';

export type AuthProviderKind =
  | 'invite_local'
  | 'email_password'
  | 'google'
  | 'discord';

export type UserAccountStatus = 'active' | 'invited' | 'suspended';

export type ProfileVisibility = 'private' | 'friends_only' | 'campaign_members';

export type RelationshipKind = 'friend_pending' | 'friend' | 'blocked';

export interface UserProfile {
  readonly displayName: string;
  readonly handle: string;
  readonly bio: string;
  readonly visibility: ProfileVisibility;
  readonly avatarUrl?: string;
}

export interface UserAccount extends AuditableEntity {
  readonly id: UserId;
  readonly globalRole: GlobalRole;
  readonly status: UserAccountStatus;
  readonly linkedProviders: readonly AuthProviderKind[];
  readonly profile: UserProfile;
  readonly invitedByUserId?: UserId;
}

export interface UserInvite extends AuditableEntity {
  readonly id: InviteId;
  readonly code: string;
  readonly invitedByUserId: UserId;
  readonly targetRole: GlobalRole;
  readonly status: 'pending' | 'accepted' | 'revoked' | 'expired';
  readonly expiresAt: ISODateString;
  readonly acceptedByUserId?: UserId;
}

export interface UserRelationship extends AuditableEntity {
  readonly requesterUserId: UserId;
  readonly targetUserId: UserId;
  readonly kind: RelationshipKind;
}

/**
 * Contrato preparado para fluxo futuro de recuperação de conta em backend real.
 */
export interface AccountRecoveryContract {
  requestPasswordReset(identifier: string): Promise<{ accepted: boolean; mode: 'not_implemented' }>;
  confirmPasswordReset(token: string, newPassword: string): Promise<{ completed: boolean; mode: 'not_implemented' }>;
}
