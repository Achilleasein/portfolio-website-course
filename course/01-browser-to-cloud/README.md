# Lecture 1: From the browser to the cloud

Slides: [`slides.html`](slides.html) (source: [`slides.md`](slides.md)) ·
In depth: [`reading.md`](reading.md)

## Goals

Afterwards, people can:

- name each part of the site and say what it does
- explain the difference between server-rendered, single-page and pre-rendered
- say why pages and assets have opposite caching rules

## Before you start

Run `npm install && npm run build`. Have `firebase.json`, `index.html` and `src/index.tsx` open.

## Timing

| Minutes | What |
| --- | --- |
| 0-6 | Why this example, and the parts |
| 6-9 | Three ways to serve a page |
| 9-17 | Opening a page, how the app starts, caching |
| 17-25 | Demo |
| 25-27 | What if a function is down? |
| 27-30 | Take away and questions |

**Running late?** Skip step 4 and the slide about a function being down.

## Demo

```sh
npx vite preview        # http://localhost:4173
```

1. Open `/cv` and view the source (not the inspector). Find the page's text
   inside `data-prerendered`, and its own `<title>`.
2. Open the Network panel, reload and go through the list: the page, then
   scripts and styles. Point at the hashes in the names.
3. Clear the list and click **Articles**. No page is loaded, only a small
   script. Click it again: nothing is loaded at all.
4. Open `firebase.json` and find the two `Cache-Control` rules. The preview
   server doesn't send them; Firebase does.

## Exercise

Change the accent colour `#89b4fa` in one file in `src/styles/`, build again
and compare the file names in `build/assets/` before and after. Which names
changed, and what does a returning visitor download?

<details>
<summary>Answer</summary>

The stylesheet that contains the colour gets a new name, and so does every
file that names it. Pages in `build/*.html` change too, because they link to
it, but they keep their names and are checked on every visit. The visitor
downloads only the files with new names. Everything else comes from their
cache.

</details>

## Questions that come up

- **Why Firebase?** It hands out files, runs functions and has a sign-in and a database in one place, with a free level. The ideas are the same elsewhere.
- **Why not just use a site generator?** For pages alone, do. This site also wants an interactive part, and one set of components does both.
