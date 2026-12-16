import type { RpgSystemId, ScenarioId } from './common.ts';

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
