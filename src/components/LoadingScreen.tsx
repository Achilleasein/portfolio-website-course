import React, { useEffect, useState } from 'react';
import 'styles/loading-screen.css';

// Intro shown for 2 s on the first visit (the timer lives in index.tsx):
// types "yourname", then three dots that retype themselves.
//
// Every frame is computed from the time since mount (not from chained
// timeouts, which drift), so the animation always ends on "..." when the
// 2 s timer swaps in the site:
//   0 - 0.6 s  the name, 50 ms per character
//   0.6 s "."   0.8 s ".."   1.0 s "..."   1.2 s ""
//   1.4 s "."   1.6 s ".."   1.8 s "..." (held until the switch at 2 s)
const NAME = 'yourname';
const TYPE_MS = 50;
const NAME_DONE_MS = NAME.length * TYPE_MS; // 600
const DOT_MS = 200;
const DOT_STEPS = [1, 2, 3, 0, 1, 2, 3];

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function frameAt(elapsed: number) {
  const typed = Math.min(NAME.length, Math.floor(elapsed / TYPE_MS));
  if (elapsed < NAME_DONE_MS) return { typed, dots: 0 };
  const step = Math.floor((elapsed - NAME_DONE_MS) / DOT_MS);
  return { typed, dots: DOT_STEPS[Math.min(step, DOT_STEPS.length - 1)] };
}

const LoadingScreen: React.FC = () => {
  const [reduced] = useState(prefersReducedMotion);
  const [frame, setFrame] = useState(() => (reduced ? { typed: NAME.length, dots: 3 } : frameAt(0)));

  useEffect(() => {
    if (reduced) return;
    const start = performance.now();
    let raf = 0;
    const tick = () => {
      const next = frameAt(performance.now() - start);
      setFrame((f) => (f.typed === next.typed && f.dots === next.dots ? f : next));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [reduced]);

  return (
    <div className="loading-screen" role="status" aria-label="Loading">
      <p className="loading-text" aria-hidden="true">
        {NAME.slice(0, frame.typed)}
        <span className="loading-dots">{'.'.repeat(frame.dots)}</span>
        <span className="cursor" />
      </p>
    </div>
  );
};

export default LoadingScreen;
