import type { CodexDataStore } from '../contracts/index.ts';
import type {
  Campaign,
  CampaignId,
  CampaignJoinPolicy,
  CampaignJoinRequest,
  CampaignMember,
  CampaignPermissionKey,
  CampaignRoleId,
  CharacterApprovalMode,
  ScenarioId,
  UserAccount,
  UserId
} from '../domain/index.ts';
import { createDefaultRolePermissionMatrix, hasCampaignPermission } from '../permissions/index.ts';
import { rpgSystemRegistry } from '../systems/registry.ts';

export class CampaignManagementError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CampaignManagementError';
  }
}

export interface CreateCampaignInput {
  readonly title: string;
  readonly summary: string;
  readonly systemId: string;
  readonly scenarioId?: string;
  readonly joinPolicy: CampaignJoinPolicy;
  readonly characterApprovalMode: CharacterApprovalMode;
}

export interface UpdateCampaignSettingsInput {
  readonly title: string;
  readonly summary: string;
  readonly scenarioId?: string;
  readonly joinPolicy: CampaignJoinPolicy;
  readonly characterApprovalMode: CharacterApprovalMode;
}

function fail(message: string): never {
  throw new CampaignManagementError(message);
}

function requireActiveCampaign(campaign: Campaign | null): Campaign {
  if (!campaign) return fail('Campanha não encontrada.');
  if (campaign.status !== 'active') return fail('Esta campanha está arquivada.');
  return campaign;
}

function requirePermission(
  campaign: Campaign,
  actor: UserAccount,
  permission: CampaignPermissionKey
): void {
  if (!hasCampaignPermission(campaign, actor, permission)) {
    fail('Seu perfil não tem permissão para esta ação.');
  }
}

function newId(prefix: string): string {
  const uuid = globalThis.crypto?.randomUUID?.();
  return `${prefix}-${uuid ?? `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`}`;
}

function slugify(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'campanha';
}

async function uniqueId(store: CodexDataStore, prefix: string): Promise<string> {
  let id = newId(prefix);
  while (await store.campaigns.getById(id)) id = newId(prefix);
  return id;
}

function assertActiveUser(user: UserAccount): void {
  if (user.status !== 'active') fail('Somente perfis ativos podem gerenciar campanhas.');
}

export async function createCampaign(
  store: CodexDataStore,
  actor: UserAccount,
  input: CreateCampaignInput
): Promise<Campaign> {
  assertActiveUser(actor);
  const title = input.title.trim();
  if (!title) fail('Informe o nome da campanha.');
  const systemId = input.systemId.trim();
  if (!systemId || !rpgSystemRegistry.get(systemId)) {
    fail('Selecione um sistema de RPG disponível.');
  }
  if (input.joinPolicy !== 'invite_only' && input.joinPolicy !== 'request_approval') {
    fail('Política de entrada inválida.');
  }
  if (input.characterApprovalMode !== 'automatic' && input.characterApprovalMode !== 'gm_approval_required') {
    fail('Modo de aprovação de fichas inválido.');
  }

  const id = await uniqueId(store, 'camp');
  const baseSlug = slugify(title);
  const existingSlugs = new Set((await store.campaigns.listAll()).map((campaign) => campaign.slug));
  let slug = baseSlug;
  let suffix = 2;
  while (existingSlugs.has(slug)) slug = `${baseSlug}-${suffix++}`;

  const now = new Date().toISOString();
  return store.campaigns.save({
    id,
    slug,
    title,
    summary: input.summary.trim(),
    systemId,
    ...(input.scenarioId?.trim() ? { scenarioId: input.scenarioId.trim() as ScenarioId } : {}),
    status: 'active',
    joinPolicy: input.joinPolicy,
    characterApprovalMode: input.characterApprovalMode,
    createdByUserId: actor.id,
    members: [{ userId: actor.id, roleId: 'gm', joinedAt: now }],
    rolePermissions: createDefaultRolePermissionMatrix(),
    foundryWorld: null,
    createdAt: now,
    updatedAt: now
  });
}

