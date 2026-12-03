/** Article Translation page facade wiring DOM elements to ArticleRunController. */
const elements = {
  app: document.getElementById('article-app'),
  workspace: document.getElementById('article-workspace'),
  model: document.getElementById('model-select'),
  refreshModels: document.getElementById('refresh-models-button'),
  sourceLanguage: document.getElementById('source-language'),
  targetLanguage: document.getElementById('target-language'),
  swapLanguages: document.getElementById('swap-languages-button'),
  endpointSummary: document.getElementById('endpoint-summary'),
  promptStrategy: document.getElementById('prompt-strategy'),
  status: document.getElementById('status-banner'),
  source: document.getElementById('source-text'),
  sourceSummary: document.getElementById('source-summary'),
  progress: document.getElementById('progress-summary'),
  output: document.getElementById('translation-output'),
  renderedView: document.getElementById('rendered-view-button'),
  markdownView: document.getElementById('markdown-view-button'),
  layoutToggle: document.getElementById('layout-toggle-button'),
  clear: document.getElementById('clear-button'),
  copy: document.getElementById('copy-button'),
  download: document.getElementById('download-button'),
  stop: document.getElementById('stop-button'),
  resume: document.getElementById('resume-button'),
  translate: document.getElementById('translate-button'),
  help: document.getElementById('help-button'),
  options: document.getElementById('options-button')
};

const state = {
  settings: null,
  chunks: [],
  chunkMeta: [],
  translations: [],
  signature: null,
  hasCopied: false,
  runId: 0,
  running: false,
  controller: null,
  activeIndex: -1,
  viewMode: 'rendered',
  layoutMode: 'split',
  sourceSnapshot: ''
};

function escapeHtml(value) {
  const node = document.createElement('div');
  node.textContent = String(value || '');
  return node.innerHTML;
}

const controller = ArticleRunController.create(elements, state, {
  storageManager,
  settingsUtils: SettingsUtils,
  createInferenceService: (endpoint, model, endpointType) => new InferenceService(endpoint, model, endpointType),
  createChunkService: {
    strategy: (model, endpointType) => ArticleChunkTranslationService.strategy(model, endpointType),
    instance: (endpoint, model, endpointType) => new ArticleChunkTranslationService(endpoint, model, endpointType)
  },
  clipboard: clipboardUtils,
  view: ArticleResultView,
  markdownRenderer: ArticleMarkdownRenderer,
  utils: ArticleTranslationUtils,
  runState: ArticleRunState,
  documentRef: document,
  createBlob: (content, type) => new Blob([content], { type }),
  createObjectUrl: blob => URL.createObjectURL(blob),
  createLink: () => document.createElement('a'),
  revokeObjectUrl: url => URL.revokeObjectURL(url),
  now: () => new Date(),
  escapeHtml
});

document.addEventListener('DOMContentLoaded', () => {
  elements.source.addEventListener('input', controller.handleSourceInput);
  elements.translate.addEventListener('click', controller.startTranslation);
  elements.resume.addEventListener('click', controller.resumeTranslation);
  elements.stop.addEventListener('click', controller.stopTranslation);
  elements.clear.addEventListener('click', controller.clearWorkspace);
  elements.copy.addEventListener('click', controller.copyCompleted);
  elements.download.addEventListener('click', controller.downloadCompleted);
  elements.renderedView.addEventListener('click', () => controller.setViewMode('rendered'));
  elements.markdownView.addEventListener('click', () => controller.setViewMode('markdown'));
  elements.layoutToggle?.addEventListener('click', controller.toggleLayoutMode);
  elements.refreshModels.addEventListener('click', () => controller.refreshModels());
  elements.swapLanguages.addEventListener('click', controller.swapLanguages);
  elements.sourceLanguage.addEventListener('change', controller.handleLanguageChange);
  elements.targetLanguage.addEventListener('change', controller.handleLanguageChange);
  elements.model.addEventListener('change', controller.handleModelChange);
  elements.help?.addEventListener('click', () => chrome.tabs.create({ url: chrome.runtime.getURL('options/options.html#help-about') }));
  elements.options.addEventListener('click', () => chrome.runtime.openOptionsPage());
  window.addEventListener('beforeunload', controller.handleBeforeUnload);
  (async () => {
    if (typeof UiLocaleService !== 'undefined') {
      await UiLocaleService.init(UiI18n, document);
      UiLocaleService.onChanged((localeState) => {
        UiLocaleService.applyStateToI18n(localeState, UiI18n);
        controller.refreshUiLocale();
      });
    }
    await controller.initialize();
    if (typeof UiI18n !== 'undefined') UiI18n.translateDocument(document);
  })();
});
