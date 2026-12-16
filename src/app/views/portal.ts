import type {
  CodexDataStore,
  FoundryBridgeContract,
  SessionContext
} from '../../contracts/index.ts';
import type {
  Campaign,
  JournalScope,
  JournalVisibility,
  UserAccount
} from '../../domain/index.ts';
import {
  ALL_CAMPAIGN_PERMISSIONS,
  ROLE_LABELS,
  canEditCharacter,
  canEditJournalEntry,
  canViewCharacter,
  canViewJournalEntry,
  canViewMap,
  canViewNpc,
  canViewQuest,
  canViewSession,
  canViewUserProfile,
  findCampaignMember,
  hasCampaignPermission,
  isCampaignGm,
  isGlobalAdmin
} from '../../permissions/index.ts';
import { rpgSystemRegistry } from '../../systems/registry.ts';
import { escapeHtml } from '../html.ts';
import type { PortalRoute } from '../router.ts';
import {
  renderBadge,
  renderEmptyState,
  renderModal,
  renderSectionHeader
} from '../ui/components.ts';
import { renderIcon, type IconName } from '../ui/icons.ts';
import {
  renderCharacterCard,
  renderNpcRow,
  renderQuestCard,
  renderStatGrid
} from '../ui/rpg-components.ts';

export type ContentSubTab = 'journals' | 'sessions' | 'quests_npcs' | 'maps_library';

export type PortalModalState =
  | { readonly kind: 'character'; readonly characterId: string }
  | { readonly kind: 'campaign_permissions'; readonly campaignId: string }
  | null;

export interface PlayerPortalRenderParams {
  readonly page: Extract<PortalRoute, { area: 'player' }>['page'];
  readonly session: SessionContext;
  readonly store: CodexDataStore;
  readonly foundryBridge: FoundryBridgeContract;
  readonly selectedCampaignId: string;
  readonly activeContentTab: ContentSubTab;
  readonly isDrawerOpen: boolean;
  readonly activeModal: PortalModalState;
}

