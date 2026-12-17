import assert from 'node:assert/strict';
import test from 'node:test';

import type { CodexDataStore } from '../src/contracts/storage.ts';
import type { SystemExtensionPayload } from '../src/domain/index.ts';
import { createMockDataStore } from '../src/repositories/mock/repositories.ts';
import { setActiveCharacterForMember } from '../src/services/character-selection.ts';
import { removeCampaignMember } from '../src/services/campaigns.ts';
import {
  createCharacter,
  reviewCharacter,
  updateCharacter,
  type CreateCharacterInput
} from '../src/services/characters.ts';
import {
  PF2E_CHARACTER_SCHEMA_VERSION,
  type Pf2eCharacterPayload
} from '../src/systems/pf2e/character.ts';

const validPf2ePayload: Pf2eCharacterPayload = {
  systemId: 'pf2e',
  schemaVersion: PF2E_CHARACTER_SCHEMA_VERSION,
  data: {
    identity: {
      ancestry: 'Human',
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

function input(overrides: Partial<CreateCharacterInput> = {}): CreateCharacterInput {
  return {
    campaignId: 'camp-azathan',
    name: 'Nalia Vento-Prateado',
    concept: 'Batedora das terras antigas',
    level: 1,
    visibility: 'campaign_party',
    systemData: validPf2ePayload,
    ...overrides
  };
}

async function updateCampaignMemberActiveCharacter(
  store: CodexDataStore,
  campaignId: string,
  userId: string,
  characterId: string
): Promise<void> {
  const campaign = await store.campaigns.getById(campaignId);
  assert.ok(campaign);
  await store.campaigns.save({
    ...campaign,
    members: campaign.members.map((member) => member.userId === userId
      ? { ...member, activeCharacterId: characterId }
      : member)
  });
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

function failCampaignWrites(store: CodexDataStore): CodexDataStore {
  const campaigns = new Proxy(store.campaigns, {
    get(target, property) {
      if (property === 'save') return async () => { throw new Error('simulated campaign repository failure'); };
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });
  return { ...store, campaigns };
}

test('jogador cria personagem PF2e associado à campanha com aprovação pendente', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const character = await createCharacter(store, player, input());
  const persisted = await store.characters.getById(character.id);

  assert.equal(persisted?.id, character.id);
  assert.equal(character.campaignId, 'camp-azathan');
  assert.equal(character.ownerUserId, player.id);
  assert.deepEqual(character.controllerUserIds, [player.id]);
  assert.equal(character.systemId, 'pf2e');
  assert.equal(character.approvalStatus, 'pending_approval');
  assert.deepEqual(character.inventory, []);
  assert.deepEqual(character.progressionLog, []);
});

test('permite vários personagens do mesmo jogador e rejeita nome duplicado na mesma campanha', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const first = await createCharacter(store, player, input());
  const second = await createCharacter(store, player, input({ name: 'Iri da Montanha' }));

  assert.notEqual(first.id, second.id);
  assert.equal((await store.characters.getById(first.id))?.name, first.name);
  await assert.rejects(
    () => createCharacter(store, player, input({ name: '  nalia VENTO-PRATEADO  ' })),
    /personagem com este nome/
  );
});

test('permite nome igual para proprietários diferentes e para o mesmo proprietário em campanhas distintas', async () => {
  const store = createMockDataStore();
  const player1 = (await store.users.getById('user-player-1'))!;
  const player2 = (await store.users.getById('user-player-2'))!;
  const first = await createCharacter(store, player1, input({ name: 'Mesmo Nome' }));
  const otherOwner = await createCharacter(store, player2, input({ name: 'Mesmo Nome' }));
  const otherCampaign = await createCharacter(store, player1, input({
    campaignId: 'camp-standalone',
    name: 'Mesmo Nome'
  }));

  assert.notEqual(first.id, otherOwner.id);
  assert.notEqual(first.id, otherCampaign.id);
  assert.equal(otherOwner.ownerUserId, player2.id);
  assert.equal(otherCampaign.campaignId, 'camp-standalone');
});

test('Mestre também pode criar personagem e campanha automática aprova sem revisão', async () => {
  const store = createMockDataStore();
  const gm = (await store.users.getById('user-owner'))!;
  const player = (await store.users.getById('user-player-1'))!;

  const gmCharacter = await createCharacter(store, gm, input({ name: 'Aldren', concept: 'Mestre da expedição' }));
  const automaticCharacter = await createCharacter(store, player, input({
    campaignId: 'camp-standalone',
    name: 'Lume',
    concept: 'Curandeira viajante'
  }));

  assert.equal(gmCharacter.ownerUserId, gm.id);
  assert.equal(gmCharacter.approvalStatus, 'pending_approval');
  assert.equal(automaticCharacter.campaignId, 'camp-standalone');
  assert.equal(automaticCharacter.approvalStatus, 'approved');
});

test('recusa criação com dados inválidos, sistema divergente, permissão ausente ou campanha arquivada', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const observer = (await store.users.getById('user-player-2'))!;
  const campaign = (await store.campaigns.getById('camp-azathan'))!;

  await assert.rejects(() => createCharacter(store, player, input({ name: ' ' })), /Informe o nome/);
  await assert.rejects(() => createCharacter(store, player, input({ level: 21 })), /entre 1 e 20/);
  const level20 = await createCharacter(store, player, input({ name: 'Nível máximo', level: 20 }));
  assert.equal(level20.level, 20);
  await assert.rejects(() => createCharacter(store, player, input({ systemData: { systemId: 'pf2e', schemaVersion: 2, data: {} } })), /Ficha inválida/);
  await assert.rejects(() => createCharacter(store, player, input({
    systemData: { ...validPf2ePayload, systemId: 'other-system' } as SystemExtensionPayload
  })), /deve corresponder/);

  await store.campaigns.save({
    ...campaign,
    members: campaign.members.map((member) => member.userId === observer.id
      ? { ...member, roleId: 'observer' as const }
      : member)
  });
  await assert.rejects(() => createCharacter(store, observer, input({ name: 'Observador' })), /permissão/);

  const archived = (await store.campaigns.getById('camp-archived'))!;
  await assert.rejects(() => createCharacter(store, player, input({ campaignId: archived.id })), /arquivada/);
});

test('Mestre aprova e solicita revisão de personagens pendentes', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const toApprove = await createCharacter(store, player, input({ name: 'Aprovável' }));
  const toRevise = await createCharacter(store, player, input({ name: 'Revisar' }));
  await updateCampaignMemberActiveCharacter(store, 'camp-azathan', player.id, toRevise.id);
  await updateCampaignMemberActiveCharacter(store, 'camp-azathan', 'user-player-2', toRevise.id);
  await updateCampaignMemberActiveCharacter(store, 'camp-standalone', player.id, 'unrelated-selection');

  const approved = await reviewCharacter(store, gm, 'camp-azathan', toApprove.id, 'approve');
  const revision = await reviewCharacter(store, gm, 'camp-azathan', toRevise.id, 'reject');
  assert.equal(approved.approvalStatus, 'approved');
  assert.equal(revision.approvalStatus, 'revision_requested');
  assert.equal((await store.characters.getById(revision.id))?.approvalStatus, 'revision_requested');
  const campaignAfterReview = await store.campaigns.getById('camp-azathan');
  assert.equal(campaignAfterReview?.members.find((member) => member.userId === player.id)?.activeCharacterId, undefined);
  assert.equal(campaignAfterReview?.members.find((member) => member.userId === 'user-player-2')?.activeCharacterId, undefined);
  assert.equal((await store.campaigns.getById('camp-standalone'))?.members.find((member) => member.userId === player.id)?.activeCharacterId, 'unrelated-selection');

  const legacyPending = (await store.characters.getById('char-kaelen-2'))!;
  await assert.rejects(
    () => reviewCharacter(store, gm, 'camp-azathan', legacyPending.id, 'approve'),
    /Ficha inválida para aprovação/
  );
});

test('aprovação rejeita itens incompatíveis e ainda permite solicitar revisão da ficha', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const pending = await createCharacter(store, player, input({ name: 'Item incompatível na revisão' }));
  await store.characters.save({
    ...pending,
    inventory: [{
      id: 'wrong-system-item',
      name: 'Relíquia incompatível',
      category: 'gear',
      quantity: 1,
      equipped: false,
      systemData: { systemId: 'dnd5e', schemaVersion: 1, data: { kind: 'weapon' } }
    }]
  });

  await assert.rejects(
    () => reviewCharacter(store, gm, 'camp-azathan', pending.id, 'approve'),
    /dados do item incompatíveis.*pf2e system id/
  );
  assert.equal((await store.characters.getById(pending.id))?.approvalStatus, 'pending_approval');

  const revision = await reviewCharacter(store, gm, 'camp-azathan', pending.id, 'reject');
  assert.equal(revision.approvalStatus, 'revision_requested');
  assert.equal((await store.characters.getById(pending.id))?.approvalStatus, 'revision_requested');
});

