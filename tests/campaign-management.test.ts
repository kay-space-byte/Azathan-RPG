import assert from 'node:assert/strict';
import test from 'node:test';

import { renderCampaignManagementPage } from '../src/app/views/campaigns.ts';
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
} from '../src/services/campaigns.ts';
import { createMockDataStore } from '../src/repositories/mock/index.ts';

test('cria campanha com Mestre responsável e slug sem colisão', async () => {
  const store = createMockDataStore();
  const owner = await store.users.getById('user-owner');
  assert.ok(owner);

  const first = await createCampaign(store, owner, {
    title: 'Crônicas da Névoa',
    summary: 'Uma mesa entre amigos.',
    systemId: 'pf2e',
    joinPolicy: 'request_approval',
    characterApprovalMode: 'gm_approval_required'
  });
  const second = await createCampaign(store, owner, {
    title: 'Crônicas da Névoa',
    summary: '',
    systemId: 'pf2e',
    joinPolicy: 'invite_only',
    characterApprovalMode: 'automatic'
  });

  assert.equal(first.slug, 'cronicas-da-nevoa');
  assert.equal(second.slug, 'cronicas-da-nevoa-2');
  assert.equal(first.members[0]?.userId, owner.id);
  assert.equal(first.members[0]?.roleId, 'gm');
  assert.equal(first.foundryWorld, null);
});

test('cria pedido, aprova entrada e fecha solicitações duplicadas', async () => {
  const store = createMockDataStore();
  const gm = await store.users.getById('user-cogm');
  const applicant = await store.users.getById('user-player-2');
  assert.ok(gm && applicant);

  await inviteCampaignMember(store, gm, 'camp-standalone', applicant.id);
  const invite = (await store.campaigns.listJoinRequests('camp-standalone'))
    .find((request) => request.kind === 'invite' && request.userId === applicant.id);
  assert.ok(invite);
  await reviewCampaignJoinRequest(store, applicant, 'camp-standalone', invite.id, 'approved');

  const campaign = await store.campaigns.getById('camp-standalone');
  assert.ok(campaign);
  assert.equal(campaign.members.some((member) => member.userId === applicant.id && member.roleId === 'player'), true);
  const requests = await store.campaigns.listJoinRequests('camp-standalone');
  assert.equal(requests.filter((request) => request.userId === applicant.id && request.status === 'pending').length, 0);
});

test('solicitações abertas exigem aprovação e entram como jogador', async () => {
  const store = createMockDataStore();
  const owner = await store.users.getById('user-owner');
  const applicant = await store.users.getById('user-player-2');
  assert.ok(owner && applicant);
  const campaign = await createCampaign(store, owner, {
    title: 'Mesa Aberta', summary: '', systemId: 'pf2e',
    joinPolicy: 'request_approval', characterApprovalMode: 'automatic'
  });

  const request = await requestCampaignMembership(store, applicant, campaign.id, 'Quero jogar.');
  assert.equal(request.status, 'pending');
  await reviewCampaignJoinRequest(store, owner, campaign.id, request.id, 'approved');
  const updated = await store.campaigns.getById(campaign.id);
  assert.equal(updated?.members.some((member) => member.userId === applicant.id && member.roleId === 'player'), true);
  await assert.rejects(
    requestCampaignMembership(store, applicant, campaign.id, ''),
    (error: unknown) => error instanceof CampaignManagementError && /já participa/.test(error.message)
  );
});

test('bloqueia alterações por jogador e protege o criador da campanha', async () => {
  const store = createMockDataStore();
  const player = await store.users.getById('user-player-1');
  const gm = await store.users.getById('user-cogm');
  assert.ok(player && gm);

  await assert.rejects(
    updateCampaignSettings(store, player, 'camp-standalone', {
      title: 'Tentativa', summary: '', joinPolicy: 'invite_only', characterApprovalMode: 'automatic'
    }),
    CampaignManagementError
  );
  await assert.rejects(
    changeCampaignMemberRole(store, gm, 'camp-standalone', gm.id, 'player'),
    (error: unknown) => error instanceof CampaignManagementError && /criador/.test(error.message)
  );
  await assert.rejects(
    removeCampaignMember(store, gm, 'camp-standalone', gm.id),
    (error: unknown) => error instanceof CampaignManagementError && /criador/.test(error.message)
  );
});

