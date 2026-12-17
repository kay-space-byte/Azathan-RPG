import assert from 'node:assert/strict';
import test from 'node:test';

import type { FoundryBridgeContract } from '../src/contracts/foundry.ts';
import type { SessionContext } from '../src/contracts/auth.ts';
import type { Character } from '../src/domain/characters.ts';
import { renderPlayerPortalView } from '../src/app/views/portal.ts';
import { renderCharacterSystemSections, renderCharacterSystemSummary } from '../src/app/ui/character-sheet.ts';
import { renderCharacterCard, flattenCharacterSystemData } from '../src/app/ui/rpg-components.ts';
import { createMockSeedSnapshot } from '../src/repositories/mock/seed.ts';
import { createMockDataStore } from '../src/repositories/mock/repositories.ts';
import { clearActiveCharacterForMember, setActiveCharacterForMember } from '../src/services/character-selection.ts';
import { PF2E_CHARACTER_SCHEMA_VERSION, type Pf2eCharacterPayload } from '../src/systems/pf2e/character.ts';

const validPayload: Pf2eCharacterPayload = {
  systemId: 'pf2e',
  schemaVersion: PF2E_CHARACTER_SCHEMA_VERSION,
  data: {
    identity: { ancestry: 'Human', background: 'Scout', className: 'Ranger', keyAttribute: 'dexterity' },
    abilityModifiers: { strength: 1, dexterity: 3, constitution: 1, intelligence: 0, wisdom: 2, charisma: 0 },
    proficiencies: {
      perception: 'expert',
      savingThrows: { fortitude: 'trained', reflex: 'expert', will: 'trained' },
      skills: [{ skill: 'acrobatics', governingAbility: 'dexterity', rank: 'trained' }],
      armor: { unarmored: 'trained', light: 'expert', medium: 'trained', heavy: 'untrained' },
      weapons: { unarmed: 'trained', simple: 'trained', martial: 'expert', advanced: 'untrained', other: 'untrained' }
    },
    defenses: { armorClass: 20, hitPoints: { maximum: 34, current: 29, temporary: 0 }, speedFeet: 25, specialMovement: [] },
    languages: ['Common'],
    senses: []
  }
};

const foundryBridge: FoundryBridgeContract = {
  supportedMajorVersion: 13,
  async getStatusForCampaign() { return 'standalone_no_foundry'; },
  async buildCharacterEnvelope() { return null; }
};

async function renderCampaignContent(store: ReturnType<typeof createMockDataStore>, userId: string, campaignId: string): Promise<string> {
  const user = (await store.users.getById(userId))!;
  const session: SessionContext = {
    mode: 'mvp_mock_profile_switch',
    activeUser: user,
    supportedFutureProviders: []
  };
  return renderPlayerPortalView({
    page: 'content',
    session,
    store,
    foundryBridge,
    selectedCampaignId: campaignId,
    activeContentTab: 'journals',
    isDrawerOpen: false,
    activeModal: null
  });
}

async function renderCharactersPage(
  store: ReturnType<typeof createMockDataStore>,
  userId: string,
  activeModal: { readonly kind: 'character'; readonly characterId: string } | { readonly kind: 'review_character'; readonly campaignId: string; readonly characterId: string } | null = null,
  characterMigrationReasons?: ReadonlyMap<string, string>
): Promise<string> {
  const user = (await store.users.getById(userId))!;
  const session: SessionContext = {
    mode: 'mvp_mock_profile_switch',
    activeUser: user,
    supportedFutureProviders: []
  };
  return renderPlayerPortalView({
    page: 'characters',
    session,
    store,
    foundryBridge,
    selectedCampaignId: 'camp-azathan',
    activeContentTab: 'journals',
    isDrawerOpen: false,
    activeModal,
    characterMigrationReasons
  });
}

test('apresenta objetos PF2e aninhados com caminhos legíveis', () => {
  const rows = flattenCharacterSystemData({
    identity: { ancestry: 'Human', keyAttribute: 'dexterity' },
    abilityModifiers: { dexterity: 3 },
    proficiencies: { skills: [{ skill: 'acrobatics', rank: 'trained' }] }
  });
  assert.ok(rows.some((row) => row.label === 'identity.ancestry' && row.value === 'Human'));
  assert.ok(rows.some((row) => row.label === 'abilityModifiers.dexterity' && row.value === '3'));
  assert.ok(rows.some((row) => row.label === 'proficiencies.skills[0].rank' && row.value === 'trained'));
  assert.ok(rows.every((row) => row.value !== '[object Object]'));
});

