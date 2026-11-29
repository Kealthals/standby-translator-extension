/** TTS configuration helpers and Chrome TTS bridge used by the background worker. */
const TtsController = {
  normalizeRate(rate) {
    const parsedRate = parseFloat(rate);
    if (Number.isNaN(parsedRate)) return 0.9;
    return Math.min(Math.max(parsedRate, 0.5), 2.0);
  },

  availability(voices) {
    const list = Array.isArray(voices) ? voices : [];
    return { available: list.length > 0, voiceCount: list.length };
  },

  selectedVoiceName(voices, preferredVoiceName) {
    const preferred = String(preferredVoiceName || '').trim();
    return preferred && (voices || []).some(voice => voice.voiceName === preferred) ? preferred : '';
  },

  getVoices(tts) {
    return new Promise(resolve => {
      if (!tts?.getVoices) return resolve([]);
      tts.getVoices(voices => resolve(Array.isArray(voices) ? voices : []));
    });
  },

  stop(tts) {
    if (tts?.stop) tts.stop();
  },

  async getAvailability(tts) {
    return this.availability(await this.getVoices(tts));
  }
};

globalThis.TtsController = TtsController;
