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
  Quest,
  SessionRecord,
  UserAccount,
  UserId,
  UserInvite,
  UserRelationship
} from '../domain/index.ts';

export interface Repository<TEntity extends { readonly id: TId }, TId extends EntityId = EntityId> {
  getById(id: TId): Promise<TEntity | null>;
  listAll(): Promise<readonly TEntity[]>;
  save(entity: TEntity): Promise<TEntity>;
  deleteById(id: TId): Promise<boolean>;
}

export interface UserRepository extends Repository<UserAccount, UserId> {
  listInvites(): Promise<readonly UserInvite[]>;
  saveInvite(invite: UserInvite): Promise<UserInvite>;
  listRelationshipsForUser(userId: UserId): Promise<readonly UserRelationship[]>;
  saveRelationship(relationship: UserRelationship): Promise<UserRelationship>;
}

export interface CampaignRepository extends Repository<Campaign, CampaignId> {
  listForUser(userId: UserId): Promise<readonly Campaign[]>;
  listJoinRequests(campaignId: CampaignId): Promise<readonly CampaignJoinRequest[]>;
  saveJoinRequest(request: CampaignJoinRequest): Promise<CampaignJoinRequest>;
}

export interface CharacterRepository extends Repository<Character, CharacterId> {
  listByCampaign(campaignId: CampaignId): Promise<readonly Character[]>;
  listByController(userId: UserId): Promise<readonly Character[]>;
}

export interface NpcRepository extends Repository<Npc> {
  listByCampaign(campaignId: CampaignId): Promise<readonly Npc[]>;
}

export interface ContentRepository {
  listSessions(campaignId: CampaignId): Promise<readonly SessionRecord[]>;
  saveSession(session: SessionRecord): Promise<SessionRecord>;

  listJournals(campaignId: CampaignId): Promise<readonly JournalEntry[]>;
  saveJournal(entry: JournalEntry): Promise<JournalEntry>;

  listQuests(campaignId: CampaignId): Promise<readonly Quest[]>;
  saveQuest(quest: Quest): Promise<Quest>;

  listMaps(campaignId: CampaignId): Promise<readonly CampaignMap[]>;
  saveMap(map: CampaignMap): Promise<CampaignMap>;

  listPersonalLibrary(userId: UserId): Promise<readonly LibraryEntry[]>;
  listCampaignLibrary(campaignId: CampaignId): Promise<readonly LibraryEntry[]>;
  saveLibraryEntry(entry: LibraryEntry): Promise<LibraryEntry>;
}

export type PersistenceMode = 'mock_in_memory' | 'remote_backend_planned';

export interface CodexDataStore {
  readonly persistenceMode: PersistenceMode;
  readonly users: UserRepository;
  readonly campaigns: CampaignRepository;
  readonly characters: CharacterRepository;
  readonly npcs: NpcRepository;
  readonly content: ContentRepository;
}