test('falha de persistência na aprovação mantém personagem pendente', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const pending = await createCharacter(store, player, input({ name: 'Aprovação com falha' }));

  await assert.rejects(
    () => reviewCharacter(failCharacterWrites(store), gm, 'camp-azathan', pending.id, 'approve'),
    /simulated character repository failure/
  );
  const persisted = await store.characters.getById(pending.id);
  assert.equal(persisted?.approvalStatus, 'pending_approval');
  assert.equal(persisted?.updatedAt, pending.updatedAt);
});

test('falha ao persistir limpeza durante rejeição preserva personagem pendente e seleção', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const pending = await createCharacter(store, player, input({ name: 'Rejeição com falha de campanha' }));
  await updateCampaignMemberActiveCharacter(store, 'camp-azathan', player.id, pending.id);

  await assert.rejects(
    () => reviewCharacter(failCampaignWrites(store), gm, 'camp-azathan', pending.id, 'reject'),
    /simulated campaign repository failure/
  );
  assert.equal((await store.characters.getById(pending.id))?.approvalStatus, 'pending_approval');
  assert.equal((await store.campaigns.getById('camp-azathan'))?.members.find((member) => member.userId === player.id)?.activeCharacterId, pending.id);
});

test('falha ao persistir rejeição após limpeza preserva revisão pendente e expõe estado parcial', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const pending = await createCharacter(store, player, input({ name: 'Rejeição com falha de ficha' }));
  await updateCampaignMemberActiveCharacter(store, 'camp-azathan', player.id, pending.id);

  await assert.rejects(
    () => reviewCharacter(failCharacterWrites(store), gm, 'camp-azathan', pending.id, 'reject'),
    /seleção ativa foi removida, mas a revisão do personagem não foi persistida/
  );
  assert.equal((await store.characters.getById(pending.id))?.approvalStatus, 'pending_approval');
  assert.equal((await store.campaigns.getById('camp-azathan'))?.members.find((member) => member.userId === player.id)?.activeCharacterId, undefined);
});

