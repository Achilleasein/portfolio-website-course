// A small Markdown renderer for the dashboard's Handbook (docs/OPERATIONS.md).
//
// It supports what the docs use: headings, paragraphs, ordered and unordered
// lists (with indented continuation lines), tables, fenced code blocks, and
// inline `code`, **bold**, [links](https://...) and bare https:// URLs.
// It builds React elements and never inserts HTML, so the text can't inject
// markup.
import React from 'react';
import CodeBlock from 'components/CodeBlock';

const INLINE = /(`[^`]+`)|(\*\*[^*]+\*\*)|(\[[^\]]+\]\((?:https?:\/\/|\/)[^)\s]+\))|(https:\/\/[^\s|)<>]+[^\s|)<>.,;:])/g;

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  const external = href.startsWith('http');
  return (
    <a href={href} className="a-inline-href" {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
      {children}
      {external && <span className="visually-hidden"> (opens in a new tab)</span>}
    </a>
  );
}

export function inline(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    const [token] = m;
    if (m[1]) out.push(<code key={i}>{token.slice(1, -1)}</code>);
    else if (m[2]) out.push(<strong key={i}>{inline(token.slice(2, -2))}</strong>);
    else if (m[3]) {
      const [, label, href] = /^\[([^\]]+)\]\(([^)]+)\)$/.exec(token)!;
      out.push(<ExternalLink key={i} href={href}>{inline(label)}</ExternalLink>);
    } else out.push(<ExternalLink key={i} href={token}>{token.replace(/^https:\/\//, '')}</ExternalLink>);
    last = i + token.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (row: string) =>
  row
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((c) => c.trim());

const LIST_ITEM = /^(\s*)(-|\d+\.)\s+(.*)$/;

/** Renders Markdown text as React elements. Headings start one level below `h1`. */
const Markdown: React.FC<{ text: string }> = ({ text }) => {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  const blocks: React.ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const key = blocks.length;

    if (line.trim() === '') {
      i++;
      continue;
    }

    // Fenced code block
    if (line.trimStart().startsWith('```')) {
      const indent = line.length - line.trimStart().length;
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trimStart().startsWith('```')) code.push(lines[i++].slice(indent));
      i++; // closing fence
      blocks.push(<CodeBlock key={key} code={code.join('\n')} />);
      continue;
    }

    // Heading: "#" becomes h2, since the page already has its h1
    const h = /^(#{1,4})\s+(.*)$/.exec(line);
    if (h) {
      const level = Math.min(6, h[1].length + 1);
      blocks.push(React.createElement(`h${level}`, { key }, inline(h[2])));
      i++;
      continue;
    }

    // Table: header, separator, rows
    if (line.trim().startsWith('|') && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? '')) {
      const head = cells(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
      blocks.push(
        <div key={key} className="md-table-wrap">
          <table className="db-table md-table">
            <thead>
              <tr>{head.map((c, j) => <th key={j} scope="col">{inline(c)}</th>)}</tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri}>{r.map((c, j) => <td key={j}>{inline(c)}</td>)}</tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // List: items plus their indented continuation lines and code blocks
    const first = LIST_ITEM.exec(line);
    if (first) {
      const ordered = first[2] !== '-';
      const items: React.ReactNode[][] = [];
      while (i < lines.length) {
        const m = LIST_ITEM.exec(lines[i]);
        if (m && m[1].length === 0) {
          items.push([m[3]]);
          i++;
        } else if (lines[i].startsWith('  ') && items.length > 0) {
          const item = items[items.length - 1];
          if (lines[i].trimStart().startsWith('```')) {
            const indent = lines[i].length - lines[i].trimStart().length;
            const code: string[] = [];
            i++;
            while (i < lines.length && !lines[i].trimStart().startsWith('```')) code.push(lines[i++].slice(indent));
            i++;
            item.push(<CodeBlock key={`c${i}`} code={code.join('\n')} />);
          } else {
            const last = item[item.length - 1];
            if (typeof last === 'string') item[item.length - 1] = `${last} ${lines[i].trim()}`;
            else item.push(lines[i].trim());
            i++;
          }
        } else break;
      }
      const children = items.map((parts, j) => (
        <li key={j}>{parts.map((p, k) => (typeof p === 'string' ? <React.Fragment key={k}>{inline(p)}</React.Fragment> : p))}</li>
      ));
      blocks.push(ordered ? <ol key={key}>{children}</ol> : <ul key={key}>{children}</ul>);
      continue;
    }

    // Paragraph: consecutive plain lines
    const para: string[] = [];
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,4}\s|```|\s*\|)/.test(lines[i]) &&
      !LIST_ITEM.test(lines[i])
    ) {
      para.push(lines[i++].trim());
    }
    if (para.length === 0) para.push(lines[i++].trim()); // e.g. a lone "|" line: show it as text
    blocks.push(<p key={key}>{inline(para.join(' '))}</p>);
  }

  return <>{blocks}</>;
};

export default Markdown;
