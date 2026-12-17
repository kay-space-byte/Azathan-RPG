import type { Character, Npc, Quest } from '../../domain/index.ts';
import { escapeHtml } from '../html.ts';
import { renderBadge } from './components.ts';
import { renderIcon } from './icons.ts';

export function renderStatGrid(stats: ReadonlyArray<{ readonly label: string; readonly value: string }>): string {
  if (!stats.length) {
    return '';
  }

  return `
    <div class="az-rpg-stat-grid">
      ${stats
        .map(
          (stat) => `
            <div class="az-rpg-stat-cell">
              <span class="az-rpg-stat-label">${escapeHtml(stat.label)}</span>
              <span class="az-rpg-stat-value">${escapeHtml(stat.value)}</span>
            </div>
          `
        )
        .join('')}
    </div>
  `;
}

/** Converts nested system payloads to readable paths while leaving scalar generic data unchanged. */
export function flattenCharacterSystemData(value: unknown): ReadonlyArray<{ readonly label: string; readonly value: string }> {
  const rows: Array<{ label: string; value: string }> = [];
  const visited = new WeakSet<object>();

  const visit = (current: unknown, path: string): void => {
    if (Array.isArray(current)) {
      if (!current.length && path) rows.push({ label: path, value: '[]' });
      current.forEach((item, index) => visit(item, `${path}[${index}]`));
      return;
    }
    if (typeof current === 'object' && current !== null) {
      if (visited.has(current)) {
        rows.push({ label: path || 'data', value: '[circular]' });
        return;
      }
      visited.add(current);
      const entries = Object.entries(current as Record<string, unknown>);
      if (!entries.length && path) rows.push({ label: path, value: '{}' });
      for (const [key, nested] of entries) visit(nested, path ? `${path}.${key}` : key);
      return;
    }
    if (path) rows.push({ label: path, value: current === null ? 'null' : String(current) });
  };

  visit(value, '');
  return rows;
}

export function renderResourceMeter(params: {
  readonly label: string;
  readonly current: number;
  readonly max: number;
  readonly tone?: 'blue' | 'gold' | 'arcane';
}): string {
  const safeMax = params.max > 0 ? params.max : 1;
  const pct = Math.max(0, Math.min(100, Math.round((params.current / safeMax) * 100)));
  const fillClass =
    params.tone === 'arcane'
      ? 'az-resource-fill az-resource-fill--arcane'
      : params.tone === 'gold'
        ? 'az-resource-fill az-resource-fill--gold'
        : 'az-resource-fill';

  return `
    <div class="az-resource-meter">
      <div style="display: flex; justify-content: space-between; font-size: 0.78rem; color: var(--az-text-secondary);">
        <span>${escapeHtml(params.label)}</span>
        <strong>${params.current}/${params.max}</strong>
      </div>
      <div class="az-resource-track" role="progressbar" aria-valuenow="${params.current}" aria-valuemin="0" aria-valuemax="${params.max}">
        <div class="${fillClass}" style="width: ${pct}%"></div>
      </div>
    </div>
  `;
}