export async function renderPlayerPortalView(params: PlayerPortalRenderParams): Promise<string> {
  const {
    page,
    session,
    store,
    foundryBridge,
    selectedCampaignId,
    activeContentTab,
    isDrawerOpen,
    activeModal
  } = params;

  const allUsers = await store.users.listAll();
  const activeUser = session.activeUser;

  const userSwitcherOptions = [
    `<option value="" ${activeUser === null ? 'selected' : ''}>Visitante (sem sessão mock)</option>`,
    ...allUsers.map(
      (user) =>
        `<option value="${escapeHtml(user.id)}" ${activeUser?.id === user.id ? 'selected' : ''}>
          ${escapeHtml(user.profile.displayName)} (${escapeHtml(user.globalRole)})
        </option>`
    )
  ].join('');

  const bannerHtml = `
    <div class="az-notice" role="region" aria-label="Ambiente de demonstração do MVP">
      <div style="display: flex; align-items: center; gap: 0.65rem; flex-wrap: wrap;">
        <button
          type="button"
          class="az-btn az-btn--secondary az-btn--sm az-mobile-drawer-trigger"
          data-action="toggle-drawer"
          aria-expanded="${isDrawerOpen ? 'true' : 'false'}"
          aria-controls="portal-sidebar-nav"
        >
          ${renderIcon(isDrawerOpen ? 'close' : 'menu', 15)}
          <span>Menu do Portal</span>
        </button>
        <div>
          ${renderBadge('MVP Mock em Memória', 'gold')}
          <span style="margin-left: 0.4rem; color: var(--az-text-secondary);">
            Sem backend ou sincronização real; alterne perfis para testar permissões.
          </span>
        </div>
      </div>

      <div class="az-field" style="min-width: 245px;">
        <label class="sr-only" for="mock-user-select">Perfil mock ativo</label>
        <select id="mock-user-select" class="az-select" data-action="switch-mock-user">
          ${userSwitcherOptions}
        </select>
      </div>
    </div>
  `;

  const navGroups: Array<{
    readonly label: string;
    readonly items: ReadonlyArray<{
      readonly page: typeof page;
      readonly label: string;
      readonly hash: string;
      readonly icon: IconName;
    }>;
  }> = [
    {
      label: 'Comando',
      items: [
        { page: 'overview', label: 'Visão Geral', hash: '#/portal', icon: 'compass' },
        { page: 'campaigns', label: 'Campanhas', hash: '#/portal/campanhas', icon: 'shield' },
        { page: 'characters', label: 'Personagens', hash: '#/portal/personagens', icon: 'sword' }
      ]
    },
    {
      label: 'Mesa & Crônica',
      items: [
        {
          page: 'content',
          label: 'Diário, Sessões e Lore',
          hash: '#/portal/diarios',
          icon: 'scroll'
        }
      ]
    },
    {
      label: 'Conta & Integração',
      items: [
        { page: 'profile', label: 'Perfil e Rede', hash: '#/portal/perfil', icon: 'users' },
        { page: 'foundry', label: 'Foundry VTT V13', hash: '#/portal/foundry', icon: 'plug' }
      ]
    }
  ];

  const sidebarHtml = `
    ${isDrawerOpen ? '<div class="az-drawer-backdrop" data-action="close-drawer"></div>' : ''}
    <aside
      id="portal-sidebar-nav"
      class="az-sidebar ${isDrawerOpen ? 'is-open' : ''}"
      aria-label="Navegação do Portal do Jogador"
    >
      ${navGroups
        .map(
          (group) => `
            <div class="az-sidebar-group">
              <div class="az-sidebar-label">${escapeHtml(group.label)}</div>
              ${group.items
                .map(
                  (item) => `
                    <a
                      class="az-sidebar-link ${item.page === page ? 'is-active' : ''}"
                      href="${item.hash}"
                      data-action="close-drawer-link"
                    >
                      ${renderIcon(item.icon, 16)}
                      <span>${escapeHtml(item.label)}</span>
                    </a>
                  `
                )
                .join('')}
            </div>
          `
        )
        .join('')}
    </aside>
  `;

  const bodyHtml = !activeUser
    ? renderEmptyState(
        'Acesso ao Portal do Jogador',
        'Nenhum perfil mock está selecionado. Em produção, a entrada ocorrerá por convite e autenticação; para explorar agora, escolha um perfil no seletor acima.',
        'lock'
      )
    : await renderActivePortalPage({
        page,
        activeUser,
        allUsers,
        store,
        foundryBridge,
        selectedCampaignId,
        activeContentTab
      });

  const modalHtml = activeUser
    ? await renderActiveModal({ activeModal, activeUser, store })
    : '';

  return `
    ${bannerHtml}
    <div class="az-portal-shell">
      ${sidebarHtml}
      <div class="az-portal-body">
        ${bodyHtml}
      </div>
    </div>
    ${modalHtml}
  `;
}

async function renderActivePortalPage(params: {
  page: Extract<PortalRoute, { area: 'player' }>['page'];
  activeUser: UserAccount;
  allUsers: readonly UserAccount[];
  store: CodexDataStore;
  foundryBridge: FoundryBridgeContract;
  selectedCampaignId: string;
  activeContentTab: ContentSubTab;
}): Promise<string> {
  const {
    page,
    activeUser,
    allUsers,
    store,
    foundryBridge,
    selectedCampaignId,
    activeContentTab
  } = params;
  const userCampaigns = await store.campaigns.listForUser(activeUser.id);
  const currentCampaign =
    userCampaigns.find((c) => c.id === selectedCampaignId) ?? userCampaigns[0] ?? null;

  switch (page) {
    case 'overview':
      return renderOverview(activeUser, userCampaigns, store);
    case 'campaigns':
      return renderCampaigns(activeUser, userCampaigns, allUsers);
    case 'characters':
      return renderCharacters(activeUser, userCampaigns, store);
    case 'content':
      return renderCampaignContent(
        activeUser,
        userCampaigns,
        currentCampaign,
        activeContentTab,
        store
      );
    case 'profile':
      return renderProfileAndSocial(activeUser, allUsers, userCampaigns, store);
    case 'foundry':
      return renderFoundrySection(activeUser, userCampaigns, store, foundryBridge);
  }
}

