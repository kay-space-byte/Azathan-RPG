import type { RpgSystemId, ScenarioId } from './common.ts';

export interface SystemCharacterPayloadValidationIssue {
  readonly path: string;
  readonly code: string;
  readonly message: string;
}

export type SystemCharacterPayloadValidationResult =
  | { readonly valid: true; readonly issues: readonly [] }
  | { readonly valid: false; readonly issues: readonly SystemCharacterPayloadValidationIssue[] };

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
  validateCharacterPayload(payload: unknown): SystemCharacterPayloadValidationResult;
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