test('mantém valores genéricos escalares e evita [object Object] no cartão', () => {
  const character = createMockSeedSnapshot().characters[0]!;
  const html = renderCharacterCard({
    character: {
      ...character,
      systemData: {
        systemId: 'another-system',
        schemaVersion: 1,
        data: { customValue: 7, customGroup: { note: 'retained' } }
      }
    },
    campaignTitle: 'Test Campaign',
    systemLabel: 'Another system',
    editable: false,
    active: false,
    canSelectActive: false,
    canClearActive: false
  });
  assert.match(html, /customValue/);
  assert.match(html, />7</);
  assert.match(html, /customGroup\.note/);
  assert.match(html, /retained/);
  assert.doesNotMatch(html, /\[object Object\]/);

  const activeControls = renderCharacterCard({
    character,
    campaignTitle: 'Test Campaign',
    systemLabel: 'PF2E',
    editable: true,
    active: false,
    canSelectActive: true,
    canClearActive: true
  });
  assert.match(activeControls, /data-action="select-active-character"/);
});

test('visualiza personagem ativo persistido e reflete seleção, troca e cancelamento na campanha', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const seedCharacter = (await store.characters.getById('char-kaelen-1'))!;
  const first = { ...seedCharacter, systemData: validPayload };
  const second = {
    ...first,
    id: 'char-active-second',
    name: 'Sarya do Vale'
  };
  await store.characters.save(first);
  await store.characters.save(second);

  await setActiveCharacterForMember(store, player, 'camp-azathan', first.id);
  let html = await renderCampaignContent(store, player.id, 'camp-azathan');
  assert.match(html, /Varek Dren/);
  assert.match(html, /data-character-id="char-kaelen-1"/);
  assert.match(html, /Ativo nesta campanha/);
  assert.match(html, /data-action="clear-active-character"/);

  await setActiveCharacterForMember(store, player, 'camp-azathan', second.id);
  html = await renderCampaignContent(store, player.id, 'camp-azathan');
  assert.match(html, /Sarya do Vale/);
  assert.match(html, /data-character-id="char-active-second"/);

  await clearActiveCharacterForMember(store, player, 'camp-azathan');
  html = await renderCampaignContent(store, player.id, 'camp-azathan');
  assert.match(html, /Nenhum personagem está selecionado nesta campanha/);
  assert.doesNotMatch(html, /data-action="clear-active-character"/);
});

test('campanha arquivada mostra seleção histórica sem controles operacionais', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const seedCharacter = (await store.characters.getById('char-kaelen-1'))!;
  const historical = {
    ...seedCharacter,
    id: 'char-archived-history',
    campaignId: 'camp-archived',
    systemData: validPayload
  };
  await store.characters.save(historical);
  const campaign = (await store.campaigns.getById('camp-archived'))!;
  await store.campaigns.save({
    ...campaign,
    members: campaign.members.map((member) => member.userId === player.id
      ? { ...member, activeCharacterId: historical.id }
      : member)
  });

  const html = await renderCampaignContent(store, player.id, 'camp-archived');
  assert.match(html, /Campanha arquivada/);
  assert.match(html, /Seleção histórica/);
  assert.match(html, /Varek Dren/);
  assert.doesNotMatch(html, /Ativo nesta campanha/);
  assert.doesNotMatch(html, /data-action="select-active-character"/);
  assert.doesNotMatch(html, /data-action="clear-active-character"/);
});

test('personagem pendente não oferece seleção e exibe o motivo de indisponibilidade', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const character = (await store.characters.getById('char-kaelen-1'))!;
  await store.characters.save({ ...character, approvalStatus: 'pending_approval', systemData: validPayload });
  const session: SessionContext = {
    mode: 'mvp_mock_profile_switch', activeUser: player, supportedFutureProviders: []
  };

  const html = await renderPlayerPortalView({
    page: 'characters',
    session,
    store,
    foundryBridge,
    selectedCampaignId: 'camp-azathan',
    activeContentTab: 'journals',
    isDrawerOpen: false,
    activeModal: null
  });
  assert.doesNotMatch(html, /data-action="select-active-character" data-campaign-id="camp-azathan" data-character-id="char-kaelen-1"/);
  assert.match(html, /Somente personagens aprovados podem ser selecionados/);
});