async function renderOverview(
  activeUser: UserAccount,
  userCampaigns: readonly Campaign[],
  store: CodexDataStore
): Promise<string> {
  let visibleCharactersCount = 0;
  let visibleJournalsCount = 0;
  for (const campaign of userCampaigns) {
    const chars = await store.characters.listByCampaign(campaign.id);
    visibleCharactersCount += chars.filter((c) => canViewCharacter(campaign, activeUser, c)).length;

    const journals = await store.content.listJournals(campaign.id);
    visibleJournalsCount += journals.filter((j) =>
      canViewJournalEntry(campaign, activeUser, j)
    ).length;
  }

  const personalLib = await store.content.listPersonalLibrary(activeUser.id);
  const activeCampaignsCount = userCampaigns.filter((c) => c.status === 'active').length;

  return `
    <section class="az-card az-card--blue-accent">
      ${renderSectionHeader({
        eyebrow: 'Painel do Jogador',
        eyebrowIcon: 'compass',
        title: `Bem-vindo, ${activeUser.profile.displayName}`,
        subtitle: activeUser.profile.bio,
        actionHtml: `
          <div class="az-actions">
            ${renderBadge(activeUser.globalRole, 'gold', 'shield')}
            ${renderBadge(store.persistenceMode, 'blue')}
          </div>
        `
      })}
      <div class="az-actions">
        <a class="az-btn az-btn--primary az-btn--sm" href="#/portal/campanhas">Gerenciar Campanhas</a>
        <a class="az-btn az-btn--gold az-btn--sm" href="#/portal/personagens">Abrir Fichas</a>
        <a class="az-btn az-btn--arcane az-btn--sm" href="#/portal/diarios">Diário de Sessão</a>
      </div>
    </section>

    <div class="az-grid-3">
      <article class="az-card">
        <div class="az-rpg-kpi">
          <span class="az-section-eyebrow">${renderIcon('shield', 13)} Campanhas</span>
          <span class="az-rpg-kpi-value">${userCampaigns.length}</span>
          <p style="font-size: 0.85rem;">${activeCampaignsCount} ativas no momento</p>
        </div>
      </article>

      <article class="az-card">
        <div class="az-rpg-kpi">
          <span class="az-section-eyebrow">${renderIcon('sword', 13)} Personagens</span>
          <span class="az-rpg-kpi-value">${visibleCharactersCount}</span>
          <p style="font-size: 0.85rem;">Visíveis ao seu perfil atual</p>
        </div>
      </article>

      <article class="az-card">
        <div class="az-rpg-kpi">
          <span class="az-section-eyebrow">${renderIcon('scroll', 13)} Registros</span>
          <span class="az-rpg-kpi-value">${visibleJournalsCount + personalLib.length}</span>
          <p style="font-size: 0.85rem;">${visibleJournalsCount} diários • ${personalLib.length} itens pessoais</p>
        </div>
      </article>
    </div>

    <section class="az-card">
      <h3>Estado da Fundação</h3>
      <ul class="az-list">
        <li class="az-entity-row">
          <div>
            <strong>Autoridade de Personagens & Permissões</strong>
            <p style="font-size: 0.86rem; margin: 0;">
              Regras de visibilidade, cargos e controle compartilhado ativas sobre o repositório em memória.
            </p>
          </div>
          ${renderBadge('Operacional (Mock)', 'success', 'check')}
        </li>
        <li class="az-entity-row">
          <div>
            <strong>Backend Compartilhado, Autenticação & Foundry V13</strong>
            <p style="font-size: 0.86rem; margin: 0;">
              Contratos tipados e módulo bridge preparados para integração nas próximas etapas.
            </p>
          </div>
          ${renderBadge('Contrato Preparado', 'violet', 'plug')}
        </li>
      </ul>
    </section>
  `;
}

