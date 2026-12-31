# Lecture 2: The front end

Slides: [`slides.html`](slides.html) (source: [`slides.md`](slides.md)) ·
In depth: [`reading.md`](reading.md)

## Goals

Afterwards, people can:

- read a React component and say what it shows
- explain what a route is and why pages are loaded separately
- add an article without touching any other file
- choose where a piece of state should live

## Before you start

Start `npm run dev` and open http://localhost:3000/articles. Have `AppRouter.tsx`, `articleIndex.ts` and the `articles/` folder open.

## Timing

| Minutes | What |
| --- | --- |
| 0-6 | Components, and data before markup |
| 6-11 | Routes and code splitting |
| 11-14 | Articles: a folder is the database |
| 14-21 | Demo |
| 21-26 | State, and small effects |
| 26-30 | Take away and questions |

**Running late?** Skip step 3, and the slide on small effects.

## Demo

1. In `src/content/articles_gen_dir/articles/`, create
   `2026-03-01-my-first.tsx`:

   ```tsx
   import React from 'react';

   export const title = 'My first article';
   export const description = 'Written live.';

   const MyFirst: React.FC = () => (
     <>
       <h1>My first article</h1>
       <p>Hello from the lecture.</p>
     </>
   );

   export default MyFirst;
   ```

2. Look at `/articles`: it's at the top of the list, with a date and a reading
   time. Nobody added it to a list.
3. Rename it to `2020-03-01-my-first.tsx`. It moves to the bottom, and its
   address changes. So renaming a published article breaks links to it.
4. In `src/components/Projects.tsx`, delete one `imageAlt` line and run
   `npm run typecheck`. TypeScript names the missing field and the line. That's
   an accessibility rule the compiler checks for us. Undo it.
5. Delete the article.

## Exercise

Add a page `/uses` that lists the tools you use. Use
`docs/ARCHITECTURE.md`, "Places that must stay in sync". Then run
`npm run build`: is your page in the list of pre-rendered pages?

<details>
<summary>Answer</summary>

A component in `src/content/`, `page(…)` and a line in `routes` in `AppRouter.tsx`, a link in
`Nav.tsx`, an entry in `pages` in `src/entry-server.tsx`, and `/uses` in
`STATIC_PAGES` in both `tools/sitemap.ts` and `functions/src/statsLogic.ts`.
Forget `entry-server.tsx` and the build has no `uses.html`: the page works
when you click to it, but opening its address directly is a 404. Five places
is a lot. Could one list feed them all?

</details>

## Questions that come up

- **Why no state library?** No two pages share state that changes. When they do, it's worth another look.
- **Why articles in TSX and not Markdown?** Articles can use components, and there's no extra parser. With several authors, Markdown would be better.
