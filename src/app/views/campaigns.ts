import type { CodexDataStore } from '../../contracts/index.ts';
import type { Campaign, CampaignJoinRequest, UserAccount } from '../../domain/index.ts';
import { ROLE_LABELS, canCreateCampaign, findCampaignMember, hasCampaignPermission } from '../../permissions/index.ts';
import { rpgSystemRegistry } from '../../systems/registry.ts';
import { escapeHtml } from '../html.ts';
import { renderBadge, renderEmptyState, renderSectionHeader } from '../ui/components.ts';
import { renderIcon } from '../ui/icons.ts';
import { renderStatGrid } from '../ui/rpg-components.ts';

type CampaignFeedback = { readonly tone: 'success' | 'caution'; readonly message: string } | null;

export async function renderCampaignManagementPage(
  activeUser: UserAccount,
  campaigns: readonly Campaign[],
  allUsers: readonly UserAccount[],
  store: CodexDataStore,
  feedback: CampaignFeedback
): Promise<string> {
  const allCampaigns = await store.campaigns.listAll();
  const userNameMap = new Map(allUsers.map((user) => [user.id, user.profile.displayName]));
  const activeUsers = allUsers.filter((user) => user.status === 'active');
  const cards: string[] = [];
  const invitations: Array<{ campaign: Campaign; request: CampaignJoinRequest }> = [];
  const joinableCampaigns: Array<{ campaign: Campaign; hasPendingRequest: boolean }> = [];

  for (const campaign of allCampaigns) {
    const requests = await store.campaigns.listJoinRequests(campaign.id);
    invitations.push(
      ...requests
        .filter((request) => campaign.status === 'active' && request.kind === 'invite' && request.status === 'pending' && request.userId === activeUser.id)
        .map((request) => ({ campaign, request }))
    );
    const hasPendingInvite = requests.some(
      (request) => request.kind === 'invite' && request.status === 'pending' && request.userId === activeUser.id
    );
    if (
      campaign.status === 'active' &&
      campaign.joinPolicy === 'request_approval' &&
      !hasPendingInvite &&
      !campaign.members.some((member) => member.userId === activeUser.id)
    ) {
      joinableCampaigns.push({
        campaign,
        hasPendingRequest: requests.some(
          (request) => request.kind === 'request' && request.status === 'pending' && request.userId === activeUser.id
        )
      });
    }
  }

  for (const campaign of campaigns) {
    const requests = await store.campaigns.listJoinRequests(campaign.id);
    cards.push(renderCampaignCard(campaign, activeUser, userNameMap, activeUsers, requests));
  }

  const feedbackHtml = feedback
    ? `<div class="az-notice az-campaign-feedback" role="status">${renderBadge(feedback.tone === 'success' ? 'Concluído' : 'Atenção', feedback.tone)}<span>${escapeHtml(feedback.message)}</span></div>`
    : '';
  const invitationHtml = invitations.length
    ? `<section class="az-card az-card--gold-accent"><h2>Convites recebidos</h2><ul class="az-list">${invitations.map(({ campaign, request }) => `
        <li class="az-entity-row"><div><strong>${escapeHtml(campaign.title)}</strong><p>Você foi convidado para participar desta campanha.</p></div>
          <div class="az-actions">${renderRequestDecisionButton(request.id, campaign.id, 'approved', 'Aceitar convite')}${renderRequestDecisionButton(request.id, campaign.id, 'rejected', 'Recusar')}</div>
        </li>`).join('')}</ul></section>`
    : '';
  const joinableHtml = joinableCampaigns.length
    ? `<section class="az-card"><h2>Campanhas abertas a solicitações</h2><div class="az-grid">${joinableCampaigns.map(({ campaign, hasPendingRequest }) => `
        <article class="az-list-item"><div class="az-meta-row">${renderBadge(rpgSystemRegistry.get(campaign.systemId)?.label ?? campaign.systemId, 'blue')}${renderBadge('Aprovação do Mestre', 'gold')}</div>
          <h3>${escapeHtml(campaign.title)}</h3><p>${escapeHtml(campaign.summary)}</p>
          ${hasPendingRequest ? renderBadge('Pedido aguardando análise', 'caution') : `<form class="az-form" data-action="request-campaign-membership" data-campaign-id="${escapeHtml(campaign.id)}">
            <div class="az-field"><label for="join-message-${escapeHtml(campaign.id)}">Mensagem ao Mestre (opcional)</label><input class="az-input" id="join-message-${escapeHtml(campaign.id)}" name="message" maxlength="240" /></div>
            <button class="az-btn az-btn--primary az-btn--sm" type="submit">Solicitar entrada</button>
          </form>`}
        </article>`).join('')}</div></section>`
    : '';

  return `
    <section class="az-card">
      ${renderSectionHeader({
        eyebrow: 'Mesa & Organização', eyebrowIcon: 'shield', title: 'Campanhas',
        subtitle: 'Crie uma mesa, organize participantes e controle as regras de entrada. As campanhas funcionam sem conexão com Foundry VTT.'
      })}
      ${canCreateCampaign(activeUser) ? renderCreateCampaignForm() : ''}
    </section>
    ${feedbackHtml}${invitationHtml}${joinableHtml}
    ${cards.join('') || renderEmptyState('Sem campanhas', 'Você ainda não participa de nenhuma campanha.', 'shield')}
  `;
}

