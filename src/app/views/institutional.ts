import {
  AZATHAN_DISCORD_URL,
  AZATHAN_PRESERVED_MATERIALS,
  azathanScenarioExtension
} from '../../scenarios/azathan/extension.ts';
import { escapeHtml } from '../html.ts';
import type { PortalRoute } from '../router.ts';
import { renderBadge, renderSectionHeader } from '../ui/components.ts';
import { renderAzathanEmblem, renderIcon } from '../ui/icons.ts';

export function renderInstitutionalView(
  page: Extract<PortalRoute, { area: 'institutional' }>['page']
): string {
  switch (page) {
    case 'home':
      return renderInstitutionalHome();
    case 'azathan':
      return renderAzathanScenario();
    case 'acervo':
      return renderPreservedMaterials();
  }
}

function renderInstitutionalHome(): string {
  return `
    <div class="az-stack">
      <section class="az-editorial-hero">
        <div class="az-editorial-hero-grid">
          <div>
            <div class="az-meta-row">
              ${renderBadge('Plataforma Modular de RPG', 'blue', 'compass')}
              ${renderBadge('MVP Privado • GitHub Pages', 'gold', 'shield')}
              ${renderBadge('Foundry VTT V13 (Opcional)', 'violet', 'sparkles')}
            </div>
            <h1 class="az-editorial-title">Codex de Azathan</h1>
            <p class="az-editorial-lead">
              Um santuário digital para campanhas, crônicas e personagens. Construído para operar
              com autonomia total na web — e pronto para dialogar futuramente com o Foundry VTT V13.
            </p>
            <div class="az-actions">
              <a class="az-btn az-btn--primary" href="#/portal">
                ${renderIcon('sword', 16)}
                <span>Acessar Portal do Jogador</span>
              </a>
              <a class="az-btn az-btn--gold" href="#/cenario/azathan">
                ${renderIcon('book', 16)}
                <span>Explorar Contos de Azathan</span>
              </a>
              <a class="az-btn az-btn--secondary" href="#/acervo">
                ${renderIcon('archive', 16)}
                <span>Acervo Original</span>
              </a>
            </div>
          </div>

          <div class="az-emblem-stage">
            ${renderAzathanEmblem(128)}
            <span class="az-emblem-caption">Enosis • Névoa • Arcano</span>
          </div>
        </div>
      </section>

      <section class="az-grid-3" aria-label="Pilares da plataforma">
        <article class="az-card az-card--blue-accent">
          <div class="az-meta-row">
            ${renderBadge('Autonomia', 'blue', 'compass')}
          </div>
          <h3>Portal Independente</h3>
          <p>
            Campanhas, fichas, diários e registros de sessão permanecem acessíveis a qualquer hora,
            sem depender de um servidor Foundry ativo.
          </p>
        </article>

        <article class="az-card az-card--gold-accent">
          <div class="az-meta-row">
            ${renderBadge('Modularidade', 'gold', 'shield')}
          </div>
          <h3>Núcleo Agnóstico</h3>
          <p>
            Domínio desacoplado de regras específicas. <strong>Pathfinder 2e</strong> atua como
            sistema inicial e <strong>Contos de Azathan</strong> como primeiro cenário.
          </p>
        </article>

        <article class="az-card az-card--violet-accent">
          <div class="az-meta-row">
            ${renderBadge('Transparência', 'violet', 'sparkles')}
          </div>
          <h3>Fundação Honesta</h3>
          <p>
            Dados locais em memória nesta etapa de MVP, com contratos prontos para backend futuro,
            autenticação por convite e sincronização controlada.
          </p>
        </article>
      </section>

      <section class="az-card az-card--elevated">
        <div class="az-feature-showcase">
          <div>
            <div class="az-section-eyebrow">
              ${renderIcon('sparkles', 13)}
              <span>Cenário Inaugural</span>
            </div>
            <h2>Contos de Azathan</h2>
            <p>
              Atrás das muralhas da <strong>Cidade da União (Enosis)</strong>, povos improváveis
              sustentam a última linha contra a <strong>Podridão Violeta</strong>. Relíquias de
              <em>Arqueotecnologia</em> e segredos anteriores à Praga definem o destino dos
              sobreviventes.
            </p>
            <hr class="az-divider az-divider--gold" />
            <div class="az-actions">
              <a class="az-btn az-btn--gold" href="#/cenario/azathan">Ler Dossiê do Cenário</a>
              <a
                class="az-btn az-btn--secondary"
                href="./pdfs/PDF%20Molestado.pdf"
                target="_blank"
                rel="noopener"
              >
                Abrir Guia em PDF
              </a>
            </div>
          </div>

          <div
            class="az-showcase-artwork"
            style="background-image: url('./fundo.jpg');"
            role="img"
            aria-label="Ilustração em pergaminho e vinhas violetas do universo de Azathan"
          >
            <span class="az-showcase-artwork-label">Enosis • Era da Praga</span>
          </div>
        </div>
      </section>
    </div>
  `;
}

