import type {
  AuditableEntity,
  CampaignId,
  ISODateString,
  JournalEntryId,
  LibraryEntryId,
  MapId,
  NpcId,
  QuestId,
  RpgSystemId,
  SessionId,
  UserId
} from './common.ts';

export interface SessionRecord extends AuditableEntity {
  readonly id: SessionId;
  readonly campaignId: CampaignId;
  readonly sessionNumber: number;
  readonly title: string;
  readonly playedAt: ISODateString;
  readonly summary: string;
  readonly highlights: readonly string[];
  readonly authorUserId: UserId;
  readonly visibility: 'gms_only' | 'campaign';
}

export type JournalScope = 'shared' | 'gm_only' | 'personal';

export type JournalVisibility =
  | 'author_only'
  | 'gms_only'
  | 'selected_users'
  | 'campaign';

export interface JournalEntry extends AuditableEntity {
  readonly id: JournalEntryId;
  readonly campaignId: CampaignId;
  readonly scope: JournalScope;
  readonly visibility: JournalVisibility;
  readonly visibleToUserIds: readonly UserId[];
  readonly authorUserId: UserId;
  readonly updatedByUserId: UserId;
  readonly title: string;
  readonly body: string;
  readonly tags: readonly string[];
}

export type QuestStatus = 'rumor' | 'active' | 'completed' | 'failed' | 'archived';

export interface QuestObjective {
  readonly id: string;
  readonly description: string;
  readonly completed: boolean;
}

export interface Quest extends AuditableEntity {
  readonly id: QuestId;
  readonly campaignId: CampaignId;
  readonly title: string;
  readonly summary: string;
  readonly status: QuestStatus;
  readonly visibility: 'gms_only' | 'campaign';
  readonly giverNpcId?: NpcId;
  readonly objectives: readonly QuestObjective[];
  readonly authorUserId: UserId;
}

export interface MapPin {
  readonly id: string;
  readonly label: string;
  readonly xPercent: number;
  readonly yPercent: number;
  readonly note: string;
  readonly visibility: 'gms_only' | 'campaign';
}

export interface CampaignMap extends AuditableEntity {
  readonly id: MapId;
  readonly campaignId: CampaignId;
  readonly title: string;
  readonly description: string;
  readonly imageUrl?: string;
  readonly standalone: boolean;
  readonly visibility: 'gms_only' | 'campaign';
  readonly pins: readonly MapPin[];
  readonly foundrySceneUuid?: string;
}

export type LibraryScope = 'personal' | 'campaign_shared';

export type LibraryCategory =
  | 'lore'
  | 'rule_note'
  | 'item_template'
  | 'handout'
  | 'other';

export interface LibraryEntry extends AuditableEntity {
  readonly id: LibraryEntryId;
  readonly scope: LibraryScope;
  readonly ownerUserId: UserId;
  readonly campaignId?: CampaignId;
  readonly systemId?: RpgSystemId;
  readonly category: LibraryCategory;
  readonly title: string;
  readonly content: string;
  readonly tags: readonly string[];
}
