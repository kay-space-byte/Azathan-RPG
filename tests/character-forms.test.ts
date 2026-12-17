import assert from 'node:assert/strict';
import test from 'node:test';

import type { FoundryBridgeContract, SessionContext } from '../src/contracts/index.ts';
import type { SystemExtensionPayload } from '../src/domain/index.ts';
import { renderPlayerPortalView } from '../src/app/views/portal.ts';
import {
  buildCharacterUpdatePatch,
  buildPf2eCharacterFormPayload,
  renderCreateCharacterModal,
  supportsCharacterCreation,
  toPf2ePayload,
  type CharacterFormValues
} from '../src/app/ui/character-forms.ts';
import { createCharacter } from '../src/services/characters.ts';
import { createMockDataStore } from '../src/repositories/mock/repositories.ts';
import { rpgSystemRegistry } from '../src/systems/registry.ts';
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
      skills: [{ skill: 'acrobatics', governingAbility: 'dexterity', rank: 'trained', itemBonus: 1 }],
      armor: { unarmored: 'trained', light: 'expert', medium: 'trained', heavy: 'untrained' },
      weapons: { unarmed: 'trained', simple: 'trained', martial: 'expert', advanced: 'untrained', other: 'untrained' }
    },
    defenses: {
      armorClass: 20,
      hitPoints: { maximum: 34, current: 29, temporary: 0 },
      speedFeet: 25,
      specialMovement: []
    },
    languages: ['Common'],
    senses: []
  }
};

const validValues: CharacterFormValues = {
  name: 'Nalia Vento-Prateado',
  concept: 'Batedora das terras antigas',
  level: '1',
  visibility: 'campaign_party',
  'pf2e.identity.ancestry': 'Human',
  'pf2e.identity.background': 'Scout',
  'pf2e.identity.className': 'Ranger',
  'pf2e.identity.keyAttribute': 'dexterity',
  'pf2e.abilityModifiers.strength': '1',
  'pf2e.abilityModifiers.dexterity': '3',
  'pf2e.abilityModifiers.constitution': '1',
  'pf2e.abilityModifiers.intelligence': '0',
  'pf2e.abilityModifiers.wisdom': '2',
  'pf2e.abilityModifiers.charisma': '0',
  'pf2e.proficiencies.perception': 'expert',
  'pf2e.proficiencies.savingThrows.fortitude': 'trained',
  'pf2e.proficiencies.savingThrows.reflex': 'expert',
  'pf2e.proficiencies.savingThrows.will': 'trained',
  'pf2e.skill.0.skill': 'acrobatics',
  'pf2e.skill.0.governingAbility': 'dexterity',
  'pf2e.skill.0.rank': 'trained',
  'pf2e.skill.0.itemBonus': '1',
  'pf2e.proficiencies.armor.unarmored': 'trained',
  'pf2e.proficiencies.armor.light': 'expert',
  'pf2e.proficiencies.armor.medium': 'trained',
  'pf2e.proficiencies.armor.heavy': 'untrained',
  'pf2e.proficiencies.weapons.unarmed': 'trained',
  'pf2e.proficiencies.weapons.simple': 'trained',
  'pf2e.proficiencies.weapons.martial': 'expert',
  'pf2e.proficiencies.weapons.advanced': 'untrained',
  'pf2e.proficiencies.weapons.other': 'untrained',
  'pf2e.defenses.armorClass': '20',
  'pf2e.defenses.hitPoints.maximum': '34',
  'pf2e.defenses.hitPoints.current': '29',
  'pf2e.defenses.hitPoints.temporary': '0',
  'pf2e.defenses.speedFeet': '25',
  'pf2e.languages': 'Common',
  'pf2e.senses': ''
};

const foundryBridge: FoundryBridgeContract = {
  supportedMajorVersion: 13,
  async getStatusForCampaign() { return 'standalone_no_foundry'; },
  async buildCharacterEnvelope() { return null; }
};

async function renderCharactersPage(
  store: ReturnType<typeof createMockDataStore>,
  userId: string,
  activeModal: Parameters<typeof renderPlayerPortalView>[0]['activeModal'] = null,
  campaignFeedback: Parameters<typeof renderPlayerPortalView>[0]['campaignFeedback'] = null
): Promise<string> {
  const activeUser = (await store.users.getById(userId))!;
  const session: SessionContext = { mode: 'mvp_mock_profile_switch', activeUser, supportedFutureProviders: [] };
  return renderPlayerPortalView({
    page: 'characters', session, store, foundryBridge,
    selectedCampaignId: 'camp-azathan', activeContentTab: 'journals',
    isDrawerOpen: false, activeModal, campaignFeedback
  });
}

