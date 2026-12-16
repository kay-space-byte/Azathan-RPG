import type {
  CampaignRepository,
  CharacterRepository,
  CodexDataStore,
  ContentRepository,
  NpcRepository,
  UserRepository
} from '../../contracts/index.ts';
import type {
  Campaign,
  CampaignId,
  CampaignJoinRequest,
  CampaignMap,
  Character,
  CharacterId,
  EntityId,
  JournalEntry,
  LibraryEntry,
  Npc,
  NpcId,
  Quest,
  SessionRecord,
  UserAccount,
  UserId,
  UserInvite,
  UserRelationship
} from '../../domain/index.ts';
import { createMockSeedSnapshot } from './seed.ts';

class InMemoryBaseRepository<TEntity extends { readonly id: TId }, TId extends EntityId> {
  protected readonly items = new Map<TId, TEntity>();

  constructor(initialItems: readonly TEntity[]) {
    for (const item of initialItems) {
      this.items.set(item.id, item);
    }
  }

  async getById(id: TId): Promise<TEntity | null> {
    return this.items.get(id) ?? null;
  }

  async listAll(): Promise<readonly TEntity[]> {
    return Array.from(this.items.values());
  }

  async save(entity: TEntity): Promise<TEntity> {
    this.items.set(entity.id, entity);
    return entity;
  }

  async deleteById(id: TId): Promise<boolean> {
    return this.items.delete(id);
  }
}

class InMemoryUserRepository
  extends InMemoryBaseRepository<UserAccount, UserId>
  implements UserRepository
{
  private readonly invites = new Map<string, UserInvite>();
  private readonly relationships = new Map<string, UserRelationship>();

  constructor(
    users: readonly UserAccount[],
    invites: readonly UserInvite[],
    relationships: readonly UserRelationship[]
  ) {
    super(users);
    for (const invite of invites) {
      this.invites.set(invite.id, invite);
    }
    for (const rel of relationships) {
      this.relationships.set(rel.id, rel);
    }
  }

  async listInvites(): Promise<readonly UserInvite[]> {
    return Array.from(this.invites.values());
  }

  async saveInvite(invite: UserInvite): Promise<UserInvite> {
    this.invites.set(invite.id, invite);
    return invite;
  }

  async listRelationshipsForUser(userId: UserId): Promise<readonly UserRelationship[]> {
    return Array.from(this.relationships.values()).filter(
      (rel) => rel.requesterUserId === userId || rel.targetUserId === userId
    );
  }

  async saveRelationship(relationship: UserRelationship): Promise<UserRelationship> {
    this.relationships.set(relationship.id, relationship);
    return relationship;
  }
}

class InMemoryCampaignRepository
  extends InMemoryBaseRepository<Campaign, CampaignId>
  implements CampaignRepository
{
  private readonly joinRequests = new Map<string, CampaignJoinRequest>();

  constructor(campaigns: readonly Campaign[], joinRequests: readonly CampaignJoinRequest[]) {
    super(campaigns);
    for (const req of joinRequests) {
      this.joinRequests.set(req.id, req);
    }
  }

  async listForUser(userId: UserId): Promise<readonly Campaign[]> {
    return Array.from(this.items.values()).filter((campaign) =>
      campaign.members.some((member) => member.userId === userId)
    );
  }

  async listJoinRequests(campaignId: CampaignId): Promise<readonly CampaignJoinRequest[]> {
    return Array.from(this.joinRequests.values()).filter((req) => req.campaignId === campaignId);
  }

  async saveJoinRequest(request: CampaignJoinRequest): Promise<CampaignJoinRequest> {
    this.joinRequests.set(request.id, request);
    return request;
  }
}

class InMemoryCharacterRepository
  extends InMemoryBaseRepository<Character, CharacterId>
  implements CharacterRepository
{
  async listByCampaign(campaignId: CampaignId): Promise<readonly Character[]> {
    return Array.from(this.items.values()).filter((char) => char.campaignId === campaignId);
  }

  async listByController(userId: UserId): Promise<readonly Character[]> {
    return Array.from(this.items.values()).filter(
      (char) => char.ownerUserId === userId || char.controllerUserIds.includes(userId)
    );
  }
}

