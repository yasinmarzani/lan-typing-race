/*
 * TypingRenderer: bilingual RTL/LTR character renderer.
 * - Uses pure inline <span> elements without position:relative/border/padding so Arabic/Persian
 *   contextual cursive joining and ligatures remain 100% intact in Chromium, Firefox, and Safari.
 * - Positions an independent floating .typing-caret element via Range/BoundingClientRect math,
 *   placing the caret on the right edge in RTL and the left edge in LTR.
 * - Highlights ZWNJ (U+200C) half-spaces cleanly when the cursor reaches them.
 */
(function (root) {
  "use strict";

  const STATE_CLASSES = ["untyped", "correct", "wrong"];
  const ZWNJ = "\u200C";

  class TypingRenderer {
    constructor(textEl, viewportEl) {
      this.textEl = textEl;
      this.viewportEl = viewportEl;
      this._chars = [];
      this._tokens = [];
      this._cursor = 0;
      this._direction = "ltr";
      this._caretVisible = false;

      // Ensure floating caret element exists inside viewport
      let caret = this.viewportEl.querySelector(".typing-caret");
      if (!caret) {
        caret = document.createElement("div");
        caret.className = "typing-caret";
        caret.setAttribute("aria-hidden", "true");
        this.viewportEl.appendChild(caret);
      }
      this._caret = caret;

      // Subtle floating badge shown only when cursor sits on a Persian half-space (ZWNJ)
      let zwnjIndicator = this.viewportEl.querySelector(".zwnj-indicator");
      if (!zwnjIndicator) {
        zwnjIndicator = document.createElement("div");
        zwnjIndicator.className = "zwnj-indicator";
        zwnjIndicator.hidden = true;
        zwnjIndicator.setAttribute("aria-hidden", "true");
        this.viewportEl.appendChild(zwnjIndicator);
      }
      this._zwnjIndicator = zwnjIndicator;

      this._onResize = () => this._updateCaretPosition();
      window.addEventListener("resize", this._onResize);
    }

    destroy() {
      window.removeEventListener("resize", this._onResize);
    }

    renderAll(engine) {
      this.textEl.textContent = "";
      this._chars = [];
      this._tokens = engine.tokens ? engine.tokens.slice() : Array.from(engine.text);
      this._direction = engine.direction || "ltr";
      this._cursor = engine.cursor || 0;

      const lang = engine.language || "en";
      this.textEl.dir = this._direction;
      this.textEl.lang = lang;
      this.textEl.classList.toggle("lang-fa", lang === "fa");
      this.textEl.classList.toggle("lang-en", lang !== "fa");
      this.viewportEl.dir = this._direction;

      const fragment = document.createDocumentFragment();
      let word = null;

      this._tokens.forEach((token, index) => {
        const span = document.createElement("span");
        const isZwnj = token === ZWNJ;
        span.className = `char ${engine.getCharState(index)}${isZwnj ? " char-zwnj" : ""}`;
        span.textContent = token;

        if (!word) {
          word = document.createElement("span");
          word.className = "word";
          fragment.appendChild(word);
        }

        word.appendChild(span);
        this._chars.push(span);

        if (token === " ") {
          word = null;
        }
      });

      this.textEl.appendChild(fragment);
      this.viewportEl.scrollTop = 0;
      this._updateCaretPosition();
      this._ensureCursorVisible();
    }

    setCaretVisible(visible) {
      this._caretVisible = Boolean(visible);
      this.textEl.classList.toggle("caret-on", this._caretVisible);
      this._caret.classList.toggle("visible", this._caretVisible);
      if (!this._caretVisible) {
        this._zwnjIndicator.hidden = true;
      } else {
        this._updateCaretPosition();
      }
    }

    apply(result) {
      if (Array.isArray(result.changes)) {
        result.changes.forEach(({ index, state }) => {
          const el = this._chars[index];
          if (!el) return;
          el.classList.remove(...STATE_CLASSES);
          el.classList.add(state);
        });
      }

      this._cursor = result.cursor;
      this._ensureCursorVisible();
      this._updateCaretPosition();
    }

    _getTokenRect(index) {
      const el = this._chars[index];
      if (!el) return null;

      // For zero-width characters like ZWNJ, measure using the adjacent visible character
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 || rect.height > 0) return rect;

      if (index > 0 && this._chars[index - 1]) {
        const prevRect = this._chars[index - 1].getBoundingClientRect();
        if (prevRect.height > 0) {
          const edgeX = this._direction === "rtl" ? prevRect.left : prevRect.right;
          return {
            left: edgeX,
            right: edgeX,
            top: prevRect.top,
            bottom: prevRect.bottom,
            width: 0,
            height: prevRect.height
          };
        }
      }
      if (index + 1 < this._chars.length) {
        const nextRect = this._chars[index + 1].getBoundingClientRect();
        if (nextRect.height > 0) {
          const edgeX = this._direction === "rtl" ? nextRect.right : nextRect.left;
          return {
            left: edgeX,
            right: edgeX,
            top: nextRect.top,
            bottom: nextRect.bottom,
            width: 0,
            height: nextRect.height
          };
        }
      }
      return rect;
    }

    _updateCaretPosition() {
      if (this._chars.length === 0) return;

      const atEnd = this._cursor >= this._chars.length;
      const targetIndex = atEnd ? this._chars.length - 1 : this._cursor;
      const rect = this._getTokenRect(targetIndex);
      if (!rect || rect.height === 0) return;

      const vpRect = this.viewportEl.getBoundingClientRect();
      let x;
      if (this._direction === "rtl") {
        // In RTL, typing advances right-to-left: start of char is rect.right, end is rect.left
        x = atEnd ? rect.left - vpRect.left : rect.right - vpRect.left;
      } else {
        // In LTR, typing advances left-to-right: start of char is rect.left, end is rect.right
        x = atEnd ? rect.right - vpRect.left : rect.left - vpRect.left;
      }

      const y = rect.top - vpRect.top + this.viewportEl.scrollTop;
      const caretHeight = Math.max(18, Math.round(rect.height * 0.84));
      const caretTop = Math.round(y + (rect.height - caretHeight) / 2);

      this._caret.style.height = `${caretHeight}px`;
      this._caret.style.transform = `translate3d(${Math.round(x) - 1}px, ${caretTop}px, 0)`;

      // Highlight ZWNJ requirement cleanly without overlapping text lines
      const onZwnj = !atEnd && this._tokens[targetIndex] === ZWNJ;
      this._caret.classList.toggle("caret-zwnj", onZwnj);
      this.viewportEl.dataset.onZwnj = onZwnj && this._caretVisible ? "true" : "false";
      if (this._zwnjIndicator) {
        this._zwnjIndicator.hidden = true;
      }
      const hintEl = document.getElementById("typing-hint");
      if (hintEl) {
        hintEl.classList.toggle("zwnj-active", Boolean(onZwnj && this._caretVisible));
      }
    }

    _ensureCursorVisible() {
      if (this._chars.length === 0) return;
      const idx = Math.min(this._cursor, this._chars.length - 1);
      const rect = this._getTokenRect(idx);
      if (!rect || rect.height === 0) return;

      const lineHeight = parseFloat(getComputedStyle(this.textEl).lineHeight) || rect.height || 34;
      const textTop = this.textEl.getBoundingClientRect().top;
      const line = Math.max(0, Math.round((rect.top - textTop) / lineHeight));
      const targetScroll = Math.max(0, (line - 1) * lineHeight);

      if (Math.abs(this.viewportEl.scrollTop - targetScroll) > 2) {
        this.viewportEl.scrollTop = targetScroll;
      }
    }
  }

  root.TypingRenderer = TypingRenderer;
})(window);
