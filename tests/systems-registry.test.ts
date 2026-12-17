import assert from 'node:assert/strict';
import test from 'node:test';

import type { RpgSystemAdapter } from '../src/domain/systems.ts';
import { RpgSystemRegistry } from '../src/systems/registry.ts';

test('registro delega validação do envelope ao adaptador sem conhecer campos do sistema', () => {
  const registry = new RpgSystemRegistry();
  const adapter: RpgSystemAdapter = {
    id: 'custom-test-system',
    label: 'Test system',
    foundrySystemId: 'custom-test-system',
    supportsAssistedProgression: false,
    supportsHybridNpc: false,
    describeDefaultSheetStructure: () => [],
    validateCharacterPayload(payload) {
      return payload === 'valid'
        ? { valid: true, issues: [] }
        : { valid: false, issues: [{ path: 'payload', code: 'invalid', message: 'Rejected by test adapter.' }] };
    },
    migrateCharacterPayload(payload) {
      return payload === 'legacy'
        ? { status: 'migrated', payload: 'valid' }
        : { status: 'not_applicable' };
    },
    validateInventoryItemPayload(payload) {
      return payload === 'valid-item'
        ? { valid: true, issues: [] }
        : { valid: false, issues: [{ path: 'item', code: 'invalid', message: 'Rejected by test adapter.' }] };
    },
    validateCharacterLevel(level) {
      return typeof level === 'number' && Number.isSafeInteger(level) && level >= 1 && level <= 100
        ? { valid: true, issues: [] }
        : { valid: false, issues: [{ path: 'level', code: 'invalid', message: 'Rejected by test adapter.' }] };
    }
  };
  registry.register(adapter);

  assert.deepEqual(registry.validateCharacterPayload(adapter.id, 'valid'), { valid: true, issues: [] });
  assert.deepEqual(registry.migrateCharacterPayload(adapter.id, 'legacy'), { status: 'migrated', payload: 'valid' });
  assert.deepEqual(registry.migrateCharacterPayload(adapter.id, 'valid'), { status: 'not_applicable' });
  assert.deepEqual(registry.migrateCharacterPayload('unregistered-system', 'legacy'), { status: 'not_applicable' });
  assert.equal(registry.validateCharacterPayload(adapter.id, {}).valid, false);
  assert.equal(registry.validateInventoryItemPayload(adapter.id, 'valid-item').valid, true);
  assert.equal(registry.validateInventoryItemPayload(adapter.id, {}).valid, false);
  assert.equal(registry.validateCharacterLevel(adapter.id, 50).valid, true);
  assert.equal(registry.validateCharacterLevel(adapter.id, 101).valid, false);
  assert.deepEqual(registry.validateCharacterPayload('unregistered-system', {}), {
    valid: false,
    issues: [{ path: 'systemId', code: 'unsupported_system', message: 'No validator is registered for this RPG system.' }]
  });
});
