import assert from 'node:assert/strict';
import test from 'node:test';

import type { FoundryBridgeContract } from '../src/contracts/index.ts';
import type { SystemExtensionPayload } from '../src/domain/index.ts';
import type { CharacterFormValues } from '../src/app/ui/character-forms.ts';
import type { PortalModalState } from '../src/app/views/portal.ts';
import { createMockDataStore } from '../src/repositories/mock/repositories.ts';
import { MockSessionService } from '../src/repositories/mock/services.ts';
import { createCharacter } from '../src/services/characters.ts';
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

function validValues(overrides: Partial<Record<string, string>> = {}): CharacterFormValues {
  return {
    campaignId: 'camp-azathan',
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
    'pf2e.defenses.specialMovement': '',
    'pf2e.languages': 'Common',
    'pf2e.senses': '',
    ...overrides
  };
}

const foundryBridge: FoundryBridgeContract = {
  supportedMajorVersion: 13,
  async getStatusForCampaign() { return 'standalone_no_foundry'; },
  async buildCharacterEnvelope() { return null; }
};

class FakeHTMLFormElement {
  readonly dataset: Record<string, string>;
  readonly values: Readonly<Record<string, string>>;

  constructor(dataset: Record<string, string>, values: Readonly<Record<string, string>>) {
    this.dataset = dataset;
    this.values = values;
  }
}

class FakeFormData {
  private readonly values: Readonly<Record<string, string>>;

  constructor(form: FakeHTMLFormElement) {
    this.values = form.values;
  }

  forEach(callback: (value: string, key: string) => void): void {
    for (const [key, value] of Object.entries(this.values)) callback(value, key);
  }
}

interface AppRuntime {
  handleSubmit(event: { readonly target: unknown; preventDefault(): void }): Promise<void>;
  activeModal: PortalModalState;
  modalInitialFocusPending: boolean;
  modalFocusReturnTarget: { readonly action: string; readonly dataKey: string; readonly value: string } | null;
}

