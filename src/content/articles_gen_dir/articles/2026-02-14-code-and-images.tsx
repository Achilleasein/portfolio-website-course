import React from 'react';
import CodeBlock from 'components/CodeBlock';
import TerminalFrame from 'components/TerminalFrame';
import placeholderImage from 'assets/placeholders/project.svg';

export const title = 'Code and images';
export const description = 'The building blocks an article can use.';
export const tags = ['example', 'guide'];

const CodeAndImages: React.FC = () => (
  <>
    <h1>Code and images</h1>
    <h2>A terminal session</h2>
    <p>The copy button takes only the commands, without the prompt or the output.</p>
    <CodeBlock code={`$ npm run build\n$ npx vite preview`} />
    <h2>An image in a terminal window</h2>
    <TerminalFrame command="feh placeholder.svg" caption="A placeholder image">
      <img src={placeholderImage} alt="Placeholder" width={640} height={360} />
    </TerminalFrame>
    <p>
      Inline <code>code</code> and keys such as <kbd>Esc</kbd> have styles too.
    </p>
  </>
);

export default CodeAndImages;