function renderCreateCampaignForm(): string {
  const systemOptions = rpgSystemRegistry.listAll()
    .map((adapter) => `<option value="${escapeHtml(adapter.id)}">${escapeHtml(adapter.label)}</option>`)
    .join('');
  return `<details class="az-campaign-tools"><summary class="az-btn az-btn--gold az-btn--sm">Criar campanha</summary>
    <form class="az-form az-campaign-form" data-action="create-campaign">
      <div class="az-grid-2">
        <div class="az-field"><label for="campaign-title">Nome</label><input class="az-input" id="campaign-title" name="title" required maxlength="80" /></div>
        <div class="az-field"><label for="campaign-system">Sistema</label><select class="az-select" id="campaign-system" name="systemId" required>${systemOptions}</select></div>
      </div>
      <div class="az-field"><label for="campaign-summary">Resumo</label><textarea class="az-textarea" id="campaign-summary" name="summary" maxlength="500"></textarea></div>
      <div class="az-grid-3">
        <div class="az-field"><label for="campaign-scenario">Cenário</label><select class="az-select" id="campaign-scenario" name="scenarioId"><option value="">Sem cenário</option><option value="azathan">Contos de Azathan</option></select></div>
        <div class="az-field"><label for="campaign-join-policy">Entrada</label><select class="az-select" id="campaign-join-policy" name="joinPolicy"><option value="invite_only">Somente por convite</option><option value="request_approval">Solicitação com aprovação</option></select></div>
        <div class="az-field"><label for="campaign-character-approval">Fichas de personagem</label><select class="az-select" id="campaign-character-approval" name="characterApprovalMode"><option value="gm_approval_required">Aprovação do Mestre</option><option value="automatic">Aprovação automática</option></select></div>
      </div>
      <button class="az-btn az-btn--primary" type="submit">Criar campanha</button>
    </form></details>`;
}

