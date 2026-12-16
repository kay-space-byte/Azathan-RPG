export type EntityId = string;
export type ISODateString = string;

export type UserId = EntityId;
export type CampaignId = EntityId;
export type CharacterId = EntityId;
export type NpcId = EntityId;
export type SessionId = EntityId;
export type JournalEntryId = EntityId;
export type QuestId = EntityId;
export type MapId = EntityId;
export type LibraryEntryId = EntityId;
export type InviteId = EntityId;

export type RpgSystemId = 'pf2e' | (string & {});
export type ScenarioId = 'azathan' | (string & {});
export type FoundryWorldId = string;

export interface AuditableEntity {
  readonly id: EntityId;
  readonly createdAt: ISODateString;
  readonly updatedAt: ISODateString;
}

/**
 * Envelope genérico para dados específicos de um sistema de RPG (ex.: PF2e),
 * mantendo o núcleo do Codex independente de regras específicas.
 */
export interface SystemExtensionPayload<TData = Record<string, unknown>> {
  readonly systemId: RpgSystemId;
  readonly schemaVersion: number;
  readonly data: TData;
}

/**
 * Metadados opcionais de cenário (ex.: Contos de Azathan) desacoplados do núcleo.
 */
export interface ScenarioAttachment<TData = Record<string, unknown>> {
  readonly scenarioId: ScenarioId;
  readonly data: TData;
}