function renderCampaigns(
  activeUser: UserAccount,
  campaigns: readonly Campaign[],
  allUsers: readonly UserAccount[]
): string {
  const userNameMap = new Map(allUsers.map((u) => [u.id, u.profile.displayName]));

  const cardsHtml = campaigns
    .map((campaign) => {
      const member = findCampaignMember(campaign, activeUser.id);
      const roleLabel = member ? ROLE_LABELS[member.roleId] : 'Sem vínculo';
      const systemAdapter = rpgSystemRegistry.get(campaign.systemId);
      const foundryStatus = campaign.foundryWorld
        ? `${campaign.foundryWorld.worldTitle} (V13 offline no MVP)`
        : 'Opera sem Foundry VTT';

      const membersHtml = campaign.members
        .map((m) => {
          const name = userNameMap.get(m.userId) ?? m.userId;
          return renderBadge(`${name} • ${ROLE_LABELS[m.roleId]}`, 'neutral');
        })
        .join(' ');

      return `
        <article class="az-card ${campaign.status === 'active' ? 'az-card--blue-accent' : ''}">
          <div class="az-character-header">
            <div>
              <div class="az-meta-row">
                ${renderBadge(
                  campaign.status === 'active' ? 'Ativa' : 'Arquivada',
                  campaign.status === 'active' ? 'success' : 'caution'
                )}
                ${renderBadge(systemAdapter?.label ?? campaign.systemId, 'blue')}
                ${campaign.scenarioId ? renderBadge(`Cenário: ${campaign.scenarioId}`, 'violet', 'sparkles') : ''}
                ${renderBadge(`Cargo: ${roleLabel}`, 'gold', 'shield')}
              </div>
              <h2>${escapeHtml(campaign.title)}</h2>
              <p>${escapeHtml(campaign.summary)}</p>
            </div>
            <button
              type="button"
              class="az-btn az-btn--secondary az-btn--sm"
              data-action="inspect-campaign-permissions"
              data-campaign-id="${escapeHtml(campaign.id)}"
            >
              ${renderIcon('shield', 14)}
              <span>Matriz de Permissões</span>
            </button>
          </div>

          ${renderStatGrid([
            { label: 'Foundry VTT', value: foundryStatus },
            { label: 'Política de Entrada', value: campaign.joinPolicy },
            { label: 'Aprovação de Fichas', value: campaign.characterApprovalMode }
          ])}

          <hr class="az-divider" />
          <div class="az-meta-row" style="margin-bottom: 0;">
            <span style="font-size: 0.78rem; color: var(--az-text-muted); font-weight: 600;">Membros:</span>
            ${membersHtml}
          </div>
        </article>
      `;
    })
    .join('');

  return `
    <section class="az-card">
      ${renderSectionHeader({
        eyebrow: 'Mesa & Organização',
        eyebrowIcon: 'shield',
        title: 'Campanhas',
        subtitle:
          'Cada campanha opera com um único sistema de RPG, aceita múltiplos Mestres e funciona independentemente do Foundry VTT.'
      })}
    </section>
    ${cardsHtml || renderEmptyState('Sem campanhas', 'Você ainda não participa de nenhuma campanha.', 'shield')}
  `;
}

async function renderCharacters(
  activeUser: UserAccount,
  campaigns: readonly Campaign[],
  store: CodexDataStore
): Promise<string> {
  const blocks: string[] = [];

  for (const campaign of campaigns) {
    const characters = await store.characters.listByCampaign(campaign.id);
    const visible = characters.filter((c) => canViewCharacter(campaign, activeUser, c));
    const adapter = rpgSystemRegistry.get(campaign.systemId);

    for (const char of visible) {
      blocks.push(
        renderCharacterCard({
          character: char,
          campaignTitle: campaign.title,
          systemLabel: adapter?.id.toUpperCase() ?? char.systemId,
          editable: canEditCharacter(campaign, activeUser, char)
        })
      );
    }
  }

  return `
    <section class="az-card">
      ${renderSectionHeader({
        eyebrow: 'Fichas & Inventário',
        eyebrowIcon: 'sword',
        title: 'Personagens',
        subtitle:
          'Autoridade principal no Portal, com controle compartilhado entre jogador e Mestres e visibilidade seletiva.'
      })}
    </section>
    ${blocks.join('') || renderEmptyState('Nenhum personagem visível', 'Não há fichas acessíveis para o perfil selecionado.', 'sword')}
  `;
}

