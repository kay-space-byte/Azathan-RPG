# Roadmap de Desenvolvimento — Codex de Azathan

## Etapa 0 — Fundação (Concluída neste marco)
- [x] Setup TypeScript + Vite com build compatível com GitHub Pages (`base: './'`).
- [x] Preservação integral dos materiais originais de Azathan.
- [x] Modelos de domínio genéricos desacoplados de UI, sistema e cenário.
- [x] Contratos de repositório, sessão e ponte Foundry V13.
- [x] Motor de permissões e visibilidade com testes unitários automatizados.
- [x] Repositório mock em memória e criação funcional de registros de diário em memória.
- [x] Separação entre Portal Institucional e Portal do Jogador responsivo.
- [x] Esqueleto do módulo `foundry/codex-azathan-bridge` (Foundry V13).

## Etapa 1 — MVP Privado Interativo (Local / Sem Backend)
- Fluxos completos de criação/edição em memória (ou persistência opcional explícita no navegador, se aprovada) para:
  - Campanhas, convites locais e solicitações de entrada.
  - Fichas de personagens com formulário estruturado para PF2e (atributos, perícias, inventário, progressão assistida) e aprovação pelo Mestre.
  - NPCs híbridos (simplificados e completos), sessões, missões e marcadores de mapas.

## Etapa 2 — Conteúdo e Extensões de *Contos de Azathan*
- Módulo de conteúdo/cenário de Azathan sobre o adaptador PF2e:
  - Antecedentes (*Sobrevivente da Névoa*, *Escavador de Enosis*, *Herdeiro de um Eco*).
  - Talentos (*Inoculação*, *Conhecimento Duvidoso*), trava de ancestralidade/antecedente e registro de *Respec* narrativo.
  - Mecânicas exclusivas da campanha (ex.: estágios de exposição à Podridão Violeta).

## Etapa 3 — Backend Real e Autenticação
- Implementação de `CodexDataStore` remoto substituindo o mock em memória sem alterar UI nem domínio.
- Cadastro por convite real, login com e-mail/senha, Google e Discord, recuperação de conta e persistência compartilhada multiusuário.

## Etapa 4 — Integração Foundry VTT V13
- Compilação do pacote `codex-azathan-bridge` para Foundry V13.
- Registro real de `Hooks` e `game.settings` no Foundry V13.
- Sincronização controlada (Portal como autoridade principal) e suporte bidirecional futuro para fichas PF2e e cenas/mapas.