function renderCampaignCard(
  campaign: Campaign,
  activeUser: UserAccount,
  userNameMap: ReadonlyMap<string, string>,
  activeUsers: readonly UserAccount[],
  requests: readonly CampaignJoinRequest[]
): string {
  const member = findCampaignMember(campaign, activeUser.id);
  const roleLabel = member ? ROLE_LABELS[member.roleId] : 'Sem vínculo';
  const systemAdapter = rpgSystemRegistry.get(campaign.systemId);
  const foundryStatus = campaign.foundryWorld
    ? `${campaign.foundryWorld.worldTitle} (V13 offline no MVP)` : 'Opera sem Foundry VTT';
  const canManageMembers = campaign.status === 'active' && hasCampaignPermission(campaign, activeUser, 'campaign.manage_members');
  const canManageSettings = campaign.status === 'active' && hasCampaignPermission(campaign, activeUser, 'campaign.manage_settings');
  const canArchive = campaign.status === 'active' && hasCampaignPermission(campaign, activeUser, 'campaign.archive');

  const membersHtml = campaign.members.map((campaignMember) => {
    const name = userNameMap.get(campaignMember.userId) ?? campaignMember.userId;
    const protectedCreator = campaignMember.userId === campaign.createdByUserId;
    const roleControl = canManageMembers && !protectedCreator
      ? `<form class="az-actions" data-action="change-campaign-member-role" data-campaign-id="${escapeHtml(campaign.id)}" data-user-id="${escapeHtml(campaignMember.userId)}">
          <select class="az-select az-select--compact" name="roleId" aria-label="Cargo de ${escapeHtml(name)}">
            ${(['gm', 'co_gm', 'player', 'observer'] as const).map((roleId) => `<option value="${roleId}" ${campaignMember.roleId === roleId ? 'selected' : ''}>${escapeHtml(ROLE_LABELS[roleId])}</option>`).join('')}
          </select>
          <button class="az-btn az-btn--secondary az-btn--sm" type="submit">Salvar cargo</button>
          <button class="az-btn az-btn--ghost az-btn--sm" type="button" data-action="remove-campaign-member" data-campaign-id="${escapeHtml(campaign.id)}" data-user-id="${escapeHtml(campaignMember.userId)}">Remover</button>
        </form>`
      : renderBadge(ROLE_LABELS[campaignMember.roleId], 'neutral');
    return `<li class="az-entity-row"><strong>${escapeHtml(name)}${protectedCreator ? ' · Criador' : ''}</strong><div class="az-actions">${roleControl}</div></li>`;
  }).join('');

  const pendingRequests = campaign.joinPolicy === 'request_approval'
    ? requests.filter((request) => request.kind === 'request' && request.status === 'pending')
    : [];
  const requestManagement = canManageMembers && pendingRequests.length
    ? `<div class="az-campaign-management"><h3>Pedidos de entrada</h3><ul class="az-list">${pendingRequests.map((request) => `
        <li class="az-entity-row"><div><strong>${escapeHtml(userNameMap.get(request.userId) ?? request.userId)}</strong>${request.message ? `<p>${escapeHtml(request.message)}</p>` : ''}</div>
          <div class="az-actions">${renderRequestDecisionButton(request.id, campaign.id, 'approved', 'Aprovar')}${renderRequestDecisionButton(request.id, campaign.id, 'rejected', 'Recusar')}</div>
        </li>`).join('')}</ul></div>` : '';
  const pendingInvites = canManageMembers
    ? requests.filter((request) => request.kind === 'invite' && request.status === 'pending')
    : [];
  const sentInvitesHtml = pendingInvites.length
    ? `<div class="az-campaign-management"><h3>Convites enviados</h3><ul class="az-list">${pendingInvites.map((request) => `
        <li class="az-entity-row"><strong>${escapeHtml(userNameMap.get(request.userId) ?? request.userId)}</strong>${renderBadge('Aguardando resposta', 'caution')}</li>`).join('')}</ul></div>`
    : '';
  const pendingInviteIds = new Set(requests.filter((request) => request.kind === 'invite' && request.status === 'pending').map((request) => request.userId));
  const inviteOptions = activeUsers
    .filter((user) => !campaign.members.some((campaignMember) => campaignMember.userId === user.id) && !pendingInviteIds.has(user.id))
    .map((user) => `<option value="${escapeHtml(user.id)}">${escapeHtml(user.profile.displayName)}</option>`).join('');
  const inviteForm = canManageMembers && inviteOptions
    ? `<form class="az-actions az-campaign-invite" data-action="invite-campaign-member" data-campaign-id="${escapeHtml(campaign.id)}"><label class="sr-only" for="invite-${escapeHtml(campaign.id)}">Perfil para convidar</label><select class="az-select" id="invite-${escapeHtml(campaign.id)}" name="userId" required>${inviteOptions}</select><button class="az-btn az-btn--secondary az-btn--sm" type="submit">Enviar convite</button></form>` : '';
  const settings = canManageSettings ? renderCampaignSettings(campaign) : '';

  return `<article class="az-card ${campaign.status === 'active' ? 'az-card--blue-accent' : ''}">
    <div class="az-character-header"><div><div class="az-meta-row">
      ${renderBadge(campaign.status === 'active' ? 'Ativa' : 'Arquivada', campaign.status === 'active' ? 'success' : 'caution')}
      ${renderBadge(systemAdapter?.label ?? campaign.systemId, 'blue')}
      ${campaign.scenarioId ? renderBadge(`Cenário: ${campaign.scenarioId}`, 'violet', 'sparkles') : ''}
      ${renderBadge(`Cargo: ${roleLabel}`, 'gold', 'shield')}
    </div><h2>${escapeHtml(campaign.title)}</h2><p>${escapeHtml(campaign.summary)}</p></div>
    <button type="button" class="az-btn az-btn--secondary az-btn--sm" data-action="inspect-campaign-permissions" data-campaign-id="${escapeHtml(campaign.id)}">${renderIcon('shield', 14)}<span>Matriz de Permissões</span></button></div>
    ${renderStatGrid([
      { label: 'Foundry VTT', value: foundryStatus },
      { label: 'Política de Entrada', value: campaign.joinPolicy === 'invite_only' ? 'Somente por convite' : 'Solicitação com aprovação' },
      { label: 'Aprovação de Fichas', value: campaign.characterApprovalMode === 'automatic' ? 'Automática' : 'Aprovação do Mestre' }
    ])}
    <div class="az-campaign-management"><div class="az-section-header"><h3>Membros (${campaign.members.length})</h3>${inviteForm}</div><ul class="az-list">${membersHtml}</ul>${requestManagement}${sentInvitesHtml}</div>
    ${settings}${canArchive ? `<div class="az-actions az-campaign-footer"><button class="az-btn az-btn--ghost az-btn--sm" type="button" data-action="archive-campaign" data-campaign-id="${escapeHtml(campaign.id)}">Arquivar campanha</button></div>` : ''}
  </article>`;
}