async function renderCampaignContent(
  activeUser: UserAccount,
  campaigns: readonly Campaign[],
  currentCampaign: Campaign | null,
  activeContentTab: ContentSubTab,
  store: CodexDataStore
): Promise<string> {
  if (!currentCampaign) {
    return renderEmptyState('Sem campanha selecionada', 'Entre em uma campanha para consultar diários, sessões, missões e mapas.', 'scroll');
  }

  const campaignOptions = campaigns
    .map(
      (c) =>
        `<option value="${escapeHtml(c.id)}" ${c.id === currentCampaign.id ? 'selected' : ''}>
          ${escapeHtml(c.title)} (${c.status === 'active' ? 'Ativa' : 'Arquivada'})
        </option>`
    )
    .join('');

  const sessions = (await store.content.listSessions(currentCampaign.id)).filter((s) =>
    canViewSession(currentCampaign, activeUser, s)
  );
  const journals = (await store.content.listJournals(currentCampaign.id)).filter((j) =>
    canViewJournalEntry(currentCampaign, activeUser, j)
  );
  const quests = (await store.content.listQuests(currentCampaign.id)).filter((q) =>
    canViewQuest(currentCampaign, activeUser, q)
  );
  const npcs = (await store.npcs.listByCampaign(currentCampaign.id)).filter((n) =>
    canViewNpc(currentCampaign, activeUser, n)
  );
  const maps = (await store.content.listMaps(currentCampaign.id)).filter((m) =>
    canViewMap(currentCampaign, activeUser, m)
  );
  const sharedLibrary = await store.content.listCampaignLibrary(currentCampaign.id);
  const canPublishShared = hasCampaignPermission(
    currentCampaign,
    activeUser,
    'journal.publish_shared'
  );
  const canViewGm = isCampaignGm(currentCampaign, activeUser.id);

  const tabs: Array<{ id: ContentSubTab; label: string; icon: IconName; count: number }> = [
    { id: 'journals', label: 'Diários', icon: 'scroll', count: journals.length },
    { id: 'sessions', label: 'Sessões', icon: 'book', count: sessions.length },
    { id: 'quests_npcs', label: 'Missões & NPCs', icon: 'flag', count: quests.length + npcs.length },
    {
      id: 'maps_library',
      label: 'Mapas & Biblioteca',
      icon: 'map',
      count: maps.length + sharedLibrary.length
    }
  ];

  const tabsHtml = `
    <div class="az-tabs" role="tablist" aria-label="Seções de conteúdo da campanha">
      ${tabs
        .map(
          (tab) => `
            <button
              type="button"
              role="tab"
              aria-selected="${tab.id === activeContentTab ? 'true' : 'false'}"
              class="az-tab ${tab.id === activeContentTab ? 'is-active' : ''}"
              data-action="select-content-tab"
              data-tab="${tab.id}"
            >
              ${renderIcon(tab.icon, 14)}
              <span>${escapeHtml(tab.label)} (${tab.count})</span>
            </button>
          `
        )
        .join('')}
    </div>
  `;

  let tabPanelHtml = '';

  if (activeContentTab === 'journals') {
    const canCreateEntry = currentCampaign.status === 'active';
    const journalFormHtml = canCreateEntry
      ? `
        <form class="az-form" data-action="create-journal" data-campaign-id="${escapeHtml(currentCampaign.id)}">
          <div class="az-grid-2">
            <div class="az-field">
              <label for="journal-title">Título do registro</label>
              <input id="journal-title" name="title" class="az-input" required placeholder="Ex.: Relato da Patrulha" />
            </div>
            <div class="az-field">
              <label for="journal-scope">Tipo de Diário</label>
              <select id="journal-scope" name="scope" class="az-select">
                ${canPublishShared ? '<option value="shared">Diário Compartilhado</option>' : ''}
                ${canViewGm ? '<option value="gm_only">Diário dos Mestres</option>' : ''}
                <option value="personal">Anotação Pessoal</option>
              </select>
            </div>
          </div>
          <div class="az-field">
            <label for="journal-visibility">Visibilidade</label>
            <select id="journal-visibility" name="visibility" class="az-select">
              <option value="campaign">Campanha (todos os membros)</option>
              <option value="gms_only">Somente Mestres</option>
              <option value="author_only">Somente Autor</option>
            </select>
          </div>
          <div class="az-field">
            <label for="journal-body">Conteúdo</label>
            <textarea id="journal-body" name="body" class="az-textarea" required placeholder="Escreva sua anotação (salva no repositório mock em memória)."></textarea>
          </div>
          <div class="az-actions">
            <button type="submit" class="az-btn az-btn--primary">Publicar no Repositório Mock</button>
          </div>
        </form>
      `
      : renderBadge('Campanha arquivada: novos registros bloqueados', 'caution', 'lock');

    tabPanelHtml = `
      <div class="az-stack">
        <section class="az-card">
          <h3>Nova Anotação</h3>
          ${journalFormHtml}
        </section>
        <section class="az-card">
          <h3>Registros Visíveis (${journals.length})</h3>
          <ul class="az-list">
            ${
              journals
                .map((entry) => {
                  const editable = canEditJournalEntry(currentCampaign, activeUser, entry);
                  return `
                    <li class="az-list-item">
                      <div class="az-meta-row">
                        ${renderBadge(entry.scope, entry.scope === 'gm_only' ? 'violet' : 'blue')}
                        ${renderBadge(`Visibilidade: ${entry.visibility}`, 'gold')}
                        ${renderBadge(editable ? 'Editável por você' : 'Somente leitura', editable ? 'success' : 'neutral')}
                      </div>
                      <h4>${escapeHtml(entry.title)}</h4>
                      <p>${escapeHtml(entry.body)}</p>
                    </li>
                  `;
                })
                .join('') || '<li class="az-list-item">Nenhuma anotação visível.</li>'
            }
          </ul>
        </section>
      </div>
    `;
  } else if (activeContentTab === 'sessions') {
    tabPanelHtml = `
      <section class="az-card">
        <h3>Registro Estruturado de Sessões (${sessions.length})</h3>
        <ul class="az-list">
          ${
            sessions
              .map(
                (s) => `
                  <li class="az-list-item">
                    <div class="az-meta-row">
                      ${renderBadge(`Sessão #${s.sessionNumber}`, 'gold')}
                      ${renderBadge(s.visibility, 'blue')}
                    </div>
                    <h4>${escapeHtml(s.title)}</h4>
                    <p>${escapeHtml(s.summary)}</p>
                    ${
                      s.highlights.length
                        ? `<div class="az-meta-row" style="margin-bottom: 0;">
                             ${s.highlights.map((h) => renderBadge(h, 'neutral')).join('')}
                           </div>`
                        : ''
                    }
                  </li>
                `
              )
              .join('') || '<li class="az-list-item">Nenhuma sessão registrada.</li>'
          }
        </ul>
      </section>
    `;
  } else if (activeContentTab === 'quests_npcs') {
    tabPanelHtml = `
      <div class="az-grid-2">
        <section class="az-card">
          <h3>Missões (${quests.length})</h3>
          <ul class="az-list">
            ${quests.map((q) => renderQuestCard(q)).join('') || '<li class="az-list-item">Nenhuma missão visível.</li>'}
          </ul>
        </section>
        <section class="az-card">
          <h3>NPCs Híbridos (${npcs.length})</h3>
          <ul class="az-list">
            ${npcs.map((n) => renderNpcRow(n)).join('') || '<li class="az-list-item">Nenhum NPC visível.</li>'}
          </ul>
        </section>
      </div>
    `;
  } else {
    tabPanelHtml = `
      <div class="az-grid-2">
        <section class="az-card">
          <h3>Mapas (${maps.length})</h3>
          <ul class="az-list">
            ${
              maps
                .map((m) => {
                  const visiblePins = m.pins.filter(
                    (p) => p.visibility === 'campaign' || canViewGm
                  );
                  return `
                    <li class="az-list-item">
                      <div class="az-meta-row">
                        ${renderBadge(m.standalone ? 'Independente' : 'Foundry', 'blue')}
                        ${renderBadge(`${visiblePins.length} marcadores visíveis`, 'gold')}
                      </div>
                      <h4>${escapeHtml(m.title)}</h4>
                      <p>${escapeHtml(m.description)}</p>
                    </li>
                  `;
                })
                .join('') || '<li class="az-list-item">Nenhum mapa visível.</li>'
            }
          </ul>
        </section>
        <section class="az-card">
          <h3>Biblioteca Compartilhada (${sharedLibrary.length})</h3>
          <ul class="az-list">
            ${
              sharedLibrary
                .map(
                  (l) => `
                    <li class="az-list-item">
                      <div class="az-meta-row">
                        ${renderBadge(l.category, 'violet')}
                      </div>
                      <h4>${escapeHtml(l.title)}</h4>
                      <p>${escapeHtml(l.content)}</p>
                    </li>
                  `
                )
                .join('') || '<li class="az-list-item">Biblioteca compartilhada vazia.</li>'
            }
          </ul>
        </section>
      </div>
    `;
  }

  return `
    <section class="az-card">
      ${renderSectionHeader({
        eyebrow: 'Crônica da Campanha',
        eyebrowIcon: 'scroll',
        title: currentCampaign.title,
        subtitle: 'Navegação rápida por diários, sessões, missões, NPCs, mapas e biblioteca.',
        actionHtml: `
          <div class="az-field" style="min-width: 260px;">
            <label for="campaign-content-select">Trocar campanha</label>
            <select id="campaign-content-select" class="az-select" data-action="select-campaign">
              ${campaignOptions}
            </select>
          </div>
        `
      })}
      ${tabsHtml}
      ${tabPanelHtml}
    </section>
  `;
}

