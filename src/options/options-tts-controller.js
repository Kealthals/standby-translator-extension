const OptionsTtsController = {
  tr(key, params, fallback) {
    return globalThis.UiI18n ? globalThis.UiI18n.t(key, params) : fallback;
  },

  createActions(elements, state, deps) {
    return {
      updateTtsSpeedValue() {
        OptionsTtsController.updateSpeedValue(elements);
      },

      async loadTtsVoiceOptions(selectedVoiceName = '', sourceLang = '') {
        await OptionsTtsController.loadVoiceOptions(elements, selectedVoiceName, sourceLang, deps);
      },

      async updateTtsControlsState() {
        await OptionsTtsController.updateControls(elements, state, deps.sendMessage);
      },

      getRate(fallback = 0.9, min = 0.5, max = 2) {
        return OptionsFormUtils.number(elements.ttsSpeed.value, fallback, min, max, false);
      }
    };
  },

  updateSpeedValue(elements) {
    const parsed = parseFloat(elements.ttsSpeed.value);
    const safe = Number.isFinite(parsed) ? Math.min(Math.max(parsed, 0.5), 2) : 0.9;
    elements.ttsSpeedValue.textContent = `${safe.toFixed(1)}x`;
  },

  async loadVoiceOptions(elements, selectedVoiceName, sourceLang, deps) {
    const selected = String(selectedVoiceName || '');
    const autoLabel = OptionsTtsController.tr('options.ttsAutoDefault', {}, 'Auto (system default)');
    elements.ttsVoiceName.innerHTML = `<option value="">${autoLabel}</option>`;

    const appendMissingSelected = () => {
      const text = OptionsTtsController.tr('options.ttsVoiceUnavailable', { voice: selected }, `${selected} (not currently available)`);
      const opt = new deps.Option(text, selected);
      if (opt.dataset) opt.dataset.voiceUnavailable = 'true';
      elements.ttsVoiceName.appendChild(opt);
    };

    try {
      const response = await deps.sendMessage({ type: 'TTS_LIST_VOICES' });
      const voices = Array.isArray(response?.voices) ? response.voices : [];
      const sortedVoices = OptionsModelsTts.sortTtsVoices(voices, sourceLang);
      const hasSelectedVoice = selected
        ? sortedVoices.some((voice) => voice.voiceName === selected)
        : false;

      if (selected && !hasSelectedVoice) {
        appendMissingSelected();
      }
      sortedVoices.forEach((voice) => {
        const label = voice.lang ? `${voice.voiceName} - ${voice.lang}` : voice.voiceName;
        elements.ttsVoiceName.appendChild(new deps.Option(label, voice.voiceName));
      });

      elements.ttsVoiceName.value = selected || '';
    } catch (error) {
      deps.warn('Unable to load TTS voices:', error);
      if (selected) {
        appendMissingSelected();
        elements.ttsVoiceName.value = selected;
      }
    }
  },

  async updateControls(elements, state, sendMessage) {
    const checkId = ++state.checkId;
    const enabled = elements.enableTTS.checked;
    elements.autoReadOnTranslate.disabled = !enabled;
    elements.ttsSpeed.disabled = !enabled;
    elements.ttsVoiceName.disabled = !enabled;

    if (!enabled) {
      elements.autoReadOnTranslate.checked = false;
      elements.ttsAvailabilityStatus.textContent = OptionsTtsController.tr(
        'options.ttsDisabledHint',
        {},
        'Enable TTS to show speaker buttons and auto-read single-word translations.'
      );
      elements.ttsAvailabilityStatus.className = 'tts-availability-status';
      return;
    }

    elements.ttsAvailabilityStatus.textContent = OptionsTtsController.tr(
      'options.ttsChecking',
      {},
      'Checking system TTS voices...'
    );
    elements.ttsAvailabilityStatus.className = 'tts-availability-status';

    try {
      const response = await sendMessage({ type: 'TTS_GET_AVAILABILITY' });
      if (checkId !== state.checkId) {
        return;
      }

      if (!response || response.error) {
        elements.ttsAvailabilityStatus.textContent = OptionsTtsController.tr(
          'options.ttsCheckError',
          {},
          'Could not check system TTS availability.'
        );
        elements.ttsAvailabilityStatus.className = 'tts-availability-status warning';
        return;
      }

      OptionsTtsController.applyAvailability(elements, response);
    } catch {
      if (checkId !== state.checkId) {
        return;
      }

      elements.ttsAvailabilityStatus.textContent = OptionsTtsController.tr(
        'options.ttsCheckError',
        {},
        'Could not check system TTS availability.'
      );
      elements.ttsAvailabilityStatus.className = 'tts-availability-status warning';
    }
  },

  applyAvailability(elements, response) {
    if (response?.available) {
      const selectedOption = elements.ttsVoiceName.selectedOptions[0];
      const selectedVoiceUnavailable = elements.ttsVoiceName.value && (
        selectedOption?.dataset?.voiceUnavailable === 'true' ||
        selectedOption?.textContent.includes('not currently available')
      );
      const count = response.voiceCount;

      if (selectedVoiceUnavailable) {
        elements.ttsAvailabilityStatus.textContent = OptionsTtsController.tr(
          'options.ttsVoiceFallbackAuto',
          { count },
          `${count} system TTS voice${count === 1 ? '' : 's'} available. Selected voice is not currently available; Auto will be used.`
        );
        elements.ttsAvailabilityStatus.className = 'tts-availability-status warning';
      } else {
        elements.ttsAvailabilityStatus.textContent = OptionsTtsController.tr(
          'options.ttsVoicesAvailable',
          { count },
          `${count} system TTS voice${count === 1 ? '' : 's'} available.`
        );
        elements.ttsAvailabilityStatus.className = 'tts-availability-status available';
      }
    } else {
      elements.ttsAvailabilityStatus.textContent = OptionsTtsController.tr(
        'options.ttsNoneAvailable',
        {},
        'No system TTS voices are available. Speaker buttons will stay hidden.'
      );
      elements.ttsAvailabilityStatus.className = 'tts-availability-status warning';
    }
  }
};

globalThis.OptionsTtsController = OptionsTtsController;