test('atualiza configurações e arquiva em modo somente leitura', async () => {
  const store = createMockDataStore();
  const owner = await store.users.getById('user-owner');
  assert.ok(owner);

  const updated = await updateCampaignSettings(store, owner, 'camp-azathan', {
    title: 'Contos de Azathan — A Fronteira',
    summary: 'Nova descrição.',
    scenarioId: 'azathan',
    joinPolicy: 'request_approval',
    characterApprovalMode: 'automatic'
  });
  assert.equal(updated.title, 'Contos de Azathan — A Fronteira');
  assert.equal(updated.joinPolicy, 'request_approval');

  await archiveCampaign(store, owner, updated.id);
  assert.equal((await store.campaigns.getById(updated.id))?.status, 'archived');
  await assert.rejects(
    updateCampaignSettings(store, owner, updated.id, {
      title: 'Alteração após arquivar', summary: '', joinPolicy: 'invite_only', characterApprovalMode: 'automatic'
    }),
    CampaignManagementError
  );
});

test('renderiza criação, administração, convites e pedidos na página de campanhas', async () => {
  const store = createMockDataStore();
  const gm = await store.users.getById('user-cogm');
  assert.ok(gm);
  const campaigns = await store.campaigns.listForUser(gm.id);
  await inviteCampaignMember(store, gm, 'camp-standalone', 'user-owner');
  const html = await renderCampaignManagementPage(
    gm,
    campaigns,
    await store.users.listAll(),
    store,
    { tone: 'success', message: 'Campanha criada.' }
  );

  assert.match(html, /data-action="create-campaign"/);
  assert.match(html, /data-action="update-campaign-settings"/);
  assert.match(html, /data-action="change-campaign-member-role"/);
  assert.match(html, /data-action="invite-campaign-member"/);
  assert.match(html, /data-action="resolve-campaign-request"/);
  assert.match(html, /data-action="resolve-campaign-request" data-campaign-id="camp-standalone"/);
  assert.match(html, /Convites enviados/);
  assert.match(html, /Mestre Fundador/);
  assert.match(html, /Campanha criada\./);
});

test('não aprova pedidos depois de mudar a campanha para somente convite e oculta-os da interface', async () => {
  const store = createMockDataStore();
  const owner = await store.users.getById('user-owner');
  const applicant = await store.users.getById('user-player-2');
  assert.ok(owner && applicant);
  const campaign = await createCampaign(store, owner, {
    title: 'Mesa com Inscrição', summary: '', systemId: 'pf2e',
    joinPolicy: 'request_approval', characterApprovalMode: 'automatic'
  });
  const request = await requestCampaignMembership(store, applicant, campaign.id, 'Posso entrar?');
  await updateCampaignSettings(store, owner, campaign.id, {
    title: campaign.title, summary: '', joinPolicy: 'invite_only', characterApprovalMode: 'automatic'
  });

  await assert.rejects(
    reviewCampaignJoinRequest(store, owner, campaign.id, request.id, 'approved'),
    /não está aceitando solicitações/
  );
  const html = await renderCampaignManagementPage(
    owner,
    await store.campaigns.listForUser(owner.id),
    await store.users.listAll(),
    store,
    null
  );
  assert.doesNotMatch(html, /Pedidos de entrada/);
  assert.doesNotMatch(html, new RegExp(`data-request-id="${request.id}"`));
});

test('recusa solicitação quando a campanha sempre exigiu convite', async () => {
  const store = createMockDataStore();
  const owner = await store.users.getById('user-owner');
  const applicant = await store.users.getById('user-cogm');
  assert.ok(owner && applicant);
  const campaign = await createCampaign(store, owner, {
    title: 'Mesa Fechada', summary: '', systemId: 'pf2e',
    joinPolicy: 'invite_only', characterApprovalMode: 'automatic'
  });

  await assert.rejects(requestCampaignMembership(store, applicant, campaign.id, ''), /somente por convite/);
});