async function renderProfileAndSocial(
  activeUser: UserAccount,
  allUsers: readonly UserAccount[],
  campaigns: readonly Campaign[],
  store: CodexDataStore
): Promise<string> {
  const relationships = await store.users.listRelationshipsForUser(activeUser.id);
  const invites = isGlobalAdmin(activeUser) ? await store.users.listInvites() : [];

  const visibilityRows = allUsers
    .map((target) => {
      const canSee = canViewUserProfile(activeUser, target, relationships, campaigns);
      return `
        <tr>
          <td>${escapeHtml(target.profile.displayName)}</td>
          <td>${escapeHtml(target.profile.visibility)}</td>
          <td>
            ${canSee ? renderBadge('Visível', 'success') : renderBadge('Oculto', 'neutral')}
          </td>
        </tr>
      `;
    })
    .join('');

  return `
    <section class="az-card az-card--gold-accent">
      ${renderSectionHeader({
        eyebrow: 'Identidade & Rede',
        eyebrowIcon: 'users',
        title: activeUser.profile.displayName,
        subtitle: `${activeUser.profile.handle} • Papel global: ${activeUser.globalRole}`,
        actionHtml: renderBadge(`Perfil: ${activeUser.profile.visibility}`, 'violet', 'eye')
      })}
      <p>
        <strong>Autenticação futura preparada nos contratos:</strong> e-mail/senha, Google e
        Discord (desativados no MVP estático do GitHub Pages).
      </p>
    </section>

    <section class="az-card">
      <h3>Visibilidade de Perfis para sua Conta</h3>
      <div class="az-table-wrap">
        <table class="az-table">
          <thead>
            <tr>
              <th>Usuário</th>
              <th>Política de Visibilidade</th>
              <th>Resultado</th>
            </tr>
          </thead>
          <tbody>
            ${visibilityRows}
          </tbody>
        </table>
      </div>
    </section>

    ${
      isGlobalAdmin(activeUser)
        ? `
          <section class="az-card">
            <h3>Convites Ativos (Administração Global)</h3>
            <ul class="az-list">
              ${invites
                .map(
                  (inv) => `
                    <li class="az-entity-row">
                      <div>
                        <code>${escapeHtml(inv.code)}</code>
                        <span style="margin-left: 0.5rem;">Papel alvo: ${escapeHtml(inv.targetRole)}</span>
                      </div>
                      ${renderBadge(inv.status, 'gold')}
                    </li>
                  `
                )
                .join('')}
            </ul>
          </section>
        `
        : ''
    }
  `;
}

