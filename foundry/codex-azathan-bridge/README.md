# Módulo Foundry VTT V13 — `codex-azathan-bridge` (Preparação Arquitetural)

Este diretório contém a estrutura inicial preparada para o futuro módulo opcional do Foundry VTT V13.

## Estado atual no MVP
- **Somente preparação arquitetural e contratos tipados.**
- Não há conexão ativa nem sincronização em tempo real com o Foundry nesta etapa.
- O Portal funciona integralmente sem depender do Foundry VTT.

## Regras arquiteturais respeitadas
1. **Foundry VTT V13**: `module.json` configurado com `compatibility.minimum = "13"` e `verified = "13"`.
2. **Vínculo 1:1**: cada campanha do Portal pode vincular-se no máximo a um único mundo Foundry (`validateWorldBinding`).
3. **Sistema único por campanha**: validação de compatibilidade entre `campaign.systemId` e o sistema ativo no mundo (iniciando por `pf2e`).
4. **Portal como autoridade principal**: o Foundry receberá espelhamento controlado e registrará metadados via `flags` do módulo (`sourceOfTruth: 'portal'`).
