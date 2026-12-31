# Testing and rollback

What is checked, when, and what happens when something fails. How a release
is made is in `OPERATIONS.md`.

## Before every push

Once per computer:

```sh
npm ci && npm --prefix functions ci
npm run setup:e2e     # the browser tests and their browsers, about 500 MB
npm run hooks         # runs the checks by itself before each push
```

Then:

| Command | Takes | Runs |
| --- | --- | --- |
| `npm run check:quick` | 3 s | Everything without a browser or emulators. Use it while working |
| `npm run check` | 40 s | All of that, the functions in emulators, and Chrome at desktop and phone size. The hook runs this one |
| `npm run check:full` | about a minute | Also Safari and Firefox. For layout changes, and before a release |

It runs every step even if one fails, and ends with the output of those that
did. The emulators need Java 21 or newer.

For one part only:

```sh
npm run test:browser -- --project=phone forms      # one file, one screen size
npm run test:browser -- --ui                       # watch it, step by step
npm run test:emulators                             # after npm run build
node tools/checks/check-build.mjs                  # after npm run build
```

`git push --no-verify` skips the hook. GitHub still runs everything before it
deploys, so nothing untested goes out.

**By eye.** Tests don't see ugly. After a visual change, look at it on the dev
preview at 1280 and 375 pixels, and on a real phone before a release.

## What is checked

| Layer | Where | Finds |
| --- | --- | --- |
| Types | `npm run typecheck`, functions build | Wrong names and shapes |
| Logic | `functions/src/*.test.ts` | Validation, limits, who is the owner, cost caps, accounts |
| Values that must agree | `tools/checks/checks.test.mjs` | Lists kept in two places (docs/ARCHITECTURE.md, "Places that must stay in sync"), a CSP that is too open, unpinned actions, a release workflow missing a safety step |
| Secrets | `tools/checks/secrets.mjs` | Keys and passwords in any file. The build is searched too |
| Known holes | `npm run audit:shipped` | Advisories in what visitors or functions run. Build tools are left to Dependabot |
| The build | `tools/checks/check-build.mjs` | Dead links, missing titles or previews, inline scripts the CSP would block, files that must not ship, downloads over their size limit |
| Functions for real | `e2e/emulator/` | Who gets in, what is stored, bots, rate limits, the database rules |
| Every page | `e2e/tests/pages.spec.ts` | Errors, sideways scrolling, broken pictures, accessibility, reading without JavaScript |
| Behaviour | `navigation`, `forms`, `dashboard` | The menu, each answer of the contact form, the CV download, sign-in |
| When things break | `failures.spec.ts` | An old tab after a release, a missing script, a blocked captcha |
| Speed | `speed.spec.ts` | On a slow phone connection: content within 2.5 s, and nothing jumps |

The browser tests get the site from the Firebase hosting emulator, with the real
headers, redirects and 404s. They can't reach the live project: it's
called `demo-site`, and Firebase keeps names starting with `demo-` offline.
Any request to another website fails the test.

**Adding something?** A page in the sitemap is tested by itself. A new form,
button or API route needs its own test: what happens when it works, and what
the visitor sees when it doesn't. Then break it on purpose once, and see the
test fail.

**When a size limit fails,** find out what grew first
(`ls -lS build/assets`). Raise the limit in `check-build.mjs` only in the commit
that needs it, and say why.

**A test that fails now and then** is a fault, in the test or in the site.
Find out which. More retries only hide it.

## In GitHub

`checks.yml` holds all the checks, and every deploy workflow calls it. It
builds once, tests that build, and the deploy publishes the same files.

| Event | Checks | Then |
| --- | --- | --- |
| Push to `dev` | All, in Chrome, Safari and Firefox | Deploys the dev preview and checks it |
| Pull request | The same | A preview for 7 days, except for `dev → main` and Dependabot |
| Merge to `main` | All, in Chrome (the pull request ran the others) | Deploys live, checks it, rolls back if needed |
| Four times a day | `smoke-test.mjs` on the live site | Opens an issue if it fails twice, closes it when it's fine |
| Monthly | The rollback drill | Red if the rollback stops working |

A failed browser job keeps its report for a week: open the run, download
`browser-report-…`, then `npx playwright show-report <folder>`.

## Rollback of the pages

Automatic, in `firebase-hosting-merge.yml`:

1. **Remember** which version is live. If that can't be read, nothing is deployed.
2. **Deploy.** Firebase switches only once every file is uploaded, so half a
   deploy changes nothing.
3. **Check** the live site: the HTML, headers and API routes
   (`tools/smoke-test.mjs`), then each main page in a real browser
   (`e2e/tests/live.spec.ts`). The second one matters: a script that crashes
   leaves the HTML looking perfect and the visitor with nothing.
4. **Roll back** if step 2 or 3 failed, was cancelled or ran out of time. It
   asks Firebase which version is live afterwards, and tries three times.
5. **Report:** the run is red and an issue is opened. If the rollback itself
   failed, its title starts with URGENT.

Afterwards `dev` and `main` still contain the fault. Fix or revert it on `dev`
first, or the next release brings it back.

Try it yourself, on a temporary channel that visitors never see:

```sh
npm run build && node tools/deploy/rollback-drill.mjs
```

## Rollback of the functions

GitHub doesn't deploy functions, so use the script instead of the Firebase
command:

```sh
npm run deploy:functions -- --dry-run         # what is live, and what would run
npm run deploy:functions -- sendContact       # only this one
```

It refuses uncommitted changes, runs the tests, notes what each function is
serving, saves the source of that version, deploys, and checks the live site. If
the deploy or the checks fail, it goes back and checks again:

1. It sends the traffic to the noted revision. This takes seconds, but works only
   while the image of that revision exists, and Google deletes images after a day.
2. If that fails, it deploys the saved source, which takes about 75 seconds per
   function. The bad version stays live during that time.

After a switch the traffic stays on that revision, also when something newer is
deployed. The script lets it follow the latest one again on the next deploy; plain
`firebase deploy` doesn't, and the new version would never go live.

To try it for real, commit a harmless change to a function (a response header, for
example) without pushing it, and run this. It deploys, pretends the checks failed
and goes back:

```sh
npm run deploy:functions -- --drill=rebuild recordHit    # or --drill=switch
```

Its limits:

- The checks only see refusals (no captcha, no sign-in). Whether the CV
  downloads and a message arrives, you have to try.
- It goes back one step, right away. For anything older, check out that commit
  and deploy the function from there.

## What isn't covered

- **Data.** The daily counts have no backup, and a rollback doesn't undo a
  wrong number.
- **Firestore rules and cloud settings.** The rules are tested before a deploy,
  but undone by hand.
- **Real Google services:** the captcha, Gmail and the Google sign-in window.
  Tests replace them. After changing one of those, try it live.
- **Slow damage,** such as a page that loads but says something wrong.
