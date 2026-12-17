import type { CodexDataStore } from '../contracts/index.ts';
import type {
  Campaign,
  CampaignId,
  Character,
  CharacterApprovalStatus,
  CharacterId,
  CharacterVisibility,
  InventoryItem,
  SystemExtensionPayload,
  UserAccount
} from '../domain/index.ts';
import { canEditCharacter, hasCampaignPermission } from '../permissions/index.ts';
import { clearIneligibleActiveCharacterReferences } from './character-selection.ts';
import { rpgSystemRegistry } from '../systems/registry.ts';

export class CharacterManagementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CharacterManagementError';
  }
}

export interface CreateCharacterInput {
  readonly campaignId: CampaignId;
  readonly name: string;
  readonly concept: string;
  readonly level: number;
  readonly visibility: CharacterVisibility;
  readonly systemData: SystemExtensionPayload;
}

export interface UpdateCharacterInput {
  readonly name?: string;
  readonly concept?: string;
  readonly level?: number;
  readonly visibility?: CharacterVisibility;
  readonly systemData?: SystemExtensionPayload;
  readonly inventory?: readonly InventoryItem[];
}

export type CharacterReviewDecision = 'approve' | 'reject';

const CHARACTER_VISIBILITIES = new Set<CharacterVisibility>(['private', 'gms_only', 'campaign_party']);
const INVENTORY_CATEGORIES = new Set<InventoryItem['category']>([
  'weapon', 'armor', 'gear', 'consumable', 'relic', 'other'
]);

