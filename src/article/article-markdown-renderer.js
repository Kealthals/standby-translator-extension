/** Safe article Markdown rendering through locally bundled Marked and DOMPurify. */
const ArticleMarkdownRenderer = {
  ALLOWED_TAGS: [
    'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
    'p', 'br', 'hr', 'strong', 'em', 'b', 'i', 's', 'del',
    'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'a',
    'table', 'thead', 'tbody', 'tr', 'th', 'td'
  ],

  ALLOWED_ATTR: ['href', 'title', 'start', 'class', 'align'],

  render(markdown = '', dependencies = {}) {
    const markedApi = dependencies.marked || globalThis.marked;
    const purifier = dependencies.DOMPurify || globalThis.DOMPurify;
    const source = String(markdown || '').replace(/\r\n?/g, '\n');

    if (!markedApi?.parse || !purifier?.sanitize) {
      return this.renderFallback(source);
    }

    const parsed = markedApi.parse(source, {
      async: false,
      breaks: true,
      gfm: true,
      pedantic: false
    });

    return purifier.sanitize(parsed, {
      ALLOWED_TAGS: this.ALLOWED_TAGS,
      ALLOWED_ATTR: this.ALLOWED_ATTR,
      ALLOWED_URI_REGEXP: /^(?:(?:https?|mailto):)/i,
      ALLOW_DATA_ATTR: false,
      KEEP_CONTENT: true,
      RETURN_DOM: false,
      RETURN_DOM_FRAGMENT: false,
      SANITIZE_DOM: true
    });
  },

  renderFallback(text = '') {
    const escaped = this.escapeHtml(text).replace(/\n/g, '<br>');
    return escaped ? `<p>${escaped}</p>` : '';
  },

  escapeHtml(value) {
    return String(value ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
};

globalThis.ArticleMarkdownRenderer = ArticleMarkdownRenderer;
