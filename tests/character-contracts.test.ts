import assert from 'node:assert/strict';
import test from 'node:test';

import { selectActiveCharacterForMember } from '../src/domain/character-selection.ts';
import type { Pf2eCharacterPayload } from '../src/systems/pf2e/character.ts';
import {
  migratePf2eCharacterV1ToV2,
  PF2E_CHARACTER_SCHEMA_VERSION,
  validatePf2eCharacterPayload
} from '../src/systems/pf2e/character.ts';
import { createMockDataStore } from '../src/repositories/mock/repositories.ts';
import { createMockSeedSnapshot } from '../src/repositories/mock/seed.ts';
import { rpgSystemRegistry } from '../src/systems/registry.ts';
import {
  clearActiveCharacterForMember,
  setActiveCharacterForMember
} from '../src/services/character-selection.ts';

const validPf2ePayload: Pf2eCharacterPayload = {
  systemId: 'pf2e',
  schemaVersion: PF2E_CHARACTER_SCHEMA_VERSION,
  data: {
    identity: {
      ancestry: 'Human',
      heritage: 'Versatile Human',
      background: 'Scout',
      className: 'Ranger',
      keyAttribute: 'dexterity'
    },
    abilityModifiers: {
      strength: 1,
      dexterity: 3,
      constitution: 1,
      intelligence: 0,
      wisdom: 2,
      charisma: 0
    },
    proficiencies: {
      perception: 'expert',
      savingThrows: { fortitude: 'trained', reflex: 'expert', will: 'trained' },
      skills: [
        { skill: 'acrobatics', governingAbility: 'dexterity', rank: 'trained', itemBonus: 1 },
        { skill: 'lore', loreName: 'Scouting', rank: 'trained' }
      ],
      armor: { unarmored: 'trained', light: 'expert', medium: 'trained', heavy: 'untrained' },
      weapons: { unarmed: 'trained', simple: 'trained', martial: 'expert', advanced: 'untrained', other: 'untrained' }
    },
    defenses: {
      armorClass: 20,
      hitPoints: { maximum: 34, current: 29, temporary: 0 },
      speedFeet: 25,
      specialMovement: [{ name: 'Climb', speedFeet: 10 }]
    },
    languages: ['Common', 'Elven'],
    senses: ['Low-light vision']
  }
};

test('valida payload PF2e v2 no envelope genérico de sistema', () => {
  const result = validatePf2eCharacterPayload(validPf2ePayload);
  assert.equal(result.valid, true);
  if (result.valid) {
    assert.equal(result.value.systemId, 'pf2e');
    assert.equal(result.value.schemaVersion, PF2E_CHARACTER_SCHEMA_VERSION);
  }
});

test('o registry delega o limite de níveis PF2e ao adaptador registrado', () => {
  assert.equal(rpgSystemRegistry.validateCharacterLevel('pf2e', 20).valid, true);
  assert.equal(rpgSystemRegistry.validateCharacterLevel('pf2e', 21).valid, false);
  assert.equal(rpgSystemRegistry.validateCharacterLevel('unregistered-system', 50).valid, false);
});