test('edição apenas do nome tira personagem revision_requested da revisão', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const created = await createCharacter(store, player, input({ name: 'Revisão por nome' }));
  await reviewCharacter(store, gm, 'camp-azathan', created.id, 'reject');

  const updated = await updateCharacter(store, player, 'camp-azathan', created.id, { name: 'Nome corrigido' });
  assert.equal(updated.name, 'Nome corrigido');
  assert.equal(updated.approvalStatus, 'pending_approval');
  assert.equal((await store.characters.getById(created.id))?.approvalStatus, 'pending_approval');
});

test('edição apenas do conceito tira personagem revision_requested da revisão', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const created = await createCharacter(store, player, input({ name: 'Revisão por conceito' }));
  await reviewCharacter(store, gm, 'camp-azathan', created.id, 'reject');

  const updated = await updateCharacter(store, player, 'camp-azathan', created.id, { concept: 'Conceito corrigido' });
  assert.equal(updated.concept, 'Conceito corrigido');
  assert.equal(updated.approvalStatus, 'pending_approval');
  assert.equal((await store.characters.getById(created.id))?.approvalStatus, 'pending_approval');
});

test('edição apenas da visibilidade tira personagem revision_requested da revisão', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const created = await createCharacter(store, player, input({ name: 'Revisão por visibilidade' }));
  await reviewCharacter(store, gm, 'camp-azathan', created.id, 'reject');

  const updated = await updateCharacter(store, player, 'camp-azathan', created.id, { visibility: 'private' });
  assert.equal(updated.visibility, 'private');
  assert.equal(updated.approvalStatus, 'pending_approval');
  assert.equal((await store.characters.getById(created.id))?.approvalStatus, 'pending_approval');
});

