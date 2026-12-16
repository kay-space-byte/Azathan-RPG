import type {
  Campaign,
  CampaignMap,
  CampaignMember,
  CampaignPermissionKey,
  Character,
  JournalEntry,
  Npc,
  Quest,
  SessionRecord,
  UserAccount,
  UserId,
  UserRelationship
} from '../domain/index.ts';

export function isGlobalAdmin(user: UserAccount | null): boolean {
  if (!user || user.status !== 'active') {
    return false;
  }
  return user.globalRole === 'owner' || user.globalRole === 'delegated_admin';
}

export function canCreateCampaign(user: UserAccount | null): boolean {
  return Boolean(user && user.status === 'active');
}

export function findCampaignMember(
  campaign: Campaign,
  userId: UserId
): CampaignMember | null {
  return campaign.members.find((member) => member.userId === userId) ?? null;
}

export function isCampaignGm(campaign: Campaign, userId: UserId): boolean {
  const member = findCampaignMember(campaign, userId);
  return member?.roleId === 'gm' || member?.roleId === 'co_gm';
}

export function hasCampaignPermission(
  campaign: Campaign,
  user: UserAccount | null,
  permission: CampaignPermissionKey
): boolean {
  if (!user || user.status !== 'active') {
    return false;
  }

  const member = findCampaignMember(campaign, user.id);
  if (!member) {
    return false;
  }

  const override = member.customPermissions?.[permission];
  if (typeof override === 'boolean') {
    return override;
  }

  return campaign.rolePermissions[member.roleId]?.[permission] ?? false;
}

export function hasBlockBetweenUsers(
  userA: UserId,
  userB: UserId,
  relationships: readonly UserRelationship[]
): boolean {
  return relationships.some(
    (rel) =>
      rel.kind === 'blocked' &&
      ((rel.requesterUserId === userA && rel.targetUserId === userB) ||
        (rel.requesterUserId === userB && rel.targetUserId === userA))
  );
}

export function areFriends(
  userA: UserId,
  userB: UserId,
  relationships: readonly UserRelationship[]
): boolean {
  return relationships.some(
    (rel) =>
      rel.kind === 'friend' &&
      ((rel.requesterUserId === userA && rel.targetUserId === userB) ||
        (rel.requesterUserId === userB && rel.targetUserId === userA))
  );
}

export function canViewUserProfile(
  viewer: UserAccount | null,
  target: UserAccount,
  relationships: readonly UserRelationship[],
  campaigns: readonly Campaign[]
): boolean {
  if (!viewer) {
    return false;
  }
  if (viewer.id === target.id || isGlobalAdmin(viewer)) {
    return true;
  }
  if (hasBlockBetweenUsers(viewer.id, target.id, relationships)) {
    return false;
  }

  switch (target.profile.visibility) {
    case 'private':
      return false;
    case 'friends_only':
      return areFriends(viewer.id, target.id, relationships);
    case 'campaign_members': {
      if (areFriends(viewer.id, target.id, relationships)) {
        return true;
      }
      return campaigns.some(
        (campaign) =>
          findCampaignMember(campaign, viewer.id) !== null &&
          findCampaignMember(campaign, target.id) !== null
      );
    }
  }
}

export function canViewCharacter(
  campaign: Campaign,
  user: UserAccount | null,
  character: Character
): boolean {
  if (!user || character.campaignId !== campaign.id) {
    return false;
  }

  const member = findCampaignMember(campaign, user.id);
  if (!member) {
    return false;
  }

  if (
    character.ownerUserId === user.id ||
    character.controllerUserIds.includes(user.id)
  ) {
    return true;
  }

  const isGm = hasCampaignPermission(campaign, user, 'character.edit_any');

  switch (character.visibility) {
    case 'private':
      return false;
    case 'gms_only':
      return isGm;
    case 'campaign_party':
      return true;
  }
}

export function canEditCharacter(
  campaign: Campaign,
  user: UserAccount | null,
  character: Character
): boolean {
  if (!user || campaign.status === 'archived' || character.campaignId !== campaign.id) {
    return false;
  }

  const member = findCampaignMember(campaign, user.id);
  if (!member) {
    return false;
  }

  if (
    character.ownerUserId === user.id ||
    character.controllerUserIds.includes(user.id)
  ) {
    return true;
  }

  return hasCampaignPermission(campaign, user, 'character.edit_any');
}

export function canViewJournalEntry(
  campaign: Campaign,
  user: UserAccount | null,
  entry: JournalEntry
): boolean {
  if (!user || entry.campaignId !== campaign.id) {
    return false;
  }

  const member = findCampaignMember(campaign, user.id);
  if (!member) {
    return false;
  }

  if (entry.authorUserId === user.id) {
    return true;
  }

  const canViewGmJournals = hasCampaignPermission(campaign, user, 'journal.view_gm');

  if (entry.scope === 'gm_only') {
    return canViewGmJournals;
  }

  switch (entry.visibility) {
    case 'author_only':
      return false;
    case 'gms_only':
      return canViewGmJournals;
    case 'selected_users':
      return canViewGmJournals || entry.visibleToUserIds.includes(user.id);
    case 'campaign':
      return true;
  }
}

export function canEditJournalEntry(
  campaign: Campaign,
  user: UserAccount | null,
  entry: JournalEntry
): boolean {
  if (!user || campaign.status === 'archived' || entry.campaignId !== campaign.id) {
    return false;
  }
  if (!findCampaignMember(campaign, user.id)) {
    return false;
  }
  if (entry.authorUserId === user.id) {
    return true;
  }
  return hasCampaignPermission(campaign, user, 'journal.edit_any');
}

export function canViewGmScopedVisibility(
  campaign: Campaign,
  user: UserAccount | null,
  visibility: 'gms_only' | 'campaign' | 'revealed_to_players'
): boolean {
  if (!user) {
    return false;
  }
  const member = findCampaignMember(campaign, user.id);
  if (!member) {
    return false;
  }
  if (visibility === 'campaign' || visibility === 'revealed_to_players') {
    return true;
  }
  return isCampaignGm(campaign, user.id);
}

export function canViewNpc(campaign: Campaign, user: UserAccount | null, npc: Npc): boolean {
  return npc.campaignId === campaign.id && canViewGmScopedVisibility(campaign, user, npc.visibility);
}

export function canViewSession(
  campaign: Campaign,
  user: UserAccount | null,
  session: SessionRecord
): boolean {
  return (
    session.campaignId === campaign.id &&
    canViewGmScopedVisibility(campaign, user, session.visibility)
  );
}

export function canViewQuest(campaign: Campaign, user: UserAccount | null, quest: Quest): boolean {
  return (
    quest.campaignId === campaign.id &&
    canViewGmScopedVisibility(campaign, user, quest.visibility)
  );
}

export function canViewMap(
  campaign: Campaign,
  user: UserAccount | null,
  map: CampaignMap
): boolean {
  return map.campaignId === campaign.id && canViewGmScopedVisibility(campaign, user, map.visibility);
}
