import { escapeHtml } from '../html.ts';
import { renderIcon, type IconName } from './icons.ts';

export type BadgeTone = 'neutral' | 'blue' | 'gold' | 'violet' | 'success' | 'caution';

const MODAL_FOCUSABLE_SELECTOR = [
  'a[href]',
  'area[href]',
  'button:not([disabled])',
  'input:not([disabled]):not([type="hidden"])',
  'select:not([disabled])',
  'textarea:not([disabled])',
  'iframe',
  '[tabindex]:not([tabindex="-1"])'
].join(',');

export interface ModalFocusReturnTarget {
  readonly action: string;
  readonly dataKey: string;
  readonly value: string;
}

interface ModalElementLike {
  readonly hidden?: boolean;
  readonly tabIndex: number;
  readonly dataset: Readonly<Record<string, string | undefined>>;
  hasAttribute(name: string): boolean;
  getAttribute(name: string): string | null;
  focus(): void;
}

interface ModalDialogLike extends ModalElementLike {
  querySelector(selector: string): ModalElementLike | null;
  querySelectorAll(selector: string): Iterable<ModalElementLike>;
  contains(node: unknown): boolean;
}

interface ModalRootLike {
  querySelectorAll(selector: string): Iterable<ModalElementLike>;
}

function getModalFocusableElements(dialog: ModalDialogLike): ModalElementLike[] {
  return Array.from(dialog.querySelectorAll(MODAL_FOCUSABLE_SELECTOR)).filter((element) =>
    !element.hidden &&
    !element.hasAttribute('disabled') &&
    element.getAttribute('aria-hidden') !== 'true' &&
    element.tabIndex >= 0
  );
}

export function focusInitialModalElement(dialogValue: object): void {
  const dialog = dialogValue as ModalDialogLike;
  const requested = dialog.querySelector('[data-modal-initial-focus]');
  const target = requested && !requested.hidden && !requested.hasAttribute('disabled')
    ? requested
    : getModalFocusableElements(dialog)[0] ?? dialog;
  target.focus();
}

export function trapModalTabFocus(
  dialogValue: object,
  event: { readonly shiftKey: boolean; preventDefault(): void },
  activeElement: object | null
): void {
  const dialog = dialogValue as ModalDialogLike;
  const focusableElements = getModalFocusableElements(dialog);
  if (!focusableElements.length) {
    event.preventDefault();
    dialog.focus();
    return;
  }

  const first = focusableElements[0]!;
  const last = focusableElements[focusableElements.length - 1]!;
  if (event.shiftKey && (activeElement === first || activeElement === dialog || !dialog.contains(activeElement))) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && (activeElement === last || !dialog.contains(activeElement))) {
    event.preventDefault();
    first.focus();
  }
}

export function restoreModalTriggerFocus(
  rootValue: object,
  target: ModalFocusReturnTarget | null
): boolean {
  if (!target) return false;
  const root = rootValue as ModalRootLike;
  const trigger = Array.from(root.querySelectorAll('[data-action]')).find((element) =>
    element.dataset['action'] === target.action && element.dataset[target.dataKey] === target.value
  );
  trigger?.focus();
  return Boolean(trigger);
}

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
  const descriptionAttributes = params.subtitle ? 'aria-describedby="az-modal-description"' : '';
  return `
    <div class="az-modal-backdrop" role="presentation" data-action="close-modal-backdrop">
      <div class="az-modal" role="dialog" aria-modal="true" aria-labelledby="az-modal-title" ${descriptionAttributes} tabindex="-1">
        <div class="az-modal-header">
          <div>
            <h2 id="az-modal-title" style="margin-bottom: 0.15rem;">${escapeHtml(params.title)}</h2>
            ${params.subtitle ? `<p id="az-modal-description" style="font-size: 0.85rem; margin: 0;">${escapeHtml(params.subtitle)}</p>` : ''}
          </div>
          <button
            type="button"
            class="az-btn az-btn--ghost az-btn--sm"
            data-action="close-modal"
            data-modal-initial-focus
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