test('rejeita estrutura incompatível, invariantes semânticas e campos desconhecidos', () => {
  const invalids: Array<{ readonly payload: unknown; readonly expectedPath: string }> = [
    { payload: { ...validPf2ePayload, systemId: 'dnd5e' }, expectedPath: 'systemId' },
    { payload: { ...validPf2ePayload, schemaVersion: 1 }, expectedPath: 'schemaVersion' },
    {
      payload: { ...validPf2ePayload, data: { ...validPf2ePayload.data, abilityModifiers: { ...validPf2ePayload.data.abilityModifiers, strength: 8 } } },
      expectedPath: 'abilityModifiers.strength'
    },
    {
      payload: { ...validPf2ePayload, data: { ...validPf2ePayload.data, abilityModifiers: { ...validPf2ePayload.data.abilityModifiers, dexterity: -2 } } },
      expectedPath: 'abilityModifiers.dexterity'
    },
    {
      payload: { ...validPf2ePayload, data: { ...validPf2ePayload.data, defenses: { ...validPf2ePayload.data.defenses, hitPoints: { maximum: 20, current: 21, temporary: 0 } } } },
      expectedPath: 'defenses.hitPoints.current'
    },
    {
      payload: { ...validPf2ePayload, data: { ...validPf2ePayload.data, proficiencies: { ...validPf2ePayload.data.proficiencies, skills: [{ skill: 'arcana', governingAbility: 'intelligence', rank: 'trained', itemBonus: -1 }] } } },
      expectedPath: 'proficiencies.skills[0].itemBonus'
    },
    {
      payload: { ...validPf2ePayload, data: { ...validPf2ePayload.data, identity: { ...validPf2ePayload.data.identity, futureField: 'unknown' } } },
      expectedPath: 'identity.futureField'
    }
  ];

  for (const item of invalids) {
    const result = validatePf2eCharacterPayload(item.payload);
    assert.equal(result.valid, false);
    if (!result.valid) assert.ok(result.issues.some((issue) => issue.path === item.expectedPath), item.expectedPath);
  }

  const validExtension = validatePf2eCharacterPayload({
    ...validPf2ePayload,
    data: {
      ...validPf2ePayload.data,
      extensions: { legacyV1: { sourceSchemaVersion: 1, originalEnvelope: { extra: { retained: true } } } }
    }
  });
  assert.equal(validExtension.valid, true);
});

test('migra integralmente v1 PF2e válido e preserva dados desconhecidos', () => {
  const source = {
    systemId: 'pf2e',
    schemaVersion: 1,
    data: {
      ancestry: 'Human',
      heritage: 'Versatile Human',
      background: 'Scout',
      className: 'Ranger',
      keyAttribute: 'Destreza',
      abilityModifiers: validPf2ePayload.data.abilityModifiers,
      proficiencies: validPf2ePayload.data.proficiencies,
      defenses: validPf2ePayload.data.defenses,
      languages: validPf2ePayload.data.languages,
      senses: validPf2ePayload.data.senses,
      importedModuleData: { untouched: ['a', 'b'] }
    },
    futureEnvelopeMetadata: { preserved: true }
  };

  const result = migratePf2eCharacterV1ToV2(source);
  assert.equal(result.status, 'migrated');
  if (result.status === 'migrated') {
    assert.equal(result.payload.data.identity.keyAttribute, 'dexterity');
    assert.deepEqual(result.payload.data.extensions?.legacyV1?.originalEnvelope, source);
    assert.equal(result.preservedSourceData, true);
    assert.equal(validatePf2eCharacterPayload(result.payload).valid, true);
  }
});

test('migração v1 incompleta relata os campos faltantes e mantém o original intacto', () => {
  const source = createMockSeedSnapshot().characters[0]!.systemData;
  const result = migratePf2eCharacterV1ToV2(source);
  assert.equal(result.status, 'incomplete');
  if (result.status === 'incomplete') {
    assert.deepEqual(result.source, source);
    assert.ok(result.missingPaths.includes('abilityModifiers.strength'));
    assert.ok(result.missingPaths.includes('proficiencies.perception'));
    assert.deepEqual(
      (result.partialData['extensions'] as { legacyV1: { originalEnvelope: unknown } }).legacyV1.originalEnvelope,
      source
    );
  }
});

test('migração v1 inválida não produz payload v2', () => {
  const source = {
    systemId: 'pf2e', schemaVersion: 1,
    data: { ancestry: 'Human', background: 'Scout', className: 'Ranger', keyAttribute: 'Not an attribute' }
  };
  const result = migratePf2eCharacterV1ToV2(source);
  assert.equal(result.status, 'invalid');
  if (result.status === 'invalid') {
    assert.deepEqual(result.source, source);
    assert.ok(result.issues.some((issue) => issue.path === 'identity.keyAttribute'));
  }
});

test('seleção pura aceita personagem aprovado controlado e rejeita personagem pendente sem mutar a campanha', () => {
  const seed = createMockSeedSnapshot();
  const campaign = seed.campaigns[0]!;
  const firstCharacter = seed.characters[0]!;
  const secondCharacter = seed.characters[1]!;

  const firstSelection = selectActiveCharacterForMember(campaign, 'user-player-1', firstCharacter);
  const secondSelection = selectActiveCharacterForMember(campaign, 'user-player-1', secondCharacter);

  assert.equal(firstSelection.valid, true);
  assert.deepEqual(secondSelection, { valid: false, reason: 'character_not_approved' });
  if (firstSelection.valid) {
    assert.equal(firstSelection.member.activeCharacterId, firstCharacter.id);
  }
  assert.equal(campaign.members.find((member) => member.userId === 'user-player-1')?.activeCharacterId, undefined);
});