async function withBrowserGlobals<T>(action: () => Promise<T>): Promise<T> {
  const descriptors = new Map<string, PropertyDescriptor | undefined>();
  const replacements: Record<string, unknown> = {
    window: { location: { hash: '#/portal/personagens' } },
    HTMLFormElement: FakeHTMLFormElement,
    FormData: FakeFormData
  };
  for (const [key, value] of Object.entries(replacements)) {
    descriptors.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  try {
    return await action();
  } finally {
    for (const [key, descriptor] of descriptors) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
}

async function createAppHarness(store: ReturnType<typeof createMockDataStore>, userId: string): Promise<{
  readonly app: unknown;
  readonly runtime: AppRuntime;
  readonly root: { innerHTML: string; querySelector(selector: string): null; querySelectorAll(selector: string): readonly [] };
}> {
  const appModulePath: string = '../src/app/app.ts';
  const { CodexPortalApp } = await import(appModulePath) as {
    readonly CodexPortalApp: new (dependencies: Record<string, unknown>) => unknown;
  };
  const root = {
    innerHTML: '',
    querySelector(_selector: string) { return null; },
    querySelectorAll(_selector: string) { return [] as const; }
  };
  const app = new CodexPortalApp({
    rootElement: root as unknown,
    store,
    sessionService: new MockSessionService(store, userId),
    foundryBridge
  });
  return { app, runtime: app as unknown as AppRuntime, root };
}

async function submit(runtime: AppRuntime, action: string, values: CharacterFormValues, dataset: Record<string, string> = {}): Promise<void> {
  const form = new FakeHTMLFormElement({ action, skillRowCount: '2', ...dataset }, values);
  let prevented = false;
  await runtime.handleSubmit({
    target: form,
    preventDefault() { prevented = true; }
  });
  assert.equal(prevented, true);
}

function openCreateModal(runtime: AppRuntime): void {
  runtime.activeModal = { kind: 'create_character', campaignId: 'camp-azathan' };
  runtime.modalInitialFocusPending = true;
  runtime.modalFocusReturnTarget = { action: 'open-create-character', dataKey: 'campaignId', value: 'camp-azathan' };
}

function openEditModal(runtime: AppRuntime, characterId: string): void {
  runtime.activeModal = { kind: 'edit_character', characterId };
  runtime.modalInitialFocusPending = true;
  runtime.modalFocusReturnTarget = { action: 'edit-character', dataKey: 'characterId', value: characterId };
}

test('handler real cria, retém entradas após payload inválido e aceita nova submissão', async () => {
  await withBrowserGlobals(async () => {
    const store = createMockDataStore();
    const { runtime, root } = await createAppHarness(store, 'user-player-1');
    openCreateModal(runtime);
    const invalidValues = validValues({ name: 'Ficha preservada após falha' }) as Record<string, string>;
    delete invalidValues['pf2e.abilityModifiers.strength'];

    await submit(runtime, 'create-character', invalidValues);
    assert.equal((await store.characters.listByCampaign('camp-azathan')).some((character) => character.name === invalidValues['name']), false);
    assert.equal(runtime.activeModal?.kind, 'create_character');
    assert.match(root.innerHTML, /Ficha preservada após falha/);
    assert.match(root.innerHTML, /abilityModifiers\.strength/);
    assert.match(root.innerHTML, /name="pf2e\.abilityModifiers\.strength"[^>]*aria-invalid="true"/);

    await submit(runtime, 'create-character', validValues({ name: 'Ficha preservada após falha' }));
    const created = (await store.characters.listByCampaign('camp-azathan')).find((character) => character.name === 'Ficha preservada após falha');
    assert.ok(created);
    assert.equal(created.approvalStatus, 'pending_approval');
    assert.equal(runtime.activeModal, null);
    assert.match(root.innerHTML, /Ficha preservada após falha/);
    assert.match(root.innerHTML, /Personagem criado e aguardando aprovação do Mestre/);
  });
});

test('handler real edita sem substituir a ficha em falha e preserva extensões após repetição válida', async () => {
  await withBrowserGlobals(async () => {
    const store = createMockDataStore();
    const user = (await store.users.getById('user-player-1'))!;
    const created = await createCharacter(store, user, {
      campaignId: 'camp-azathan',
      name: 'Ficha editável pelo handler',
      concept: 'Conceito inicial',
      level: 1,
      visibility: 'campaign_party',
      systemData: validPayload as SystemExtensionPayload
    });
    const sourceEnvelope = {
      systemId: 'pf2e', schemaVersion: 1,
      data: { oldTrait: 'preserved', nested: { keepsake: 'amber' } }
    };
    const originalPayload = {
      ...validPayload,
      data: {
        ...validPayload.data,
        proficiencies: {
          ...validPayload.data.proficiencies,
          skills: [
            ...validPayload.data.proficiencies.skills,
            { skill: 'lore', loreName: 'Ruínas', rank: 'expert', itemBonus: 2 }
          ]
        },
        defenses: {
          ...validPayload.data.defenses,
          specialMovement: [{ name: 'Escalada', speedFeet: 15 }, { name: 'Voo', speedFeet: 30 }]
        },
        languages: ['Common', 'Élfico', 'Anão'],
        senses: ['Visão na penumbra', 'Visão no escuro'],
        extensions: { legacyV1: { sourceSchemaVersion: 1, originalEnvelope: sourceEnvelope } }
      }
    } as Pf2eCharacterPayload;
    await store.characters.save({ ...created, systemData: originalPayload });

    const { runtime, root } = await createAppHarness(store, user.id);
    openEditModal(runtime, created.id);
    const existingSystemValues = validValues({
      'pf2e.defenses.specialMovement': 'Escalada|15\nVoo|30',
      'pf2e.languages': 'Common\nÉlfico\nAnão',
      'pf2e.senses': 'Visão na penumbra\nVisão no escuro'
    });
    const generalEdit = { ...existingSystemValues, name: 'Nome geral persistido' };
    await submit(runtime, 'update-character', generalEdit, {
      campaignId: 'camp-azathan', characterId: created.id, systemEditable: 'true', skillRowCount: '3'
    });
    const afterGeneralEdit = (await store.characters.getById(created.id))!;
    assert.equal(afterGeneralEdit.name, 'Nome geral persistido');
    assert.deepEqual(afterGeneralEdit.systemData, originalPayload);

    openEditModal(runtime, created.id);
    const invalidEdit = {
      ...existingSystemValues,
      name: 'Nome preenchido antes da falha',
      concept: 'Conceito preenchido antes da falha',
      'pf2e.defenses.hitPoints.current': '99'
    };
    await submit(runtime, 'update-character', invalidEdit, {
      campaignId: 'camp-azathan', characterId: created.id, systemEditable: 'true', skillRowCount: '3'
    });
    const unchangedAfterFailure = (await store.characters.getById(created.id))!;
    assert.equal(unchangedAfterFailure.name, 'Nome geral persistido');
    assert.deepEqual(unchangedAfterFailure.systemData, originalPayload);
    assert.match(root.innerHTML, /Nome preenchido antes da falha/);
    assert.match(root.innerHTML, /value="99"/);
    assert.match(root.innerHTML, /defenses\.hitPoints\.current/);

    await submit(runtime, 'update-character', {
      ...invalidEdit,
      'pf2e.defenses.hitPoints.current': '30',
      'pf2e.abilityModifiers.charisma': '1'
    }, {
      campaignId: 'camp-azathan', characterId: created.id, systemEditable: 'true', skillRowCount: '3'
    });
    const afterRetry = (await store.characters.getById(created.id))!;
    assert.equal(afterRetry.name, 'Nome preenchido antes da falha');
    assert.equal(afterRetry.concept, 'Conceito preenchido antes da falha');
    const updatedPayload = afterRetry.systemData as Pf2eCharacterPayload;
    assert.equal(updatedPayload.data.defenses.hitPoints.current, 30);
    assert.equal(updatedPayload.data.abilityModifiers.charisma, 1);
    assert.deepEqual(updatedPayload.data.proficiencies.skills, originalPayload.data.proficiencies.skills);
    assert.deepEqual(updatedPayload.data.defenses.specialMovement, originalPayload.data.defenses.specialMovement);
    assert.deepEqual(updatedPayload.data.languages, originalPayload.data.languages);
    assert.deepEqual(updatedPayload.data.senses, originalPayload.data.senses);
    assert.deepEqual(updatedPayload.data.extensions, originalPayload.data.extensions);
    assert.equal(runtime.activeModal, null);
    assert.match(root.innerHTML, /Ficha atualizada/);
  });
});
