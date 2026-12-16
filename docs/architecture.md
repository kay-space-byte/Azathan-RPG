# Arquitetura Geral — Codex de Azathan

## 1. Visão Arquitetural
O **Codex de Azathan** é uma plataforma web modular de gerenciamento de campanhas e personagens de RPG, com integração opcional futura ao **Foundry VTT V13**.

A arquitetura separa estritamente:
1. **Núcleo de Domínio (`src/domain/`)**: entidades e regras puras em TypeScript sem dependência de DOM, framework visual ou API do Foundry.
2. **Contratos de Infraestrutura (`src/contracts/`)**: interfaces para repositórios, sessão/autenticação e ponte com o Foundry V13.
3. **Motor de Permissões (`src/permissions/`)**: matriz de cargos e avaliadores puros de acesso e visibilidade.
4. **Adaptadores de Sistema e Cenário (`src/systems/`, `src/scenarios/`)**: desacoplam regras específicas de sistemas (iniciando por `pf2e`) e cenários (iniciando por `azathan`) do núcleo genérico da plataforma.
5. **Repositórios Mock (`src/repositories/mock/`)**: implementação local em memória para o MVP estático hospedado no GitHub Pages.
6. **Camada Web / UI (`src/app/`, `src/styles/`)**: roteamento hash (`#/`) dividido entre **Portal Institucional** e **Portal do Jogador**, responsivo para desktop, tablet e celular.
7. **Preparação Foundry V13 (`foundry/codex-azathan-bridge/`)**: esqueleto estrutural do módulo opcional de integração.

## 2. Estado Atual vs. Simulado vs. Futuro

| Camada / Capacidade | Estado no Repositório Atual | Observação |
| :--- | :--- | :--- |
| Portal Institucional e Acervo Preservado | **Implementado** | Navegação estática + acesso ao PDF, áudios e imagem originais de Azathan. |
| Roteamento e Layout Responsivo | **Implementado** | Roteador hash compatível com GitHub Pages e CSS em camadas (`tokens`, `base`, `layout`, `components`). |
| Domínio, Contratos e Permissões | **Implementado** | Interfaces tipadas e avaliadores testáveis em Node sem browser. |
| Persistência de Dados | **Simulado (Mock em memória)** | `createMockDataStore()` com dados iniciais de exemplo e criação de diários na sessão atual do navegador (reinicia ao recarregar). |
| Autenticação e Convites | **Simulado / Contrato preparado** | `MockSessionService` permite alternar perfis mock para teste; login por e-mail/senha, Google, Discord e recuperação aguardam backend futuro. |
| Integração Foundry VTT V13 | **Preparação arquitetural** | Manifesto `module.json`, contratos de envelope e validação de vínculo implementados; sem conexão WebSocket/HTTP ativa. |
| Regras completas de PF2e e mecânicas exclusivas de Azathan | **Futuro** | Adaptador `pf2e` e extensão `azathan` registrados como pontos de plug-in para próximas etapas. |

## 3. Preservação dos Materiais de Cenário
Os materiais originais de Azathan (`fundo.jpg`, `favicons/`, `media/`, `pdfs/PDF Molestado.pdf`) permanecem preservados na raiz e são copiados para `dist/` no build de produção via `vite.config.ts`. O protótipo HTML/CSS obsoleto (`azathan.html` e `style.css`) foi removido após o redesign.
