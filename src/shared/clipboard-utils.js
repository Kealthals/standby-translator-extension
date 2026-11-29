/**
 * Shared clipboard helpers for extension UI surfaces.
 */

const clipboardUtils = globalThis.__standbyClipboardUtils || (globalThis.__standbyClipboardUtils = {
  async copyTranslationText(text, button) {
    return this.copyText(text, button, {
      successLabel: globalThis.UiI18n ? globalThis.UiI18n.t('common.copied') : 'Copied',
      failureLabel: globalThis.UiI18n ? globalThis.UiI18n.t('common.copyFailed') : 'Copy failed'
    });
  },

  async copyText(text, button, options = {}) {
    const {
      successLabel = 'Copied',
      failureLabel = 'Copy failed'
    } = options;

    if (!text) {
      return;
    }

    try {
      await this.writeText(text);
      this.setButtonState(button, successLabel);
    } catch (error) {
      console.warn('Could not copy text:', error);
      this.setButtonState(button, failureLabel);
    }
  },

  async writeText(text) {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return;
      } catch (error) {
        console.warn('Clipboard API failed, trying fallback copy:', error);
      }
    }

    const selectionState = this.captureSelectionState();
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();

    try {
      if (!document.execCommand('copy')) {
        throw new Error('Copy command was rejected');
      }
    } finally {
      textarea.remove();
      this.restoreSelectionState(selectionState);
    }
  },

  captureSelectionState() {
    const activeElement = document.activeElement;
    const selection = window.getSelection?.();
    const ranges = [];

    if (selection) {
      for (let index = 0; index < selection.rangeCount; index += 1) {
        ranges.push(selection.getRangeAt(index).cloneRange());
      }
    }

    const textSelection = this.getTextControlSelection(activeElement);

    return {
      activeElement,
      ranges,
      textSelection
    };
  },

  restoreSelectionState(selectionState) {
    if (!selectionState) {
      return;
    }

    const { activeElement, ranges, textSelection } = selectionState;

    if (activeElement?.isConnected && typeof activeElement.focus === 'function') {
      try {
        activeElement.focus({ preventScroll: true });
      } catch {
        activeElement.focus();
      }
    }

    if (textSelection && activeElement?.isConnected && typeof activeElement.setSelectionRange === 'function') {
      activeElement.setSelectionRange(
        textSelection.selectionStart,
        textSelection.selectionEnd,
        textSelection.selectionDirection
      );
      return;
    }

    const selection = window.getSelection?.();
    if (!selection || ranges.length === 0) {
      return;
    }

    selection.removeAllRanges();
    ranges.forEach((range) => {
      selection.addRange(range);
    });
  },

  getTextControlSelection(element) {
    if (!element || typeof element.selectionStart !== 'number' || typeof element.selectionEnd !== 'number') {
      return null;
    }

    return {
      selectionStart: element.selectionStart,
      selectionEnd: element.selectionEnd,
      selectionDirection: element.selectionDirection || 'none'
    };
  },

  setButtonState(button, label, resetDelay = 1400) {
    if (!button) {
      return;
    }

    const originalLabel = button.dataset.originalLabel || button.textContent;
    button.dataset.originalLabel = originalLabel;
    button.textContent = label;

    setTimeout(() => {
      if (button.isConnected) {
        button.textContent = originalLabel;
      }
    }, resetDelay);
  }
});
