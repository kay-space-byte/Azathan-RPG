import type {
  CampaignPermissionKey,
  CampaignRoleId,
  RolePermissionMatrix
} from '../domain/index.ts';

export const ALL_CAMPAIGN_PERMISSIONS: readonly CampaignPermissionKey[] = [
  'campaign.manage_settings',
  'campaign.manage_members',
  'campaign.archive',
  'campaign.manage_foundry',
  'character.create',
  'character.approve',
  'character.edit_any',
  'npc.manage',
  'session.manage',
  'journal.publish_shared',
  'journal.view_gm',
  'journal.edit_any',
  'quest.manage',
  'map.manage',
  'library.publish_shared'
];

export function createDefaultRolePermissionMatrix(): RolePermissionMatrix {
  return {
    gm: {
      'campaign.manage_settings': true,
      'campaign.manage_members': true,
      'campaign.archive': true,
      'campaign.manage_foundry': true,
      'character.create': true,
      'character.approve': true,
      'character.edit_any': true,
      'npc.manage': true,
      'session.manage': true,
      'journal.publish_shared': true,
      'journal.view_gm': true,
      'journal.edit_any': true,
      'quest.manage': true,
      'map.manage': true,
      'library.publish_shared': true
    },
    co_gm: {
      'campaign.manage_settings': true,
      'campaign.manage_members': true,
      'campaign.archive': false,
      'campaign.manage_foundry': true,
      'character.create': true,
      'character.approve': true,
      'character.edit_any': true,
      'npc.manage': true,
      'session.manage': true,
      'journal.publish_shared': true,
      'journal.view_gm': true,
      'journal.edit_any': true,
      'quest.manage': true,
      'map.manage': true,
      'library.publish_shared': true
    },
    player: {
      'campaign.manage_settings': false,
      'campaign.manage_members': false,
      'campaign.archive': false,
      'campaign.manage_foundry': false,
      'character.create': true,
      'character.approve': false,
      'character.edit_any': false,
      'npc.manage': false,
      'session.manage': false,
      'journal.publish_shared': true,
      'journal.view_gm': false,
      'journal.edit_any': false,
      'quest.manage': false,
      'map.manage': false,
      'library.publish_shared': true
    },
    observer: {
      'campaign.manage_settings': false,
      'campaign.manage_members': false,
      'campaign.archive': false,
      'campaign.manage_foundry': false,
      'character.create': false,
      'character.approve': false,
      'character.edit_any': false,
      'npc.manage': false,
      'session.manage': false,
      'journal.publish_shared': false,
      'journal.view_gm': false,
      'journal.edit_any': false,
      'quest.manage': false,
      'map.manage': false,
      'library.publish_shared': false
    }
  };
}

export const ROLE_LABELS: Record<CampaignRoleId, string> = {
  gm: 'Mestre',
  co_gm: 'Mestre Auxiliar',
  player: 'Jogador',
  observer: 'Observador'
};
