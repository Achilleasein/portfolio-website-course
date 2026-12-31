import React, { useEffect, useRef, useState } from 'react';

/**
 * A code block with a copy button, for articles:
 *
 *   <CodeBlock code={`$ ssh-keygen -t rsa -b 4096`} />
 *
 * For terminal sessions (lines starting with "$ "), the button copies only
 * the commands, without the "$ " prompt or the program's output, so the
 * result can be pasted straight into a shell. Anything else is copied as is.
 */
export function textToCopy(code: string): string {
  const lines = code.split('\n');
  const commands = lines.filter((l) => l.startsWith('$ '));
  return commands.length > 0 ? commands.map((l) => l.slice(2)).join('\n') : code;
}

async function copy(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // Older browsers, or the Clipboard API blocked: fall back to a selection.
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  }
}

const CodeBlock: React.FC<{ code: string }> = ({ code }) => {
  const [state, setState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const handleCopy = async () => {
    setState((await copy(textToCopy(code))) ? 'copied' : 'failed');
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 2000);
  };

  return (
    <div className="code-block">
      {/* Focusable, so long lines can be scrolled with the keyboard */}
      <pre tabIndex={0}>
        <code>{code}</code>
      </pre>
      <button type="button" className="copy-button" onClick={handleCopy} data-copied={state === 'copied'}>
        {state === 'copied' ? 'Copied' : state === 'failed' ? 'Press Ctrl+C' : 'Copy'}
        <span className="visually-hidden"> code</span>
      </button>
      {/* Announces the result to screen readers */}
      <span className="visually-hidden" role="status">
        {state === 'copied' ? 'Copied to the clipboard' : state === 'failed' ? 'Copying failed' : ''}
      </span>
    </div>
  );
};

export default CodeBlock;