test('o formulário PF2e pede os campos obrigatórios sem preencher modificadores por padrão', async () => {
  const store = createMockDataStore();
  const campaign = (await store.campaigns.getById('camp-azathan'))!;
  const html = renderCreateCharacterModal({ campaigns: [campaign], initialCampaignId: campaign.id });

  for (const field of [
    'pf2e.identity.ancestry', 'pf2e.identity.background', 'pf2e.identity.className',
    'pf2e.identity.keyAttribute', 'pf2e.abilityModifiers.strength',
    'pf2e.abilityModifiers.dexterity', 'pf2e.abilityModifiers.constitution',
    'pf2e.abilityModifiers.intelligence', 'pf2e.abilityModifiers.wisdom',
    'pf2e.abilityModifiers.charisma', 'pf2e.proficiencies.perception',
    'pf2e.proficiencies.savingThrows.fortitude', 'pf2e.defenses.armorClass',
    'pf2e.defenses.hitPoints.maximum', 'pf2e.defenses.hitPoints.current',
    'pf2e.defenses.hitPoints.temporary', 'pf2e.defenses.speedFeet', 'pf2e.languages', 'pf2e.senses'
  ]) assert.ok(html.includes(`name="${field}"`), `campo ausente: ${field}`);

  assert.match(html, /name="pf2e\.abilityModifiers\.strength" type="number" value="" required min="-1" max="7" step="1"/);
  assert.match(html, /name="level" type="number" value="" required min="1" max="20" step="1"/);
  assert.match(html, /A lista pode ficar vazia/);
  assert.match(html, /data-action="add-character-skill"/);
});

test('o adaptador PF2e valida campos ausentes, nível e limites ao criar o payload do formulário', () => {
  const candidate = buildPf2eCharacterFormPayload(validValues, undefined, 1);
  assert.equal(rpgSystemRegistry.validateCharacterPayload('pf2e', candidate).valid, true);

  const incomplete = { ...validValues } as Record<string, string>;
  delete incomplete['pf2e.identity.ancestry'];
  delete incomplete['pf2e.abilityModifiers.strength'];
  const invalid = buildPf2eCharacterFormPayload(incomplete, undefined, 1);
  const validation = rpgSystemRegistry.validateCharacterPayload('pf2e', invalid);
  assert.equal(validation.valid, false);
  if (!validation.valid) {
    assert.ok(validation.issues.some((issue) => issue.path === 'identity.ancestry'));
    assert.ok(validation.issues.some((issue) => issue.path === 'abilityModifiers.strength'));
  }

  const tooHigh = { ...validValues, level: '21' };
  assert.equal(Number(tooHigh['level']) <= 20, false);
  assert.equal(rpgSystemRegistry.validateCharacterLevel('pf2e', Number(tooHigh['level'])).valid, false);
});

