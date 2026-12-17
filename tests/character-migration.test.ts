import assert from 'node:assert/strict';
import test from 'node:test';

import type { CodexDataStore } from '../src/contracts/storage.ts';
import { createMockDataStore } from '../src/repositories/mock/repositories.ts';
import { migrateLegacyCharacterPayloads } from '../src/services/character-migration.ts';
import {
  ActiveCharacterReconciliationError,
  reconcileActiveCharacterSelections
} from '../src/services/character-selection.ts';
import {
  PF2E_CHARACTER_SCHEMA_VERSION,
  type Pf2eCharacterPayload
} from '../src/systems/pf2e/character.ts';

const validPayload: Pf2eCharacterPayload = {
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
      strength: 1, dexterity: 3, constitution: 1,
      intelligence: 0, wisdom: 2, charisma: 0
    },
    proficiencies: {
      perception: 'expert',
      savingThrows: { fortitude: 'trained', reflex: 'expert', will: 'trained' },
      skills: [{ skill: 'acrobatics', governingAbility: 'dexterity', rank: 'trained' }],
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

const validLegacyPayload = {
  systemId: 'pf2e',
  schemaVersion: 1,
  data: {
    ...validPayload.data.identity,
    abilityModifiers: validPayload.data.abilityModifiers,
    proficiencies: validPayload.data.proficiencies,
    defenses: validPayload.data.defenses,
    languages: validPayload.data.languages,
    senses: validPayload.data.senses,
    unrecognizedLegacyData: { preserved: true }
  },
  unrecognizedEnvelopeData: ['retained']
};

function countCharacterWrites(store: CodexDataStore): { readonly store: CodexDataStore; readonly count: () => number } {
  let count = 0;
  const characters = new Proxy(store.characters, {
    get(target, property) {
      if (property === 'save') {
        return async (character: Parameters<typeof target.save>[0]) => {
          count += 1;
          return target.save(character);
        };
      }
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
  return { store: { ...store, characters }, count: () => count };
}

function failCharacterWrites(store: CodexDataStore): CodexDataStore {
  const characters = new Proxy(store.characters, {
    get(target, property) {
      if (property === 'save') return async () => { throw new Error('simulated character repository failure'); };
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
  return { ...store, characters };
}

function failCampaignWritesFor(store: CodexDataStore, campaignId: string): CodexDataStore {
  const campaigns = new Proxy(store.campaigns, {
    get(target, property) {
      if (property === 'save') {
        return async (campaign: Parameters<typeof target.save>[0]) => {
          if (campaign.id === campaignId) throw new Error(`simulated campaign failure: ${campaignId}`);
          return target.save(campaign);
        };
      }
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
  return { ...store, campaigns };
}

test('migra e persiste PF2e v1 válido uma vez e ignora o payload já atualizado', async () => {
  const baseStore = createMockDataStore();
  const legacy = (await baseStore.characters.getById('char-kaelen-1'))!;
  await baseStore.characters.save({ ...legacy, systemData: validLegacyPayload });
  const spy = countCharacterWrites(baseStore);

  const firstNotices = await migrateLegacyCharacterPayloads(spy.store);
  const migrated = await spy.store.characters.getById(legacy.id);
  assert.equal(migrated?.systemData.schemaVersion, PF2E_CHARACTER_SCHEMA_VERSION);
  assert.equal(firstNotices.some((notice) => notice.characterId === legacy.id), false);
  assert.equal(spy.count(), 1);
  assert.deepEqual(
    (migrated?.systemData.data as { extensions: { legacyV1: { originalEnvelope: unknown } } }).extensions.legacyV1.originalEnvelope,
    validLegacyPayload
  );

  await migrateLegacyCharacterPayloads(spy.store);
  assert.equal(spy.count(), 1);
});

test('preserva v1 incompleto e inválido e informa a razão de indisponibilidade', async () => {
  const store = createMockDataStore();
  const incomplete = (await store.characters.getById('char-kaelen-1'))!;
  const invalid = (await store.characters.getById('char-kaelen-2'))!;
  const invalidPayload = {
    ...invalid.systemData,
    data: { ...invalid.systemData.data, keyAttribute: 'not-an-ability' }
  };
  await store.characters.save({ ...invalid, systemData: invalidPayload });

  const notices = await migrateLegacyCharacterPayloads(store);
  assert.deepEqual((await store.characters.getById(incomplete.id))?.systemData, incomplete.systemData);
  assert.deepEqual((await store.characters.getById(invalid.id))?.systemData, invalidPayload);
  assert.match(notices.find((notice) => notice.characterId === incomplete.id)?.reason ?? '', /abilityModifiers\.strength/);
  assert.match(notices.find((notice) => notice.characterId === invalid.id)?.reason ?? '', /identity\.keyAttribute/);
});

test('falha ao persistir uma migração preserva o payload v1 e retorna aviso específico', async () => {
  const store = createMockDataStore();
  const legacy = (await store.characters.getById('char-kaelen-1'))!;
  await store.characters.save({ ...legacy, systemData: validLegacyPayload });

  const notices = await migrateLegacyCharacterPayloads(failCharacterWrites(store));

  assert.deepEqual((await store.characters.getById(legacy.id))?.systemData, validLegacyPayload);
  assert.match(notices.find((notice) => notice.characterId === legacy.id)?.reason ?? '', /simulated character repository failure/);
});

test('reconcilia referências obsoletas sem afetar outros membros, campanhas ou seleções arquivadas', async () => {
  const store = createMockDataStore();
  const legacy = (await store.characters.getById('char-kaelen-1'))!;
  const validMainCampaignCharacter = {
    ...legacy,
    id: 'char-valid-main-campaign',
    systemData: validPayload
  };
  const validOtherCampaignCharacter = {
    ...legacy,
    id: 'char-valid-other-campaign',
    campaignId: 'camp-standalone',
    systemData: validPayload
  };
  await store.characters.save(validMainCampaignCharacter);
  await store.characters.save(validOtherCampaignCharacter);

  const mainCampaign = (await store.campaigns.getById('camp-azathan'))!;
  await store.campaigns.save({
    ...mainCampaign,
    members: mainCampaign.members.map((member) => {
      if (member.userId === 'user-player-1' || member.userId === 'user-player-2') {
        return { ...member, activeCharacterId: validMainCampaignCharacter.id };
      }
      if (member.userId === 'user-owner') return { ...member, activeCharacterId: 'missing-character' };
      if (member.userId === 'user-cogm') return { ...member, activeCharacterId: legacy.id };
      return member;
    })
  });
  const otherCampaign = (await store.campaigns.getById('camp-standalone'))!;
  await store.campaigns.save({
    ...otherCampaign,
    members: otherCampaign.members.map((member) => member.userId === 'user-player-1'
      ? { ...member, activeCharacterId: validOtherCampaignCharacter.id }
      : member)
  });
  const archived = (await store.campaigns.getById('camp-archived'))!;
  await store.campaigns.save({
    ...archived,
    members: archived.members.map((member) => member.userId === 'user-player-1'
      ? { ...member, activeCharacterId: 'historical-selection' }
      : member)
  });

  await reconcileActiveCharacterSelections(store);

  assert.equal((await store.campaigns.getById('camp-azathan'))?.members.find((member) => member.userId === 'user-player-1')?.activeCharacterId, validMainCampaignCharacter.id);
  assert.equal((await store.campaigns.getById('camp-azathan'))?.members.find((member) => member.userId === 'user-player-2')?.activeCharacterId, undefined);
  assert.equal((await store.campaigns.getById('camp-azathan'))?.members.find((member) => member.userId === 'user-owner')?.activeCharacterId, undefined);
  assert.equal((await store.campaigns.getById('camp-azathan'))?.members.find((member) => member.userId === 'user-cogm')?.activeCharacterId, undefined);
  assert.equal((await store.campaigns.getById('camp-standalone'))?.members.find((member) => member.userId === 'user-player-1')?.activeCharacterId, validOtherCampaignCharacter.id);
  assert.equal((await store.campaigns.getById('camp-archived'))?.members.find((member) => member.userId === 'user-player-1')?.activeCharacterId, 'historical-selection');
});

test('falha de reconciliação é explícita e preserva gravações parciais', async () => {
  const store = createMockDataStore();
  for (const campaignId of ['camp-azathan', 'camp-standalone']) {
    const campaign = (await store.campaigns.getById(campaignId))!;
    await store.campaigns.save({
      ...campaign,
      members: campaign.members.map((member) => member.userId === 'user-player-1'
        ? { ...member, activeCharacterId: `missing-${campaignId}` }
        : member)
    });
  }

  let failure: unknown;
  try {
    await reconcileActiveCharacterSelections(failCampaignWritesFor(store, 'camp-azathan'));
  } catch (error) {
    failure = error;
  }

  assert.ok(failure instanceof ActiveCharacterReconciliationError);
  if (failure instanceof ActiveCharacterReconciliationError) {
    assert.deepEqual(failure.failures, [{
      stage: 'save',
      campaignId: 'camp-azathan',
      message: 'simulated campaign failure: camp-azathan'
    }]);
    assert.deepEqual(failure.reconciledCampaignIds, ['camp-standalone']);
    assert.match(failure.message, /Algumas seleções podem não ter sido reconciliadas/);
  }
  assert.equal((await store.campaigns.getById('camp-azathan'))?.members.find((member) => member.userId === 'user-player-1')?.activeCharacterId, 'missing-camp-azathan');
  assert.equal((await store.campaigns.getById('camp-standalone'))?.members.find((member) => member.userId === 'user-player-1')?.activeCharacterId, undefined);
});