function fail(message: string): never {
  throw new CharacterManagementError(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function assertAllowedKeys(value: unknown, allowed: readonly string[], label: string): asserts value is Record<string, unknown> {
  if (!isRecord(value)) return fail(`${label} inválido.`);
  const extra = Object.keys(value).find((key) => !allowed.includes(key));
  if (extra) fail(`Campo não permitido em ${label}: ${extra}.`);
}

function requireActiveCampaign(campaign: Campaign | null): Campaign {
  if (!campaign) return fail('Campanha não encontrada.');
  if (campaign.status !== 'active') return fail('Esta campanha está arquivada.');
  return campaign;
}

function assertActiveActor(actor: UserAccount): void {
  if (actor.status !== 'active') fail('Somente perfis ativos podem gerenciar personagens.');
}

function normalizedName(name: string): string {
  return name.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
}

function validateText(value: unknown, label: string): string {
  if (typeof value !== 'string' || !value.trim()) return fail(`Informe ${label}.`);
  return value.trim();
}

function validateLevel(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 1) {
    return fail('O nível deve ser um inteiro positivo.');
  }
  return value;
}

function validateSystemLevel(systemId: Campaign['systemId'], level: number): void {
  const result = rpgSystemRegistry.validateCharacterLevel(systemId, level);
  if (!result.valid) {
    const issue = result.issues[0];
    fail(issue ? `Nível inválido (${issue.path}): ${issue.message}` : 'Nível inválido para o sistema da campanha.');
  }
}

function validateVisibility(value: unknown): CharacterVisibility {
  if (typeof value !== 'string' || !CHARACTER_VISIBILITIES.has(value as CharacterVisibility)) {
    return fail('Visibilidade de personagem inválida.');
  }
  return value as CharacterVisibility;
}

function validateSystemData(campaign: Campaign, payload: unknown): SystemExtensionPayload {
  if (!isRecord(payload) || payload['systemId'] !== campaign.systemId) {
    return fail('O sistema da ficha deve corresponder ao sistema da campanha.');
  }
  const result = rpgSystemRegistry.validateCharacterPayload(campaign.systemId, payload);
  if (!result.valid) {
    const firstIssue = result.issues[0];
    return fail(firstIssue ? `Ficha inválida (${firstIssue.path}): ${firstIssue.message}` : 'Ficha inválida para o sistema da campanha.');
  }
  return payload as unknown as SystemExtensionPayload;
}

function validateInventory(value: unknown, systemId: Campaign['systemId']): readonly InventoryItem[] {
  if (!Array.isArray(value)) return fail('O inventário deve ser uma lista.');
  const seenIds = new Set<string>();
  return value.map((rawItem, index) => {
    const path = `Inventário[${index}]`;
    assertAllowedKeys(rawItem, ['id', 'name', 'category', 'quantity', 'equipped', 'notes', 'systemData'], path);
    const item = rawItem as Record<string, unknown>;
    const id = validateText(item['id'], `${path}: informe um identificador`);
    if (seenIds.has(id)) fail(`${path}: identificador de item duplicado.`);
    seenIds.add(id);

    const name = validateText(item['name'], `${path}: informe o nome`);
    if (typeof item['category'] !== 'string' || !INVENTORY_CATEGORIES.has(item['category'] as InventoryItem['category'])) {
      fail(`${path}: categoria de item inválida.`);
    }
    if (typeof item['quantity'] !== 'number' || !Number.isSafeInteger(item['quantity']) || item['quantity'] < 1) {
      fail(`${path}: quantidade deve ser um inteiro positivo.`);
    }
    if (typeof item['equipped'] !== 'boolean') fail(`${path}: estado de equipamento inválido.`);
    if (item['notes'] !== undefined && typeof item['notes'] !== 'string') fail(`${path}: observações inválidas.`);
    if (item['systemData'] !== undefined) {
      const result = rpgSystemRegistry.validateInventoryItemPayload(systemId, item['systemData']);
      if (!result.valid) {
        const issue = result.issues[0];
        fail(issue ? `${path}: dados do item incompatíveis (${issue.path}): ${issue.message}` : `${path}: dados do item incompatíveis com o sistema da campanha.`);
      }
    }

    return {
      id,
      name,
      category: item['category'] as InventoryItem['category'],
      quantity: item['quantity'] as number,
      equipped: item['equipped'] as boolean,
      ...(typeof item['notes'] === 'string' && item['notes'].trim() ? { notes: item['notes'].trim() } : {}),
      ...(item['systemData'] !== undefined ? { systemData: item['systemData'] as SystemExtensionPayload } : {})
    };
  });
}

async function uniqueCharacterId(store: CodexDataStore): Promise<CharacterId> {
  let id: CharacterId;
  do {
    const uuid = globalThis.crypto?.randomUUID?.();
    id = `char-${uuid ?? `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`}`;
  } while (await store.characters.getById(id));
  return id;
}

async function assertUniqueCharacterName(
  store: CodexDataStore,
  campaignId: CampaignId,
  ownerUserId: string,
  name: string,
  exceptCharacterId?: CharacterId
): Promise<void> {
  const key = normalizedName(name);
  const duplicate = (await store.characters.listByCampaign(campaignId)).some((character) =>
    character.id !== exceptCharacterId &&
    character.ownerUserId === ownerUserId &&
    normalizedName(character.name) === key
  );
  if (duplicate) fail('Você já possui um personagem com este nome nesta campanha.');
}

export async function createCharacter(
  store: CodexDataStore,
  actor: UserAccount,
  input: CreateCharacterInput
): Promise<Character> {
  assertActiveActor(actor);
  assertAllowedKeys(input, ['campaignId', 'name', 'concept', 'level', 'visibility', 'systemData'], 'criação do personagem');
  const campaignId = validateText((input as CreateCharacterInput).campaignId, 'uma campanha') as CampaignId;
  const campaign = requireActiveCampaign(await store.campaigns.getById(campaignId));
  if (!hasCampaignPermission(campaign, actor, 'character.create')) {
    fail('Seu perfil não tem permissão para criar personagens nesta campanha.');
  }

  const name = validateText((input as CreateCharacterInput).name, 'o nome do personagem');
  const concept = validateText((input as CreateCharacterInput).concept, 'o conceito do personagem');
  const level = validateLevel((input as CreateCharacterInput).level);
  validateSystemLevel(campaign.systemId, level);
  const visibility = validateVisibility((input as CreateCharacterInput).visibility);
  const systemData = validateSystemData(campaign, (input as CreateCharacterInput).systemData);
  await assertUniqueCharacterName(store, campaign.id, actor.id, name);

  const now = new Date().toISOString();
  const approvalStatus: CharacterApprovalStatus = campaign.characterApprovalMode === 'automatic'
    ? 'approved'
    : 'pending_approval';
  return store.characters.save({
    id: await uniqueCharacterId(store),
    campaignId: campaign.id,
    primaryAuthority: 'portal',
    ownerUserId: actor.id,
    controllerUserIds: [actor.id],
    name,
    concept,
    level,
    approvalStatus,
    visibility,
    systemId: campaign.systemId,
    systemData,
    inventory: [],
    progressionLog: [],
    createdAt: now,
    updatedAt: now
  });
}

function isSheetChange(input: Record<string, unknown>): boolean {
  return Object.hasOwn(input, 'level') || Object.hasOwn(input, 'systemData') || Object.hasOwn(input, 'inventory');
}

function areValuesEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (Array.isArray(left) || Array.isArray(right)) {
    return Array.isArray(left) && Array.isArray(right) &&
      left.length === right.length && left.every((value, index) => areValuesEqual(value, right[index]));
  }
  if (isRecord(left) || isRecord(right)) {
    if (!isRecord(left) || !isRecord(right)) return false;
    const leftKeys = Object.keys(left).sort();
    const rightKeys = Object.keys(right).sort();
    return leftKeys.length === rightKeys.length &&
      leftKeys.every((key, index) => key === rightKeys[index] && areValuesEqual(left[key], right[key]));
  }
  return false;
}

