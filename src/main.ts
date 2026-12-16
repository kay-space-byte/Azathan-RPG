import './styles/tokens.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/components.css';
import './styles/rpg-components.css';

import { CodexPortalApp, renderFatalBootError } from './app/app.ts';
import {
  MockSessionService,
  StubFoundryBridge,
  createMockDataStore
} from './repositories/mock/index.ts';

const rootElement = document.getElementById('app');

if (!rootElement) {
  throw new Error('Elemento raiz #app não encontrado em index.html.');
}

try {
  const store = createMockDataStore();
  const sessionService = new MockSessionService(store, 'user-owner');
  const foundryBridge = new StubFoundryBridge(store);

  const app = new CodexPortalApp({
    rootElement,
    store,
    sessionService,
    foundryBridge
  });

  app.mount();
} catch (error) {
  renderFatalBootError(rootElement, error);
}
