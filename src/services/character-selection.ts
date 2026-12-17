import type { CodexDataStore } from '../contracts/index.ts';
import type { Campaign, CampaignId, CharacterId, UserAccount } from '../domain/index.ts';
import { selectActiveCharacterForMember } from '../domain/character-selection.ts';
import { rpgSystemRegistry } from '../systems/registry.ts';

export class CharacterSelectionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CharacterSelectionError';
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
      case 'character_not_controlled_by_member': return fail('Seu perfil não controla este personagem.');
      case 'campaign_archived': return fail('Esta campanha está arquivada.');
      case 'campaign_member_required': return fail('Você precisa participar da campanha.');
    }
  }

  if (character.systemId !== campaign.systemId) {
    return fail('O sistema deste personagem não é compatível com a campanha.');
  }
  const validation = rpgSystemRegistry.validateCharacterPayload(campaign.systemId, character.systemData);
  if (!validation.valid) {
    return fail(validation.issues[0]?.message ?? 'Os dados do personagem não são válidos para este sistema.');
  }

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
