import assert from 'node:assert/strict';
import test from 'node:test';

import {
  canEditCharacter,
  canEditJournalEntry,
  canViewCharacter,
  canViewJournalEntry,
  canViewUserProfile,
  hasCampaignPermission
} from '../src/permissions/index.ts';
import { createMockSeedSnapshot } from '../src/repositories/mock/seed.ts';

test('permissões de campanha respeitam cargos e overrides', () => {
  const seed = createMockSeedSnapshot();
  const campaign = seed.campaigns[0]!;
  const owner = seed.users[0]!;
  const player = seed.users[2]!;

  assert.equal(hasCampaignPermission(campaign, owner, 'campaign.archive'), true);
  assert.equal(hasCampaignPermission(campaign, player, 'campaign.archive'), false);
  assert.equal(hasCampaignPermission(campaign, player, 'journal.publish_shared'), true);
});

test('visibilidade e edição de personagens respeitam escopo e campanha arquivada', () => {
  const seed = createMockSeedSnapshot();
  const activeCampaign = seed.campaigns[0]!;
  const archivedCampaign = seed.campaigns[2]!;
  const gm = seed.users[0]!;
  const kaelen = seed.users[2]!;
  const mira = seed.users[3]!;

  const privateChar = seed.characters[2]!; // Lyra (Mira, private)
  const gmOnlyDraft = seed.characters[1]!; // Orin (Kaelen, gms_only)

  assert.equal(canViewCharacter(activeCampaign, mira, privateChar), true);
  assert.equal(canViewCharacter(activeCampaign, gm, privateChar), false);
  assert.equal(canViewCharacter(activeCampaign, kaelen, privateChar), false);

  assert.equal(canViewCharacter(activeCampaign, gm, gmOnlyDraft), true);
  assert.equal(canViewCharacter(activeCampaign, mira, gmOnlyDraft), false);

  assert.equal(canEditCharacter(activeCampaign, kaelen, gmOnlyDraft), true);
  assert.equal(canEditCharacter(activeCampaign, gm, gmOnlyDraft), true);
  assert.equal(canEditCharacter(activeCampaign, mira, gmOnlyDraft), false);

  assert.equal(
    canEditCharacter(archivedCampaign, gm, { ...gmOnlyDraft, campaignId: archivedCampaign.id }),
    false
  );
});

test('visibilidade e edição de diários distinguem compartilhado, mestres e pessoal', () => {
  const seed = createMockSeedSnapshot();
  const campaign = seed.campaigns[0]!;
  const gm = seed.users[0]!;
  const kaelen = seed.users[2]!;
  const mira = seed.users[3]!;

  const sharedJournal = seed.journals[0]!;
  const gmJournal = seed.journals[1]!;
  const personalJournal = seed.journals[2]!;

  assert.equal(canViewJournalEntry(campaign, mira, sharedJournal), true);
  assert.equal(canEditJournalEntry(campaign, mira, sharedJournal), false);
  assert.equal(canEditJournalEntry(campaign, kaelen, sharedJournal), true);
  assert.equal(canEditJournalEntry(campaign, gm, sharedJournal), true);

  assert.equal(canViewJournalEntry(campaign, gm, gmJournal), true);
  assert.equal(canViewJournalEntry(campaign, kaelen, gmJournal), false);

  assert.equal(canViewJournalEntry(campaign, kaelen, personalJournal), true);
  assert.equal(canViewJournalEntry(campaign, gm, personalJournal), false);
});

test('visibilidade de perfis respeita privacidade, amizade e bloqueio', () => {
  const seed = createMockSeedSnapshot();
  const owner = seed.users[0]!;
  const kaelen = seed.users[2]!;
  const mira = seed.users[3]!;

  assert.equal(canViewUserProfile(mira, kaelen, seed.relationships, seed.campaigns), false);
  assert.equal(canViewUserProfile(owner, kaelen, seed.relationships, seed.campaigns), true);
  assert.equal(canViewUserProfile(kaelen, mira, seed.relationships, seed.campaigns), false);

  const blockedRelationships = [
    ...seed.relationships,
    {
      id: 'rel-block',
      requesterUserId: mira.id,
      targetUserId: kaelen.id,
      kind: 'blocked' as const,
      createdAt: '2026-12-16T00:00:00.000Z',
      updatedAt: '2026-12-16T00:00:00.000Z'
    }
  ];

  assert.equal(
    canViewUserProfile(kaelen, mira, blockedRelationships, seed.campaigns),
    false
  );
});