export async function updateCampaignSettings(
  store: CodexDataStore,
  actor: UserAccount,
  campaignId: CampaignId,
  input: UpdateCampaignSettingsInput
): Promise<Campaign> {
  const campaign = requireActiveCampaign(await store.campaigns.getById(campaignId));
  requirePermission(campaign, actor, 'campaign.manage_settings');
  const title = input.title.trim();
  if (!title) fail('Informe o nome da campanha.');
  if (input.joinPolicy !== 'invite_only' && input.joinPolicy !== 'request_approval') {
    fail('Política de entrada inválida.');
  }
  if (input.characterApprovalMode !== 'automatic' && input.characterApprovalMode !== 'gm_approval_required') {
    fail('Modo de aprovação de fichas inválido.');
  }

  return store.campaigns.save({
    ...campaign,
    title,
    summary: input.summary.trim(),
    ...(input.scenarioId?.trim()
      ? { scenarioId: input.scenarioId.trim() as ScenarioId }
      : { scenarioId: undefined }),
    joinPolicy: input.joinPolicy,
    characterApprovalMode: input.characterApprovalMode,
    updatedAt: new Date().toISOString()
  });
}

async function ensureNoPendingRequest(
  store: CodexDataStore,
  campaignId: CampaignId,
  userId: UserId,
  kind: CampaignJoinRequest['kind']
): Promise<void> {
  const requests = await store.campaigns.listJoinRequests(campaignId);
  if (requests.some((request) => request.userId === userId && request.kind === kind && request.status === 'pending')) {
    fail(kind === 'invite' ? 'Já existe um convite pendente para este perfil.' : 'Seu pedido já está aguardando análise.');
  }
}

export async function requestCampaignMembership(
  store: CodexDataStore,
  actor: UserAccount,
  campaignId: CampaignId,
  message: string
): Promise<CampaignJoinRequest> {
  assertActiveUser(actor);
  const campaign = requireActiveCampaign(await store.campaigns.getById(campaignId));
  if (campaign.joinPolicy !== 'request_approval') fail('Esta campanha aceita novos membros somente por convite.');
  if (campaign.members.some((member) => member.userId === actor.id)) fail('Você já participa desta campanha.');
  await ensureNoPendingRequest(store, campaign.id, actor.id, 'request');

  const now = new Date().toISOString();
  return store.campaigns.saveJoinRequest({
    id: newId('req'),
    campaignId: campaign.id,
    userId: actor.id,
    kind: 'request',
    status: 'pending',
    ...(message.trim() ? { message: message.trim() } : {}),
    createdAt: now,
    updatedAt: now
  });
}

export async function inviteCampaignMember(
  store: CodexDataStore,
  actor: UserAccount,
  campaignId: CampaignId,
  invitedUserId: UserId
): Promise<CampaignJoinRequest> {
  const campaign = requireActiveCampaign(await store.campaigns.getById(campaignId));
  requirePermission(campaign, actor, 'campaign.manage_members');
  const invitedUser = await store.users.getById(invitedUserId);
  if (!invitedUser || invitedUser.status !== 'active') fail('Selecione um perfil ativo para convidar.');
  if (campaign.members.some((member) => member.userId === invitedUserId)) fail('Este perfil já participa da campanha.');
  await ensureNoPendingRequest(store, campaign.id, invitedUserId, 'invite');

  const now = new Date().toISOString();
  return store.campaigns.saveJoinRequest({
    id: newId('req'),
    campaignId: campaign.id,
    userId: invitedUserId,
    kind: 'invite',
    status: 'pending',
    createdAt: now,
    updatedAt: now
  });
}

async function addCampaignMember(
  store: CodexDataStore,
  campaign: Campaign,
  userId: UserId
): Promise<Campaign> {
  if (campaign.members.some((member) => member.userId === userId)) return campaign;
  const now = new Date().toISOString();
  const member: CampaignMember = { userId, roleId: 'player', joinedAt: now };
  return store.campaigns.save({ ...campaign, members: [...campaign.members, member], updatedAt: now });
}

