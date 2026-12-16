import type {
  AuditableEntity,
  CampaignId,
  CharacterId,
  ISODateString,
  NpcId,
  RpgSystemId,
  ScenarioAttachment,
  SystemExtensionPayload,
  UserId
} from './common.ts';

export type CharacterApprovalStatus =
  | 'draft'
  | 'pending_approval'
  | 'approved'
  | 'revision_requested';

export type CharacterVisibility = 'private' | 'gms_only' | 'campaign_party';

export interface InventoryItem {
  readonly id: string;
  readonly name: string;
  readonly category: 'weapon' | 'armor' | 'gear' | 'consumable' | 'relic' | 'other';
  readonly quantity: number;
  readonly equipped: boolean;
  readonly notes?: string;
  readonly systemData?: SystemExtensionPayload;
}

export interface ProgressionEntry {
  readonly id: string;
  readonly level: number;
  readonly summary: string;
  readonly recordedAt: ISODateString;
  readonly approvedByUserId?: UserId;
  readonly systemData?: SystemExtensionPayload;
}

export interface Character extends AuditableEntity {
  readonly id: CharacterId;
  /** Cada personagem pertence exclusivamente a uma única campanha. */
  readonly campaignId: CampaignId;
  /** Autoridade principal é sempre o Portal. */
  readonly primaryAuthority: 'portal';
  readonly ownerUserId: UserId;
  /** Usuários com controle direto além dos Mestres (ex.: jogador dono ou co-controlador). */
  readonly controllerUserIds: readonly UserId[];
  readonly name: string;
  readonly concept: string;
  readonly level: number;
  readonly approvalStatus: CharacterApprovalStatus;
  readonly visibility: CharacterVisibility;
  readonly systemId: RpgSystemId;
  readonly systemData: SystemExtensionPayload;
  readonly scenarioData?: ScenarioAttachment;
  readonly inventory: readonly InventoryItem[];
  readonly progressionLog: readonly ProgressionEntry[];
  readonly foundryActorUuid?: string;
}

export type NpcModelKind = 'simplified' | 'complete';

export type NpcVisibility = 'gms_only' | 'revealed_to_players';

export interface SimplifiedNpcProfile {
  readonly archetype: string;
  readonly threatOrRole: string;
  readonly keyTraits: readonly string[];
  readonly gmNotes: string;
}

export interface Npc extends AuditableEntity {
  readonly id: NpcId;
  readonly campaignId: CampaignId;
  readonly createdByUserId: UserId;
  readonly name: string;
  readonly titleOrFaction: string;
  readonly modelKind: NpcModelKind;
  readonly visibility: NpcVisibility;
  readonly systemId: RpgSystemId;
  readonly simplifiedProfile?: SimplifiedNpcProfile;
  readonly completeSheetData?: SystemExtensionPayload;
  readonly foundryActorUuid?: string;
}