async function renderFoundrySection(
  activeUser: UserAccount,
  campaigns: readonly Campaign[],
  store: CodexDataStore,
  foundryBridge: FoundryBridgeContract
): Promise<string> {
  const rows: string[] = [];

  for (const campaign of campaigns) {
    const status = await foundryBridge.getStatusForCampaign(campaign.id);
    const chars = (await store.characters.listByCampaign(campaign.id)).filter((c) =>
      canViewCharacter(campaign, activeUser, c)
    );
    const firstChar = chars[0];
    const sampleEnvelope = firstChar
      ? await foundryBridge.buildCharacterEnvelope(firstChar.id)
      : null;

    rows.push(`
      <article class="az-card az-card--violet-accent">
        <div class="az-meta-row">
          ${renderBadge(`Foundry VTT V${foundryBridge.supportedMajorVersion}`, 'violet', 'plug')}
          ${renderBadge(status, status === 'standalone_no_foundry' ? 'neutral' : 'blue')}
        </div>
        <h3>${escapeHtml(campaign.title)}</h3>
        <p>
          ${
            campaign.foundryWorld
              ? `Mundo vinculado (1:1): <strong>${escapeHtml(campaign.foundryWorld.worldTitle)}</strong> • ID <code>${escapeHtml(campaign.foundryWorld.worldId)}</code>`
              : 'Campanha autônoma sem vínculo com Foundry VTT.'
          }
        </p>
        ${
          sampleEnvelope
            ? `
              <p style="font-size: 0.85rem;">
                <strong>Envelope preparado para ${escapeHtml(firstChar?.name ?? '')}:</strong>
              </p>
              <pre>${escapeHtml(JSON.stringify(sampleEnvelope, null, 2))}</pre>
            `
            : ''
        }
      </article>
    `);
  }

  return `
    <section class="az-card">
      ${renderSectionHeader({
        eyebrow: 'Ponte Opcional',
        eyebrowIcon: 'plug',
        title: 'Preparação Foundry VTT V13',
        subtitle:
          'Cada campanha conecta-se a no máximo um único mundo V13, mantendo o Portal como autoridade principal. Sincronização ativa não implementada neste MVP.'
      })}
    </section>
    ${rows.join('')}
  `;
}

