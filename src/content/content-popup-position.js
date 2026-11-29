const ContentPopupPosition = {
  hasUsableRect(rect) {
    return Boolean(rect && (rect.width > 0 || rect.height > 0));
  },

  coordinates(anchorRect, popupRect, viewport, scroll, margin = 10, offset = 10) {
    let top = anchorRect.bottom + offset;
    let left = anchorRect.left;

    if (left + popupRect.width > viewport.width - margin) {
      left = viewport.width - popupRect.width - margin;
    }

    if (left < margin) {
      left = margin;
    }

    if (top + popupRect.height > viewport.height - margin) {
      const topAbove = anchorRect.top - popupRect.height - offset;
      top = topAbove >= margin ? topAbove : margin;
    }

    if (top < margin) {
      top = margin;
    }

    return {
      top: top + scroll.y,
      left: left + scroll.x
    };
  },

  apply(popup, anchorRect, viewport, scroll) {
    const popupRect = popup.getBoundingClientRect();
    const position = ContentPopupPosition.coordinates(anchorRect, popupRect, viewport, scroll);
    popup.style.top = `${position.top}px`;
    popup.style.left = `${position.left}px`;
    return position;
  }
};

globalThis.ContentPopupPosition = ContentPopupPosition;
