# Build and run a personal website: a course in six lectures

A complete personal website with everything around it: a pre-rendered React
app, a small backend, a private dashboard, automatic deploys and a security
review. Six lectures of 30 minutes explain how it works and why it's built
that way. All content is placeholders, so you can make it yours.

## The lectures

| # | Lecture | You'll understand |
| --- | --- | --- |
| 1 | [From the browser to the cloud](course/01-browser-to-cloud/README.md) | What happens when someone opens a page, and which part does what |
| 2 | [The front end](course/02-front-end/README.md) | React, routing, code splitting, and content as files |
| 3 | [Pages for everyone](course/03-pages-for-everyone/README.md) | Pre-rendering, metadata, real 404s and accessibility |
| 4 | [A small backend](course/04-small-backend/README.md) | Cloud Functions, validation, counting visits without tracking |
| 5 | [Shipping it](course/05-shipping/README.md) | Checks, previews, a tested rollback, dependencies and cost |
| 6 | [Keeping it safe](course/06-keeping-it-safe/README.md) | Threats, sign-in, headers, a honeypot, and AI assistants |

Each folder has a longer text to read on your own (`reading.md`), a lesson plan
(`README.md`), the slides (`slides.html`, open it
in a browser and press **P** for speaker notes) and their source (`slides.md`).
How to teach it is in [`course/README.md`](course/README.md).

## Run it

You need Node.js 22 or newer. No account and no keys.

```sh
npm install
npm run dev        # http://localhost:3000
```

The captcha, the contact form and the dashboard need a Firebase project: see
[`docs/SETUP.md`](docs/SETUP.md). How the parts fit together is in
[`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

## Check it

```sh
npm --prefix functions install
npm run check:quick    # seconds
npm run setup:e2e      # once: the browser tests and their browsers, about 500 MB
npm run check          # under a minute: also every page in Chrome, and the functions
npm run hooks          # optional: runs that before each push
```

What each step finds, and how the rollback works, is in
[`docs/TESTING.md`](docs/TESTING.md). The functions tests need Java 21 or newer.

## License

MIT, see [`LICENSE`](LICENSE). The steam locomotive in the terminal header is
from [sl](https://github.com/mtoyoda/sl) by Toyoda Masashi, credited in the code.