async function renderActiveModal(params: {
  activeModal: PortalModalState;
  activeUser: UserAccount;
  store: CodexDataStore;
}): Promise<string> {
  const { activeModal, activeUser, store } = params;
  if (!activeModal) {
    return '';
  }

  if (activeModal.kind === 'character') {
    const character = await store.characters.getById(activeModal.characterId);
    if (!character) {
      return '';
    }
    const campaign = await store.campaigns.getById(character.campaignId);
    if (!campaign || !canViewCharacter(campaign, activeUser, character)) {
      return '';
    }

    const adapter = rpgSystemRegistry.get(character.systemId);
    const stats = Object.entries(character.systemData.data).map(([label, value]) => ({
      label,
      value: String(value)
    }));

    const inventoryHtml = character.inventory.length
      ? `<ul class="az-list">
          ${character.inventory
            .map(
              (item) => `
                <li class="az-entity-row">
                  <div>
                    <strong>${escapeHtml(item.name)}</strong> ×${item.quantity}
                    ${item.notes ? `<p style="font-size: 0.82rem; margin: 0;">${escapeHtml(item.notes)}</p>` : ''}
                  </div>
                  <div class="az-actions">
                    ${renderBadge(item.category, 'blue')}
                    ${item.equipped ? renderBadge('Equipado', 'success') : ''}
                  </div>
                </li>
              `
            )
            .join('')}
        </ul>`
      : '<p>Nenhum item registrado no inventário.</p>';

    const progressionHtml = character.progressionLog.length
      ? `<ul class="az-list">
          ${character.progressionLog
            .map(
              (entry) => `
                <li class="az-list-item">
                  ${renderBadge(`Nível ${entry.level}`, 'gold')}
                  <span style="margin-left: 0.4rem;">${escapeHtml(entry.summary)}</span>
                </li>
              `
            )
            .join('')}
        </ul>`
      : '<p>Nenhum marco de progressão registrado.</p>';

    return renderModal({
      title: character.name,
      subtitle: `${character.concept} • ${campaign.title}`,
      bodyHtml: `
        <div class="az-meta-row">
          ${renderBadge(`Nível ${character.level}`, 'gold')}
          ${renderBadge(adapter?.label ?? character.systemId, 'blue')}
          ${renderBadge(`Autoridade: ${character.primaryAuthority}`, 'violet')}
        </div>
        ${renderStatGrid(stats)}
        <div>
          <h4>Inventário (${character.inventory.length})</h4>
          ${inventoryHtml}
        </div>
        <div>
          <h4>Histórico de Progressão</h4>
          ${progressionHtml}
        </div>
      `
    });
  }

  const campaign = await store.campaigns.getById(activeModal.campaignId);
  if (!campaign || !findCampaignMember(campaign, activeUser.id)) {
    return '';
  }

  const rowsHtml = ALL_CAMPAIGN_PERMISSIONS.map((permission) => {
    const allowed = hasCampaignPermission(campaign, activeUser, permission);
    return `
      <tr>
        <td><code>${escapeHtml(permission)}</code></td>
        <td>
          ${allowed ? renderBadge('Permitido', 'success', 'check') : renderBadge('Negado', 'neutral', 'lock')}
        </td>
      </tr>
    `;
  }).join('');

  return renderModal({
    title: `Permissões — ${campaign.title}`,
    subtitle: 'Avaliação em tempo real para o perfil selecionado.',
    bodyHtml: `
      <div class="az-table-wrap">
        <table class="az-table">
          <thead>
            <tr>
              <th>Permissão</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            ${rowsHtml}
          </tbody>
        </table>
      </div>
    `
  });
}

export function normalizeJournalVisibilityForScope(
  scope: JournalScope,
  requested: JournalVisibility
): JournalVisibility {
  if (scope === 'personal') {
    return 'author_only';
  }
  if (scope === 'gm_only') {
    return 'gms_only';
  }
  return requested;
}
