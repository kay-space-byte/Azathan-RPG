import type { RpgSystemId, ScenarioId } from './common.ts';

export interface SystemValidationIssue {
  readonly path: string;
  readonly code: string;
  readonly message: string;
}

export type SystemValidationResult =
  | { readonly valid: true; readonly issues: readonly [] }
  | { readonly valid: false; readonly issues: readonly SystemValidationIssue[] };

/** Kept as an alias for existing character-payload consumers. */
export type SystemCharacterPayloadValidationResult = SystemValidationResult;

/** Optional system-owned migration of a legacy character payload envelope. */
export type SystemCharacterPayloadMigrationResult =
  | { readonly status: 'migrated'; readonly payload: unknown }
  | { readonly status: 'incomplete'; readonly reason: string }
  | { readonly status: 'invalid'; readonly reason: string }
  | { readonly status: 'not_applicable' };

/**
 * Contrato de extensão para sistemas de RPG suportados pelo Codex.
 * Permite adicionar novos sistemas além de PF2e sem alterar o núcleo genérico.
 */
export interface RpgSystemAdapter {
  readonly id: RpgSystemId;
  readonly label: string;
  readonly foundrySystemId: string;
  readonly supportsAssistedProgression: boolean;
  readonly supportsHybridNpc: boolean;
  describeDefaultSheetStructure(): readonly string[];
  /** Validates the generic system-data envelope without exposing system fields to the core. */
  validateCharacterPayload(payload: unknown): SystemValidationResult;
  /** Optional migration hook; schema details and migration rules stay inside each system adapter. */
  migrateCharacterPayload?(payload: unknown): SystemCharacterPayloadMigrationResult;
  /** Validates an item payload with that system's own envelope rules. */
  validateInventoryItemPayload(payload: unknown): SystemValidationResult;
  /** Applies system-specific character-level bounds; the core only checks a positive integer. */
  validateCharacterLevel(level: unknown): SystemValidationResult;
}

/**
 * Contrato de extensão para cenários/campanhas específicas (ex.: Azathan),
 * isolando lore e regras temáticas fora do domínio genérico.
 */
export interface ScenarioExtension {
  readonly id: ScenarioId;
  readonly title: string;
  readonly subtitle: string;
  readonly defaultSystemId: RpgSystemId;
  readonly themeId: string;
}