test('ficha legada incompleta permanece visível como indisponível com motivo específico', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const character = (await store.characters.getById('char-kaelen-1'))!;
  const session: SessionContext = {
    mode: 'mvp_mock_profile_switch', activeUser: player, supportedFutureProviders: []
  };

  const html = await renderPlayerPortalView({
    page: 'characters',
    session,
    store,
    foundryBridge,
    selectedCampaignId: 'camp-azathan',
    activeContentTab: 'journals',
    isDrawerOpen: false,
    activeModal: null,
    characterMigrationReasons: new Map([[character.id, 'Ficha PF2e v1 incompleta. Campos ausentes: abilityModifiers.strength.']])
  });
  assert.match(html, /Ficha PF2e v1 incompleta/);
  assert.match(html, /abilityModifiers\.strength/);
  assert.doesNotMatch(html, /data-action="select-active-character" data-campaign-id="camp-azathan" data-character-id="char-kaelen-1"/);
});

test('organiza fichas por campanha, mantém status e controles e mostra campanha sem personagens', async () => {
  const store = createMockDataStore();
  const activeCharacter = (await store.characters.getById('char-kaelen-1'))!;
  await store.characters.save({ ...activeCharacter, systemData: validPayload });
  const archivedCharacterId = 'char-group-archived';
  await store.characters.save({
    ...activeCharacter,
    id: archivedCharacterId,
    campaignId: 'camp-archived',
    name: 'Personagem Histórico',
    systemData: validPayload
  });
  const archivedCampaign = (await store.campaigns.getById('camp-archived'))!;
  await store.campaigns.save({
    ...archivedCampaign,
    members: archivedCampaign.members.map((member) => member.userId === 'user-player-1'
      ? { ...member, activeCharacterId: archivedCharacterId }
      : member)
  });
  const html = await renderCharactersPage(store, 'user-player-1');

  assert.match(html, /class="az-character-campaign-group" aria-labelledby="characters-campaign-camp-azathan"/);
  assert.match(html, /characters-campaign-camp-standalone/);
  assert.match(html, /characters-campaign-camp-archived/);
  assert.match(html, /Contos de Azathan/);
  assert.match(html, /Crônicas de Fronteira/);
  assert.match(html, /Personagem Histórico/);
  assert.match(html, /Nenhum personagem nesta campanha/);
  assert.match(html, /Aprovado/);
  assert.match(html, /Aguardando aprovação/);
  assert.match(html, /Ancestralidade/);
  assert.match(html, /Atributo-chave/);
  assert.doesNotMatch(html, /identity\.ancestry/);
  assert.match(html, /data-action="inspect-character"/);
  assert.match(html, /data-action="select-active-character"/);
  const archivedCard = html.match(/<article class="az-card az-character-card" aria-label="Ficha de Personagem Histórico">[\s\S]*?<\/article>/)?.[0];
  assert.ok(archivedCard);
  assert.match(archivedCard, /Seleção histórica/);
  assert.doesNotMatch(archivedCard, /data-action="select-active-character"|data-action="clear-active-character"/);
});

test('mostra estado vazio distinto quando não há campanhas vinculadas', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  for (const campaign of await store.campaigns.listForUser(player.id)) {
    await store.campaigns.deleteById(campaign.id);
  }

  const html = await renderCharactersPage(store, player.id);
  assert.match(html, /Nenhuma campanha vinculada/);
  assert.match(html, /href="#\/portal\/campanhas"/);
  assert.doesNotMatch(html, /az-character-campaign-group/);
});

test('mostra estado vazio quando há campanhas mas nenhuma ficha está visível', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const campaignCharacters = await store.characters.listByCampaign('camp-azathan');
  for (const character of campaignCharacters) {
    await store.characters.save({
      ...character,
      ownerUserId: 'user-player-2',
      controllerUserIds: ['user-player-2'],
      visibility: 'private'
    });
  }

  const html = await renderCharactersPage(store, player.id);
  assert.match(html, /Nenhum personagem visível/);
  assert.match(html, /Nenhuma ficha está visível para este perfil nesta campanha/);
  assert.doesNotMatch(html, /data-action="inspect-character"/);
});

