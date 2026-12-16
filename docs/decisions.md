# Decisões Arquiteturais Consolidadas

1. **Stack TypeScript + Vite sem dependências pesadas de runtime**
   - *Justificativa*: mantém o bundle leve para GitHub Pages, garante segurança de tipos nos contratos e evita acoplamento prematuro a frameworks de UI ou bibliotecas desnecessárias no MVP.

2. **Roteamento Hash (`#/`) e `base: './'`**
   - *Justificativa*: elimina erros 404 em recarregamentos de rota no GitHub Pages estático sem exigir configuração de servidor.

3. **Separação entre Núcleo Genérico, Sistema de RPG e Cenário**
   - *Justificativa*: `src/domain/` não contém regras de PF2e nem lore de Azathan. O sistema `pf2e` entra via `RpgSystemAdapter` (`src/systems/pf2e/`) e o cenário entra via `ScenarioExtension` (`src/scenarios/azathan/`), permitindo suportar outros sistemas e campanhas futuramente.

4. **Persistência Mock Honesta (Sem Autenticação ou Sincronização Falsa)**
   - *Justificativa*: o MVP no GitHub Pages não possui backend. Em vez de simular formulários falsos de login ou sincronização com Foundry, o Portal expõe um seletor explícito de perfil mock (`MockSessionService`) e inspeciona contratos reais (`FoundryBridgeContract`) de forma transparente.

5. **Foundry VTT V13 Opcional com Portal como Autoridade Principal**
   - *Justificativa*: toda campanha opera independentemente no Portal. Quando vinculada a um mundo único do Foundry V13, o Portal permanece como fonte primária de verdade das fichas, preparando o terreno para sincronização bidirecional controlada em etapas futuras.

6. **Preservação dos Materiais de Cenário e Remoção do Protótipo Obsoleto**
   - *Justificativa*: os ativos de cenário (`fundo.jpg`, `favicons/`, `media/` e `pdfs/PDF Molestado.pdf`) foram preservados na raiz e copiados para `dist/` durante o build via plugin no `vite.config.ts` (evitando duplicação binária no Git), enquanto os arquivos obsoletos do protótipo anterior (`azathan.html` e `style.css`) foram removidos após o redesign.
