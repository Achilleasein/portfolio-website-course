---
marp: true
theme: course
paginate: true
title: "Pages for everyone"
footer: "Lecture 3 of 6"
---

<!-- _class: title -->

# Pages for everyone

Lecture 3 · Pre-rendering, metadata and accessibility

<!--
1 min. "Everyone" includes search engines, link previews, people using a screen reader, and people whose JavaScript didn't load.
-->

---

## What a single-page app sends

```html
<title>My site</title>
<body>
  <div id="root"></div>
</body>
```

- A link preview shows the same title for every page
- A search engine may see nothing
- If a script fails, so does the whole page

<!--
2 min. Some crawlers run JavaScript, many don't. Chat apps making a link preview never do.
-->

---

## Build it, then print every page

```text
1. vite build                     the app for browsers     → build/
2. vite build --ssr entry-server  the same app for Node    → build-ssr/
3. node tools/prerender.mjs       one HTML file per page   → build/cv.html …
```

```js
for (const page of [...pages, notFoundPage]) {
  const body = await render(page.path);
  if (body.length < 200)
    throw new Error(`${page.path} rendered almost nothing`);
```

<!--
3 min. The components are ordinary functions, so Node can run them too. Point at the check: if a page comes out empty, the build fails. A build step that can silently produce nothing will do so one day.
-->

---

## Each page gets its own head

```js
html = replaceOnce(html, /<title>[^<]*<\/title>/,
                   `<title>${esc(page.title)}</title>`, '<title>');
```

- title, description, canonical address, link preview tags
- `replaceOnce` fails the build if it finds **none or two**
- `esc` escapes the text: a quote in a title mustn't break the page

<!--
2 min. tools/prerender.mjs. Text replacement on HTML is usually a bad idea. It's fine here because we own the template, and the function refuses to guess.
-->

---

## No flash, and still works without JavaScript

```css
#root > [data-prerendered] {
  visibility: hidden;
  animation: prerendered-show 0s 5s forwards;   /* visible after 5 s */
}
```

- The app starts: it replaces the copy before anyone sees it
- The script never arrives: after five seconds the copy **is** the page
- JavaScript is off: a `<noscript>` style shows it at once

<!--
3 min. The usual way is hydration: React takes over the existing HTML. That needs the server and browser output to match exactly, and this site has browser-only state such as "intro already played". Hiding the copy is simpler. The price: visitors wait for the script. The five seconds are for a script that fails to load, which <noscript> doesn't cover: scripting is on, it just didn't arrive. No script is needed for this, so nothing can break it.
-->

---

## A true story: the page that was there, and empty

- The home page's HTML had all its text. The build check passed
- But React had put it in a hidden block, to be moved by a small **inline script**
- Our security policy blocks inline scripts
- Without JavaScript: a menu, a footer, and nothing between

```js
const text = await page.locator('#main-content').innerText();
expect(text.length).toBeGreaterThan(500);
```

**Check what people see, not what the file contains.**

<!--
2 min. React does this with large pages; one option in src/entry-server.tsx turns it off. Two good ideas, streaming and a strict policy, cancelled each other out. The test is in e2e/tests/pages.spec.ts, slightly shortened: a real browser with JavaScript off.
-->

---

## A missing page must say so

Many single-page apps answer **every** address with the home page and `200 OK`.

| Request | Catch-all | This site |
| --- | --- | --- |
| `/cv` | 200 | 200 |
| `/nope` | **200, home page** | 404, "Page not found" |
| `/wp-login.php` | **200, home page** | 404 |

Search engines index the copies. Monitoring can't see broken links.

<!--
2 min. The fix: no catch-all rewrite, and a pre-rendered 404.html. Hosting sends it with a real 404 status, and it still starts the app, so visitors see a normal page.
-->

---

## Accessibility: rules that fit on a slide

- One `<h1>` per page, headings in order
- Every control has a label, every image an `alt`
- Errors are text on the page and are announced: `role="alert"`
- Decoration is hidden from screen readers: `aria-hidden`
- Everything works with the keyboard
- `prefers-reduced-motion` turns the animations off

<!--
2 min. None of this is hard. It's hard to add later. The typing headings are a good example: the real text is in aria-label, so a screen reader doesn't hear it letter by letter.
-->

---

## The page changed. Who noticed?

A click on a link in a single-page app loads nothing, so a screen reader stays silent.

```tsx
useEffect(() => {
  if (firstRender.current) { firstRender.current = false; return; }
  document.getElementById('main-content')?.focus({ preventScroll: true });
}, [pathname]);
```

After each navigation, focus moves to the new content.

<!--
2 min. useFocusOnNavigation in src/App.tsx. The browser did this for free until we took over navigation. When you replace a browser feature, you take on all of what it did.
-->

---

## Demo: three ways to look at one page

1. `curl` it: what a link preview sees
2. JavaScript off: what a broken script leaves
3. Keyboard only: Tab from the top, no mouse

```sh
npm run build && npx vite preview
curl -s localhost:4173/contact | grep -o '<title>.*</title>'
```

<!--
7 min. Script in README.md.
-->

---

## Take away

- Build once, serve real HTML
- Make the build fail loudly, and look at the result as a visitor would
- A 404 is an answer, not an error to hide
- What you take over from the browser, you must do yourself

**Next:** the parts that do need a server.

<!--
4 min with questions.
-->
