/** Markdown block-level splitting and inline-span-safe prose breaking for Article Translation. */
const ArticleChunkSplitter = {
  blocks() {
    return globalThis.ArticleMarkdownBlocks;
  },

  splitTableBlock(text, firstBudget, fullLimit) {
    const lines = String(text || '').split('\n');
    if (lines.length <= 2 || text.length <= firstBudget) {
      return [{ text, tableContinuation: false }];
    }

    const headerLines = [lines[0], lines[1]];
    const slices = [];
    let currentLines = [...headerLines];
    let isContinuation = false;
    let budget = firstBudget;

    for (const row of lines.slice(2)) {
      const candidateLength = currentLines.join('\n').length + 1 + row.length;
      if (currentLines.length > 2 && candidateLength > budget) {
        slices.push({ text: currentLines.join('\n'), tableContinuation: isContinuation });
        currentLines = [...headerLines, row];
        isContinuation = true;
        budget = fullLimit;
      } else {
        currentLines.push(row);
      }
    }
    slices.push({ text: currentLines.join('\n'), tableContinuation: isContinuation });
    return slices;
  },

  extractTopLevelListItems(text) {
    const b = this.blocks();
    const lines = String(text || '').split('\n');
    const firstItem = b.matchListItem(lines[0] || '');
    const rootIndent = firstItem ? firstItem.indent : 0;
    const rawItems = [];
    let current = [];
    let innerFence = '';

    for (const line of lines) {
      if (innerFence) {
        current.push(line);
        if (b.isFenceClose(line, innerFence)) innerFence = '';
        continue;
      }
      const fence = b.matchFenceOpen(line, 32);
      if (fence) {
        innerFence = fence;
        current.push(line);
        continue;
      }
      const item = b.matchListItem(line);
      if (item && item.indent <= rootIndent && current.length) {
        rawItems.push(current);
        current = [line];
      } else {
        current.push(line);
      }
    }
    if (current.length) rawItems.push(current);

    return rawItems.map((itemLines, idx) => {
      const hadBlankTail = idx < rawItems.length - 1 && !String(itemLines.at(-1) || '').trim();
      return { text: b.trimBlankLines(itemLines).join('\n'), separator: hadBlankTail ? '\n\n' : '\n' };
    });
  },

  splitOversizedListItem(itemText, limit) {
    const b = this.blocks();
    const lines = String(itemText || '').split('\n');
    if (lines.length <= 1) return this.splitOversizedBlock(itemText, limit);
    const subPieces = [];
    let current = [lines[0]];
    let innerFence = b.matchFenceOpen(lines[0], 32);

    for (const line of lines.slice(1)) {
      if (innerFence) {
        current.push(line);
        if (b.isFenceClose(line, innerFence)) innerFence = '';
        continue;
      }
      const fence = b.matchFenceOpen(line, 32);
      if (fence) innerFence = fence;
      const startsSubUnit = !line.trim() || Boolean(b.matchListItem(line));
      const candidate = `${current.join('\n')}\n${line}`;
      if (startsSubUnit && candidate.length > limit && b.trimBlankLines(current).length) {
        subPieces.push(b.trimBlankLines(current).join('\n'));
        current = line.trim() ? [line] : [];
      } else {
        current.push(line);
      }
    }
    if (b.trimBlankLines(current).length) subPieces.push(b.trimBlankLines(current).join('\n'));

    return subPieces.flatMap(piece => (
      piece.length <= limit || piece.includes('```') || piece.includes('~~~')
        ? [piece]
        : this.splitOversizedBlock(piece, limit)
    ));
  },

  splitListBlock(text, firstBudget, fullLimit) {
    if (text.length <= firstBudget) return [{ text, tableContinuation: false }];
    const items = this.extractTopLevelListItems(text);
    const slices = [];
    let current = '';
    let prevSeparator = '\n';
    let budget = firstBudget;

    const flush = () => {
      if (current) slices.push({ text: current, tableContinuation: false });
      current = '';
      budget = fullLimit;
    };

    for (const item of items) {
      const candidate = current ? `${current}${prevSeparator}${item.text}` : item.text;
      if (candidate.length <= budget) {
        current = candidate;
        prevSeparator = item.separator;
        continue;
      }
      flush();
      if (item.text.length <= fullLimit) {
        current = item.text;
        prevSeparator = item.separator;
      } else {
        for (const piece of this.splitOversizedListItem(item.text, fullLimit)) {
          slices.push({ text: piece, tableContinuation: false });
        }
      }
    }
    flush();
    return slices;
  },

  splitBlockquoteBlock(text, firstBudget, fullLimit) {
    if (text.length <= firstBudget) return [{ text, tableContinuation: false }];
    const paragraphs = [];
    let currentLines = [];
    for (const line of String(text || '').split('\n')) {
      if (/^\s*>\s*$/.test(line)) {
        if (currentLines.length) paragraphs.push(currentLines.join('\n'));
        currentLines = [];
      } else {
        currentLines.push(line);
      }
    }
    if (currentLines.length) paragraphs.push(currentLines.join('\n'));

    const slices = [];
    let current = '';
    let budget = firstBudget;
    const flush = () => {
      if (current) slices.push({ text: current, tableContinuation: false });
      current = '';
      budget = fullLimit;
    };

    for (const para of paragraphs) {
      const candidate = current ? `${current}\n>\n${para}` : para;
      if (candidate.length <= budget) {
        current = candidate;
        continue;
      }
      flush();
      if (para.length <= fullLimit) {
        current = para;
      } else {
        for (const piece of this.splitOversizedBlock(para, fullLimit)) {
          slices.push({ text: /^\s*>/.test(piece) ? piece : `> ${piece}`, tableContinuation: false });
        }
      }
    }
    flush();
    return slices;
  },

  collectInlineSpanRanges(text, maxScan) {
    const end = Math.min(text.length, maxScan);
    const ranges = [];
    let index = 0;

    while (index < end) {
      if (text[index] === '\\') {
        index += 2;
        continue;
      }
      if (text[index] === '`') {
        let ticks = 1;
        while (text[index + ticks] === '`') ticks += 1;
        const marker = '`'.repeat(ticks);
        const close = text.indexOf(marker, index + ticks);
        if (close !== -1 && !text.slice(index, close).includes('\n\n')) {
          ranges.push([index + 1, close + ticks - 1]);
          index = close + ticks;
          continue;
        }
        index += ticks;
        continue;
      }
      if (text[index] === '[') {
        const closeBracket = text.indexOf('](', index + 1);
        if (closeBracket !== -1 && !text.slice(index + 1, closeBracket).includes('\n')) {
          const closeParen = text.indexOf(')', closeBracket + 2);
          if (closeParen !== -1 && !text.slice(closeBracket + 2, closeParen).includes('\n')) {
            ranges.push([index + 1, closeParen]);
            index = closeParen + 1;
            continue;
          }
        }
      }
      index += 1;
    }
    return ranges;
  },

  findBreakPosition(text, limit) {
    const minimum = Math.floor(limit * 0.55);
    const spans = this.collectInlineSpanRanges(text, limit + 250);
    const isSafe = pos => !spans.some(([start, end]) => pos >= start && pos <= end);

    const search = (respectSpans) => {
      for (let index = limit; index >= minimum; index -= 1) {
        if (respectSpans && !isSafe(index)) continue;
        if (text[index - 1] === '\n') return index;
      }
      for (let index = limit; index >= minimum; index -= 1) {
        if (respectSpans && !isSafe(index)) continue;
        const ch = text[index - 1];
        if (!/[.!?。！？；;:]/u.test(ch)) continue;
        if (ch === ':' && text[index] === '/') continue;
        if (ch === '.' && /\w/.test(text[index - 2] || '') && /\w/.test(text[index] || '')) continue;
        return index;
      }
      for (let index = limit; index >= minimum; index -= 1) {
        if (respectSpans && !isSafe(index)) continue;
        if (/\s/u.test(text[index - 1])) return index - 1 || index;
      }
      return 0;
    };

    return search(true) || search(false) || limit;
  },

  splitOversizedBlock(block, limit, firstBudget = limit) {
    const pieces = [];
    let remaining = String(block || '').replace(/^\n+|\n+$/g, '').trimEnd();
    let budget = firstBudget;
    while (remaining.length > budget) {
      const cut = this.findBreakPosition(remaining, budget);
      pieces.push(remaining.slice(0, cut).trimEnd());
      remaining = remaining.slice(cut).replace(/^[ \t]+/, '').replace(/^\n+/, '');
      budget = limit;
    }
    if (remaining) pieces.push(remaining);
    return pieces;
  },

  splitBlockByType(block, firstBudget, fullLimit) {
    if (block.type === 'code') return [{ text: block.text, tableContinuation: false }];
    if (block.type === 'table') return this.splitTableBlock(block.text, firstBudget, fullLimit);
    if (block.type === 'list') return this.splitListBlock(block.text, firstBudget, fullLimit);
    if (block.type === 'blockquote') return this.splitBlockquoteBlock(block.text, firstBudget, fullLimit);
    return this.splitOversizedBlock(block.text, fullLimit, firstBudget)
      .map(piece => ({ text: piece, tableContinuation: false }));
  }
};

globalThis.ArticleChunkSplitter = ArticleChunkSplitter;
