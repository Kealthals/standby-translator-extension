const OptionsNumericFields = {
  clampInput(element, parser, min, max) {
    const value = parser(element.value);

    if (Number.isNaN(value)) {
      return;
    }

    if (value < min) {
      element.value = min;
    }

    if (value > max) {
      element.value = max;
    }
  },

  bind(elements) {
    elements.requestTimeout.addEventListener('input', () => {
      OptionsNumericFields.clampInput(elements.requestTimeout, value => parseInt(value, 10), 1000, 60000);
    });

    elements.maxOutputTokens.addEventListener('input', () => {
      OptionsNumericFields.clampInput(elements.maxOutputTokens, value => parseInt(value, 10), 200, 8192);
    });

    elements.retryAttempts.addEventListener('input', () => {
      OptionsNumericFields.clampInput(elements.retryAttempts, value => parseInt(value, 10), 0, 3);
    });

    elements.temperature.addEventListener('input', () => {
      OptionsNumericFields.clampInput(elements.temperature, parseFloat, 0, 2);
    });

    elements.topP.addEventListener('input', () => {
      OptionsNumericFields.clampInput(elements.topP, parseFloat, 0, 1);
    });

    elements.topK.addEventListener('input', () => {
      OptionsNumericFields.clampInput(elements.topK, value => parseInt(value, 10), 1, 500);
    });
  }
};

globalThis.OptionsNumericFields = OptionsNumericFields;
