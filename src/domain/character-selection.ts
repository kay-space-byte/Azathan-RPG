import type { UserId } from './common.ts';
import type { Campaign, CampaignMember } from './campaigns.ts';
import type { Character } from './characters.ts';

export type ActiveCharacterSelectionFailure =
  | 'campaign_member_required'
  | 'campaign_archived'
  | 'character_from_another_campaign'
  | 'character_not_approved'
  | 'character_not_controlled_by_member';

export type ActiveCharacterSelectionResult =
  | { readonly valid: true; readonly member: CampaignMember }
  | { readonly valid: false; readonly reason: ActiveCharacterSelectionFailure };

/**
 * Produces the updated campaign-member record after validating a selection.
 * The caller remains responsible for persisting the containing campaign.
 */
export function selectActiveCharacterForMember(
  campaign: Campaign,
  memberUserId: UserId,
  character: Character
): ActiveCharacterSelectionResult {
  const member = campaign.members.find((candidate) => candidate.userId === memberUserId);
  if (!member) {
    return { valid: false, reason: 'campaign_member_required' };
  }
  if (campaign.status !== 'active') {
    return { valid: false, reason: 'campaign_archived' };
  }
  if (character.campaignId !== campaign.id) {
    return { valid: false, reason: 'character_from_another_campaign' };
  }
  if (character.approvalStatus !== 'approved') {
    return { valid: false, reason: 'character_not_approved' };
  }
  if (
    character.ownerUserId !== memberUserId &&
    !character.controllerUserIds.includes(memberUserId)
  ) {
    return { valid: false, reason: 'character_not_controlled_by_member' };
  }

  return {
    valid: true,
    member: { ...member, activeCharacterId: character.id }
  };
}