test('edição sem alteração real não persiste nem muda revision_requested', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const created = await createCharacter(store, player, input({ name: 'Sem alteração' }));
  const revision = await reviewCharacter(store, gm, 'camp-azathan', created.id, 'reject');
  let writes = 0;
  const characters = new Proxy(store.characters, {
    get(target, property) {
      if (property === 'save') return async (...args: Parameters<typeof target.save>) => {
        writes += 1;
        return target.save(...args);
      };
      const value: unknown = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    }
  });

  const unchanged = await updateCharacter({ ...store, characters }, player, 'camp-azathan', created.id, { name: revision.name });
  assert.equal(writes, 0);
  assert.equal(unchanged.approvalStatus, 'revision_requested');
  assert.equal((await store.characters.getById(created.id))?.updatedAt, revision.updatedAt);
});

test('somente personagem aprovado pode ser selecionado como ativo', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const pending = await createCharacter(store, player, input({ name: 'Aguardando aprovação' }));

  await assert.rejects(
    () => setActiveCharacterForMember(store, player, 'camp-azathan', pending.id),
    /Somente personagens aprovados/
  );

  const approved = await reviewCharacter(store, gm, 'camp-azathan', pending.id, 'approve');
  const selected = await setActiveCharacterForMember(store, player, 'camp-azathan', approved.id);
  assert.equal(selected.members.find((member) => member.userId === player.id)?.activeCharacterId, approved.id);

  const toRevise = await createCharacter(store, player, input({ name: 'Em revisão' }));
  const revision = await reviewCharacter(store, gm, 'camp-azathan', toRevise.id, 'reject');
  await assert.rejects(
    () => setActiveCharacterForMember(store, player, 'camp-azathan', revision.id),
    /Somente personagens aprovados/
  );
});

test('edição que exige aprovação do Mestre limpa a seleção ativa do personagem', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const created = await createCharacter(store, player, input({ name: 'Ficha aprovada' }));
  const approved = await reviewCharacter(store, gm, 'camp-azathan', created.id, 'approve');
  await setActiveCharacterForMember(store, player, 'camp-azathan', approved.id);

  const changedSheet: Pf2eCharacterPayload = {
    ...validPf2ePayload,
    data: {
      ...validPf2ePayload.data,
      defenses: {
        ...validPf2ePayload.data.defenses,
        hitPoints: {
          ...validPf2ePayload.data.defenses.hitPoints,
          current: validPf2ePayload.data.defenses.hitPoints.current - 1
        }
      }
    }
  };
  const updated = await updateCharacter(store, player, 'camp-azathan', approved.id, { systemData: changedSheet });
  assert.equal(updated.approvalStatus, 'pending_approval');
  assert.equal((await store.campaigns.getById('camp-azathan'))?.members.find((member) => member.userId === player.id)?.activeCharacterId, undefined);
});