test('serviço persiste seleção, troca e cancelamento de forma independente por membro', async () => {
  const store = createMockDataStore();
  const actor1 = (await store.users.getById('user-player-1'))!;
  const actor2 = (await store.users.getById('user-player-2'))!;
  const first = (await store.characters.getById('char-kaelen-1'))!;
  const second = {
    ...first,
    id: 'char-kaelen-extra',
    controllerUserIds: [actor1.id, actor2.id],
    systemData: validPf2ePayload
  };
  await store.characters.save({ ...first, systemData: validPf2ePayload });
  await store.characters.save(second);

  let campaign = await setActiveCharacterForMember(store, actor1, first.campaignId, first.id);
  assert.equal(campaign.members.find((member) => member.userId === actor1.id)?.activeCharacterId, first.id);
  campaign = await setActiveCharacterForMember(store, actor1, first.campaignId, second.id);
  assert.equal(campaign.members.find((member) => member.userId === actor1.id)?.activeCharacterId, second.id);

  campaign = await setActiveCharacterForMember(store, actor2, first.campaignId, second.id);
  assert.equal(campaign.members.find((member) => member.userId === actor2.id)?.activeCharacterId, second.id);
  assert.equal(campaign.members.find((member) => member.userId === actor1.id)?.activeCharacterId, second.id);

  campaign = await clearActiveCharacterForMember(store, actor1, first.campaignId);
  assert.equal(campaign.members.find((member) => member.userId === actor1.id)?.activeCharacterId, undefined);
  assert.equal(campaign.members.find((member) => member.userId === actor2.id)?.activeCharacterId, second.id);
});

test('serviço rejeita campanha ausente, sem associação, personagem não controlado e sistema incompatível', async () => {
  const store = createMockDataStore();
  const actor = (await store.users.getById('user-player-1'))!;
  const character = (await store.characters.getById('char-kaelen-1'))!;
  const validCharacter = { ...character, systemData: validPf2ePayload };
  await assert.rejects(
    () => setActiveCharacterForMember(store, actor, 'camp-azathan', character.id),
    /Unsupported PF2e character schema version/
  );
  await store.characters.save(validCharacter);

  await assert.rejects(() => setActiveCharacterForMember(store, actor, 'camp-missing', character.id), /Campanha não encontrada/);
  await assert.rejects(() => setActiveCharacterForMember(store, actor, 'camp-azathan', 'char-missing'), /Personagem não encontrado/);
  await assert.rejects(() => setActiveCharacterForMember(store, actor, 'camp-azathan', 'char-mira-1'), /não controla/);

  const campaign = (await store.campaigns.getById('camp-azathan'))!;
  await store.campaigns.save({ ...campaign, systemId: 'dnd5e' });
  await assert.rejects(() => setActiveCharacterForMember(store, actor, 'camp-azathan', character.id), /não é compatível/);
});

test('seleção pura rejeita falta de vínculo, campanha arquivada e personagem fora da campanha', () => {
  const seed = createMockSeedSnapshot();
  const campaign = seed.campaigns[0]!;
  const character = seed.characters[0]!;

  assert.deepEqual(
    selectActiveCharacterForMember(campaign, 'user-unknown', character),
    { valid: false, reason: 'campaign_member_required' }
  );
  assert.deepEqual(
    selectActiveCharacterForMember(campaign, 'user-player-2', character),
    { valid: false, reason: 'character_not_controlled_by_member' }
  );
  assert.deepEqual(
    selectActiveCharacterForMember(campaign, 'user-player-1', { ...character, campaignId: 'camp-other' }),
    { valid: false, reason: 'character_from_another_campaign' }
  );
  assert.deepEqual(
    selectActiveCharacterForMember(seed.campaigns[2]!, 'user-player-1', { ...character, campaignId: seed.campaigns[2]!.id }),
    { valid: false, reason: 'campaign_archived' }
  );
});