function renderAzathanScenario(): string {
  return `
    <div class="az-stack">
      <article class="az-card az-card--gold-accent">
        ${renderSectionHeader({
          eyebrow: 'Cenário Inaugural',
          eyebrowIcon: 'book',
          title: azathanScenarioExtension.title,
          subtitle: azathanScenarioExtension.subtitle,
          actionHtml: `
            <div class="az-actions">
              ${renderBadge(`Sistema Base: ${azathanScenarioExtension.defaultSystemId.toUpperCase()}`, 'blue')}
              ${renderBadge('Podridão Violeta', 'violet', 'sparkles')}
            </div>
          `
        })}

        <div class="az-grid-2">
          <section class="az-list-item">
            <h3>A Cidade da União (Enosis)</h3>
            <p>
              Cercada por névoa corrosiva e fendas na realidade, Enosis abriga humanos, anões,
              elfos, halflings, goblins, kobolds, fetchlings, strix e distorcidos — além de
              anomalias raras despertadas nas ruínas.
            </p>
          </section>

          <section class="az-list-item">
            <h3>Arqueotecnologia e Magia</h3>
            <p>
              Inventores e pistoleiros atuam como arqueólogos de combate restaurando relíquias de
              pólvora e engrenagens. Conjuradores arcanos enfrentam desconfiança pela proximidade
              entre magia e corrupção.
            </p>
          </section>

          <section class="az-list-item">
            <h3>Antecedentes Exclusivos</h3>
            <p>
              <em>Sobrevivente da Névoa</em> (Inoculação), <em>Escavador de Enosis</em> (Terrain
              Stalker) e <em>Herdeiro de um Eco</em> (Conhecimento Duvidoso), documentados no guia
              introdutório.
            </p>
          </section>

          <section class="az-list-item">
            <h3>Diretrizes de Mesa</h3>
            <p>
              Ancestralidade e Antecedente definem a origem e permanecem fixos após o início da
              campanha; evoluções de classe ou habilidades ocorrem mediante justificativa narrativa.
            </p>
          </section>
        </div>

        <hr class="az-divider az-divider--gold" />

        <div class="az-actions">
          <a
            class="az-btn az-btn--primary"
            href="./pdfs/PDF%20Molestado.pdf"
            target="_blank"
            rel="noopener"
          >
            ${renderIcon('scroll', 15)}
            <span>Abrir PDF de Introdução</span>
          </a>
          <a
            class="az-btn az-btn--gold"
            href="${escapeHtml(AZATHAN_DISCORD_URL)}"
            target="_blank"
            rel="noopener"
          >
            ${renderIcon('users', 15)}
            <span>Entrar no Discord</span>
          </a>
          <a class="az-btn az-btn--secondary" href="#/portal/campanhas">
            <span>Ver Campanha no Portal</span>
          </a>
        </div>
      </article>
    </div>
  `;
}

function renderPreservedMaterials(): string {
  const itemsHtml = AZATHAN_PRESERVED_MATERIALS.map((item) => {
    const tone =
      item.kind === 'pdf'
        ? 'gold'
        : item.kind === 'audio'
          ? 'violet'
          : 'blue';

    const mediaPreview =
      item.kind === 'audio'
        ? `<div class="az-audio-box">
             <audio controls preload="none">
               <source src="${escapeHtml(item.relativePath)}" type="audio/mpeg" />
             </audio>
           </div>`
        : '';

    const actionLabel =
      item.kind === 'pdf'
        ? 'Abrir documento PDF'
        : item.kind === 'audio'
          ? 'Abrir faixa de áudio'
          : 'Abrir imagem';

    return `
      <li class="az-list-item">
        <div class="az-meta-row">
          ${renderBadge(item.kind.toUpperCase(), tone)}
          <code>${escapeHtml(item.relativePath)}</code>
        </div>
        <h4>${escapeHtml(item.title)}</h4>
        <p>${escapeHtml(item.description)}</p>
        ${mediaPreview}
        <div class="az-actions" style="margin-top: 0.65rem;">
          <a
            class="az-btn az-btn--secondary az-btn--sm"
            href="${escapeHtml(item.relativePath)}"
            target="_blank"
            rel="noopener"
          >
            ${escapeHtml(actionLabel)}
          </a>
        </div>
      </li>
    `;
  }).join('');

  return `
    <article class="az-card">
      ${renderSectionHeader({
        eyebrow: 'Memória do Projeto',
        eyebrowIcon: 'archive',
        title: 'Acervo Original Preservado',
        subtitle:
          'Todos os materiais anteriores à reconstrução do Codex permanecem íntegros e acessíveis na raiz e no build final.'
      })}
      <ul class="az-list">
        ${itemsHtml}
      </ul>
    </article>
  `;
}
