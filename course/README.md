# Teaching the course

Six lectures of 30 minutes, three hours in total. They build on each other,
but 4, 5 and 6 also work on their own for people who know React.

**For whom:** people who can read a little JavaScript and have used git. No
experience with React, cloud services or security is needed.

| # | Lecture | Demo needs |
| --- | --- | --- |
| 1 | [From the browser to the cloud](01-browser-to-cloud/README.md) | Node.js |
| 2 | [The front end](02-front-end/README.md) | Node.js |
| 3 | [Pages for everyone](03-pages-for-everyone/README.md) | Node.js |
| 4 | [A small backend](04-small-backend/README.md) | Node.js, Java |
| 5 | [Shipping it](05-shipping/README.md) | Node.js, Chrome from `npm run setup:e2e` |
| 6 | [Keeping it safe](06-keeping-it-safe/README.md) | Node.js, Java |

**As one block:** 1 and 2, a 10 minute break, 3 and 4, a break, 5 and 6. Plan
3 hours 20 minutes. **As a series:** one a week, with the exercise in between.

## Presenting

Open `slides.html` in a browser. The arrow keys move, **F** is full screen and
**P** opens the presenter view with the notes and the next slide. Every note
starts with the minutes for that slide, and they add up to 30.

If you run late, shorten the demo: each lesson plan says what to skip.

## The reading

`reading.md` in each folder tells the same story at length: the reasons, the
alternatives and what each decision costs. Use it to prepare, hand it out
afterwards, or read it instead of coming. It ends with questions that have no
single right answer, which work well for starting a discussion.

## Before the first lecture

```sh
npm install && npm --prefix functions install
npm run build
```

Lectures 4 and 6 use the Firebase emulators. A project name starting with
`demo-` never touches the cloud, so nobody needs an account. Once:

```sh
echo "STATS_SITE_ORIGIN=http://127.0.0.1:5002" > functions/.env.local
printf 'RECAPTCHA_SECRET=x\nGMAIL_APP_PASSWORD=x\nGITHUB_DASHBOARD_TOKEN=x\n' > functions/.secret.local
```

Then, five minutes before the lecture (the first start downloads files):

```sh
npm run build && npm --prefix functions run build
npx firebase emulators:start --project demo-course --only auth,firestore,functions,hosting
```

The site is on http://127.0.0.1:5002. The captcha, the CV download and the
dashboard's sign-in don't work in this setup, and no demo needs them.

To run `npm run check` (lecture 5), stop the emulators and move those two files
away. The tests bring their own values and refuse to start with somebody's.

## Changing the slides

Edit `slides.md` ([Marp](https://marp.app/) Markdown), then rebuild all six:

```sh
npx -y @marp-team/marp-cli@4.5.1 --theme-set course/theme.css --no-config-file course/*/slides.md
```

Add `--pdf` for PDFs. Check that nothing runs off the bottom of a slide.
