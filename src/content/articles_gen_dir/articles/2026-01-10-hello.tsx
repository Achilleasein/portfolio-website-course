import React from 'react';

export const title = 'Hello';
export const description = 'The smallest possible article.';
export const tags = ['example'];

const Hello: React.FC = () => (
  <>
    <h1>Hello</h1>
    <p>Placeholder: every file in this folder is an article. The date and the address come from the file name.</p>
  </>
);

export default Hello;
