---
marp: true
theme: course
paginate: true
title: "From the browser to the cloud"
footer: "Lecture 1 of 6"
---

<!-- _class: title -->

# From the browser to the cloud

Lecture 1 · What happens when someone opens a page

<!--
1 min. Welcome. This course takes one small website apart, completely. By the end you'll know every part between a visitor's click and the server's answer. All of the code is in this repository, with placeholder content.
-->

---

## A personal site is a whole system

It shows a few pages. It also:

- sends email without exposing an inbox
- counts visits without tracking anyone
- has a private dashboard
- deploys itself, checks itself and rolls back
- can't cost more than a few euros a month

Small enough to understand fully. Real enough to matter.

<!--
2 min. Why this example: most tutorials stop at "it works on my machine". The interesting decisions come after that. Ask who has a personal site, and who knows what it would do if a bot sent it a million requests.
-->

---

## The parts

```text
Browser ──pages──────────▶ Firebase Hosting   (files on a CDN)
   │                             │
   └──/api/…───────────────────▶ │ ──▶ Cloud Functions ──▶ Firestore
                                             ├──▶ Email
                                             └──▶ Private file storage

GitHub ──push──▶ Actions ──build, test, deploy──▶ Hosting
```

- **Hosting** hands out files. It never runs our code.
- **Functions** run our code, only when asked.

<!--
3 min. Follow one arrow at a time. The key split: files are cheap and hard to break; code is costly and is where bugs and attacks happen. So: as many files as possible, as little code as possible. Everything in the course follows from this.
-->

---

## Three ways to serve a page

| | HTML is made | Good | Bad |
| --- | --- | --- | --- |
| Server-rendered | on every request | always fresh | a server to run and pay for |
| Single-page app | in the browser | feels fast once loaded | empty page at first |
| **Pre-rendered** | once, at build time | real HTML, only files | content changes need a build |

This site is a single-page app **and** pre-rendered.

<!--
3 min. None of these is "the right one". Ask: how often does the content of a personal site change? A few times a month. So making the HTML at build time costs nothing. A shop with live stock would choose differently.
-->

---

## Opening /cv, step by step

1. Hosting finds `build/cv.html` for `/cv` and sends it
2. The browser reads the HTML: title, text, links are already there
3. It downloads the scripts and styles named in it
4. React starts and draws the page
5. From now on, links change the page without a reload

```json
"public": "build",
"cleanUrls": true,
"trailingSlash": false
```

<!--
3 min. The snippet is from firebase.json. cleanUrls is what maps /cv to cv.html. trailingSlash false redirects /cv/ to /cv, so each page has one address.
-->

---

## How the app starts

`index.html` has one empty element and one script:

```html
<div id="root"></div>
<script type="module" src="/src/index.tsx"></script>
```

`src/index.tsx` fills it:

```tsx
const root = ReactDOM.createRoot(rootElement);
root.render(
  <BrowserRouter>
    <Main />
  </BrowserRouter>
);
```

<!--
2 min. StrictMode is left out here to keep it short. During the build the script tag is replaced with the name of the built file, and the empty root gets the pre-rendered page. Lecture 3 shows how.
-->

---

## Caching: two opposite rules

| Files | Header | Why |
| --- | --- | --- |
| Pages | `no-cache` | ask every time: is there a new version? |
| `/assets/*` | `max-age=31536000, immutable` | keep for a year, never ask |

It works because the build puts a hash of the content in the name:

```text
index-DbAuul1i.css   →   change one colour   →   index-Xk29fPqa.css
```

<!--
3 min. "no-cache" is badly named: it means "check before using", not "don't store". A new release changes the page, the page points to new file names, and the old ones are simply not asked for any more. This one idea removes the "please clear your cache" problem.
-->

---

## Demo: look at a real page load

```sh
npm install
npm run build
npx vite preview        # http://localhost:4173
```

- View source on `/cv`: the text is there
- Network panel: which files, in which order?
- Click "Articles": what is downloaded now?

<!--
8 min, the heart of the lecture. Script in README.md. Leave time for people to guess before each click.
-->

---

## What if a function is down?

- Pages still load: they're files
- The contact form fails, and says so
- The visit isn't counted, and nobody notices

**Design so that the most important thing depends on the least.**

<!--
2 min. For a personal site, "people can read it" comes first. Ask what the most important thing is in a system they work on, and what it depends on.
-->

---

## Take away

- Files where possible, code where needed
- Pre-rendering: real HTML with no server
- Hashed names make caching safe
- Know what still works when a part fails

**Next:** the front end. How the pages are made.

<!--
3 min with questions. Point to the exercise in README.md.
-->
