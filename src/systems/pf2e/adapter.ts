import type { RpgSystemAdapter } from '../../domain/index.ts';
import { validatePf2eCharacterPayload } from './character.ts';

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
