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
    }
  };
  registry.register(adapter);

  assert.deepEqual(registry.validateCharacterPayload(adapter.id, 'valid'), { valid: true, issues: [] });
  assert.equal(registry.validateCharacterPayload(adapter.id, {}).valid, false);
  assert.deepEqual(registry.validateCharacterPayload('unregistered-system', {}), {
    valid: false,
    issues: [{ path: 'systemId', code: 'unsupported_system', message: 'No validator is registered for this RPG system.' }]
  });
});
