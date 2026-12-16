import assert from 'node:assert/strict';
import test from 'node:test';

import { parseHashRoute, routeToHash } from '../src/app/router.ts';

test('roteador separa rotas institucionais e do portal do jogador', () => {
  assert.deepEqual(parseHashRoute(''), { area: 'institutional', page: 'home' });
  assert.deepEqual(parseHashRoute('#/cenario/azathan'), {
    area: 'institutional',
    page: 'azathan'
  });
  assert.deepEqual(parseHashRoute('#/acervo'), { area: 'institutional', page: 'acervo' });

  assert.deepEqual(parseHashRoute('#/portal'), { area: 'player', page: 'overview' });
  assert.deepEqual(parseHashRoute('#/portal/campanhas'), {
    area: 'player',
    page: 'campaigns'
  });
  assert.deepEqual(parseHashRoute('#/portal/foundry'), { area: 'player', page: 'foundry' });

  assert.equal(routeToHash({ area: 'player', page: 'characters' }), '#/portal/personagens');
  assert.equal(routeToHash({ area: 'institutional', page: 'home' }), '#/');
});