test('personagem em revision_requested não pode ser aprovado até voltar a pendente', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const pending = await createCharacter(store, player, input({ name: 'Aguardando' }));
  const revision = await reviewCharacter(store, gm, 'camp-azathan', pending.id, 'reject');

  assert.equal(revision.approvalStatus, 'revision_requested');
  await assert.rejects(() => reviewCharacter(store, gm, 'camp-azathan', pending.id, 'approve'), /não está aguardando aprovação/);
});

test('usuário sem permissão não aprova e aprovação exige personagem da campanha indicada', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const otherPlayer = (await store.users.getById('user-player-2'))!;
  const gm = (await store.users.getById('user-cogm'))!;
  const pending = await createCharacter(store, player, input());

  await assert.rejects(() => reviewCharacter(store, otherPlayer, 'camp-azathan', pending.id, 'approve'), /permissão/);
  await assert.rejects(() => reviewCharacter(store, gm, 'camp-standalone', pending.id, 'approve'), /não encontrado/);
  await assert.rejects(() => reviewCharacter(store, gm, 'camp-azathan', pending.id, 'invalid' as 'approve'), /Decisão/);
});

test('proprietário e Mestre autorizado editam, jogador alheio não, e edição de ficha volta à aprovação', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const otherPlayer = (await store.users.getById('user-player-2'))!;
  const gm = (await store.users.getById('user-owner'))!;
  const created = await createCharacter(store, player, input({ name: 'Editar' }));

  const ownerEdit = await updateCharacter(store, player, 'camp-azathan', created.id, { name: 'Editado', level: 2 });
  assert.equal(ownerEdit.name, 'Editado');
  assert.equal(ownerEdit.level, 2);
  await assert.rejects(() => updateCharacter(store, otherPlayer, 'camp-azathan', created.id, { name: 'Invasão' }), /permissão/);

  const gmEdit = await updateCharacter(store, gm, 'camp-azathan', created.id, { systemData: validPf2ePayload });
  assert.equal(gmEdit.name, 'Editado');
  assert.equal(gmEdit.approvalStatus, 'pending_approval');
});

test('recusa edição incompatível, campos de associação e inventário duplicado; não altera a ficha', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const created = await createCharacter(store, player, input({ name: 'Sem mutação' }));
  const wrongSystem = { ...validPf2ePayload, systemId: 'other-system' } as SystemExtensionPayload;

  await assert.rejects(() => updateCharacter(store, player, 'camp-azathan', created.id, { systemData: wrongSystem }), /deve corresponder/);
  await assert.rejects(() => updateCharacter(store, player, 'camp-azathan', created.id, {
    campaignId: 'camp-standalone'
  } as never), /Campo não permitido/);
  await assert.rejects(() => updateCharacter(store, player, 'camp-azathan', created.id, {
    inventory: [
      { id: 'duplicate', name: 'A', category: 'gear', quantity: 1, equipped: false },
      { id: 'duplicate', name: 'B', category: 'gear', quantity: 1, equipped: false }
    ]
  }), /identificador de item duplicado/);
  await assert.rejects(() => updateCharacter(store, player, 'camp-azathan', created.id, {
    inventory: [{
      id: 'wrong-system-item',
      name: 'Item incompatível',
      category: 'gear',
      quantity: 1,
      equipped: false,
      systemData: { systemId: 'dnd5e', schemaVersion: 1, data: { kind: 'weapon' } }
    }]
  }), /incompatíveis.*pf2e system id/);
  await assert.rejects(() => updateCharacter(store, player, 'camp-azathan', created.id, {
    name: 'Não persistir',
    concept: 'Conceito válido',
    level: 21
  }), /entre 1 e 20/);

  const withSystemItem = await updateCharacter(store, player, 'camp-azathan', created.id, {
    inventory: [{
      id: 'pf2e-item',
      name: 'Componente rúnico',
      category: 'gear',
      quantity: 1,
      equipped: false,
      systemData: { systemId: 'pf2e', schemaVersion: 1, data: { slug: 'rune-component' } }
    }]
  });
  assert.equal(withSystemItem.inventory[0]?.systemData?.systemId, 'pf2e');

  const unchanged = await store.characters.getById(created.id);
  assert.equal(unchanged?.systemId, 'pf2e');
  assert.equal(unchanged?.campaignId, 'camp-azathan');
  assert.equal(unchanged?.name, 'Sem mutação');
  assert.equal(unchanged?.inventory[0]?.name, 'Componente rúnico');
});