export function renderCharacterCard(params: {
  readonly character: Character;
  readonly campaignTitle: string;
  readonly systemLabel: string;
  readonly editable: boolean;
  readonly active: boolean;
  readonly canSelectActive: boolean;
  readonly canClearActive: boolean;
  readonly showEditAction?: boolean;
  readonly selectionNotice?: string;
  readonly systemSummaryHtml?: string;
}): string {
  const { character, campaignTitle, systemLabel, editable, active, canSelectActive, canClearActive, showEditAction = false, selectionNotice, systemSummaryHtml } = params;
  const stats = flattenCharacterSystemData(character.systemData.data);

  const approvalPresentation = {
    draft: { label: 'Rascunho', tone: 'neutral' as const },
    pending_approval: { label: 'Aguardando aprovação', tone: 'gold' as const },
    approved: { label: 'Aprovado', tone: 'success' as const },
    revision_requested: { label: 'Revisão solicitada', tone: 'caution' as const }
  }[character.approvalStatus];
  const visibilityLabel = {
    private: 'Privado',
    gms_only: 'Somente Mestres',
    campaign_party: 'Participantes'
  }[character.visibility];

  return `
    <article class="az-card az-character-card" aria-label="Ficha de ${escapeHtml(character.name)}">
      <div class="az-character-header">
        <div style="display: flex; gap: 0.85rem; align-items: center;">
          <div class="az-level-crest" title="Nível do personagem">
            <span>Nível</span>
            <strong>${character.level}</strong>
          </div>
          <div>
            <div class="az-meta-row" style="margin-bottom: 0.2rem;">
              ${renderBadge(campaignTitle, 'blue')}
              ${renderBadge(systemLabel, 'neutral')}
              ${renderBadge(approvalPresentation.label, approvalPresentation.tone)}
              ${renderBadge(visibilityLabel, 'violet', 'eye')}
              ${active ? renderBadge('Ativo nesta campanha', 'success', 'check') : ''}
            </div>
            <h2 style="margin-bottom: 0.15rem;">${escapeHtml(character.name)}</h2>
            <p style="font-size: 0.88rem; margin: 0;">${escapeHtml(character.concept)}</p>
          </div>
        </div>
        <div class="az-actions">
          ${renderBadge(editable ? 'Editável' : 'Somente leitura', editable ? 'success' : 'neutral', editable ? 'check' : 'lock')}
          <button
            type="button"
            class="az-btn az-btn--gold az-btn--sm"
            data-action="inspect-character"
            data-character-id="${escapeHtml(character.id)}"
          >
            ${renderIcon('sword', 14)}
            <span>Inspecionar Ficha</span>
          </button>
          ${showEditAction && editable ? `
            <button
              type="button"
              class="az-btn az-btn--secondary az-btn--sm"
              data-action="edit-character"
              data-character-id="${escapeHtml(character.id)}"
            >Editar ficha</button>
          ` : ''}
          ${canSelectActive && !active ? `
            <button
              type="button"
              class="az-btn az-btn--secondary az-btn--sm"
              data-action="select-active-character"
              data-campaign-id="${escapeHtml(character.campaignId)}"
              data-character-id="${escapeHtml(character.id)}"
            >Ativar nesta campanha</button>
          ` : ''}
          ${canClearActive ? `
            <button
              type="button"
              class="az-btn az-btn--secondary az-btn--sm"
              data-action="clear-active-character"
              data-campaign-id="${escapeHtml(character.campaignId)}"
            >Cancelar seleção</button>
          ` : ''}
        </div>
      </div>

      ${selectionNotice ? `<div class="az-notice" role="status">${renderBadge(active ? 'Seleção indisponível' : 'Seleção bloqueada', 'caution')}<span>${escapeHtml(selectionNotice)}</span></div>` : ''}

      ${systemSummaryHtml ?? renderStatGrid(stats)}

      <div class="az-meta-row" style="margin-bottom: 0;">
        ${renderBadge(`Autoridade: Portal`, 'gold', 'shield')}
        ${renderBadge(`${character.inventory.length} itens no inventário`, 'neutral', 'backpack')}
        ${
          character.foundryActorUuid
            ? renderBadge(`Foundry: ${character.foundryActorUuid}`, 'violet', 'plug')
            : renderBadge('Sem vínculo Foundry', 'neutral')
        }
      </div>
    </article>
  `;
}

export function renderQuestCard(quest: Quest): string {
  const completedCount = quest.objectives.filter((o) => o.completed).length;

  return `
    <li class="az-list-item">
      <div class="az-meta-row">
        ${renderBadge(quest.status, quest.status === 'active' ? 'gold' : 'neutral', 'flag')}
        ${renderBadge(quest.visibility, quest.visibility === 'gms_only' ? 'violet' : 'blue')}
      </div>
      <h4>${escapeHtml(quest.title)}</h4>
      <p style="font-size: 0.88rem;">${escapeHtml(quest.summary)}</p>
      ${renderResourceMeter({
        label: 'Objetivos concluídos',
        current: completedCount,
        max: Math.max(1, quest.objectives.length),
        tone: 'gold'
      })}
    </li>
  `;
}

export function renderNpcRow(npc: Npc): string {
  return `
    <li class="az-entity-row">
      <div>
        <div class="az-meta-row">
          ${renderBadge(`Modelo: ${npc.modelKind}`, npc.modelKind === 'complete' ? 'violet' : 'blue')}
          ${renderBadge(npc.visibility, npc.visibility === 'gms_only' ? 'gold' : 'success')}
        </div>
        <h4>${escapeHtml(npc.name)}</h4>
        <p style="font-size: 0.86rem; margin: 0;">${escapeHtml(npc.titleOrFaction)}</p>
      </div>
    </li>
  `;
}
