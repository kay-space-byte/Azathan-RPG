import assert from 'node:assert/strict';
import test from 'node:test';

import { renderCharacterCard, flattenCharacterSystemData } from '../src/app/ui/rpg-components.ts';
import { createMockSeedSnapshot } from '../src/repositories/mock/seed.ts';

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
