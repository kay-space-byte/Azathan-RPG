import type {
  AuditableEntity,
  CampaignId,
  CharacterId,
  FoundryWorldId,
  ISODateString,
  RpgSystemId,
  ScenarioId,
  UserId
} from './common.ts';

export type CampaignStatus = 'active' | 'archived';

export type CampaignJoinPolicy = 'invite_only' | 'request_approval';

export type CharacterApprovalMode = 'automatic' | 'gm_approval_required';

export type CampaignRoleId = 'gm' | 'co_gm' | 'player' | 'observer';

export type CampaignPermissionKey =
  | 'campaign.manage_settings'
  | 'campaign.manage_members'
  | 'campaign.archive'
  | 'campaign.manage_foundry'
  | 'character.create'
  | 'character.approve'
  | 'character.edit_any'
  | 'npc.manage'
  | 'session.manage'
  | 'journal.publish_shared'
  | 'journal.view_gm'
  | 'journal.edit_any'
  | 'quest.manage'
  | 'map.manage'
  | 'library.publish_shared';

export type RolePermissionMatrix = Record<CampaignRoleId, Record<CampaignPermissionKey, boolean>>;

export interface CampaignMember {
  readonly userId: UserId;
  readonly roleId: CampaignRoleId;
  /** Personagem ativo deste membro nesta campanha; a referência é opcional até a primeira seleção. */
  readonly activeCharacterId?: CharacterId;
  readonly customPermissions?: Partial<Record<CampaignPermissionKey, boolean>>;
  readonly joinedAt: ISODateString;
}

export interface CampaignJoinRequest extends AuditableEntity {
  readonly campaignId: CampaignId;
  readonly userId: UserId;
  readonly kind: 'invite' | 'request';
  readonly status: 'pending' | 'approved' | 'rejected';
  readonly reviewedByUserId?: UserId;
  readonly message?: string;
}

/**
 * Vínculo opcional com um único mundo no Foundry VTT V13.
 * A campanha opera normalmente mesmo quando `foundryWorld` é `null`.
 */
export interface FoundryWorldBinding {
  readonly worldId: FoundryWorldId;
  readonly worldTitle: string;
  readonly foundryMajorVersion: 13;
  readonly connectionStatus: 'configured_offline' | 'sync_unavailable_in_mvp';
  readonly primaryAuthority: 'portal';
  readonly lastCheckedAt?: ISODateString;
}

export interface Campaign extends AuditableEntity {
  readonly id: CampaignId;
  readonly slug: string;
  readonly title: string;
  readonly summary: string;
  readonly systemId: RpgSystemId;
  readonly scenarioId?: ScenarioId;
  readonly status: CampaignStatus;
  readonly joinPolicy: CampaignJoinPolicy;
  readonly characterApprovalMode: CharacterApprovalMode;
  readonly createdByUserId: UserId;
  readonly members: readonly CampaignMember[];
  readonly rolePermissions: RolePermissionMatrix;
  readonly foundryWorld: FoundryWorldBinding | null;
}
