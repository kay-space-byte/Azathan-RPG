# Contratos de Dados e Infraestrutura

Todos os contratos residem em `src/contracts/` para permitir substituir a camada mock por um backend real e conectar o módulo do Foundry VTT V13 sem reescrever o domínio ou a interface.

## 1. Contratos de Armazenamento (`src/contracts/storage.ts`)
- **`Repository<TEntity, TId>`**: contrato base (`getById`, `listAll`, `save`, `deleteById`).
- **`UserRepository`**: estende o repositório base com `listInvites`, `saveInvite`, `listRelationshipsForUser` e `saveRelationship`.
- **`CampaignRepository`**: estende com `listForUser`, `listJoinRequests` e `saveJoinRequest`.
- **`CharacterRepository`**: estende com `listByCampaign` e `listByController`.
- **`NpcRepository`**: estende com `listByCampaign`.
- **`ContentRepository`**: operações assíncronas para `SessionRecord`, `JournalEntry`, `Quest`, `CampaignMap` e `LibraryEntry` (pessoal e compartilhada).
- **`CodexDataStore`**: agrupa todos os repositórios e expõe `persistenceMode: 'mock_in_memory' | 'remote_backend_planned'`.

### Implementação atual
- Fornecida em `src/repositories/mock/repositories.ts` (`createMockDataStore()`), populada por `src/repositories/mock/seed.ts`.
- Todas as interfaces retornam `Promise<...>` para manter assinatura compatível com futuras chamadas HTTP/RPC.

## 2. Contrato de Sessão (`src/contracts/auth.ts`)
- **`SessionContext`**: informa explicitamente o modo (`'mvp_mock_profile_switch' | 'remote_authenticated'`), o usuário ativo e os provedores futuros suportados (`email_password`, `google`, `discord`).
- **`SessionServiceContract`**: `getCurrentSession()` e `selectMockUser(userId)`.
- **`AccountRecoveryContract`** (`src/domain/users.ts`): assinatura preparada retornando `mode: 'not_implemented'` até haver backend.

## 3. Contrato Foundry VTT V13 (`src/contracts/foundry.ts` e `foundry/codex-azathan-bridge/src/contracts.ts`)
- **`FoundryWorldLinkManifest`**: vincula `campaignId` a um único `worldId` do Foundry V13 com `primaryAuthority: 'portal'`.
- **`FoundryCharacterSyncEnvelope`**: envelope versionado para exportação/sincronização futura de personagens a partir do Portal.
- **`FoundryBridgeContract`**: consultado pelo Portal (`getStatusForCampaign`, `buildCharacterEnvelope`); no MVP usa `StubFoundryBridge` sem chamadas de rede.
