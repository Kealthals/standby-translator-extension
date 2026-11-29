const OptionsSectionController = {
  setup(sections, deps) {
    Array.from(sections || []).forEach((section, index) => {
      const heading = section.querySelector('h2');

      if (!heading) {
        return;
      }

      const sectionId = section.dataset.sectionId || `section-${index + 1}`;
      const content = deps.document.createElement('div');
      content.className = 'settings-section-content';
      content.id = `settings-section-content-${sectionId}`;

      while (heading.nextSibling) {
        content.appendChild(heading.nextSibling);
      }

      section.appendChild(content);

      const title = heading.textContent.trim();
      const i18nKey = heading.getAttribute?.('data-i18n') || '';
      heading.removeAttribute?.('data-i18n');
      const spanAttr = i18nKey ? ` data-i18n="${deps.escapeHtml(i18nKey)}"` : '';
      const toggle = deps.document.createElement('button');
      toggle.type = 'button';
      toggle.className = 'section-toggle';
      toggle.id = `settings-section-toggle-${sectionId}`;
      toggle.setAttribute('aria-controls', content.id);
      toggle.innerHTML = `<span${spanAttr}>${deps.escapeHtml(title)}</span><span class="section-toggle-icon" aria-hidden="true"></span>`;

      content.setAttribute('role', 'region');
      content.setAttribute('aria-labelledby', toggle.id);

      heading.textContent = '';
      heading.appendChild(toggle);

      const expandedByDefault = section.dataset.expandedByDefault;
      const startsExpanded = expandedByDefault === 'true'
        ? true
        : expandedByDefault === 'false'
          ? false
          : !section.classList.contains('collapsed');
      OptionsSectionController.setExpanded(section, toggle, content, startsExpanded);

      toggle.addEventListener('click', () => {
        OptionsSectionController.setExpanded(section, toggle, content, toggle.getAttribute('aria-expanded') !== 'true');
      });
    });
  },

  setExpanded(section, toggle, content, expanded) {
    section.classList.toggle('collapsed', !expanded);
    toggle.setAttribute('aria-expanded', String(expanded));
    content.hidden = !expanded;
  },

  openFromHash(documentRef, rawHash = '') {
    const targetId = String(rawHash || '').replace(/^#/, '').trim();
    if (!targetId || !documentRef?.querySelector) return false;
    const section = documentRef.querySelector(`.settings-section[data-section-id="${targetId}"]`) ||
      documentRef.getElementById?.(targetId);
    if (!section) return false;
    const toggle = section.querySelector?.('.section-toggle');
    const content = section.querySelector?.('.settings-section-content');
    if (toggle && content) {
      OptionsSectionController.setExpanded(section, toggle, content, true);
    }
    section.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    return true;
  }
};

globalThis.OptionsSectionController = OptionsSectionController;
