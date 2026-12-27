import React from 'react';
import 'styles/elements/terminal-frame.css';

/**
 * Shows content (usually an image) inside a terminal window, matching the
 * terminal header on the landing page:
 *
 *   <TerminalFrame command="feh photo.jpg" caption="A caption">
 *     <img src={...} alt="..." />
 *   </TerminalFrame>
 *
 * `command` is printed after a prompt above the content, as if the terminal
 * had opened it. `caption` (optional) is the figure's visible caption. The
 * window buttons are decoration only.
 */
interface TerminalFrameProps {
  command: string;
  title?: string; // title bar text
  caption?: React.ReactNode;
  children: React.ReactNode;
}

const TerminalFrame: React.FC<TerminalFrameProps> = ({
  command,
  title = 'you@demo: ~',
  caption,
  children,
}) => (
  <figure className="terminal-frame">
    <div className="tf-titlebar" aria-hidden="true">
      <span className="tf-dot" />
      <span className="tf-title">{title}</span>
      <span className="tf-controls">─ □ ✕</span>
    </div>
    <div className="tf-body">
      <div className="tf-prompt" aria-hidden="true">
        <span className="tf-user">yourname</span>
        <span className="tf-host">@demo</span>
        <span className="tf-sep">:</span>
        <span className="tf-path">~</span>
        <span className="tf-sep">$ </span>
        {command}
      </div>
      <div className="tf-content">{children}</div>
    </div>
    {caption && <figcaption className="tf-caption">{caption}</figcaption>}
  </figure>
);

export default TerminalFrame;
