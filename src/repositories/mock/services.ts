import type {
  CodexDataStore,
  FoundryBridgeContract,
  FoundryBridgeStatus,
  FoundryCharacterSyncEnvelope,
  SessionContext,
  SessionServiceContract
} from '../../contracts/index.ts';
import type { CampaignId, CharacterId, UserId } from '../../domain/index.ts';

export class MockSessionService implements SessionServiceContract {
  private readonly store: CodexDataStore;
  private activeUserId: UserId | null;

  constructor(store: CodexDataStore, initialUserId: UserId | null = 'user-owner') {
    this.store = store;
    this.activeUserId = initialUserId;
  }

  async getCurrentSession(): Promise<SessionContext> {
    const activeUser = this.activeUserId ? await this.store.users.getById(this.activeUserId) : null;
    return {
      mode: 'mvp_mock_profile_switch',
      activeUser,
      supportedFutureProviders: ['email_password', 'google', 'discord']
    };
  }

  async selectMockUser(userId: UserId | null): Promise<SessionContext> {
    this.activeUserId = userId;
    return this.getCurrentSession();
  }
}

export class StubFoundryBridge implements FoundryBridgeContract {
  readonly supportedMajorVersion = 13 as const;
  private readonly store: CodexDataStore;

  constructor(store: CodexDataStore) {
    this.store = store;
  }

  async getStatusForCampaign(campaignId: CampaignId): Promise<FoundryBridgeStatus> {
    const campaign = await this.store.campaigns.getById(campaignId);
    if (!campaign || !campaign.foundryWorld) {
      return 'standalone_no_foundry';
    }
    return 'configured_pending_module';
  }

  async buildCharacterEnvelope(
    characterId: CharacterId
  ): Promise<FoundryCharacterSyncEnvelope | null> {
    const character = await this.store.characters.getById(characterId);
    if (!character) {
      return null;
    }
    return {
      characterId: character.id,
      campaignId: character.campaignId,
      foundryActorUuid: character.foundryActorUuid,
      sourceOfTruth: 'portal',
      schemaVersion: character.systemData.schemaVersion,
      exportedAt: new Date().toISOString()
    };
  }
}
