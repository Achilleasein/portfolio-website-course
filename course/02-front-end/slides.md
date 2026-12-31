---
marp: true
theme: course
paginate: true
title: "The front end"
footer: "Lecture 2 of 6"
---

<!-- _class: title -->

# The front end

Lecture 2 · Components, routes and content as files

<!--
1 min. Last time: what happens around the page. Today: how the page is made.
-->

---

## A component is a function

```tsx
const Hobbies: React.FC = () => (
  <section id="hobbies" className="card">
    <h2>My Hobbies</h2>
    <ul className="community-list">
      <li>Placeholder hobby one.</li>
    </ul>
  </section>
);
```

It takes data and returns what the page should look like.
React works out what to change.

<!--
2 min. This is src/content/Hobbies.tsx. For anyone new to React: it's HTML inside JavaScript, with className instead of class. A page is a component made of components.
-->

---

## Data first, markup once

```tsx
const roles: Role[] = [
  { company: 'Company One', role: 'Your Job Title', details: '…' },
  { company: 'Company Three', details: '…' },
];

{roles.map(({ company, role, details }) => (
  <li key={company}>
    <h3>{company}{role && <span> {role}</span>}</h3>
    <p>{details}</p>
  </li>
))}
```

Adding a job is one line. TypeScript complains if a field is missing.

<!--
3 min. Experience.tsx, slightly shortened. Projects.tsx works the same way. Ask: when is a list in a file enough, and when do you need a database? Here one person edits it and git keeps the history, so a file wins.
-->

---

## Routes: which component for which address

```tsx
const routes = [
  { path: '/', Page: LandingPage },
  { path: '/cv', Page: AboutMe },
  { path: '/articles/:fileName', Page: ArticleRenderer },
  { path: '*', Page: NotFound },
];
```

- `:fileName` is a variable: one component for every article
- `*` catches everything else

<!--
2 min. src/AppRouter.tsx, shortened. The browser never leaves the page: the router changes the address and swaps the component.
-->

---

## Don't send what nobody opened

```tsx
import LandingPage from './content/LandingPage';

const ContactPage = page(() => import('content/ContactPage'));
const Dashboard   = page(() => import('content/dashboard/MasterDashboard'));
```

- The first page is in the main file
- Each other page is its own file, loaded on the first visit
- The dashboard brings the whole sign-in library. Visitors never load it.

<!--
3 min. Code splitting. page() is a few lines around React.lazy: it can fetch the code before the first drawing, so nothing jumps (the reading says why). Show the build output: after the main file, the dashboard's is by far the largest. The rule of thumb: first screen in the main bundle, the rest on demand.
-->

---

## Articles: a folder is the database

```tsx
const modules = import.meta.glob('./articles/*.tsx', { eager: true });

export const articles = Object.entries(modules)
  .map(([path, mod]) => ({ fileName: …, title: mod.title, … }))
  .sort((a, b) => b.fileName.localeCompare(a.fileName));
```

`2026-02-14-code-and-images.tsx`

- the date, the address and the order all come from the **file name**
- the list, the page and the sitemap find it by themselves

<!--
3 min. articleIndex.ts, shortened. Vite runs the glob at build time. The reading time comes from a small Vite plugin, tools/articleStats.ts, that counts words during the build, so it costs the visitor nothing.
-->

---

## Demo: publish an article in one file

```sh
npm run dev
```

1. Create `2026-03-01-my-first.tsx` in `articles/`
2. Watch the list update by itself
3. Rename the file: what changes?
4. Remove an `imageAlt` in `Projects.tsx`: what does `npm run typecheck` say?

<!--
7 min. Script in README.md.
-->

---

## State: what the page remembers

| Where | Lives until | Used for |
| --- | --- | --- |
| `useState` | the component goes away | text in a form |
| `sessionStorage` | the tab closes | "intro already played" |
| `localStorage` | someone clears it | "don't count my visits" |
| The server | you delete it | visit counts |

Pick the **shortest** life that does the job.

<!--
3 min. Storage can also be blocked and then throws, so every access is in try/catch; see src/analytics.ts. Remember this table: in lecture 6 a sign-in that lives too long is a security problem.
-->

---

## Small effects, plain tools

- The terminal is live text: a list of frames and one timer
- The reveal effect is CSS plus a `MutationObserver`
- Return button: once 34 KB of animation library, now a few lines of CSS

**Before adding a library, ask what it costs every visitor.**

<!--
2 min. TerminalHeader.tsx, useTerminalReveal.ts, ReturnHome.tsx. If there's time: type sl in the terminal on the home page.
-->

---

## Take away

- Components turn data into pages
- Load code when it's needed
- Let file names carry the facts
- Keep state as short-lived as you can

**Next:** making these pages work for search engines, screen readers and people without JavaScript.

<!--
4 min with questions.
-->
