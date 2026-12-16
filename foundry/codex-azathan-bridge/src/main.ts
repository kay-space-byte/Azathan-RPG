import type { FoundryCharacterSyncEnvelope, FoundryWorldLinkManifest } from '../../../src/contracts/foundry.ts';
import type { FoundryBridgeLifecycle, FoundrySystemBridgeAdapter } from './contracts.ts';

export const CODEX_BRIDGE_MODULE_ID = 'codex-azathan-bridge';

/**
 * Adaptador inicial do bridge para Pathfinder 2e no Foundry V13.
 */
export const pf2eFoundryBridgeAdapter: FoundrySystemBridgeAdapter = {
  systemId: 'pf2e',
  canHandleFoundrySystem(foundrySystemId: string): boolean {
    return foundrySystemId === 'pf2e';
  },
  describeActorMappingStrategy(): string {
    return 'Autoridade principal no Portal; Actors PF2e no Foundry V13 recebem espelhamento controlado via flags do módulo.';
  }
};

/**
 * Implementação pura da camada de validação do módulo Foundry V13.
 * Hooks reais do runtime do Foundry (`Hooks.once("init")`, `game.settings.register`, etc.)
 * serão conectados quando o pacote compilado for empacotado para o Foundry.
 */
export const codexFoundryBridgeLifecycle: FoundryBridgeLifecycle = {
  moduleId: CODEX_BRIDGE_MODULE_ID,
  manifestVersion: 13,

  validateWorldBinding(
    manifest: FoundryWorldLinkManifest,
    activeWorldId: string,
    activeSystemId: string
  ): { readonly valid: boolean; readonly reason?: string } {
    if (manifest.foundryMajorVersion !== 13) {
      return { valid: false, reason: 'Versão incompatível: esperado Foundry VTT V13.' };
    }
    if (manifest.worldId !== activeWorldId) {
      return {
        valid: false,
        reason: 'Este mundo Foundry não corresponde ao único mundo vinculado à campanha.'
      };
    }
    if (manifest.systemId !== activeSystemId) {
      return {
        valid: false,
        reason: 'O sistema do mundo Foundry difere do sistema único configurado na campanha.'
      };
    }
    return { valid: true };
  },

  prepareCharacterSyncPayload(envelope: FoundryCharacterSyncEnvelope): Record<string, unknown> {
    return {
      flags: {
        [CODEX_BRIDGE_MODULE_ID]: {
          portalCharacterId: envelope.characterId,
          portalCampaignId: envelope.campaignId,
          sourceOfTruth: envelope.sourceOfTruth,
          schemaVersion: envelope.schemaVersion,
          exportedAt: envelope.exportedAt
        }
      }
    };
  }
};