test('edições gerais omitem systemData e as edições PF2e preservam extensões legadas', () => {
  const candidate = buildPf2eCharacterFormPayload(validValues, validPayload, 1);
  assert.equal(rpgSystemRegistry.validateCharacterPayload('pf2e', candidate).valid, true);

  const generalOnlyPatch = buildCharacterUpdatePatch(validValues, validPayload, toPf2ePayload(candidate));
  assert.equal(Object.hasOwn(generalOnlyPatch, 'systemData'), false);
  const envelopeWithAbsentOptionalData = {
    ...validPayload,
    data: { ...validPayload.data, extensions: undefined }
  } as Pf2eCharacterPayload;
  const unchangedEnvelope = buildPf2eCharacterFormPayload(validValues, envelopeWithAbsentOptionalData, 1);
  const unchangedEnvelopePatch = buildCharacterUpdatePatch(validValues, envelopeWithAbsentOptionalData, toPf2ePayload(unchangedEnvelope));
  assert.equal(Object.hasOwn(unchangedEnvelopePatch, 'systemData'), false);

  const sourceEnvelope = {
    systemId: 'pf2e', schemaVersion: 1,
    data: { unknownLegacyTrait: 'preserve-me', ancestry: 'Human' }
  };
  const withLegacyExtension = {
    ...validPayload,
    data: {
      ...validPayload.data,
      extensions: {
        legacyV1: { sourceSchemaVersion: 1, originalEnvelope: sourceEnvelope }
      }
    }
  } as Pf2eCharacterPayload;
  const editedPayload = buildPf2eCharacterFormPayload(validValues, withLegacyExtension, 1);
  assert.equal(rpgSystemRegistry.validateCharacterPayload('pf2e', editedPayload).valid, true);
  assert.deepEqual(
    (editedPayload as Pf2eCharacterPayload).data.extensions,
    withLegacyExtension.data.extensions
  );

  const changedValues = { ...validValues, 'pf2e.abilityModifiers.charisma': '1' };
  const changedPayload = buildPf2eCharacterFormPayload(changedValues, withLegacyExtension, 1);
  const changedPatch = buildCharacterUpdatePatch(changedValues, withLegacyExtension, toPf2ePayload(changedPayload));
  assert.equal(Object.hasOwn(changedPatch, 'systemData'), true);
  assert.deepEqual(changedPatch.systemData?.data.extensions, withLegacyExtension.data.extensions);
});

test('listas PF2e permitem adicionar, remover e converter perícias preservando listas e movimentos existentes', () => {
  const legacyOriginal = {
    systemId: 'pf2e', schemaVersion: 1,
    data: { ancestry: 'Human', forgottenField: { keepsake: 'old-value' } }
  };
  const detailedPayload = {
    ...validPayload,
    data: {
      ...validPayload.data,
      proficiencies: {
        ...validPayload.data.proficiencies,
        skills: [
          { skill: 'acrobatics', governingAbility: 'dexterity', rank: 'trained', itemBonus: 1 },
          { skill: 'lore', loreName: 'Cavernas', rank: 'expert', itemBonus: 2 }
        ]
      },
      defenses: {
        ...validPayload.data.defenses,
        specialMovement: [
          { name: 'Escalada', speedFeet: 15 },
          { name: 'Voo', speedFeet: 30 }
        ]
      },
      languages: ['Common', 'Élfico', 'Anão'],
      senses: ['Visão na penumbra', 'Visão no escuro'],
      extensions: { legacyV1: { sourceSchemaVersion: 1, originalEnvelope: legacyOriginal } }
    }
  } as Pf2eCharacterPayload;
  const detailedValues: CharacterFormValues = {
    ...validValues,
    'pf2e.defenses.specialMovement': 'Escalada|15\nVoo|30',
    'pf2e.languages': 'Common\nÉlfico\nAnão',
    'pf2e.senses': 'Visão na penumbra\nVisão no escuro'
  };
  const baseline = buildPf2eCharacterFormPayload(detailedValues, detailedPayload, 3) as Pf2eCharacterPayload;
  assert.deepEqual(baseline.data.proficiencies.skills, detailedPayload.data.proficiencies.skills);
  assert.deepEqual(baseline.data.defenses.specialMovement, detailedPayload.data.defenses.specialMovement);
  assert.deepEqual(baseline.data.languages, detailedPayload.data.languages);
  assert.deepEqual(baseline.data.senses, detailedPayload.data.senses);

  const withAddedSkill = buildPf2eCharacterFormPayload({
    ...detailedValues,
    'pf2e.skill.2.skill': 'athletics',
    'pf2e.skill.2.governingAbility': 'strength',
    'pf2e.skill.2.rank': 'trained'
  }, detailedPayload, 3) as Pf2eCharacterPayload;
  assert.equal(withAddedSkill.data.proficiencies.skills.length, 3);
  assert.equal(rpgSystemRegistry.validateCharacterPayload('pf2e', withAddedSkill).valid, true);

  const withRemovedSkill = buildPf2eCharacterFormPayload({
    ...detailedValues,
    'pf2e.skill.0.skill': ''
  }, detailedPayload, 3) as Pf2eCharacterPayload;
  assert.deepEqual(withRemovedSkill.data.proficiencies.skills, [detailedPayload.data.proficiencies.skills[1]]);

  const loreToStandard = buildPf2eCharacterFormPayload({
    ...detailedValues,
    'pf2e.skill.1.skill': 'stealth',
    'pf2e.skill.1.governingAbility': 'dexterity',
    'pf2e.skill.1.rank': 'master'
  }, detailedPayload, 3) as Pf2eCharacterPayload;
  assert.deepEqual(loreToStandard.data.proficiencies.skills[1], {
    skill: 'stealth', governingAbility: 'dexterity', rank: 'master', itemBonus: 2
  });
  assert.equal(rpgSystemRegistry.validateCharacterPayload('pf2e', loreToStandard).valid, true);

  const standardToLore = buildPf2eCharacterFormPayload({
    ...detailedValues,
    'pf2e.skill.0.skill': 'lore',
    'pf2e.skill.0.loreName': 'Relíquias antigas',
    'pf2e.skill.0.rank': 'expert',
    'pf2e.skill.0.itemBonus': ''
  }, detailedPayload, 3) as Pf2eCharacterPayload;
  assert.deepEqual(standardToLore.data.proficiencies.skills[0], {
    skill: 'lore', loreName: 'Relíquias antigas', rank: 'expert'
  });
  assert.equal(rpgSystemRegistry.validateCharacterPayload('pf2e', standardToLore).valid, true);

  const editedManyFields = buildPf2eCharacterFormPayload({
    ...detailedValues,
    'pf2e.abilityModifiers.charisma': '1'
  }, detailedPayload, 3) as Pf2eCharacterPayload;
  assert.equal(editedManyFields.data.abilityModifiers.charisma, 1);
  assert.deepEqual(editedManyFields.data.defenses.specialMovement, detailedPayload.data.defenses.specialMovement);
  assert.deepEqual(editedManyFields.data.languages, detailedPayload.data.languages);
  assert.deepEqual(editedManyFields.data.senses, detailedPayload.data.senses);
  assert.deepEqual(editedManyFields.data.extensions, detailedPayload.data.extensions);

  const changedLists = buildPf2eCharacterFormPayload({
    ...detailedValues,
    'pf2e.defenses.specialMovement': 'Escalada|15\nVoo|30\nNatação|20',
    'pf2e.languages': 'Common\nÉlfico\nAnão\nDracônico',
    'pf2e.senses': 'Visão na penumbra\nVisão no escuro\nFarejo'
  }, detailedPayload, 3) as Pf2eCharacterPayload;
  assert.deepEqual(changedLists.data.defenses.specialMovement, [
    { name: 'Escalada', speedFeet: 15 }, { name: 'Voo', speedFeet: 30 }, { name: 'Natação', speedFeet: 20 }
  ]);
  assert.deepEqual(changedLists.data.languages, ['Common', 'Élfico', 'Anão', 'Dracônico']);
  assert.deepEqual(changedLists.data.senses, ['Visão na penumbra', 'Visão no escuro', 'Farejo']);
  assert.equal(rpgSystemRegistry.validateCharacterPayload('pf2e', changedLists).valid, true);
});

