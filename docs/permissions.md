# Cargos, Permissões e Visibilidade

A lógica de autorização está centralizada em `src/permissions/matrix.ts` e `src/permissions/evaluator.ts`.

## 1. Cargos Globais (`GlobalRole`)
- **`owner`** (Proprietário Global): controle administrativo global, acesso a convites e gerenciamento da plataforma.
- **`delegated_admin`** (Administrador Delegado): privilégios administrativos delegados (ex.: visualização de convites e gestão administrativa).
- **`member`**: usuário padrão convidado; pode criar campanhas e atuar nelas conforme seu cargo em cada campanha.

## 2. Cargos e Matriz de Permissões por Campanha
Cada `Campaign` armazena `rolePermissions` para os 4 cargos predefinidos (`gm`, `co_gm`, `player`, `observer`) e permite overrides individuais via `CampaignMember.customPermissions`:

- **Mestre (`gm`)**: todas as permissões habilitadas (configurações, membros, arquivamento, vínculo Foundry, aprovação e edição de fichas, NPCs, sessões, diários dos Mestres, edição de qualquer diário, missões, mapas e biblioteca).
- **Mestre Auxiliar (`co_gm`)**: mesmas permissões operacionais do Mestre, exceto arquivar a campanha (`campaign.archive = false` por padrão).
- **Jogador (`player`)**: pode criar personagens (`character.create`), publicar no diário compartilhado (`journal.publish_shared`) e contribuir na biblioteca compartilhada (`library.publish_shared`).
- **Observador (`observer`)**: acesso somente leitura ao que for visível à campanha.

## 3. Regras de Visibilidade e Edição Implementadas
- **Perfis (`canViewUserProfile`)**:
  - Bloqueio mútuo (`UserRelationship.kind === 'blocked'`) impede visualização entre os envolvidos (exceto `owner`/`delegated_admin`).
  - `private`: apenas o próprio usuário e admins globais.
  - `friends_only`: amigos aceitos (`kind === 'friend'`).
  - `campaign_members`: amigos ou membros em comum de ao menos uma campanha.
- **Personagens (`canViewCharacter` / `canEditCharacter`)**:
  - Dono e `controllerUserIds` sempre visualizam e editam (enquanto a campanha não estiver arquivada).
  - `private`: apenas controladores. `gms_only`: controladores e quem possui `character.edit_any`. `campaign_party`: todos os membros da campanha.
- **Diários (`canViewJournalEntry` / `canEditJournalEntry`)**:
  - Autor sempre visualiza; autor e Mestres com `journal.edit_any` podem editar (enquanto a campanha não estiver arquivada).
  - `scope === 'gm_only'` exige `journal.view_gm`.
  - `visibility === 'selected_users'` restringe leitura ao autor, Mestres e `visibleToUserIds`.
- **Sessões, NPCs, Missões e Mapas**: respeitam visibilidade `'gms_only'` versus `'campaign'` / `'revealed_to_players'`.
