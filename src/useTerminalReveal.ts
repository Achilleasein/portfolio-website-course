// useTerminalReveal.ts
//
// "Loading terminal" effect: whenever new content is rendered (first load,
// every route change, lazily loaded pages), its blocks appear one by one from
// top to bottom, like lines printed by a terminal.
//
// It works on the DOM rather than on each page, so new pages and articles get
// the effect automatically. A MutationObserver picks up content that arrives
// later (code-split routes), and every block is only ever revealed once.
import { useLayoutEffect, type RefObject } from 'react';

// Blocks revealed one at a time, in document order. Containers (cards) come
// before their contents, so a card is drawn first and its lines print into it.
const BLOCKS = [
  'nav', '.card', '.article-card', 'section', 'article header',
  'h1', 'h2', 'h3', 'p', 'li', 'img', 'pre', 'button',
  '.recaptcha-container', 'footer p',
].join(',');

const STEP_MS = 45; // time between two lines
const MAX_TOTAL_MS = 1100; // long pages are compressed to stay snappy
const MARK = 'tlRevealed';

function reveal(root: ParentNode) {
  const fresh = Array.from(root.querySelectorAll<HTMLElement>(BLOCKS)).filter(
    // Skip blocks already revealed, decorative elements (the circuit
    // background) and anything inside third-party widgets.
    (el) => !el.dataset[MARK] && !el.closest('[aria-hidden="true"], .recaptcha-container > *'),
  );
  if (fresh.length === 0) return;

  const step = Math.min(STEP_MS, MAX_TOTAL_MS / fresh.length);
  fresh.forEach((el, i) => {
    el.dataset[MARK] = '1';
    el.style.animationDelay = `${Math.round(i * step)}ms`;
    el.classList.add('tl-reveal');
    // Clean up afterwards so the class never interferes with other animations
    // or hover effects on the element.
    el.addEventListener(
      'animationend',
      (e: AnimationEvent) => {
        if (e.target !== el) return;
        el.classList.remove('tl-reveal');
        el.style.animationDelay = '';
      },
      { once: true },
    );
  });
}

export function useTerminalReveal(rootRef: RefObject<HTMLElement | null>) {
  useLayoutEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    reveal(root);

    // Batch everything React adds in one task into a single top-to-bottom pass.
    let scheduled = false;
    const observer = new MutationObserver((records) => {
      if (scheduled) return;
      if (!records.some((r) => Array.from(r.addedNodes).some((n) => n.nodeType === Node.ELEMENT_NODE))) return;
      scheduled = true;
      // Before paint, so new blocks never flash visible first.
      queueMicrotask(() => {
        scheduled = false;
        reveal(root);
      });
    });
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [rootRef]);
}