test('modal mantém valores e mensagem de erro depois de falha ao salvar', async () => {
  const store = createMockDataStore();
  const campaign = (await store.campaigns.getById('camp-azathan'))!;
  const html = renderCreateCharacterModal({
    campaigns: [campaign],
    initialCampaignId: campaign.id,
    state: {
      values: { ...validValues, name: 'Nome digitado antes da falha', 'pf2e.abilityModifiers.strength': '4' },
      error: 'Você já possui um personagem com este nome nesta campanha.'
    }
  });
  assert.match(html, /Nome digitado antes da falha/);
  assert.match(html, /value="4" required min="-1" max="7"/);
  assert.match(html, /role="alert"/);
  assert.match(html, /personagem com este nome/);
});

test('controles de criação respeitam permissão, campanha ativa e adaptador compatível', async () => {
  const store = createMockDataStore();
  const standalone = (await store.campaigns.getById('camp-standalone'))!;
  await store.campaigns.save({ ...standalone, systemId: 'unregistered-system' });
  let html = await renderCharactersPage(store, 'user-player-1');
  assert.match(html, /data-action="open-create-character" data-campaign-id="camp-azathan"/);
  const archivedGroup = html.match(/<section class="az-character-campaign-group" aria-labelledby="characters-campaign-camp-archived"[\s\S]*?<\/section>/)?.[0];
  assert.ok(archivedGroup);
  assert.doesNotMatch(archivedGroup, /data-action="open-create-character"/);
  const unsupportedGroup = html.match(/<section class="az-character-campaign-group" aria-labelledby="characters-campaign-camp-standalone"[\s\S]*?<\/section>/)?.[0];
  assert.ok(unsupportedGroup);
  assert.doesNotMatch(unsupportedGroup, /data-action="open-create-character"/);
  assert.match(unsupportedGroup, /não possui adaptador e formulário de criação compatíveis/);
  assert.equal(supportsCharacterCreation('unregistered-system'), false);

  const createModal = await renderCharactersPage(store, 'user-player-1', {
    kind: 'create_character', campaignId: 'camp-azathan'
  });
  const campaignSelect = createModal.match(/<select class="az-select" id="character-field-campaignId"[\s\S]*?<\/select>/)?.[0];
  assert.ok(campaignSelect);
  assert.match(campaignSelect, /value="camp-azathan"/);
  assert.doesNotMatch(campaignSelect, /camp-archived|camp-standalone/);

  const campaign = (await store.campaigns.getById('camp-azathan'))!;
  await store.campaigns.save({
    ...campaign,
    members: campaign.members.map((member) => member.userId === 'user-player-1'
      ? { ...member, roleId: 'observer' }
      : member)
  });
  html = await renderCharactersPage(store, 'user-player-1');
  const azathanGroup = html.match(/<section class="az-character-campaign-group" aria-labelledby="characters-campaign-camp-azathan"[\s\S]*?<\/section>/)?.[0];
  assert.ok(azathanGroup);
  assert.doesNotMatch(azathanGroup, /data-action="open-create-character"/);
});