export async function updateCharacter(
  store: CodexDataStore,
  actor: UserAccount,
  campaignId: CampaignId,
  characterId: CharacterId,
  input: UpdateCharacterInput
): Promise<Character> {
  assertActiveActor(actor);
  assertAllowedKeys(input, ['name', 'concept', 'level', 'visibility', 'systemData', 'inventory'], 'edição do personagem');
  const campaign = requireActiveCampaign(await store.campaigns.getById(campaignId));
  const character = await store.characters.getById(characterId);
  if (!character || character.campaignId !== campaign.id) return fail('Personagem não encontrado nesta campanha.');
  if (!canEditCharacter(campaign, actor, character)) fail('Seu perfil não tem permissão para editar este personagem.');
  if (character.systemId !== campaign.systemId) fail('O sistema deste personagem não é compatível com a campanha.');
  if (!Object.keys(input).length) fail('Informe ao menos um campo para editar.');

  const patch = input as UpdateCharacterInput & Record<string, unknown>;
  const name = Object.hasOwn(patch, 'name') ? validateText(patch['name'], 'o nome do personagem') : character.name;
  const concept = Object.hasOwn(patch, 'concept') ? validateText(patch['concept'], 'o conceito do personagem') : character.concept;
  const level = Object.hasOwn(patch, 'level') ? validateLevel(patch['level']) : character.level;
  validateSystemLevel(campaign.systemId, level);
  const visibility = Object.hasOwn(patch, 'visibility') ? validateVisibility(patch['visibility']) : character.visibility;
  const systemData = Object.hasOwn(patch, 'systemData')
    ? validateSystemData(campaign, patch['systemData'])
    : character.systemData;
  const inventory = Object.hasOwn(patch, 'inventory')
    ? validateInventory(patch['inventory'], campaign.systemId)
    : character.inventory;
  await assertUniqueCharacterName(store, campaign.id, character.ownerUserId, name, character.id);

  const hasActualChanges = name !== character.name ||
    concept !== character.concept ||
    level !== character.level ||
    visibility !== character.visibility ||
    !areValuesEqual(systemData, character.systemData) ||
    !areValuesEqual(inventory, character.inventory);
  if (!hasActualChanges) return character;

  let approvalStatus = character.approvalStatus;
  if (character.approvalStatus === 'revision_requested') {
    approvalStatus = 'pending_approval';
  } else if (isSheetChange(patch) && !hasCampaignPermission(campaign, actor, 'character.approve')) {
    approvalStatus = campaign.characterApprovalMode === 'automatic' ? 'approved' : 'pending_approval';
  }
  const updatedCharacter: Character = {
    ...character,
    name,
    concept,
    level,
    visibility,
    systemData,
    inventory,
    approvalStatus,
    updatedAt: new Date().toISOString()
  };
  const campaignWithoutIneligibleSelections = clearIneligibleActiveCharacterReferences(campaign, updatedCharacter);
  if (campaignWithoutIneligibleSelections) {
    // Persist the invariant repair first; these independent repositories cannot commit atomically.
    await store.campaigns.save(campaignWithoutIneligibleSelections);
  }
  try {
    return await store.characters.save(updatedCharacter);
  } catch (error) {
    if (campaignWithoutIneligibleSelections) {
      throw new CharacterManagementError(
        'A seleção ativa incompatível foi removida, mas a edição do personagem não foi persistida. Os repositórios atuais não oferecem transação.'
      );
    }
    throw error;
  }
}

export async function reviewCharacter(
  store: CodexDataStore,
  actor: UserAccount,
  campaignId: CampaignId,
  characterId: CharacterId,
  decision: CharacterReviewDecision
): Promise<Character> {
  assertActiveActor(actor);
  if (decision !== 'approve' && decision !== 'reject') fail('Decisão de revisão inválida.');
  const campaign = requireActiveCampaign(await store.campaigns.getById(campaignId));
  if (!hasCampaignPermission(campaign, actor, 'character.approve')) {
    fail('Seu perfil não tem permissão para aprovar personagens nesta campanha.');
  }
  const character = await store.characters.getById(characterId);
  if (!character || character.campaignId !== campaign.id) return fail('Personagem não encontrado nesta campanha.');
  if (character.approvalStatus !== 'pending_approval') fail('Este personagem não está aguardando aprovação.');
  if (decision === 'approve') {
    if (character.systemId !== campaign.systemId) fail('O sistema deste personagem não é compatível com a campanha.');
    validateSystemLevel(campaign.systemId, character.level);
    const validation = rpgSystemRegistry.validateCharacterPayload(campaign.systemId, character.systemData);
    if (!validation.valid) {
      const firstIssue = validation.issues[0];
      return fail(firstIssue ? `Ficha inválida para aprovação (${firstIssue.path}): ${firstIssue.message}` : 'Ficha inválida para aprovação.');
    }
  }

  if (decision === 'approve') {
    validateInventory(character.inventory, campaign.systemId);
  }

  const updatedCharacter: Character = {
    ...character,
    approvalStatus: decision === 'approve' ? 'approved' : 'revision_requested',
    updatedAt: new Date().toISOString()
  };
  const campaignWithoutIneligibleSelections = clearIneligibleActiveCharacterReferences(campaign, updatedCharacter);
  if (campaignWithoutIneligibleSelections) {
    await store.campaigns.save(campaignWithoutIneligibleSelections);
  }
  try {
    return await store.characters.save(updatedCharacter);
  } catch (error) {
    if (campaignWithoutIneligibleSelections) {
      throw new CharacterManagementError(
        'A seleção ativa foi removida, mas a revisão do personagem não foi persistida. Os repositórios atuais não oferecem transação.'
      );
    }
    throw error;
  }
}
