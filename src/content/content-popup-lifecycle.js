const ContentPopupLifecycle = {
  bindActions(popup, deps) {
    const closeBtn = popup.querySelector('.standby-close-btn');
    if (closeBtn) {
      closeBtn.addEventListener('click', () => deps.removeCurrentPopup({ clearText: true }));
    }

    const forceBtn = popup.querySelector('.standby-force-btn');
    if (forceBtn && deps.currentText()) {
      forceBtn.addEventListener('click', () => {
        deps.sendMessage({
          type: 'FORCE_TRANSLATION',
          text: deps.currentText()
        });
      });
    }

    const copyBtn = popup.querySelector('.standby-copy-btn');
    if (copyBtn) {
      copyBtn.disabled = !popup._standbyCopyText;
      copyBtn.addEventListener('click', async () => {
        await deps.copyText(popup._standbyCopyText, copyBtn);
      });
    }

    popup.querySelectorAll('[data-tts-target]').forEach((button) => {
      button.addEventListener('click', (event) => {
        event.preventDefault();
        event.stopPropagation();
        deps.speakTts(popup, button.dataset.ttsTarget);
      });
    });
  },

  scheduleOutsideClick({ setTimer, documentRef, handler, delayMs = 100 }) {
    return setTimer(() => {
      documentRef.addEventListener('click', handler);
    }, delayMs);
  },

  animateIn({ requestFrame, popup }) {
    return requestFrame(() => {
      popup.classList.add('standby-popup-visible');
    });
  },

  shouldCloseForOutsideClick(currentPopup, event) {
    return Boolean(currentPopup && !currentPopup.contains(event.target));
  },

  remove({ state, clearText, clearTimer, cancelFrame, documentRef, outsideClickHandler }) {
    if (state.outsideClickTimer !== null && state.outsideClickTimer !== undefined) {
      clearTimer(state.outsideClickTimer);
      state.outsideClickTimer = null;
    }
    if (state.popupAnimationFrame !== null && state.popupAnimationFrame !== undefined) {
      cancelFrame(state.popupAnimationFrame);
      state.popupAnimationFrame = null;
    }
    documentRef.removeEventListener('click', outsideClickHandler);

    if (state.currentPopup) {
      state.currentPopup.remove();
      state.currentPopup = null;
    }

    if (clearText) {
      state.currentText = null;
    }
  }
};

globalThis.ContentPopupLifecycle = ContentPopupLifecycle;
