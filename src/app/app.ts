import type {
  CodexDataStore,
  FoundryBridgeContract,
  SessionServiceContract
} from '../contracts/index.ts';
import type { JournalScope, JournalVisibility } from '../domain/index.ts';
import { escapeHtml } from './html.ts';
import { parseHashRoute, type PortalRoute } from './router.ts';
import { renderAzathanEmblem, renderIcon } from './ui/icons.ts';
import { renderInstitutionalView } from './views/institutional.ts';
import {
  normalizeJournalVisibilityForScope,
  renderPlayerPortalView,
  type ContentSubTab,
  type PortalModalState
} from './views/portal.ts';

export interface CodexAppDependencies {
  readonly rootElement: HTMLElement;
  readonly store: CodexDataStore;
  readonly sessionService: SessionServiceContract;
  readonly foundryBridge: FoundryBridgeContract;
}

export class CodexPortalApp {
  private readonly root: HTMLElement;
  private readonly store: CodexDataStore;
  private readonly sessionService: SessionServiceContract;
  private readonly foundryBridge: FoundryBridgeContract;

  private selectedCampaignId = 'camp-azathan';
  private activeContentTab: ContentSubTab = 'journals';
  private isDrawerOpen = false;
  private activeModal: PortalModalState = null;

  constructor(deps: CodexAppDependencies) {
    this.root = deps.rootElement;
    this.store = deps.store;
    this.sessionService = deps.sessionService;
    this.foundryBridge = deps.foundryBridge;
  }