test('valida todos os campos do patch antes de persistir qualquer alteração', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const created = await createCharacter(store, player, input({ name: 'Patch atômico' }));

  await assert.rejects(() => updateCharacter(store, player, 'camp-azathan', created.id, {
    name: 'Nome que não deve gravar',
    concept: 'Conceito válido',
    visibility: 'not-a-visibility' as never
  }), /Visibilidade de personagem inválida/);

  const persisted = await store.characters.getById(created.id);
  assert.equal(persisted?.name, 'Patch atômico');
  assert.equal(persisted?.concept, 'Batedora das terras antigas');
});

test('operações falham em campanha arquivada e limpar seleção ativa legada após edição incompatível', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const master = (await store.users.getById('user-owner'))!;
  const archivedCharacter = (await store.characters.getById('char-kaelen-1'))!;
  await updateCampaignMemberActiveCharacter(store, archivedCharacter.campaignId, player.id, archivedCharacter.id);

  await assert.rejects(() => updateCharacter(store, player, 'camp-archived', archivedCharacter.id, { name: 'Não editar' }), /arquivada/);
  await assert.rejects(() => reviewCharacter(store, master, 'camp-archived', archivedCharacter.id, 'approve'), /arquivada/);
  await assert.rejects(() => createCharacter(store, player, input({ campaignId: 'camp-archived' })), /arquivada/);

  await updateCharacter(store, player, archivedCharacter.campaignId, archivedCharacter.id, { name: 'Legado atualizado' });
  const campaign = await store.campaigns.getById(archivedCharacter.campaignId);
  assert.equal(campaign?.members.find((member) => member.userId === player.id)?.activeCharacterId, undefined);
  assert.equal((await store.characters.getById(archivedCharacter.id))?.name, 'Legado atualizado');
});

test('limpa seleção incompatível apenas na campanha editada e em todos os membros que apontam para ela', async () => {
  const store = createMockDataStore();
  const player1 = (await store.users.getById('user-player-1'))!;
  const player2 = (await store.users.getById('user-player-2'))!;
  const legacy = (await store.characters.getById('char-kaelen-1'))!;
  const otherCampaignCharacter = await createCharacter(store, player1, input({
    campaignId: 'camp-standalone',
    name: 'Outro contexto'
  }));

  await updateCampaignMemberActiveCharacter(store, 'camp-azathan', player1.id, legacy.id);
  await updateCampaignMemberActiveCharacter(store, 'camp-azathan', player2.id, legacy.id);
  await updateCampaignMemberActiveCharacter(store, 'camp-standalone', player1.id, otherCampaignCharacter.id);

  await updateCharacter(store, player1, 'camp-azathan', legacy.id, { name: 'Legado alterado' });

  const firstCampaign = await store.campaigns.getById('camp-azathan');
  const secondCampaign = await store.campaigns.getById('camp-standalone');
  assert.equal(firstCampaign?.members.find((member) => member.userId === player1.id)?.activeCharacterId, undefined);
  assert.equal(firstCampaign?.members.find((member) => member.userId === player2.id)?.activeCharacterId, undefined);
  assert.equal(secondCampaign?.members.find((member) => member.userId === player1.id)?.activeCharacterId, otherCampaignCharacter.id);
});

