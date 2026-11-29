const ContentSelectionUtils = {
  isTextInput(element) {
    if (!element) {
      return false;
    }

    const tagName = element.tagName;
    return tagName === 'TEXTAREA' ||
      (tagName === 'INPUT' && /^(text|search|url|tel|email)$/i.test(element.type || 'text'));
  },

  isPasswordInput(element) {
    return element?.tagName === 'INPUT' && String(element.type || '').toLowerCase() === 'password';
  },

  isSingleWordLikeText(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed || /[.!?。！？；;，,、\n\r]/.test(trimmed)) {
      return false;
    }

    if (/\s/.test(trimmed)) {
      return trimmed.split(/\s+/).filter(Boolean).length === 1;
    }

    return true;
  },

  selectionContainsTarget(target, activeElement, selection, NodeRef) {
    if (!target) {
      return false;
    }

    if (ContentSelectionUtils.isTextInput(activeElement)) {
      return activeElement === target || activeElement.contains(target);
    }

    if (!selection || selection.rangeCount === 0 || selection.isCollapsed) {
      return false;
    }

    const targetNode = target;
    return Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index))
      .some((range) => range.intersectsNode(targetNode));
  },

  selectedTextWithFormat(activeElement, selection, NodeRef) {
    if (ContentSelectionUtils.isPasswordInput(activeElement)) {
      return '';
    }

    if (ContentSelectionUtils.isTextInput(activeElement)) {
      const start = activeElement.selectionStart ?? 0;
      const end = activeElement.selectionEnd ?? 0;
      return activeElement.value.slice(start, end);
    }

    if (!selection || selection.rangeCount === 0) {
      return '';
    }

    const parts = [];
    for (let index = 0; index < selection.rangeCount; index += 1) {
      parts.push(ContentSelectionUtils.fragmentToFormattedText(selection.getRangeAt(index).cloneContents(), NodeRef));
    }

    return ContentSelectionUtils.normalizeFormattedSelection(parts.join('\n'));
  },

  fragmentToFormattedText(fragment, NodeRef) {
    let output = '';

    fragment.childNodes.forEach((node) => {
      output += ContentSelectionUtils.nodeToFormattedText(node, { listDepth: 0 }, NodeRef);
    });

    return output;
  },

  nodeToFormattedText(node, context, NodeRef) {
    if (node.nodeType === NodeRef.TEXT_NODE) {
      return node.textContent || '';
    }

    if (node.nodeType !== NodeRef.ELEMENT_NODE) {
      return '';
    }

    const tagName = node.tagName.toLowerCase();

    if (tagName === 'br') {
      return '\n';
    }

    let text = '';
    const isList = tagName === 'ul' || tagName === 'ol';
    const childContext = {
      ...context,
      listDepth: context.listDepth + (isList ? 1 : 0),
      listType: isList ? tagName : context.listType
    };

    let listIndex = 0;
    node.childNodes.forEach((child) => {
      let nextContext = childContext;

      if (isList && child.nodeType === NodeRef.ELEMENT_NODE && child.tagName.toLowerCase() === 'li') {
        listIndex += 1;
        nextContext = {
          ...childContext,
          listType: tagName,
          listIndex
        };
      }

      text += ContentSelectionUtils.nodeToFormattedText(child, nextContext, NodeRef);
    });

    if (tagName === 'li') {
      const indent = '  '.repeat(Math.max(0, context.listDepth - 1));
      const marker = context.listType === 'ol' ? `${context.listIndex || 1}.` : '-';
      return `\n${indent}${marker} ${ContentSelectionUtils.trimBoundaryLineBreaks(text)}`;
    }

    if (ContentSelectionUtils.isBlockElement(tagName)) {
      return `\n${ContentSelectionUtils.trimBoundaryLineBreaks(text)}\n`;
    }

    return text;
  },

  isBlockElement(tagName) {
    return [
      'address', 'article', 'aside', 'blockquote', 'dd', 'details', 'div', 'dl', 'dt',
      'fieldset', 'figcaption', 'figure', 'footer', 'form', 'h1', 'h2', 'h3', 'h4',
      'h5', 'h6', 'header', 'hr', 'main', 'nav', 'ol', 'p', 'pre', 'section', 'table',
      'tbody', 'td', 'tfoot', 'th', 'thead', 'tr', 'ul'
    ].includes(tagName);
  },

  normalizeFormattedSelection(text) {
    return text
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/^\n+|\n+$/g, '');
  },

  trimBoundaryLineBreaks(text) {
    return String(text || '').replace(/^[\r\n]+|[\r\n]+$/g, '');
  }
};

globalThis.ContentSelectionUtils = ContentSelectionUtils;
