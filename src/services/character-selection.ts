import type { CodexDataStore } from '../contracts/index.ts';
import type { Campaign, CampaignId, Character, CharacterId, UserAccount } from '../domain/index.ts';
import { selectActiveCharacterForMember } from '../domain/character-selection.ts';
import { rpgSystemRegistry } from '../systems/registry.ts';

export class CharacterSelectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CharacterSelectionError';
  }
}

export type ActiveCharacterReconciliationFailure =
  | { readonly stage: 'load'; readonly message: string }
  | { readonly stage: 'save'; readonly campaignId: CampaignId; readonly message: string };

export class ActiveCharacterReconciliationError extends Error {
  readonly failures: readonly ActiveCharacterReconciliationFailure[];
  readonly reconciledCampaignIds: readonly CampaignId[];

  constructor(
    failures: readonly ActiveCharacterReconciliationFailure[],
    reconciledCampaignIds: readonly CampaignId[]
  ) {
    const failureSummary = failures.map((failure) =>
      failure.stage === 'load'
        ? `falha ao carregar campanhas/personagens: ${failure.message}`
        : `campanha ${failure.campaignId}: ${failure.message}`
    ).join('; ');
    const persistedSummary = reconciledCampaignIds.length
      ? `Campanhas já reconciliadas: ${reconciledCampaignIds.join(', ')}.`
      : 'Nenhuma campanha teve a reconciliação persistida.';
    super(`A reconciliação das seleções ativas foi parcial. ${persistedSummary} Falhas: ${failureSummary}. Algumas seleções podem não ter sido reconciliadas.`);
    this.failures = failures;
    this.reconciledCampaignIds = reconciledCampaignIds;
    this.name = 'ActiveCharacterReconciliationError';
  }
}

function fail(message: string): never {
  throw new CharacterSelectionError(message);
}

function requireActiveMemberCampaign(campaign: Campaign | null, actor: UserAccount): Campaign {
  if (actor.status !== 'active') return fail('Somente perfis ativos podem selecionar um personagem.');
  if (!campaign) return fail('Campanha não encontrada.');
  if (campaign.status !== 'active') return fail('Esta campanha está arquivada.');
  if (!campaign.members.some((member) => member.userId === actor.id)) {
    return fail('Você precisa participar da campanha para selecionar um personagem ativo.');
  }
  return campaign;
}

/** Shared eligibility check for service enforcement, UI feedback, and stale-selection cleanup. */
export function getActiveCharacterSelectionIssue(
  campaign: Campaign,
  memberUserId: UserAccount['id'],
  character: Character
): string | null {
  const selection = selectActiveCharacterForMember(campaign, memberUserId, character);
  if (!selection.valid) {
    switch (selection.reason) {
      case 'character_from_another_campaign': return 'Este personagem pertence a outra campanha.';
      case 'character_not_approved': return 'Somente personagens aprovados podem ser selecionados.';
      case 'character_not_controlled_by_member': return 'Seu perfil não controla este personagem.';
      case 'campaign_archived': return 'Esta campanha está arquivada.';
      case 'campaign_member_required': return 'Você precisa participar da campanha.';
    }
  }

  return getCharacterSystemCompatibilityIssue(campaign, character);
}

function getCharacterSystemCompatibilityIssue(campaign: Campaign, character: Character): string | null {
  if (character.systemId !== campaign.systemId) {
    return 'O sistema deste personagem não é compatível com a campanha.';
  }
  const levelValidation = rpgSystemRegistry.validateCharacterLevel(campaign.systemId, character.level);
  if (!levelValidation.valid) {
    return levelValidation.issues[0]?.message ?? 'O nível do personagem não é válido para este sistema.';
  }
  const validation = rpgSystemRegistry.validateCharacterPayload(campaign.systemId, character.systemData);
  if (!validation.valid) {
    return validation.issues[0]?.message ?? 'Os dados do personagem não são válidos para este sistema.';
  }
  return null;
}