test('fila de revisão concede leitura excepcional apenas para pendentes e mantém fichas privadas fora da lista comum', async () => {
  const store = createMockDataStore();
  const reviewer = (await store.users.getById('user-owner'))!;
  const campaign = (await store.campaigns.getById('camp-azathan'))!;
  await store.campaigns.save({
    ...campaign,
    members: campaign.members.map((member) => member.userId === reviewer.id
      ? { ...member, customPermissions: { 'character.approve': true, 'character.edit_any': false } }
      : member)
  });
  const source = (await store.characters.getById('char-kaelen-1'))!;
  const privatePending = {
    ...source,
    id: 'char-review-private',
    ownerUserId: 'user-player-2',
    controllerUserIds: ['user-player-2'],
    name: 'Segredo em revisão',
    approvalStatus: 'pending_approval' as const,
    visibility: 'private' as const
  };
  const gmOnlyPending = {
    ...privatePending,
    id: 'char-review-gm-only',
    name: 'Arquivo dos Mestres',
    visibility: 'gms_only' as const
  };
  const incompatibleItemPending: Character = {
    ...privatePending,
    id: 'char-review-incompatible-item',
    name: 'Carga de outro sistema',
    systemData: validPayload,
    inventory: [{
      id: 'review-wrong-system-item',
      name: 'Relíquia de outro sistema',
      category: 'gear',
      quantity: 1,
      equipped: false,
      systemData: { systemId: 'dnd5e', schemaVersion: 1, data: { kind: 'weapon' } }
    }]
  };
  const approvedPrivate = {
    ...privatePending,
    id: 'char-review-already-approved',
    name: 'Privada já aprovada',
    approvalStatus: 'approved' as const
  };
  await store.characters.save(privatePending);
  await store.characters.save(gmOnlyPending);
  await store.characters.save(incompatibleItemPending);
  await store.characters.save(approvedPrivate);

  const reviewerHtml = await renderCharactersPage(store, reviewer.id);
  assert.match(reviewerHtml, /az-character-review-queue/);
  assert.match(reviewerHtml, /Segredo em revisão/);
  assert.match(reviewerHtml, /Arquivo dos Mestres/);
  assert.match(reviewerHtml, /Relíquia de outro sistema/);
  assert.match(reviewerHtml, /Inventário 1/);
  assert.match(reviewerHtml, /Expected the pf2e system id/);
  assert.match(reviewerHtml, /data-decision="approve" data-campaign-id="camp-azathan" data-character-id="char-review-incompatible-item" disabled/);
  assert.doesNotMatch(reviewerHtml, /Privada já aprovada/);
  assert.match(reviewerHtml, /data-action="inspect-review-character" data-campaign-id="camp-azathan" data-character-id="char-review-private"/);
  assert.match(reviewerHtml, /data-action="review-character" data-decision="approve" data-campaign-id="camp-azathan" data-character-id="char-review-private"/);
  assert.match(reviewerHtml, /data-action="review-character" data-decision="reject" data-campaign-id="camp-azathan" data-character-id="char-review-private"/);
  assert.doesNotMatch(reviewerHtml, /<article class="az-card az-character-card" aria-label="Ficha de Segredo em revisão"/);
  assert.doesNotMatch(reviewerHtml, /<article class="az-card az-character-card" aria-label="Ficha de Arquivo dos Mestres"/);

  const playerHtml = await renderCharactersPage(store, 'user-player-1');
  assert.doesNotMatch(playerHtml, /az-character-review-queue/);
  assert.doesNotMatch(playerHtml, /Segredo em revisão|Arquivo dos Mestres/);

  const ordinaryModalHtml = await renderCharactersPage(store, reviewer.id, {
    kind: 'character', characterId: privatePending.id
  });
  assert.doesNotMatch(ordinaryModalHtml, /class="az-modal-backdrop"/);
  const reviewModalHtml = await renderCharactersPage(store, reviewer.id, {
    kind: 'review_character', campaignId: campaign.id, characterId: privatePending.id
  });
  assert.match(reviewModalHtml, /class="az-modal-backdrop"/);
  assert.match(reviewModalHtml, /Segredo em revisão/);
  assert.match(reviewModalHtml, /Pistola de Relíquia Restaurada/);

  const unauthorizedReviewModal = await renderCharactersPage(store, 'user-player-1', {
    kind: 'review_character', campaignId: campaign.id, characterId: privatePending.id
  });
  assert.doesNotMatch(unauthorizedReviewModal, /class="az-modal-backdrop"/);
  const wrongCampaignReviewModal = await renderCharactersPage(store, reviewer.id, {
    kind: 'review_character', campaignId: 'camp-standalone', characterId: privatePending.id
  });
  assert.doesNotMatch(wrongCampaignReviewModal, /class="az-modal-backdrop"/);

  await store.users.save({ ...reviewer, status: 'suspended' });
  const inactiveReviewerHtml = await renderCharactersPage(store, reviewer.id);
  assert.doesNotMatch(inactiveReviewerHtml, /az-character-review-queue/);
});

