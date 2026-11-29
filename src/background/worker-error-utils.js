/** User-facing error messages shared by background-worker workflows. */
const WorkerErrorUtils = {
  message(error) {
    const value = error?.message || String(error);
    const normalized = value.toLowerCase();
    if (normalized.includes('failed to fetch') || normalized.includes('networkerror')) {
      return 'Cannot connect to the local inference server. Please ensure Ollama or llama-server is running on your machine.';
    }
    if (normalized.includes('timed out')) {
      return 'Translation request timed out. The model might be too slow or busy.';
    }
    if (normalized.includes('404')) {
      return 'Model not found. Please check your model name in settings.';
    }
    return `Translation failed: ${value}`;
  }
};

globalThis.WorkerErrorUtils = WorkerErrorUtils;