test('seleção ativa permite que vários membros controlem o mesmo personagem', async () => {
  const store = createMockDataStore();
  const player1 = (await store.users.getById('user-player-1'))!;
  const player2 = (await store.users.getById('user-player-2'))!;
  const master = (await store.users.getById('user-owner'))!;
  const created = await createCharacter(store, player1, input({ name: 'Compartilhado' }));
  const approved = await reviewCharacter(store, master, 'camp-azathan', created.id, 'approve');
  const shared = { ...approved, controllerUserIds: [player1.id, player2.id] };
  await store.characters.save(shared);

  const firstSelection = await setActiveCharacterForMember(store, player1, 'camp-azathan', shared.id);
  const secondSelection = await setActiveCharacterForMember(store, player2, 'camp-azathan', shared.id);
  assert.equal(firstSelection.members.find((member) => member.userId === player1.id)?.activeCharacterId, shared.id);
  assert.equal(secondSelection.members.find((member) => member.userId === player2.id)?.activeCharacterId, shared.id);
});

test('remover membro elimina sua seleção sem alterar a de outros membros', async () => {
  const store = createMockDataStore();
  const master = (await store.users.getById('user-owner'))!;
  const player1 = (await store.users.getById('user-player-1'))!;
  const player2 = (await store.users.getById('user-player-2'))!;
  const seedCharacter = (await store.characters.getById('char-kaelen-1'))!;
  const shared = {
    ...seedCharacter,
    id: 'char-member-removal',
    controllerUserIds: [player1.id, player2.id],
    systemData: validPf2ePayload
  };
  await store.characters.save(shared);
  await setActiveCharacterForMember(store, player1, 'camp-azathan', shared.id);
  await setActiveCharacterForMember(store, player2, 'camp-azathan', shared.id);

  const updated = await removeCampaignMember(store, master, 'camp-azathan', player1.id);
  assert.equal(updated.members.some((member) => member.userId === player1.id), false);
  assert.equal(updated.members.find((member) => member.userId === player2.id)?.activeCharacterId, shared.id);
});

test('falha simulada na gravação da ficha não altera dados de personagem compatíveis', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const created = await createCharacter(store, player, input({ name: 'Antes da falha' }));

  await assert.rejects(
    () => updateCharacter(failCharacterWrites(store), player, 'camp-azathan', created.id, { name: 'Depois da falha' }),
    /simulated character repository failure/
  );
  assert.equal((await store.characters.getById(created.id))?.name, 'Antes da falha');
});

test('falha após limpeza preserva a consistência do ativo e informa a limitação sem transação', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const legacy = (await store.characters.getById('char-kaelen-1'))!;
  await updateCampaignMemberActiveCharacter(store, 'camp-azathan', player.id, legacy.id);

  await assert.rejects(
    () => updateCharacter(failCharacterWrites(store), player, 'camp-azathan', legacy.id, { name: 'Não persistir' }),
    /seleção ativa incompatível foi removida.*não oferecem transação/
  );
  assert.equal((await store.characters.getById(legacy.id))?.name, legacy.name);
  assert.equal((await store.campaigns.getById('camp-azathan'))?.members.find((member) => member.userId === player.id)?.activeCharacterId, undefined);
});

test('falha na gravação da limpeza impede a gravação subsequente da ficha', async () => {
  const store = createMockDataStore();
  const player = (await store.users.getById('user-player-1'))!;
  const legacy = (await store.characters.getById('char-kaelen-1'))!;
  await updateCampaignMemberActiveCharacter(store, 'camp-azathan', player.id, legacy.id);

  await assert.rejects(
    () => updateCharacter(failCampaignWrites(store), player, 'camp-azathan', legacy.id, { name: 'Não persistir' }),
    /simulated campaign repository failure/
  );
  assert.equal((await store.characters.getById(legacy.id))?.name, legacy.name);
  assert.equal((await store.campaigns.getById('camp-azathan'))?.members.find((member) => member.userId === player.id)?.activeCharacterId, legacy.id);
});
