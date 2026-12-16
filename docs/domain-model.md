# Modelo de Domínio — Entidades e Relacionamentos

Todos os modelos residem em `src/domain/` e são independentes da interface visual e do runtime do Foundry VTT.

## 1. Usuários e Relacionamentos (`src/domain/users.ts`)
- **`UserAccount`**: representa uma conta com `globalRole` (`owner` | `delegated_admin` | `member`), `status` (`active` | `invited` | `suspended`), provedores vinculados (`linkedProviders`) e `UserProfile` (`visibility`: `private` | `friends_only` | `campaign_members`).
- **`UserInvite`**: cadastro por convite (`code`, `invitedByUserId`, `targetRole`, `status`, `expiresAt`).
- **`UserRelationship`**: conexões entre dois usuários (`friend_pending` | `friend` | `blocked`).

## 2. Campanhas e Vínculo Foundry (`src/domain/campaigns.ts`)
- **`Campaign`**:
  - Possui um único `systemId` (ex.: `'pf2e'`).
  - Pode opcionalmente referenciar um `scenarioId` (ex.: `'azathan'`).
  - Estado `status`: `'active' | 'archived'`.
  - Políticas configuráveis: `joinPolicy` (`'invite_only' | 'request_approval'`) e `characterApprovalMode` (`'automatic' | 'gm_approval_required'`).
  - Suporta múltiplos Mestres através de `members: readonly CampaignMember[]` (`roleId`: `'gm' | 'co_gm' | 'player' | 'observer'`) e `rolePermissions: RolePermissionMatrix`.
  - Conecta-se a no máximo um mundo Foundry (`foundryWorld: FoundryWorldBinding | null`), podendo operar sem Foundry (`null`).
- **`CampaignJoinRequest`**: registra convites ou solicitações pendentes/aprovadas/rejeitadas.

## 3. Personagens e NPCs (`src/domain/characters.ts`)
- **`Character`**:
  - Pertence exclusivamente a **uma única campanha** (`campaignId`).
  - `primaryAuthority: 'portal'` (autoridade principal das fichas no Portal).
  - Controle compartilhado entre dono/controladores (`ownerUserId`, `controllerUserIds`) e Mestres da campanha.
  - Um jogador pode possuir múltiplos personagens na mesma campanha.
  - Suporta `approvalStatus`, `visibility` (`'private' | 'gms_only' | 'campaign_party'`), `inventory: InventoryItem[]`, `progressionLog: ProgressionEntry[]` e envelope `systemData: SystemExtensionPayload` desacoplado do núcleo.
- **`Npc`**:
  - Modelo híbrido (`modelKind: 'simplified' | 'complete'`): usa `simplifiedProfile` para NPCs rápidos ou `completeSheetData` para fichas completas.
  - Visibilidade independente (`'gms_only' | 'revealed_to_players'`).

## 4. Conteúdo de Campanha (`src/domain/content.ts`)
- **`SessionRecord`**: registro estruturado de sessões (`sessionNumber`, `playedAt`, `summary`, `highlights`, `visibility`).
- **`JournalEntry`**: abrange `scope` (`'shared' | 'gm_only' | 'personal'`) e `visibility` granular (`'author_only' | 'gms_only' | 'selected_users' | 'campaign'`).
- **`Quest`**: missões com status e lista de objetivos (`QuestObjective`).
- **`CampaignMap`**: mapas independentes (`standalone: boolean`) com marcadores (`MapPin`) de visibilidade individual e campo opcional `foundrySceneUuid`.
- **`LibraryEntry`**: entradas de biblioteca com `scope` (`'personal' | 'campaign_shared'`).
