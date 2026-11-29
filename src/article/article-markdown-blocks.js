/** Markdown block syntax detection and structural block parsing for Article Translation. */
const ArticleMarkdownBlocks = {
  trimBlankLines(lines = []) {
    let start = 0;
    let end = lines.length;
    while (start < end && !String(lines[start] || '').trim()) start += 1;
    while (end > start && !String(lines[end - 1] || '').trim()) end -= 1;
    return lines.slice(start, end).map(line => String(line || '').replace(/\s+$/, ''));
  },

  countIndent(line = '') {
    let count = 0;
    for (const ch of String(line)) {
      if (ch === ' ') count += 1;
      else if (ch === '\t') count += 4;
      else break;
    }
    return count;
  },

  matchFenceOpen(line = '', maxIndent = 3) {
    const raw = String(line || '');
    if (this.countIndent(raw) > maxIndent) return '';
    const match = raw.match(/^\s*(`{3,}|~{3,})(.*)$/);
    if (!match) return '';
    if (match[1][0] === '`' && match[2].includes('`')) return '';
    return match[1];
  },

  isFenceClose(line = '', marker = '') {
    const match = String(line || '').match(/^\s*(`{3,}|~{3,})\s*$/);
    return Boolean(marker && match && match[1][0] === marker[0] && match[1].length >= marker.length);
  },

  isFencedBlock(block = '') {
    return Boolean(this.matchFenceOpen(String(block || '').split('\n')[0] || ''));
  },

  isIndentedCodeLine(line = '') {
    return Boolean(String(line || '').trim()) && this.countIndent(line) >= 4;
  },

  isThematicBreak(line = '') {
    return this.countIndent(line) <= 3 && /^\s*([-*_])(?:\s*\1){2,}\s*$/.test(String(line || ''));
  },

  isAtxHeading(line = '') {
    return this.countIndent(line) <= 3 && /^\s*#{1,6}(?:\s|$)/.test(String(line || ''));
  },

  isSetextUnderline(line = '') {
    return this.countIndent(line) <= 3 && /^\s*(?:=+|-+)\s*$/.test(String(line || ''));
  },

  isBlockquoteLine(line = '') {
    return this.countIndent(line) <= 3 && /^\s*>/.test(String(line || ''));
  },

  stripInlineCodeAndEscapedPipes(line = '') {
    return String(line || '').replace(/`[^`]*`/g, 'code').replace(/\\\|/g, '');
  },

  hasUnescapedPipe(line = '') {
    return this.stripInlineCodeAndEscapedPipes(line).includes('|');
  },

  tableCells(line = '') {
    const cleaned = this.stripInlineCodeAndEscapedPipes(line).trim().replace(/^\|/, '').replace(/\|$/, '');
    return cleaned ? cleaned.split('|').map(cell => cell.trim()) : [];
  },

  isTableDelimiterLine(line = '') {
    if (!this.hasUnescapedPipe(line)) return false;
    const cells = this.tableCells(line);
    return cells.length > 0 && cells.every(cell => /^:?-+:?$/.test(cell));
  },

  isTableStart(lines = [], index = 0) {
    const header = String(lines[index] || '');
    const delimiter = String(lines[index + 1] || '');
    if (!header.trim() || !delimiter.trim()) return false;
    if (this.isBlockquoteLine(header) || this.matchFenceOpen(header) || this.isAtxHeading(header)) return false;
    if (!this.hasUnescapedPipe(header) || !this.isTableDelimiterLine(delimiter)) return false;
    return this.tableCells(header).length === this.tableCells(delimiter).length;
  },

  matchListItem(line = '') {
    const raw = String(line || '');
    if (this.isThematicBreak(raw)) return null;
    const match = raw.match(/^(\s*)([-+*]|\d{1,9}[.)])(?:\s+(.*))?$/);
    if (!match) return null;
    const marker = match[2];
    const kind = marker.length > 1 ? `ordered:${marker.at(-1)}` : `bullet:${marker}`;
    return { indent: this.countIndent(match[1]), kind, marker };
  },

  nextNonBlankIndex(lines, startIndex) {
    let index = startIndex;
    while (index < lines.length && !String(lines[index] || '').trim()) index += 1;
    return index;
  },

  parseBlocks(text = '') {
    const lines = String(text || '').replace(/\r\n?/g, '\n').split('\n');
    const blocks = [];
    let index = 0;

    while (index < lines.length) {
      if (!lines[index].trim()) {
        index += 1;
        continue;
      }

      const fence = this.matchFenceOpen(lines[index]);
      if (fence) {
        const slice = [lines[index]];
        index += 1;
        while (index < lines.length) {
          slice.push(lines[index]);
          const closed = this.isFenceClose(lines[index], fence);
          index += 1;
          if (closed) break;
        }
        blocks.push({ type: 'code', text: this.trimBlankLines(slice).join('\n') });
        continue;
      }

      if (this.isIndentedCodeLine(lines[index])) {
        const slice = [lines[index]];
        index += 1;
        while (index < lines.length) {
          if (this.isIndentedCodeLine(lines[index])) {
            slice.push(lines[index]);
            index += 1;
            continue;
          }
          if (!lines[index].trim()) {
            const nextIdx = this.nextNonBlankIndex(lines, index);
            if (nextIdx < lines.length && this.isIndentedCodeLine(lines[nextIdx])) {
              while (index < nextIdx) { slice.push(lines[index]); index += 1; }
              continue;
            }
          }
          break;
        }
        blocks.push({ type: 'code', text: this.trimBlankLines(slice).join('\n') });
        continue;
      }

      if (this.isTableStart(lines, index)) {
        const slice = [lines[index], lines[index + 1]];
        index += 2;
        while (index < lines.length) {
          const line = lines[index];
          if (!line.trim() || this.matchFenceOpen(line) || this.isAtxHeading(line) ||
              this.isBlockquoteLine(line) || this.isThematicBreak(line) || !this.hasUnescapedPipe(line)) {
            break;
          }
          slice.push(line);
          index += 1;
        }
        blocks.push({ type: 'table', text: this.trimBlankLines(slice).join('\n') });
        continue;
      }

      if (this.isBlockquoteLine(lines[index])) {
        const slice = [lines[index]];
        index += 1;
        while (index < lines.length) {
          const line = lines[index];
          if (!line.trim() || this.matchFenceOpen(line) || this.isAtxHeading(line) ||
              this.isThematicBreak(line) || this.isTableStart(lines, index)) {
            break;
          }
          const item = this.matchListItem(line);
          if (!this.isBlockquoteLine(line) && item && item.indent <= 3) break;
          slice.push(line);
          index += 1;
        }
        blocks.push({ type: 'blockquote', text: this.trimBlankLines(slice).join('\n') });
        continue;
      }

      const rootItem = this.matchListItem(lines[index]);
      if (rootItem && rootItem.indent <= 3) {
        const consumed = this.consumeListBlock(lines, index, rootItem);
        blocks.push({ type: 'list', text: consumed.text });
        index = consumed.nextIndex;
        continue;
      }

      if (this.isAtxHeading(lines[index])) {
        blocks.push({ type: 'heading', text: lines[index].trimEnd() });
        index += 1;
        continue;
      }

      if (this.isThematicBreak(lines[index])) {
        blocks.push({ type: 'paragraph', text: lines[index].trim() });
        index += 1;
        continue;
      }

      const slice = [lines[index]];
      index += 1;
      let isHeading = false;
      while (index < lines.length) {
        const line = lines[index];
        if (!line.trim()) break;
        if (this.isSetextUnderline(line)) {
          slice.push(line);
          index += 1;
          isHeading = true;
          break;
        }
        if (this.matchFenceOpen(line) || this.isTableStart(lines, index) || this.isBlockquoteLine(line) ||
            this.isAtxHeading(line) || this.isThematicBreak(line)) {
          break;
        }
        const item = this.matchListItem(line);
        if (item && item.indent <= 3) break;
        slice.push(line);
        index += 1;
      }
      blocks.push({ type: isHeading ? 'heading' : 'paragraph', text: this.trimBlankLines(slice).join('\n') });
    }

    return blocks;
  },

  isCodeOnlyChunk(text = '') {
    const blocks = this.parseBlocks(text);
    return blocks.length > 0 && blocks.every(block => block.type === 'code');
  },

  consumeListBlock(lines, startIndex, rootItem) {
    const slice = [lines[startIndex]];
    let index = startIndex + 1;
    let innerFence = '';
    const minContinuationIndent = rootItem.indent + 2;

    while (index < lines.length) {
      const line = lines[index];
      if (innerFence) {
        slice.push(line);
        if (this.isFenceClose(line, innerFence)) innerFence = '';
        index += 1;
        continue;
      }

      if (!line.trim()) {
        const nextIdx = this.nextNonBlankIndex(lines, index);
        if (nextIdx >= lines.length) break;
        const nextLine = lines[nextIdx];
        const nextItem = this.matchListItem(nextLine);
        const indentedChild = this.countIndent(nextLine) >= minContinuationIndent;
        const sameRootList = Boolean(!indentedChild && nextItem && nextItem.kind === rootItem.kind);
        if (!sameRootList && !indentedChild) break;
        while (index < nextIdx) { slice.push(lines[index]); index += 1; }
        continue;
      }

      const nestedFence = this.matchFenceOpen(line, 32);
      if (nestedFence && this.countIndent(line) >= minContinuationIndent) {
        innerFence = nestedFence;
        slice.push(line);
        index += 1;
        continue;
      }

      if (this.countIndent(line) < minContinuationIndent && (this.matchFenceOpen(line) || this.isThematicBreak(line) ||
          this.isAtxHeading(line) || this.isBlockquoteLine(line) || this.isTableStart(lines, index))) {
        break;
      }

      const nextItem = this.matchListItem(line);
      if (nextItem && nextItem.indent < minContinuationIndent && nextItem.kind !== rootItem.kind) break;

      slice.push(line);
      index += 1;
    }

    return { text: this.trimBlankLines(slice).join('\n'), nextIndex: index };
  }
};

globalThis.ArticleMarkdownBlocks = ArticleMarkdownBlocks;
