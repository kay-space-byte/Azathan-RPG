import type { RpgSystemAdapter } from '../../domain/index.ts';
import {
  migratePf2eCharacterV1ToV2,
  PF2E_CHARACTER_SCHEMA_VERSION,
  PF2E_LEGACY_CHARACTER_SCHEMA_VERSION,
  validatePf2eCharacterLevel,
  validatePf2eCharacterPayload,
  validatePf2eInventoryItemPayload
} from './character.ts';

function migrateLegacyCharacterPayload(payload: unknown) {
  if (
    typeof payload !== 'object' || payload === null || Array.isArray(payload) ||
    !('systemId' in payload) || !('schemaVersion' in payload) ||
    payload.systemId !== 'pf2e' || payload.schemaVersion !== PF2E_LEGACY_CHARACTER_SCHEMA_VERSION
  ) {
    return { status: 'not_applicable' as const };
  }

  const result = migratePf2eCharacterV1ToV2(payload);
  if (result.status === 'migrated') {
    return { status: 'migrated' as const, payload: result.payload };
  }
  if (result.status === 'incomplete') {
    return {
      status: 'incomplete' as const,
      reason: `Ficha PF2e v1 incompleta. Campos obrigatórios ausentes: ${result.missingPaths.join(', ')}. Os dados originais foram preservados.`
    };
  }
  const firstIssue = result.issues[0];
  return {
    status: 'invalid' as const,
    reason: firstIssue
      ? `Ficha PF2e v1 inválida em ${firstIssue.path}: ${firstIssue.message} Os dados originais foram preservados.`
      : 'Ficha PF2e v1 inválida. Os dados originais foram preservados.'
  };
}

/**
 * Adaptador inicial para Pathfinder 2ª Edição.
 * As regras completas e fichas de PF2e serão plugadas aqui nas próximas etapas.
 */
export const pf2eSystemAdapter: RpgSystemAdapter = {
  id: 'pf2e',
  label: 'Pathfinder 2ª Edição (PF2e)',
  foundrySystemId: 'pf2e',
  supportsAssistedProgression: true,
  supportsHybridNpc: true,
  validateCharacterPayload(payload) {
    return validatePf2eCharacterPayload(payload);
  },
  migrateCharacterPayload(payload) {
    if (
      typeof payload === 'object' && payload !== null && !Array.isArray(payload) &&
      'systemId' in payload && 'schemaVersion' in payload &&
      payload.systemId === 'pf2e' && payload.schemaVersion === PF2E_CHARACTER_SCHEMA_VERSION
    ) {
      return { status: 'not_applicable' };
    }
    return migrateLegacyCharacterPayload(payload);
  },
  validateInventoryItemPayload(payload) {
    return validatePf2eInventoryItemPayload(payload);
  },
  validateCharacterLevel(level) {
    return validatePf2eCharacterLevel(level);
  },
  describeDefaultSheetStructure(): readonly string[] {
    return [
      'Identidade (Ancestralidade, Herança, Antecedente, Classe)',
      'Atributos e Modificadores',
      'Defesas, Pontos de Vida e Salvamentos',
      'Perícias e Lores',
      'Talentos e Habilidades de Classe',
      'Magias / Foco / Equipamentos e Volume (Bulk)'
    ];
  }
};