test('fila de revisão fica isolada por campanha e não oferece decisões em campanhas arquivadas', async () => {
  const store = createMockDataStore();
  const reviewer = (await store.users.getById('user-owner'))!;
  const activeCampaign = (await store.campaigns.getById('camp-azathan'))!;
  await store.campaigns.save({
    ...activeCampaign,
    members: activeCampaign.members.map((member) => member.userId === reviewer.id
      ? { ...member, customPermissions: { 'character.approve': true } }
      : member)
  });
  const standaloneCampaign = (await store.campaigns.getById('camp-standalone'))!;
  await store.campaigns.save({
    ...standaloneCampaign,
    members: [...standaloneCampaign.members, { userId: reviewer.id, roleId: 'gm', joinedAt: reviewer.createdAt }]
  });
  const source = (await store.characters.getById('char-kaelen-1'))!;
  await store.characters.save({
    ...source,
    id: 'char-only-azathan-review',
    name: 'Somente na primeira campanha',
    approvalStatus: 'pending_approval',
    visibility: 'private'
  });
  await store.characters.save({
    ...source,
    id: 'char-azathan-historical-public',
    name: 'Registro histórico visível',
    approvalStatus: 'approved',
    visibility: 'campaign_party'
  });
  await store.characters.save({
    ...source,
    id: 'char-standalone-incompatible',
    campaignId: standaloneCampaign.id,
    name: 'Sistema incompatível',
    approvalStatus: 'pending_approval',
    visibility: 'private',
    systemId: 'other-system' as Character['systemId']
  });
  await store.campaigns.save({ ...activeCampaign, status: 'archived' });

  const html = await renderCharactersPage(store, reviewer.id);
  const azathanGroup = html.match(/<section class="az-character-campaign-group" aria-labelledby="characters-campaign-camp-azathan">[\s\S]*?<\/section>/)?.[0];
  const standaloneGroup = html.match(/<section class="az-character-campaign-group" aria-labelledby="characters-campaign-camp-standalone">[\s\S]*?<\/section>/)?.[0];
  assert.ok(azathanGroup);
  assert.ok(standaloneGroup);
  assert.doesNotMatch(azathanGroup, /Somente na primeira campanha/);
  assert.doesNotMatch(standaloneGroup, /Somente na primeira campanha/);
  assert.doesNotMatch(azathanGroup, /data-action="inspect-review-character"|data-action="review-character"/);
  assert.match(azathanGroup, /modo somente leitura/);
  assert.match(azathanGroup, /Nenhuma ficha aguarda revisão/);
  assert.match(html, /Registro histórico visível/);
  assert.match(html, /data-action="inspect-character"\s+data-character-id="char-azathan-historical-public"/);
  assert.match(standaloneGroup, /Sistema incompatível/);
  assert.match(standaloneGroup, /Aprovação indisponível/);
  assert.match(standaloneGroup, /data-decision="approve"[^>]*disabled/);
  assert.match(standaloneGroup, /data-decision="reject"/);
});

test('modal excepcional de revisão só abre na página de personagens', async () => {
  const store = createMockDataStore();
  const reviewer = (await store.users.getById('user-owner'))!;
  const character = (await store.characters.getById('char-kaelen-2'))!;
  const html = await renderPlayerPortalView({
    page: 'content',
    session: { mode: 'mvp_mock_profile_switch', activeUser: reviewer, supportedFutureProviders: [] },
    store,
    foundryBridge,
    selectedCampaignId: 'camp-azathan',
    activeContentTab: 'journals',
    isDrawerOpen: false,
    activeModal: { kind: 'review_character', campaignId: character.campaignId, characterId: character.id }
  });
  assert.doesNotMatch(html, /role="dialog"[\s\S]*?Orin Sombra-Cinza/);

  const campaign = (await store.campaigns.getById(character.campaignId))!;
  await store.campaigns.save({ ...campaign, status: 'archived' });
  const archivedReviewHtml = await renderCharactersPage(store, reviewer.id, {
    kind: 'review_character', campaignId: character.campaignId, characterId: character.id
  });
  assert.doesNotMatch(archivedReviewHtml, /class="az-modal-backdrop"/);
});

