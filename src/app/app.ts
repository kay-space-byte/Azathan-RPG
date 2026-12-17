import type {
  CodexDataStore,
  FoundryBridgeContract,
  SessionServiceContract
} from '../contracts/index.ts';
import type {
  CampaignJoinPolicy,
  CampaignRoleId,
  CharacterApprovalMode,
  JournalScope,
  JournalVisibility
} from '../domain/index.ts';
import {
  CampaignManagementError,
  archiveCampaign,
  changeCampaignMemberRole,
  createCampaign,
  inviteCampaignMember,
  removeCampaignMember,
  requestCampaignMembership,
  reviewCampaignJoinRequest,
  updateCampaignSettings
} from '../services/campaigns.ts';
import {
  createCharacter,
  reviewCharacter,
  updateCharacter,
  type CreateCharacterInput
} from '../services/characters.ts';
import {
  clearActiveCharacterForMember,
  reconcileActiveCharacterSelections,
  setActiveCharacterForMember
} from '../services/character-selection.ts';
import { migrateLegacyCharacterPayloads } from '../services/character-migration.ts';
import { rpgSystemRegistry } from '../systems/registry.ts';
import { escapeHtml } from './html.ts';
import { parseHashRoute, type PortalRoute } from './router.ts';
import {
  focusInitialModalElement,
  restoreModalTriggerFocus,
  trapModalTabFocus,
  type ModalFocusReturnTarget
} from './ui/components.ts';
import {
  buildCharacterUpdatePatch,
  buildPf2eCharacterFormPayload,
  supportsCharacterCreation,
  toPf2ePayload,
  type CharacterFormValues
} from './ui/character-forms.ts';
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
  private modalInitialFocusPending = false;
  private modalFocusReturnTarget: ModalFocusReturnTarget | null = null;
  private campaignFeedback: { readonly tone: 'success' | 'caution'; readonly message: string } | null = null;
  private characterMigrationReasons = new Map<string, string>();
  private initializationWarning: string | null = null;
  private initialization: Promise<void> | null = null;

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
      this.modalInitialFocusPending = false;
      this.modalFocusReturnTarget = null;
      this.campaignFeedback = null;
      void this.render();
    });

    window.addEventListener('keydown', (event) => {
      if (this.activeModal !== null) {
        if (event.key === 'Escape') {
          event.preventDefault();
          this.isDrawerOpen = false;
          void this.closeActiveModal();
          return;
        }
        if (event.key === 'Tab') {
          const dialog = this.root.querySelector<HTMLElement>('[role="dialog"]');
          if (dialog) trapModalTabFocus(dialog, event, document.activeElement);
          return;
        }
      }
      if (event.key === 'Escape' && this.isDrawerOpen) {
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

    this.initialization = this.initializeCharacterData();
    void this.render();
  }

  private async initializeCharacterData(): Promise<void> {
    const warnings: string[] = [];
    try {
      const notices = await migrateLegacyCharacterPayloads(this.store);
      this.characterMigrationReasons = new Map(notices.map((notice) => [notice.characterId, notice.reason]));
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      warnings.push(`A migração de personagens não pôde ser concluída: ${detail}.`);
    }
    try {
      await reconcileActiveCharacterSelections(this.store);
    } catch (error) {
      const detail = error instanceof Error ? error.message : String(error);
      warnings.push(detail);
    }
    this.initializationWarning = warnings.length ? warnings.join(' ') : null;
  }

  private async render(): Promise<void> {
    if (this.initialization) await this.initialization;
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
            activeModal: this.activeModal,
            campaignFeedback: this.campaignFeedback,
            characterMigrationReasons: this.characterMigrationReasons
          });

    this.root.innerHTML = `
      <div class="az-shell">
        ${this.renderTopbar(route)}
        <main class="az-main">
          ${this.initializationWarning
            ? `<div class="az-notice" role="alert">${escapeHtml(this.initializationWarning)}</div>`
            : ''}
          ${mainContent}
        </main>
        <footer class="az-footer">
          Codex de Azathan • Dark Fantasy Modular Platform (MVP Mock Local • GitHub Pages • Foundry V13)
        </footer>
      </div>
    `;

    if (this.activeModal !== null && this.modalInitialFocusPending) {
      const dialog = this.root.querySelector<HTMLElement>('[role="dialog"]');
      if (dialog) focusInitialModalElement(dialog);
      this.modalInitialFocusPending = false;
    }
  }

  private async closeActiveModal(): Promise<void> {
    this.activeModal = null;
    this.modalInitialFocusPending = false;
    const returnTarget = this.modalFocusReturnTarget;
    await this.render();
    restoreModalTriggerFocus(this.root, returnTarget);
    this.modalFocusReturnTarget = null;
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
      await this.closeActiveModal();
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
          this.campaignFeedback = null;
          this.activeModal = { kind: 'character', characterId };
          this.modalInitialFocusPending = true;
          this.modalFocusReturnTarget = { action: 'inspect-character', dataKey: 'characterId', value: characterId };
          await this.render();
        }
        return;
      }
      case 'inspect-review-character': {
        const campaignId = actionEl.dataset['campaignId'];
        const characterId = actionEl.dataset['characterId'];
        if (campaignId && characterId) {
          this.campaignFeedback = null;
          this.activeModal = { kind: 'review_character', campaignId, characterId };
          this.modalInitialFocusPending = true;
          this.modalFocusReturnTarget = {
            action: 'inspect-review-character',
            dataKey: 'characterId',
            value: characterId
          };
          await this.render();
        }
        return;
      }
      case 'open-create-character': {
        const campaignId = actionEl.dataset['campaignId'];
        if (campaignId) {
          this.campaignFeedback = null;
          this.activeModal = { kind: 'create_character', campaignId };
          this.modalInitialFocusPending = true;
          this.modalFocusReturnTarget = { action: 'open-create-character', dataKey: 'campaignId', value: campaignId };
          await this.render();
        }
        return;
      }
      case 'edit-character': {
        const characterId = actionEl.dataset['characterId'];
        if (characterId) {
          this.campaignFeedback = null;
          this.activeModal = { kind: 'edit_character', characterId };
          this.modalInitialFocusPending = true;
          this.modalFocusReturnTarget = { action: 'edit-character', dataKey: 'characterId', value: characterId };
          await this.render();
        }
        return;
      }
      case 'add-character-skill': {
        const form = actionEl.closest<HTMLFormElement>('form');
        if (!form) return;
        const values = this.readCharacterFormValues(form);
        const skillRowCount = Number(form.dataset['skillRowCount'] ?? 1);
        if (this.activeModal?.kind === 'create_character' || this.activeModal?.kind === 'edit_character') {
          this.activeModal = {
            ...this.activeModal,
            values,
            skillRowCount: (Number.isSafeInteger(skillRowCount) && skillRowCount > 0 ? skillRowCount : 1) + 1
          };
          this.modalInitialFocusPending = true;
          await this.render();
        }
        return;
      }
      case 'select-active-character': {
        const campaignId = actionEl.dataset['campaignId'];
        const characterId = actionEl.dataset['characterId'];
        if (campaignId && characterId) {
          await this.runCampaignAction(
            (user) => setActiveCharacterForMember(this.store, user, campaignId, characterId),
            'Personagem ativo atualizado.'
          );
        }
        return;
      }
      case 'clear-active-character': {
        const campaignId = actionEl.dataset['campaignId'];
        if (campaignId) {
          await this.runCampaignAction(
            (user) => clearActiveCharacterForMember(this.store, user, campaignId),
            'Seleção de personagem cancelada.'
          );
        }
        return;
      }
      case 'review-character': {
        const campaignId = actionEl.dataset['campaignId'];
        const characterId = actionEl.dataset['characterId'];
        const decision = actionEl.dataset['decision'];
        if (campaignId && characterId && (decision === 'approve' || decision === 'reject')) {
          await this.runCampaignAction(
            (user) => reviewCharacter(this.store, user, campaignId, characterId, decision),
            decision === 'approve' ? 'Personagem aprovado.' : 'Revisão solicitada para o personagem.'
          );
        }
        return;
      }
      case 'inspect-campaign-permissions': {
        const campaignId = actionEl.dataset['campaignId'];
        if (campaignId) {
          this.activeModal = { kind: 'campaign_permissions', campaignId };
          this.modalInitialFocusPending = true;
          this.modalFocusReturnTarget = { action: 'inspect-campaign-permissions', dataKey: 'campaignId', value: campaignId };
          await this.render();
        }
        return;
      }
      case 'resolve-campaign-request': {
        const requestId = actionEl.dataset['requestId'];
        const campaignId = actionEl.dataset['campaignId'];
        const decision = actionEl.dataset['decision'];
        if (campaignId && requestId && (decision === 'approved' || decision === 'rejected')) {
          await this.runCampaignAction(
            (user) => reviewCampaignJoinRequest(this.store, user, campaignId, requestId, decision),
            decision === 'approved' ? 'Solicitação aprovada.' : 'Solicitação recusada.'
          );
        }
        return;
      }
      case 'remove-campaign-member': {
        const campaignId = actionEl.dataset['campaignId'];
        const userId = actionEl.dataset['userId'];
        if (campaignId && userId) {
          await this.runCampaignAction(
            (user) => removeCampaignMember(this.store, user, campaignId, userId),
            'Membro removido da campanha.'
          );
        }
        return;
      }
      case 'archive-campaign': {
        const campaignId = actionEl.dataset['campaignId'];
        if (campaignId && window.confirm('Arquivar esta campanha? Ela ficará em modo somente leitura.')) {
          await this.runCampaignAction(
            (user) => archiveCampaign(this.store, user, campaignId),
            'Campanha arquivada.'
          );
        }
        return;
      }
      case 'close-modal':
        await this.closeActiveModal();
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
      this.modalInitialFocusPending = false;
      this.modalFocusReturnTarget = null;
      this.campaignFeedback = null;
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
    if (!(form instanceof HTMLFormElement)) return;
    const action = form.dataset['action'];
    if (!action) return;

    event.preventDefault();
    if (action === 'create-character') {
      await this.submitCharacterCreation(form);
      return;
    }
    if (action === 'update-character') {
      await this.submitCharacterUpdate(form);
      return;
    }
    if (action === 'create-journal') {
      await this.submitJournal(form);
      return;
    }

    const formData = new FormData(form);
    const campaignId = form.dataset['campaignId'];
    switch (action) {
      case 'create-campaign':
        await this.runCampaignAction((user) => createCampaign(this.store, user, {
          title: String(formData.get('title') ?? ''),
          summary: String(formData.get('summary') ?? ''),
          systemId: String(formData.get('systemId') ?? ''),
          scenarioId: String(formData.get('scenarioId') ?? '') || undefined,
          joinPolicy: parseJoinPolicy(String(formData.get('joinPolicy') ?? '')),
          characterApprovalMode: parseCharacterApprovalMode(String(formData.get('characterApprovalMode') ?? ''))
        }), 'Campanha criada.');
        return;
      case 'update-campaign-settings':
        if (!campaignId) return;
        await this.runCampaignAction((user) => updateCampaignSettings(this.store, user, campaignId, {
          title: String(formData.get('title') ?? ''),
          summary: String(formData.get('summary') ?? ''),
          scenarioId: String(formData.get('scenarioId') ?? '') || undefined,
          joinPolicy: parseJoinPolicy(String(formData.get('joinPolicy') ?? '')),
          characterApprovalMode: parseCharacterApprovalMode(String(formData.get('characterApprovalMode') ?? ''))
        }), 'Configurações salvas.');
        return;
      case 'request-campaign-membership':
        if (!campaignId) return;
        await this.runCampaignAction((user) => requestCampaignMembership(
          this.store, user, campaignId, String(formData.get('message') ?? '')
        ), 'Pedido de entrada enviado ao Mestre.');
        return;
      case 'invite-campaign-member':
        if (!campaignId) return;
        await this.runCampaignAction((user) => inviteCampaignMember(
          this.store, user, campaignId, String(formData.get('userId') ?? '')
        ), 'Convite enviado.');
        return;
      case 'change-campaign-member-role': {
        const userId = form.dataset['userId'];
        if (!campaignId || !userId) return;
        await this.runCampaignAction((user) => changeCampaignMemberRole(
          this.store, user, campaignId, userId, parseCampaignRole(String(formData.get('roleId') ?? ''))
        ), 'Cargo atualizado.');
        return;
      }
    }
  }

  private async submitJournal(form: HTMLFormElement): Promise<void> {
    const activeUser = (await this.sessionService.getCurrentSession()).activeUser;
    const campaignId = form.dataset['campaignId'];
    if (!activeUser || !campaignId) return;
    const formData = new FormData(form);
    const title = String(formData.get('title') ?? '').trim();
    const body = String(formData.get('body') ?? '').trim();
    const scope = String(formData.get('scope') ?? 'personal') as JournalScope;
    const requestedVisibility = String(formData.get('visibility') ?? 'author_only') as JournalVisibility;
    if (!title || !body) return;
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

  private readCharacterFormValues(form: HTMLFormElement): CharacterFormValues {
    const values: Record<string, string> = {};
    new FormData(form).forEach((value, key) => {
      if (typeof value === 'string') values[key] = value;
    });
    return values;
  }

  private async preserveCharacterFormState(
    form: HTMLFormElement,
    values: CharacterFormValues,
    error?: string,
    issues?: readonly { readonly path: string; readonly code: string; readonly message: string }[]
  ): Promise<void> {
    const skillRowCount = Number(form.dataset['skillRowCount'] ?? 1);
    if (this.activeModal?.kind === 'create_character' || this.activeModal?.kind === 'edit_character') {
      this.activeModal = {
        ...this.activeModal,
        values,
        error: error ?? '',
        issues: issues ?? [],
        skillRowCount: Number.isSafeInteger(skillRowCount) && skillRowCount > 0 ? skillRowCount : 1
      };
      this.modalInitialFocusPending = true;
      await this.render();
    }
  }

  private async submitCharacterCreation(form: HTMLFormElement): Promise<void> {
    const values = this.readCharacterFormValues(form);
    const rowCount = Number(form.dataset['skillRowCount'] ?? 1);
    try {
      const campaignId = values['campaignId']?.trim() ?? '';
      const campaign = campaignId ? await this.store.campaigns.getById(campaignId) : null;
      if (!campaign) throw new Error('Selecione uma campanha válida.');
      if (!supportsCharacterCreation(campaign.systemId)) {
        throw new Error('Este sistema não possui um adaptador e formulário de criação compatíveis.');
      }

      const candidate = buildPf2eCharacterFormPayload(values, undefined, rowCount);
      const validation = rpgSystemRegistry.validateCharacterPayload(campaign.systemId, candidate);
      if (!validation.valid) {
        await this.preserveCharacterFormState(form, values, undefined, validation.issues);
        return;
      }

      const activeUser = (await this.sessionService.getCurrentSession()).activeUser;
      if (!activeUser) throw new Error('Selecione um perfil ativo para criar personagens.');
      const input: CreateCharacterInput = {
        campaignId: campaign.id,
        name: values['name'] ?? '',
        concept: values['concept'] ?? '',
        level: Number(values['level']),
        visibility: (values['visibility'] ?? '') as CreateCharacterInput['visibility'],
        systemData: toPf2ePayload(candidate)
      };
      const character = await createCharacter(this.store, activeUser, input);
      const approvalLabel = character.approvalStatus === 'approved' ? 'aprovado automaticamente' : 'aguardando aprovação do Mestre';
      this.campaignFeedback = { tone: 'success', message: `Personagem criado e ${approvalLabel}.` };
      await this.closeActiveModal();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível criar o personagem.';
      await this.preserveCharacterFormState(form, values, message);
    }
  }

  private async submitCharacterUpdate(form: HTMLFormElement): Promise<void> {
    const values = this.readCharacterFormValues(form);
    const rowCount = Number(form.dataset['skillRowCount'] ?? 1);
    const characterId = form.dataset['characterId'];
    const campaignId = form.dataset['campaignId'];
    try {
      if (!characterId || !campaignId) throw new Error('A ficha não está mais disponível para edição.');
      const character = await this.store.characters.getById(characterId);
      if (!character || character.campaignId !== campaignId) throw new Error('A ficha não está mais disponível nesta campanha.');

      let systemData: ReturnType<typeof toPf2ePayload> | undefined;
      if (form.dataset['systemEditable'] === 'true') {
        const candidate = buildPf2eCharacterFormPayload(values, character.systemData, rowCount);
        const validation = rpgSystemRegistry.validateCharacterPayload(character.systemId, candidate);
        if (!validation.valid) {
          await this.preserveCharacterFormState(form, values, undefined, validation.issues);
          return;
        }
        systemData = toPf2ePayload(candidate);
      }

      const activeUser = (await this.sessionService.getCurrentSession()).activeUser;
      if (!activeUser) throw new Error('Selecione um perfil ativo para editar personagens.');
      const patch = buildCharacterUpdatePatch(values, character.systemData, systemData);
      const updated = await updateCharacter(this.store, activeUser, campaignId, characterId, patch);
      const statusLabel = {
        draft: 'rascunho',
        pending_approval: 'aguardando aprovação',
        approved: 'aprovado',
        revision_requested: 'com revisão solicitada'
      }[updated.approvalStatus];
      this.campaignFeedback = { tone: 'success', message: `Ficha atualizada. Status: ${statusLabel}.` };
      await this.closeActiveModal();
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Não foi possível salvar as alterações.';
      await this.preserveCharacterFormState(form, values, message);
    }
  }

  private async runCampaignAction(
    action: (user: NonNullable<Awaited<ReturnType<SessionServiceContract['getCurrentSession']>>['activeUser']>) => Promise<unknown>,
    successMessage: string
  ): Promise<void> {
    const activeUser = (await this.sessionService.getCurrentSession()).activeUser;
    if (!activeUser) {
      this.campaignFeedback = { tone: 'caution', message: 'Selecione um perfil ativo para gerenciar campanhas.' };
    } else {
      try {
        await action(activeUser);
        this.campaignFeedback = { tone: 'success', message: successMessage };
      } catch (error) {
        const message = error instanceof Error ? error.message : 'Não foi possível concluir a ação.';
        this.campaignFeedback = { tone: 'caution', message };
      }
    }
    await this.render();
  }
}

function parseJoinPolicy(value: string): CampaignJoinPolicy {
  if (value === 'invite_only' || value === 'request_approval') return value;
  throw new CampaignManagementError('Política de entrada inválida.');
}

function parseCharacterApprovalMode(value: string): CharacterApprovalMode {
  if (value === 'automatic' || value === 'gm_approval_required') return value;
  throw new CampaignManagementError('Modo de aprovação inválido.');
}

function parseCampaignRole(value: string): CampaignRoleId {
  if (value === 'gm' || value === 'co_gm' || value === 'player' || value === 'observer') return value;
  throw new CampaignManagementError('Cargo de campanha inválido.');
}

export function renderFatalBootError(root: HTMLElement, error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  root.innerHTML = `<div class="az-main"><div class="az-card"><h1>Erro ao iniciar Codex</h1><p>${escapeHtml(message)}</p></div></div>`;
}