async function settleJoinRequest(
  store: CodexDataStore,
  request: CampaignJoinRequest,
  reviewer: UserAccount,
  decision: 'approved' | 'rejected'
): Promise<CampaignJoinRequest> {
  assertActiveUser(reviewer);
  const campaign = requireActiveCampaign(await store.campaigns.getById(request.campaignId));
  if (request.status !== 'pending') fail('Esta solicitação já foi respondida.');

  if (request.kind === 'request') {
    requirePermission(campaign, reviewer, 'campaign.manage_members');
    if (decision === 'approved') {
      if (campaign.joinPolicy !== 'request_approval') {
        fail('A campanha não está aceitando solicitações de entrada.');
      }
      const applicant = await store.users.getById(request.userId);
      if (!applicant || applicant.status !== 'active') fail('Este perfil não está mais ativo.');
      await addCampaignMember(store, campaign, request.userId);
    }
  } else {
    if (request.userId !== reviewer.id) fail('Este convite pertence a outro perfil.');
    if (decision === 'approved') {
      await addCampaignMember(store, campaign, reviewer.id);
    }
  }

  const settledRequest = await store.campaigns.saveJoinRequest({
    ...request,
    status: decision,
    reviewedByUserId: reviewer.id,
    updatedAt: new Date().toISOString()
  });
  if (decision === 'approved') {
    const now = new Date().toISOString();
    const pendingRequests = await store.campaigns.listJoinRequests(campaign.id);
    await Promise.all(pendingRequests
      .filter((item) => item.id !== request.id && item.userId === request.userId && item.status === 'pending')
      .map((item) => store.campaigns.saveJoinRequest({
        ...item,
        status: 'approved',
        reviewedByUserId: reviewer.id,
        updatedAt: now
      })));
  }
  return settledRequest;
}

export async function reviewCampaignJoinRequest(
  store: CodexDataStore,
  reviewer: UserAccount,
  campaignId: CampaignId,
  requestId: string,
  decision: 'approved' | 'rejected'
): Promise<CampaignJoinRequest> {
  if (decision !== 'approved' && decision !== 'rejected') {
    fail('Decisão inválida para a solicitação.');
  }
  const campaign = requireActiveCampaign(await store.campaigns.getById(campaignId));
  const request = (await store.campaigns.listJoinRequests(campaign.id)).find(
    (item) => item.id === requestId && item.campaignId === campaign.id
  );
  if (!request) return fail('Solicitação ou convite não encontrado nesta campanha.');
  return settleJoinRequest(store, request, reviewer, decision);
}

export async function changeCampaignMemberRole(
  store: CodexDataStore,
  actor: UserAccount,
  campaignId: CampaignId,
  targetUserId: UserId,
  roleId: CampaignRoleId
): Promise<Campaign> {
  if (!['gm', 'co_gm', 'player', 'observer'].includes(roleId)) {
    fail('Cargo de campanha inválido.');
  }
  const campaign = requireActiveCampaign(await store.campaigns.getById(campaignId));
  requirePermission(campaign, actor, 'campaign.manage_members');
  const target = campaign.members.find((member) => member.userId === targetUserId);
  if (!target) fail('Membro não encontrado nesta campanha.');
  if (targetUserId === campaign.createdByUserId && roleId !== 'gm') {
    fail('O criador da campanha deve continuar como Mestre.');
  }
  const gmCount = campaign.members.filter((member) => member.roleId === 'gm' || member.roleId === 'co_gm').length;
  if ((target.roleId === 'gm' || target.roleId === 'co_gm') && roleId !== 'gm' && roleId !== 'co_gm' && gmCount <= 1) {
    fail('A campanha precisa manter pelo menos um Mestre.');
  }

  const members = campaign.members.map((member) =>
    member.userId === targetUserId ? { ...member, roleId } : member
  );
  return store.campaigns.save({ ...campaign, members, updatedAt: new Date().toISOString() });
}

export async function removeCampaignMember(
  store: CodexDataStore,
  actor: UserAccount,
  campaignId: CampaignId,
  targetUserId: UserId
): Promise<Campaign> {
  const campaign = requireActiveCampaign(await store.campaigns.getById(campaignId));
  requirePermission(campaign, actor, 'campaign.manage_members');
  const target = campaign.members.find((member) => member.userId === targetUserId);
  if (!target) fail('Membro não encontrado nesta campanha.');
  if (targetUserId === campaign.createdByUserId) fail('O criador da campanha não pode sair dela.');
  const gmCount = campaign.members.filter((member) => member.roleId === 'gm' || member.roleId === 'co_gm').length;
  if ((target.roleId === 'gm' || target.roleId === 'co_gm') && gmCount <= 1) {
    fail('A campanha precisa manter pelo menos um Mestre.');
  }

  return store.campaigns.save({
    ...campaign,
    members: campaign.members.filter((member) => member.userId !== targetUserId),
    updatedAt: new Date().toISOString()
  });
}

export async function archiveCampaign(
  store: CodexDataStore,
  actor: UserAccount,
  campaignId: CampaignId
): Promise<Campaign> {
  const campaign = requireActiveCampaign(await store.campaigns.getById(campaignId));
  requirePermission(campaign, actor, 'campaign.archive');
  return store.campaigns.save({ ...campaign, status: 'archived', updatedAt: new Date().toISOString() });
}