  mount(): void {
    window.addEventListener('hashchange', () => {
      this.isDrawerOpen = false;
      this.activeModal = null;
      void this.render();
    });

    window.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && (this.activeModal !== null || this.isDrawerOpen)) {
        this.activeModal = null;
        this.isDrawerOpen = false;
        void this.render();
      }
    });

    this.root.addEventListener('click', (event) => {
      void this.handleClick(event);
    });

    this.root.addEventListener('change', (event) => {
      void this.handleChange(event);
    });

    this.root.addEventListener('submit', (event) => {
      void this.handleSubmit(event);
    });

    void this.render();
  }

  private async render(): Promise<void> {
    const route = parseHashRoute(window.location.hash);
    const session = await this.sessionService.getCurrentSession();

    const mainContent =
      route.area === 'institutional'
        ? renderInstitutionalView(route.page)
        : await renderPlayerPortalView({
            page: route.page,
            session,
            store: this.store,
            foundryBridge: this.foundryBridge,
            selectedCampaignId: this.selectedCampaignId,
            activeContentTab: this.activeContentTab,
            isDrawerOpen: this.isDrawerOpen,
            activeModal: this.activeModal
          });

    this.root.innerHTML = `
      <div class="az-shell">
        ${this.renderTopbar(route)}
        <main class="az-main">
          ${mainContent}
        </main>
        <footer class="az-footer">
          Codex de Azathan • Dark Fantasy Modular Platform (MVP Mock Local • GitHub Pages • Foundry V13)
        </footer>
      </div>
    `;
  }

  private renderTopbar(route: PortalRoute): string {
    const isInst = (page: string): boolean => route.area === 'institutional' && route.page === page;
    const isPlayer = route.area === 'player';

    return `
      <header class="az-topbar">
        <div class="az-topbar-inner">
          <a class="az-brand" href="#/">
            ${renderAzathanEmblem(34)}
            <span>
              Codex de Azathan
              <span class="az-brand-sub">Crônicas &amp; Campanhas</span>
            </span>
          </a>

          <nav class="az-nav" aria-label="Navegação principal">
            <a class="az-nav-item ${isInst('home') ? 'is-active' : ''}" href="#/">
              ${renderIcon('compass', 14)}
              <span>Início</span>
            </a>
            <a class="az-nav-item ${isInst('azathan') ? 'is-active' : ''}" href="#/cenario/azathan">
              ${renderIcon('book', 14)}
              <span>Contos de Azathan</span>
            </a>
            <a class="az-nav-item ${isInst('acervo') ? 'is-active' : ''}" href="#/acervo">
              ${renderIcon('archive', 14)}
              <span>Acervo</span>
            </a>
            <a class="az-nav-item ${isPlayer ? 'is-active' : ''}" href="#/portal">
              ${renderIcon('shield', 14)}
              <span>Portal do Jogador</span>
            </a>
          </nav>
        </div>
      </header>
    `;
  }

  private async handleClick(event: Event): Promise<void> {
    const rawTarget = event.target;
    if (!(rawTarget instanceof Element)) {
      return;
    }

    if (rawTarget.matches('[data-action="close-modal-backdrop"]')) {
      this.activeModal = null;
      await this.render();
      return;
    }

    const actionEl = rawTarget.closest<HTMLElement>('[data-action]');
    if (!actionEl) {
      return;
    }

    const action = actionEl.dataset['action'];

    switch (action) {
      case 'toggle-drawer':
        this.isDrawerOpen = !this.isDrawerOpen;
        await this.render();
        return;
      case 'close-drawer':
      case 'close-drawer-link':
        if (this.isDrawerOpen) {
          this.isDrawerOpen = false;
          await this.render();
        }
        return;
      case 'select-content-tab': {
        const nextTab = actionEl.dataset['tab'] as ContentSubTab | undefined;
        if (nextTab) {
          this.activeContentTab = nextTab;
          await this.render();
        }
        return;
      }
      case 'inspect-character': {
        const characterId = actionEl.dataset['characterId'];
        if (characterId) {
          this.activeModal = { kind: 'character', characterId };
          await this.render();
        }
        return;
      }
      case 'inspect-campaign-permissions': {
        const campaignId = actionEl.dataset['campaignId'];
        if (campaignId) {
          this.activeModal = { kind: 'campaign_permissions', campaignId };
          await this.render();
        }
        return;
      }
      case 'close-modal':
        this.activeModal = null;
        await this.render();
        return;
    }
  }

  private async handleChange(event: Event): Promise<void> {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) {
      return;
    }

    const action = target.dataset['action'];
    if (action === 'switch-mock-user') {
      this.activeModal = null;
      await this.sessionService.selectMockUser(target.value || null);
      await this.render();
      return;
    }

    if (action === 'select-campaign') {
      this.selectedCampaignId = target.value;
      await this.render();
    }
  }

  private async handleSubmit(event: Event): Promise<void> {
    const form = event.target;
    if (!(form instanceof HTMLFormElement) || form.dataset['action'] !== 'create-journal') {
      return;
    }

    event.preventDefault();
    const session = await this.sessionService.getCurrentSession();
    const activeUser = session.activeUser;
    if (!activeUser) {
      return;
    }

    const campaignId = form.dataset['campaignId'];
    if (!campaignId) {
      return;
    }

    const formData = new FormData(form);
    const title = String(formData.get('title') ?? '').trim();
    const body = String(formData.get('body') ?? '').trim();
    const scope = String(formData.get('scope') ?? 'personal') as JournalScope;
    const requestedVisibility = String(
      formData.get('visibility') ?? 'author_only'
    ) as JournalVisibility;

    if (!title || !body) {
      return;
    }

    const now = new Date().toISOString();
    await this.store.content.saveJournal({
      id: `jour-${Date.now()}`,
      campaignId,
      scope,
      visibility: normalizeJournalVisibilityForScope(scope, requestedVisibility),
      visibleToUserIds: [],
      authorUserId: activeUser.id,
      updatedByUserId: activeUser.id,
      title,
      body,
      tags: ['mvp-mock'],
      createdAt: now,
      updatedAt: now
    });

    await this.render();
  }
}

export function renderFatalBootError(root: HTMLElement, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  root.innerHTML = `<div class="az-main"><div class="az-card"><h1>Erro ao iniciar Codex</h1><p>${escapeHtml(message)}</p></div></div>`;
}