test('recusa aceite de convite por perfil diferente do destinatário', async () => {
  const store = createMockDataStore();
  const gm = await store.users.getById('user-cogm');
  const recipient = await store.users.getById('user-player-2');
  const otherUser = await store.users.getById('user-owner');
  assert.ok(gm && recipient && otherUser);
  const invite = await inviteCampaignMember(store, gm, 'camp-standalone', recipient.id);

  await assert.rejects(
    reviewCampaignJoinRequest(store, otherUser, 'camp-standalone', invite.id, 'approved'),
    /pertence a outro perfil/
  );
  assert.equal((await store.campaigns.getById('camp-standalone'))?.members.some((member) => member.userId === recipient.id), false);
});

test('recusa aprovação sem permissão e impede resolver convite pela campanha errada', async () => {
  const store = createMockDataStore();
  const applicant = await store.users.getById('user-player-2');
  const player = await store.users.getById('user-player-1');
  const gm = await store.users.getById('user-cogm');
  assert.ok(applicant && player && gm);
  const request = (await store.campaigns.listJoinRequests('camp-standalone'))[0]!;

  await assert.rejects(
    reviewCampaignJoinRequest(store, player, 'camp-standalone', request.id, 'approved'),
    /não tem permissão/
  );
  const invite = await inviteCampaignMember(store, gm, 'camp-standalone', applicant.id);
  await assert.rejects(
    reviewCampaignJoinRequest(store, applicant, 'camp-azathan', invite.id, 'approved'),
    /não encontrado nesta campanha/
  );
  assert.equal((await store.campaigns.getById('camp-standalone'))?.members.some((member) => member.userId === applicant.id), false);
});

test('não permite remover ou rebaixar o último Mestre', async () => {
  const store = createMockDataStore();
  const campaign = await store.campaigns.getById('camp-standalone');
  const gm = await store.users.getById('user-cogm');
  assert.ok(campaign && gm);
  await store.campaigns.save({
    ...campaign,
    createdByUserId: 'user-owner',
    members: campaign.members.map((member) => member.userId === gm.id ? member : { ...member, roleId: 'player' })
  });

  await assert.rejects(
    changeCampaignMemberRole(store, gm, campaign.id, gm.id, 'player'),
    /pelo menos um Mestre/
  );
  await assert.rejects(removeCampaignMember(store, gm, campaign.id, gm.id), /pelo menos um Mestre/);
});

test('recusa arquivamento sem permissão e entradas duplicadas', async () => {
  const store = createMockDataStore();
  const gm = await store.users.getById('user-cogm');
  const player = await store.users.getById('user-player-1');
  const applicant = await store.users.getById('user-player-2');
  assert.ok(gm && player && applicant);

  await assert.rejects(archiveCampaign(store, player, 'camp-azathan'), /não tem permissão/);
  await assert.rejects(requestCampaignMembership(store, player, 'camp-standalone', ''), /já participa/);
  await assert.rejects(requestCampaignMembership(store, applicant, 'camp-standalone', ''), /aguardando análise/);
  await assert.rejects(inviteCampaignMember(store, gm, 'camp-standalone', player.id), /já participa/);
  await inviteCampaignMember(store, gm, 'camp-standalone', 'user-owner');
  await assert.rejects(inviteCampaignMember(store, gm, 'camp-standalone', 'user-owner'), /convite pendente/);
});

test('valida sistema, política, cargo e decisão em tempo de execução', async () => {
  const store = createMockDataStore();
  const owner = await store.users.getById('user-owner');
  assert.ok(owner);
  const validInput = {
    title: 'Valores Inválidos', summary: '', characterApprovalMode: 'automatic' as const
  };

  await assert.rejects(createCampaign(store, owner, {
    ...validInput, systemId: 'sistema-inexistente', joinPolicy: 'invite_only'
  }), /sistema de RPG disponível/);
  await assert.rejects(createCampaign(store, owner, {
    ...validInput, systemId: 'pf2e', joinPolicy: 'public' as never
  }), /Política de entrada inválida/);
  await assert.rejects(
    changeCampaignMemberRole(store, owner, 'camp-azathan', 'user-player-1', 'admin' as never),
    /Cargo de campanha inválido/
  );
  await assert.rejects(
    reviewCampaignJoinRequest(store, owner, 'camp-standalone', 'req-1', 'approved-maybe' as never),
    /Decisão inválida/
  );
});
