import type { CampaignId, CharacterId, FoundryWorldId, RpgSystemId } from '../domain/index.ts';

export type FoundryBridgeStatus =
  | 'standalone_no_foundry'
  | 'configured_pending_module'
  | 'planned_bidirectional_sync';

export interface FoundryWorldLinkManifest {
  readonly campaignId: CampaignId;
  readonly worldId: FoundryWorldId;
  readonly foundryMajorVersion: 13;
  readonly systemId: RpgSystemId;
  readonly primaryAuthority: 'portal';
}

export interface FoundryCharacterSyncEnvelope {
  readonly characterId: CharacterId;
  readonly campaignId: CampaignId;
  readonly foundryActorUuid?: string;
  readonly sourceOfTruth: 'portal';
  readonly schemaVersion: number;
  readonly exportedAt: string;
}

/**
 * Contrato de integração opcional com o módulo do Foundry VTT V13.
 * No MVP web (GitHub Pages), nenhuma chamada real de rede/WebSocket é simulada.
 */
export interface FoundryBridgeContract {
  readonly supportedMajorVersion: 13;
  getStatusForCampaign(campaignId: CampaignId): Promise<FoundryBridgeStatus>;
  buildCharacterEnvelope(characterId: CharacterId): Promise<FoundryCharacterSyncEnvelope | null>;
}