/** Removes only active references to this character that no longer satisfy selection rules. */
export function clearIneligibleActiveCharacterReferences(
  campaign: Campaign,
  character: Character
): Campaign | null {
  if (
    campaign.status === 'archived' ||
    !campaign.members.some((member) => member.activeCharacterId === character.id)
  ) return null;

  let changed = false;
  const members = campaign.members.map((member) => {
    if (
      member.activeCharacterId !== character.id ||
      getActiveCharacterSelectionIssue(campaign, member.userId, character) === null
    ) return member;
    changed = true;
    const { activeCharacterId: _activeCharacterId, ...withoutActiveCharacter } = member;
    return withoutActiveCharacter;
  });
  return changed ? { ...campaign, members, updatedAt: new Date().toISOString() } : null;
}

/** Repairs orphaned or ineligible active references when the application loads its repositories. */
export async function reconcileActiveCharacterSelections(store: CodexDataStore): Promise<void> {
  let campaigns: Awaited<ReturnType<CodexDataStore['campaigns']['listAll']>>;
  let characters: Awaited<ReturnType<CodexDataStore['characters']['listAll']>>;
  try {
    [campaigns, characters] = await Promise.all([
      store.campaigns.listAll(),
      store.characters.listAll()
    ]);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new ActiveCharacterReconciliationError([{ stage: 'load', message: detail }], []);
  }
  const charactersById = new Map(characters.map((character) => [character.id, character]));
  const reconciledCampaignIds: CampaignId[] = [];
  const failures: ActiveCharacterReconciliationFailure[] = [];

  for (const campaign of campaigns) {
    if (campaign.status === 'archived') continue;
    let changed = false;
    const members = campaign.members.map((member) => {
      if (!member.activeCharacterId) return member;
      const character = charactersById.get(member.activeCharacterId);
      if (
        character &&
        getActiveCharacterSelectionIssue(campaign, member.userId, character) === null
      ) return member;

      changed = true;
      const { activeCharacterId: _activeCharacterId, ...withoutActiveCharacter } = member;
      return withoutActiveCharacter;
    });
    if (changed) {
      try {
        await store.campaigns.save({ ...campaign, members, updatedAt: new Date().toISOString() });
        reconciledCampaignIds.push(campaign.id);
      } catch (error) {
        failures.push({
          stage: 'save',
          campaignId: campaign.id,
          message: error instanceof Error ? error.message : String(error)
        });
      }
    }
  }
  if (failures.length) {
    throw new ActiveCharacterReconciliationError(failures, reconciledCampaignIds);
  }
}

export async function setActiveCharacterForMember(
  store: CodexDataStore,
  actor: UserAccount,
  campaignId: CampaignId,
  characterId: CharacterId
): Promise<Campaign> {
  const campaign = requireActiveMemberCampaign(await store.campaigns.getById(campaignId), actor);
  const character = await store.characters.getById(characterId);
  if (!character) return fail('Personagem não encontrado.');

  const selection = selectActiveCharacterForMember(campaign, actor.id, character);
  if (!selection.valid) {
    switch (selection.reason) {
      case 'character_from_another_campaign': return fail('Este personagem pertence a outra campanha.');
      case 'character_not_approved': return fail('Somente personagens aprovados podem ser selecionados.');
      case 'character_not_controlled_by_member': return fail('Seu perfil não controla este personagem.');
      case 'campaign_archived': return fail('Esta campanha está arquivada.');
      case 'campaign_member_required': return fail('Você precisa participar da campanha.');
    }
  }

  const compatibilityIssue = getCharacterSystemCompatibilityIssue(campaign, character);
  if (compatibilityIssue) return fail(compatibilityIssue);

  const members = campaign.members.map((member) =>
    member.userId === actor.id ? selection.member : member
  );
  return store.campaigns.save({ ...campaign, members, updatedAt: new Date().toISOString() });
}

export async function clearActiveCharacterForMember(
  store: CodexDataStore,
  actor: UserAccount,
  campaignId: CampaignId
): Promise<Campaign> {
  const campaign = requireActiveMemberCampaign(await store.campaigns.getById(campaignId), actor);
  const members = campaign.members.map((member) => {
    if (member.userId !== actor.id) return member;
    const { activeCharacterId: _activeCharacterId, ...withoutActiveCharacter } = member;
    return withoutActiveCharacter;
  });
  return store.campaigns.save({ ...campaign, members, updatedAt: new Date().toISOString() });
}
