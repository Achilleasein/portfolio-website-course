# Lecture 3: Pages for everyone

Slides: [`slides.html`](slides.html) (source: [`slides.md`](slides.md)) ·
In depth: [`reading.md`](reading.md)

## Goals

Afterwards, people can:

- explain what pre-rendering adds to a single-page app
- tell "it's in the HTML" from "a visitor can see it"
- say why a missing page must answer 404
- name five accessibility rules and check a page for them

## Before you start

Run `npm run build && npx vite preview`. Have `tools/prerender.mjs` and `src/App.tsx` open.

## Timing

| Minutes | What |
| --- | --- |
| 0-8 | What a single-page app sends, and how pre-rendering works |
| 8-13 | No flash, and the page that was empty |
| 13-15 | Real 404s |
| 15-19 | Accessibility |
| 19-26 | Demo |
| 26-30 | Take away and questions |

**Running late?** Skip step 4, and tell the 404 slide in one sentence.

## Demo

1. What a link preview sees. Each page has its own title and text:

   ```sh
   curl -s localhost:4173/contact | grep -o '<title>.*</title>'
   curl -s localhost:4173/projects | grep -o '<title>.*</title>'
   ```

2. Turn JavaScript off (Chrome: DevTools, Cmd/Ctrl+Shift+P, "Disable
   JavaScript") and reload `/projects`. The page is there, with its styles. What doesn't
   work any more? The contact form, for one.
   To see the other case, a script that doesn't arrive, turn JavaScript on, block
   `*/assets/index-*.js` (DevTools, "Network request blocking") and reload.
   The page is dark for five seconds, then it appears.
3. Put the mouse away. Press Tab from the top of the home page: the first stop
   is "Skip to content". Follow the focus ring to Articles and press Enter.
4. If you have time: turn on "reduce motion" in the system settings and
   reload the home page. The terminal shows its last frame at once.

## Exercise

Run a Lighthouse accessibility check (Chrome DevTools) on three pages. Then use
one of them with only the keyboard, and once with a screen reader (VoiceOver,
NVDA). Write down one thing the tool found and one thing only you found.

<details>
<summary>Answer</summary>

There's no single answer. Tools find missing labels, weak contrast and bad
heading order. They can't tell whether an `alt` text makes sense, whether the
order of the focus is logical, or whether an announcement comes too late. A clean
report means "nothing obvious is wrong", not "it's usable".

</details>

## Questions that come up

- **Isn't hydration better?** It shows the page sooner. It also needs the server and browser output to match exactly. Next.js and others do the work for you; here, hiding the copy was simpler.
- **Why five seconds and not one?** On a slow phone the app needs one or two. If the copy came first, the page would be drawn twice and jump.
- **Doesn't Google run JavaScript?** Yes, later and not always. Link previews and most other crawlers don't.