test('modal de edição permite campos gerais de legado inválido sem produzir formulário v2 presumido', async () => {
  const store = createMockDataStore();
  const character = (await store.characters.getById('char-kaelen-1'))!;
  await store.characters.save({
    ...character,
    ownerUserId: 'user-player-1',
    controllerUserIds: ['user-player-1'],
    visibility: 'campaign_party',
    systemData: {
      systemId: 'pf2e',
      schemaVersion: 1,
      data: { ancestry: 'Human', legacyNote: 'preserve this data' }
    } as SystemExtensionPayload
  });
  const html = await renderCharactersPage(store, 'user-player-1', {
    kind: 'edit_character', characterId: character.id
  });
  assert.match(html, /data-action="update-character"/);
  assert.match(html, /não serão preenchidos/);
  assert.doesNotMatch(html, /name="pf2e\.identity\.ancestry"/);
  assert.doesNotMatch(html, /name="pf2e\.abilityModifiers\.strength"/);
});

test('edição só aparece para controladores autorizados e lista reflete personagem salvo', async () => {
  const store = createMockDataStore();
  const character = (await store.characters.getById('char-kaelen-1'))!;
  const controlledCharacter = {
    ...character,
    ownerUserId: 'user-player-1',
    controllerUserIds: ['user-player-1'],
    visibility: 'campaign_party' as const,
    systemData: validPayload
  };
  await store.characters.save(controlledCharacter);

  let html = await renderCharactersPage(store, 'user-player-1');
  const authorizedCard = html.match(/<article class="az-card az-character-card" aria-label="Ficha de Varek Dren">[\s\S]*?<\/article>/)?.[0];
  assert.ok(authorizedCard);
  assert.match(authorizedCard, /data-action="edit-character"/);

  html = await renderCharactersPage(store, 'user-player-2');
  const unauthorizedCard = html.match(/<article class="az-card az-character-card" aria-label="Ficha de Varek Dren">[\s\S]*?<\/article>/)?.[0];
  assert.ok(unauthorizedCard);
  assert.doesNotMatch(unauthorizedCard, /data-action="edit-character"/);

  const user = (await store.users.getById('user-player-1'))!;
  const created = await createCharacter(store, user, {
    campaignId: 'camp-azathan',
    name: 'Atualização visível',
    concept: 'Nova ficha renderizada após persistência',
    level: 1,
    visibility: 'campaign_party',
    systemData: validPayload as SystemExtensionPayload
  });
  html = await renderCharactersPage(store, user.id, null, { tone: 'success', message: `Personagem criado: ${created.name}` });
  assert.match(html, /Atualização visível/);
  assert.match(html, /Aguardando aprovação/);
  assert.match(html, /Personagem criado: Atualização visível/);
});
