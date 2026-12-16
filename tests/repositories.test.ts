import assert from 'node:assert/strict';
import test from 'node:test';

import { codexFoundryBridgeLifecycle } from '../foundry/codex-azathan-bridge/src/main.ts';
import {
  MockSessionService,
  StubFoundryBridge,
  createMockDataStore
} from '../src/repositories/mock/index.ts';

test('repositório mock suporta campanhas com e sem Foundry e persistência em memória', async () => {
  const store = createMockDataStore();
  const bridge = new StubFoundryBridge(store);

  assert.equal(await bridge.getStatusForCampaign('camp-azathan'), 'configured_pending_module');
  assert.equal(await bridge.getStatusForCampaign('camp-standalone'), 'standalone_no_foundry');

  await store.content.saveJournal({
    id: 'jour-test',
    campaignId: 'camp-azathan',
    scope: 'shared',
    visibility: 'campaign',
    visibleToUserIds: [],
    authorUserId: 'user-player-1',
    updatedByUserId: 'user-player-1',
    title: 'Teste',
    body: 'Registro em memória',
    tags: [],
    createdAt: '2026-12-16T18:00:00.000Z',
    updatedAt: '2026-12-16T18:00:00.000Z'
  });

  const journals = await store.content.listJournals('camp-azathan');
  assert.equal(journals.some((j) => j.id === 'jour-test'), true);
});

test('MockSessionService alterna perfil sem simular autenticação real', async () => {
  const store = createMockDataStore();
  const sessionService = new MockSessionService(store, 'user-owner');

  const initial = await sessionService.getCurrentSession();
  assert.equal(initial.mode, 'mvp_mock_profile_switch');
  assert.equal(initial.activeUser?.id, 'user-owner');

  const switched = await sessionService.selectMockUser('user-player-1');
  assert.equal(switched.activeUser?.id, 'user-player-1');

  const visitor = await sessionService.selectMockUser(null);
  assert.equal(visitor.activeUser, null);
});

test('validação do módulo Foundry V13 impõe mundo único e sistema único', () => {
  const manifest = {
    campaignId: 'camp-azathan',
    worldId: 'azathan-enosis-v13',
    foundryMajorVersion: 13 as const,
    systemId: 'pf2e',
    primaryAuthority: 'portal' as const
  };

  assert.equal(
    codexFoundryBridgeLifecycle.validateWorldBinding(manifest, 'azathan-enosis-v13', 'pf2e').valid,
    true
  );
  assert.equal(
    codexFoundryBridgeLifecycle.validateWorldBinding(manifest, 'outro-mundo', 'pf2e').valid,
    false
  );
  assert.equal(
    codexFoundryBridgeLifecycle.validateWorldBinding(manifest, 'azathan-enosis-v13', 'dnd5e').valid,
    false
  );
});
