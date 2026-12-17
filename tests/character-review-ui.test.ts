import assert from 'node:assert/strict';
import test from 'node:test';

import type { CodexDataStore } from '../src/contracts/index.ts';
import type { Character } from '../src/domain/characters.ts';
import { createMockDataStore } from '../src/repositories/mock/repositories.ts';
import { MockSessionService } from '../src/repositories/mock/services.ts';

const validPf2ePayload: Character['systemData'] = {
  systemId: 'pf2e',
  schemaVersion: 2,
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

class FakeActionElement {
  readonly dataset: Record<string, string>;

  constructor(dataset: Record<string, string>) {
    this.dataset = dataset;
  }

  matches(_selector: string): boolean {
    return false;
  }

  closest(_selector: string): FakeActionElement {
    return this;
  }
}

interface AppRuntime {
  handleClick(event: { readonly target: unknown }): Promise<void>;
}

async function withBrowserGlobals<T>(action: () => Promise<T>): Promise<T> {
  const descriptors = new Map<string, PropertyDescriptor | undefined>();
  const replacements: Record<string, unknown> = {
    Element: FakeActionElement,
    window: { location: { hash: '#/portal/personagens' } }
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

async function createAppHarness(store: CodexDataStore): Promise<{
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
    sessionService: new MockSessionService(store, 'user-owner'),
    foundryBridge: {
      supportedMajorVersion: 13,
      async getStatusForCampaign() { return 'standalone_no_foundry'; },
      async buildCharacterEnvelope() { return null; }
    }
  });
  return { runtime: app as unknown as AppRuntime, root };
}

async function makePendingCharacter(
  store: ReturnType<typeof createMockDataStore>,
  id: string,
  name: string
): Promise<Character> {
  const source = (await store.characters.getById('char-kaelen-1'))!;
  const character: Character = {
    ...source,
    id,
    name,
    approvalStatus: 'pending_approval',
    visibility: 'private',
    systemData: validPf2ePayload,
    ownerUserId: 'user-player-1',
    controllerUserIds: ['user-player-1']
  };
  await store.characters.save(character);
  return character;
}

async function clickReview(
  runtime: AppRuntime,
  character: Character,
  decision: 'approve' | 'reject'
): Promise<void> {
  await runtime.handleClick({
    target: new FakeActionElement({
      action: 'review-character',
      campaignId: character.campaignId,
      characterId: character.id,
      decision
    })
  });
}

test('ações reais da interface aprovam e solicitam revisão usando reviewCharacter', async () => {
  await withBrowserGlobals(async () => {
    const store = createMockDataStore();
    const approvedCandidate = await makePendingCharacter(store, 'char-review-ui-approved', 'Aprovada pela interface');
    const revisionCandidate = await makePendingCharacter(store, 'char-review-ui-revision', 'Revisão pela interface');
    const campaign = (await store.campaigns.getById('camp-azathan'))!;
    await store.campaigns.save({
      ...campaign,
      members: campaign.members.map((member) => member.userId === 'user-player-1'
        ? { ...member, activeCharacterId: revisionCandidate.id }
        : member)
    });

    const { runtime, root } = await createAppHarness(store);
    await clickReview(runtime, approvedCandidate, 'approve');
    assert.equal((await store.characters.getById(approvedCandidate.id))?.approvalStatus, 'approved');
    assert.match(root.innerHTML, /Personagem aprovado\./);
    assert.doesNotMatch(root.innerHTML, /data-character-id="char-review-ui-approved"/);

    await clickReview(runtime, revisionCandidate, 'reject');
    assert.equal((await store.characters.getById(revisionCandidate.id))?.approvalStatus, 'revision_requested');
    assert.equal((await store.campaigns.getById('camp-azathan'))?.members.find((member) => member.userId === 'user-player-1')?.activeCharacterId, undefined);
    assert.match(root.innerHTML, /Revisão solicitada para o personagem\./);
    assert.doesNotMatch(root.innerHTML, /data-character-id="char-review-ui-revision"/);
  });
});

test('feedback da interface mostra falha parcial após limpeza da seleção', async () => {
  await withBrowserGlobals(async () => {
    const store = createMockDataStore();
    const pending = await makePendingCharacter(store, 'char-review-ui-partial', 'Falha parcial de revisão');
    const campaign = (await store.campaigns.getById('camp-azathan'))!;
    await store.campaigns.save({
      ...campaign,
      members: campaign.members.map((member) => member.userId === 'user-player-1'
        ? { ...member, activeCharacterId: pending.id }
        : member)
    });
    const failingCharacters = new Proxy(store.characters, {
      get(target, property) {
        if (property === 'save') {
          return async (_character: Character) => {
            throw new Error('Falha simulada ao persistir personagem.');
          };
        }
        const value: unknown = Reflect.get(target, property, target);
        return typeof value === 'function' ? value.bind(target) : value;
      }
    });
    const failingStore = { ...store, characters: failingCharacters } as CodexDataStore;

    const { runtime, root } = await createAppHarness(failingStore);
    await clickReview(runtime, pending, 'reject');

    assert.equal((await store.characters.getById(pending.id))?.approvalStatus, 'pending_approval');
    assert.equal((await store.campaigns.getById('camp-azathan'))?.members.find((member) => member.userId === 'user-player-1')?.activeCharacterId, undefined);
    assert.match(root.innerHTML, /A seleção ativa foi removida, mas a revisão do personagem não foi persistida/);
    assert.match(root.innerHTML, /role="status"/);
  });
});
