import { escapeHtml } from '../html.ts';
import { renderIcon, type IconName } from './icons.ts';

export type BadgeTone = 'neutral' | 'blue' | 'gold' | 'violet' | 'success' | 'caution';

export function renderBadge(label: string, tone: BadgeTone = 'neutral', iconName?: IconName): string {
  const toneClass = tone === 'neutral' ? '' : `az-badge--${tone}`;
  const iconHtml = iconName ? renderIcon(iconName, 12) : '';
  return `<span class="az-badge ${toneClass}">${iconHtml}${escapeHtml(label)}</span>`;
}

export function renderSectionHeader(params: {
  readonly eyebrow?: string;
  readonly eyebrowIcon?: IconName;
  readonly title: string;
  readonly subtitle?: string;
  readonly actionHtml?: string;
}): string {
  const eyebrowHtml = params.eyebrow
    ? `<div class="az-section-eyebrow">
         ${params.eyebrowIcon ? renderIcon(params.eyebrowIcon, 13) : ''}
         <span>${escapeHtml(params.eyebrow)}</span>
       </div>`
    : '';

  return `
    <div class="az-section-header">
      <div>
        ${eyebrowHtml}
        <h1>${escapeHtml(params.title)}</h1>
        ${params.subtitle ? `<p>${escapeHtml(params.subtitle)}</p>` : ''}
      </div>
      ${params.actionHtml ?? ''}
    </div>
  `;
}

export function renderEmptyState(title: string, description: string, iconName: IconName = 'book'): string {
  return `
    <div class="az-card" style="text-align: center; padding: 2rem 1.25rem;">
      <div style="color: var(--az-gold-primary); margin-bottom: 0.5rem;">
        ${renderIcon(iconName, 26)}
      </div>
      <h3>${escapeHtml(title)}</h3>
      <p style="max-width: 48ch; margin: 0 auto;">${escapeHtml(description)}</p>
    </div>
  `;
}

export function renderModal(params: {
  readonly title: string;
  readonly subtitle?: string;
  readonly bodyHtml: string;
  readonly footerHtml?: string;
}): string {
  return `
    <div class="az-modal-backdrop" role="presentation" data-action="close-modal-backdrop">
      <div class="az-modal" role="dialog" aria-modal="true" aria-labelledby="az-modal-title">
        <div class="az-modal-header">
          <div>
            <h2 id="az-modal-title" style="margin-bottom: 0.15rem;">${escapeHtml(params.title)}</h2>
            ${params.subtitle ? `<p style="font-size: 0.85rem; margin: 0;">${escapeHtml(params.subtitle)}</p>` : ''}
          </div>
          <button
            type="button"
            class="az-btn az-btn--ghost az-btn--sm"
            data-action="close-modal"
            aria-label="Fechar janela"
          >
            ${renderIcon('close', 18)}
          </button>
        </div>
        <div class="az-modal-body">
          ${params.bodyHtml}
        </div>
        ${
          params.footerHtml
            ? `<div class="az-modal-header" style="border-top: 1px solid var(--az-border-subtle); border-bottom: 0;">
                 ${params.footerHtml}
               </div>`
            : ''
        }
      </div>
    </div>
  `;
}