class InMemoryNpcRepository extends InMemoryBaseRepository<Npc, NpcId> implements NpcRepository {
  async listByCampaign(campaignId: CampaignId): Promise<readonly Npc[]> {
    return Array.from(this.items.values()).filter((npc) => npc.campaignId === campaignId);
  }
}

class InMemoryContentRepository implements ContentRepository {
  private readonly sessions = new Map<string, SessionRecord>();
  private readonly journals = new Map<string, JournalEntry>();
  private readonly quests = new Map<string, Quest>();
  private readonly maps = new Map<string, CampaignMap>();
  private readonly libraryEntries = new Map<string, LibraryEntry>();

  constructor(
    sessions: readonly SessionRecord[],
    journals: readonly JournalEntry[],
    quests: readonly Quest[],
    maps: readonly CampaignMap[],
    libraryEntries: readonly LibraryEntry[]
  ) {
    for (const s of sessions) this.sessions.set(s.id, s);
    for (const j of journals) this.journals.set(j.id, j);
    for (const q of quests) this.quests.set(q.id, q);
    for (const m of maps) this.maps.set(m.id, m);
    for (const l of libraryEntries) this.libraryEntries.set(l.id, l);
  }

  async listSessions(campaignId: CampaignId): Promise<readonly SessionRecord[]> {
    return Array.from(this.sessions.values()).filter((item) => item.campaignId === campaignId);
  }

  async saveSession(session: SessionRecord): Promise<SessionRecord> {
    this.sessions.set(session.id, session);
    return session;
  }

  async listJournals(campaignId: CampaignId): Promise<readonly JournalEntry[]> {
    return Array.from(this.journals.values()).filter((item) => item.campaignId === campaignId);
  }

  async saveJournal(entry: JournalEntry): Promise<JournalEntry> {
    this.journals.set(entry.id, entry);
    return entry;
  }

  async listQuests(campaignId: CampaignId): Promise<readonly Quest[]> {
    return Array.from(this.quests.values()).filter((item) => item.campaignId === campaignId);
  }

  async saveQuest(quest: Quest): Promise<Quest> {
    this.quests.set(quest.id, quest);
    return quest;
  }

  async listMaps(campaignId: CampaignId): Promise<readonly CampaignMap[]> {
    return Array.from(this.maps.values()).filter((item) => item.campaignId === campaignId);
  }

  async saveMap(map: CampaignMap): Promise<CampaignMap> {
    this.maps.set(map.id, map);
    return map;
  }

  async listPersonalLibrary(userId: UserId): Promise<readonly LibraryEntry[]> {
    return Array.from(this.libraryEntries.values()).filter(
      (entry) => entry.scope === 'personal' && entry.ownerUserId === userId
    );
  }

  async listCampaignLibrary(campaignId: CampaignId): Promise<readonly LibraryEntry[]> {
    return Array.from(this.libraryEntries.values()).filter(
      (entry) => entry.scope === 'campaign_shared' && entry.campaignId === campaignId
    );
  }

  async saveLibraryEntry(entry: LibraryEntry): Promise<LibraryEntry> {
    this.libraryEntries.set(entry.id, entry);
    return entry;
  }
}

export function createMockDataStore(): CodexDataStore {
  const seed = createMockSeedSnapshot();

  return {
    persistenceMode: 'mock_in_memory',
    users: new InMemoryUserRepository(seed.users, seed.invites, seed.relationships),
    campaigns: new InMemoryCampaignRepository(seed.campaigns, seed.joinRequests),
    characters: new InMemoryCharacterRepository(seed.characters),
    npcs: new InMemoryNpcRepository(seed.npcs),
    content: new InMemoryContentRepository(
      seed.sessions,
      seed.journals,
      seed.quests,
      seed.maps,
      seed.libraryEntries
    )
  };
}
