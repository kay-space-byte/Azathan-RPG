import type { FoundryCharacterSyncEnvelope, FoundryWorldLinkManifest } from '../../../src/contracts/foundry.ts';

export interface FoundrySystemBridgeAdapter {
  readonly systemId: string;
  canHandleFoundrySystem(foundrySystemId: string): boolean;
  describeActorMappingStrategy(): string;
}

export interface FoundryBridgeLifecycle {
  readonly moduleId: string;
  readonly manifestVersion: 13;
  validateWorldBinding(
    manifest: FoundryWorldLinkManifest,
    activeWorldId: string,
    activeSystemId: string
  ): { readonly valid: boolean; readonly reason?: string };
  prepareCharacterSyncPayload(envelope: FoundryCharacterSyncEnvelope): Record<string, unknown>;
}