test('modal organiza campos reais do PF2e v2 em seções legíveis', async () => {
  const store = createMockDataStore();
  const character = (await store.characters.getById('char-kaelen-1'))!;
  await store.characters.save({ ...character, systemData: validPayload });

  const html = await renderCharactersPage(store, 'user-player-1', {
    kind: 'character',
    characterId: character.id
  });

  for (const section of ['Identidade', 'Atributos', 'Proficiências', 'Defesas', 'Idiomas e sentidos', 'Inventário', 'Histórico de Progressão']) {
    assert.match(html, new RegExp(section));
  }
  for (const field of ['Ancestralidade', 'Human', 'Força', 'Destreza', 'Fortitude', 'Acrobacia', 'Classe de Armadura', 'Pontos de Vida', 'Common']) {
    assert.match(html, new RegExp(field));
  }
  assert.match(html, /Pistola de Relíquia Restaurada/);
  assert.match(html, /Criação inicial aprovada pelo Mestre/);
  assert.doesNotMatch(html, /\[object Object\]/);
});

test('modal preserva apresentação genérica para sistemas sem renderer específico', async () => {
  const store = createMockDataStore();
  const character = (await store.characters.getById('char-kaelen-1'))!;
  const systemId = 'custom-rpg' as Character['systemId'];
  await store.characters.save({
    ...character,
    systemId,
    systemData: {
      systemId,
      schemaVersion: 1,
      data: { customValue: 7, customGroup: { note: 'Retido no sistema' } }
    }
  });

  const html = await renderCharactersPage(store, 'user-player-1', {
    kind: 'character',
    characterId: character.id
  });

  assert.match(html, /Dados de custom-rpg/);
  assert.match(html, /customGroup\.note/);
  assert.match(html, /Retido no sistema/);
  assert.doesNotMatch(html, /\[object Object\]/);
});

test('modal de ficha PF2e v1 informa dados indisponíveis e preserva identidade existente', async () => {
  const store = createMockDataStore();
  const character = (await store.characters.getById('char-kaelen-1'))!;
  const reason = 'Ficha PF2e v1 incompleta. Campos obrigatórios ausentes: abilityModifiers.strength, proficiencies.perception.';

  const html = await renderCharactersPage(
    store,
    'user-player-1',
    { kind: 'character', characterId: character.id },
    new Map([[character.id, reason]])
  );

  assert.match(html, /Ficha PF2e incompleta/);
  assert.match(html, /abilityModifiers\.strength/);
  assert.match(html, /proficiencies\.perception/);
  assert.match(html, /Ancestralidade/);
  assert.match(html, /Humano/);
  assert.match(html, /Atributos/);
  assert.doesNotMatch(html, /\[object Object\]/);
});

test('payload PF2e v2 inválido mostra os erros do validador v2 no cartão e no modal', () => {
  const { strength: _strength, ...missingStrength } = validPayload.data.abilityModifiers;
  const missingFieldPayload = {
    ...validPayload,
    data: { ...validPayload.data, abilityModifiers: missingStrength }
  };
  const staleNotice = 'Aviso anterior: ficha indisponível para seleção.';
  const missingFieldModal = renderCharacterSystemSections('pf2e', missingFieldPayload, 'PF2e', staleNotice);
  const missingFieldCard = renderCharacterSystemSummary('pf2e', missingFieldPayload, staleNotice);

  assert.match(missingFieldModal, /abilityModifiers\.strength/);
  assert.match(missingFieldModal, /Expected a safe integer/);
  assert.match(missingFieldModal, /Aviso de disponibilidade: Aviso anterior/);
  assert.match(missingFieldCard, /abilityModifiers\.strength/);
  assert.match(missingFieldCard, /Expected a safe integer/);

  const malformedStructurePayload = {
    ...validPayload,
    data: {
      ...validPayload.data,
      defenses: { ...validPayload.data.defenses, hitPoints: 'estrutura inválida' }
    }
  };
  const malformedStructureModal = renderCharacterSystemSections('pf2e', malformedStructurePayload, 'PF2e');
  assert.match(malformedStructureModal, /defenses\.hitPoints/);
  assert.match(malformedStructureModal, /Expected an object/);
});
