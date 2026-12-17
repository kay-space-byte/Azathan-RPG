import assert from 'node:assert/strict';
import test from 'node:test';

import {
  focusInitialModalElement,
  renderModal,
  restoreModalTriggerFocus,
  trapModalTabFocus
} from '../src/app/ui/components.ts';

interface FakeElementState {
  readonly element: object;
  focusCount(): number;
}

function fakeElement(options: {
  readonly tabIndex?: number;
  readonly disabled?: boolean;
  readonly hidden?: boolean;
  readonly dataset?: Record<string, string>;
} = {}): FakeElementState {
  let focusCount = 0;
  const element = {
    tabIndex: options.tabIndex ?? 0,
    hidden: options.hidden ?? false,
    dataset: options.dataset ?? {},
    focus() { focusCount += 1; },
    hasAttribute(name: string) { return name === 'disabled' && (options.disabled ?? false); },
    getAttribute() { return null; }
  };
  return { element, focusCount: () => focusCount };
}

function fakeDialog(focusables: readonly object[], initial: object | null = null): object {
  const dialog = {
    querySelector(selector: string) {
      return selector === '[data-modal-initial-focus]' ? initial : null;
    },
    querySelectorAll() { return focusables; },
    contains(node: unknown) { return node === dialog || focusables.includes(node as object); },
    focus() {}
  };
  return dialog;
}

function fakeKeyEvent(shiftKey: boolean) {
  let wasPrevented = false;
  return {
    event: {
      shiftKey,
      preventDefault() { wasPrevented = true; }
    },
    prevented: () => wasPrevented
  };
}

test('renderModal mantém semântica acessível e prepara foco inicial', () => {
  const html = renderModal({
    title: 'Ficha de personagem',
    subtitle: 'Contos de Azathan',
    bodyHtml: '<p>Conteúdo</p>'
  });

  assert.match(html, /role="dialog"/);
  assert.match(html, /aria-modal="true"/);
  assert.match(html, /aria-labelledby="az-modal-title"/);
  assert.match(html, /aria-describedby="az-modal-description"/);
  assert.match(html, /data-modal-initial-focus/);
  assert.match(html, /tabindex="-1"/);
});

test('foca o controle inicial do modal e usa o diálogo como fallback', () => {
  const closeButton = fakeElement();
  const dialog = fakeDialog([closeButton.element], closeButton.element);
  focusInitialModalElement(dialog);
  assert.equal(closeButton.focusCount(), 1);

  let dialogFocusCount = 0;
  const emptyDialog = {
    querySelector() { return null; },
    querySelectorAll() { return []; },
    contains() { return false; },
    focus() { dialogFocusCount += 1; }
  };
  focusInitialModalElement(emptyDialog);
  assert.equal(dialogFocusCount, 1);
});

test('mantém Tab e Shift+Tab dentro dos limites focáveis do diálogo', () => {
  const first = fakeElement();
  const middle = fakeElement();
  const last = fakeElement();
  const dialog = fakeDialog([first.element, middle.element, last.element]);

  const forwardTab = fakeKeyEvent(false);
  trapModalTabFocus(dialog, forwardTab.event, last.element);
  assert.equal(forwardTab.prevented(), true);
  assert.equal(first.focusCount(), 1);

  const reverseTab = fakeKeyEvent(true);
  trapModalTabFocus(dialog, reverseTab.event, first.element);
  assert.equal(reverseTab.prevented(), true);
  assert.equal(last.focusCount(), 1);
});

test('retorna o foco ao disparador correspondente após fechar o modal', () => {
  const unrelated = fakeElement({ dataset: { action: 'inspect-character', characterId: 'other' } });
  const trigger = fakeElement({ dataset: { action: 'inspect-character', characterId: 'char-1' } });
  const root = {
    querySelectorAll() { return [unrelated.element, trigger.element]; }
  };

  const restored = restoreModalTriggerFocus(root, {
    action: 'inspect-character',
    dataKey: 'characterId',
    value: 'char-1'
  });

  assert.equal(restored, true);
  assert.equal(unrelated.focusCount(), 0);
  assert.equal(trigger.focusCount(), 1);
});