function renderCampaignSettings(campaign: Campaign): string {
  const campaignId = escapeHtml(campaign.id);
  return `<details class="az-campaign-tools"><summary>Configurações da campanha</summary>
    <form class="az-form az-campaign-form" data-action="update-campaign-settings" data-campaign-id="${campaignId}">
      <div class="az-field"><label for="title-${campaignId}">Nome</label><input class="az-input" id="title-${campaignId}" name="title" value="${escapeHtml(campaign.title)}" required maxlength="80" /></div>
      <div class="az-field"><label for="summary-${campaignId}">Resumo</label><textarea class="az-textarea" id="summary-${campaignId}" name="summary" maxlength="500">${escapeHtml(campaign.summary)}</textarea></div>
      <div class="az-grid-3">
        <div class="az-field"><label for="scenario-${campaignId}">Cenário</label><select class="az-select" id="scenario-${campaignId}" name="scenarioId"><option value="" ${!campaign.scenarioId ? 'selected' : ''}>Sem cenário</option><option value="azathan" ${campaign.scenarioId === 'azathan' ? 'selected' : ''}>Contos de Azathan</option></select></div>
        <div class="az-field"><label for="join-${campaignId}">Entrada</label><select class="az-select" id="join-${campaignId}" name="joinPolicy"><option value="invite_only" ${campaign.joinPolicy === 'invite_only' ? 'selected' : ''}>Somente por convite</option><option value="request_approval" ${campaign.joinPolicy === 'request_approval' ? 'selected' : ''}>Solicitação com aprovação</option></select></div>
        <div class="az-field"><label for="approval-${campaignId}">Fichas</label><select class="az-select" id="approval-${campaignId}" name="characterApprovalMode"><option value="gm_approval_required" ${campaign.characterApprovalMode === 'gm_approval_required' ? 'selected' : ''}>Aprovação do Mestre</option><option value="automatic" ${campaign.characterApprovalMode === 'automatic' ? 'selected' : ''}>Aprovação automática</option></select></div>
      </div><button class="az-btn az-btn--primary az-btn--sm" type="submit">Salvar configurações</button>
    </form></details>`;
}

function renderRequestDecisionButton(requestId: string, campaignId: string, decision: 'approved' | 'rejected', label: string): string {
  return `<button class="az-btn ${decision === 'approved' ? 'az-btn--primary' : 'az-btn--secondary'} az-btn--sm" type="button" data-action="resolve-campaign-request" data-campaign-id="${escapeHtml(campaignId)}" data-request-id="${escapeHtml(requestId)}" data-decision="${decision}">${escapeHtml(label)}</button>`;
}

