# Lecture 5: Shipping it

Slides: [`slides.html`](slides.html) (source: [`slides.md`](slides.md)) ·
In depth: [`reading.md`](reading.md)

## Goals

Afterwards, people can:

- draw the path from a commit to the live site
- explain what a smoke test adds to unit tests, and a browser to a smoke test
- say why a rollback has to be tried
- say why a green check can be worthless
- decide how to handle updates and pinned actions

## Before you start

Run `npm run setup:e2e` once (it downloads the test browsers, about 500 MB) and
`npm run build`. Have `checks.yml`, `firebase-hosting-merge.yml` and
`tools/smoke-test.mjs` open.

## Timing

| Minutes | What |
| --- | --- |
| 0-7 | The path to live, the checks and the guard |
| 7-15 | "Deployed" isn't "works", the drill, and the tests that never ran |
| 15-20 | Dependencies and pinned actions |
| 20-22 | A bill that can't surprise you |
| 22-27 | Demo |
| 27-30 | Take away and questions |

**Running late?** Skip step 3. Don't skip step 2: it's what people remember.

## Demo

1. The smoke test on a plain file server:

   ```sh
   npm run build
   npx vite preview &
   node tools/smoke-test.mjs http://localhost:4173 --build build
   ```

   The pages pass. The headers, the 404 and the API checks fail, because this server
   only hands out files. Look closely: "decoy answers" passes, although there's
   no such thing here. The server answers every address with the home page, and
   that check only looks at the status. A check that can't fail is no check.
2. Break the site the way a bad release does, with a script that crashes at once:

   ```sh
   F=$(ls build/assets/index-*.js); cp $F /tmp/good.js
   (echo 'throw new Error("oops");'; cat /tmp/good.js) > $F
   node tools/smoke-test.mjs http://localhost:4173 --build build
   BASE_URL=http://localhost:4173 npm --prefix e2e run test:live -- --project=desktop --retries=0
   ```

   The smoke test gives exactly the same result as before. In the browser, all
   seven tests fail. Open http://localhost:4173 to see what a visitor would get:
   nothing for five seconds, then the pre-rendered copy (lecture 3). Put it back
   with `cp /tmp/good.js $F` and run the last line again: seven pass.
3. The tests that never ran. Compare the number of tests:

   ```sh
   cd functions
   npx -y node@22 --test lib/                    # tests 1, pass 1
   npx -y node@22 --test "lib/**/*.test.js"      # tests 45, pass 45
   ```

## Exercise

Fix the check from step 1: make "decoy answers" fail on a server that answers
everything with the home page. Then find another check in
`tools/smoke-test.mjs` that looks only at the status, and ask whether it could
pass by accident too.

<details>
<summary>Answer</summary>

Read the body and look for text only the real page has, such as `Agent access`
in the `<title>`. The page checks already do this: they look for
the site's name and `id="root"`. The script and style checks look only at the
status, so on such a server a missing script would pass. Checking the
`Content-Type` header would catch it.

</details>

If you have another hour: write a test in `e2e/tests/` for something on the site
that has none. Then break that thing, and see your test fail.

## Questions that come up

- **Can we see the whole rollback?** `node tools/deploy/rollback-drill.mjs` needs a Firebase project (`docs/SETUP.md`). It takes a few minutes and uses a temporary address.
- **Why not roll back the functions by themselves too?** `tools/deploy/functions.mjs` does, when you deploy with it. If the old version can't start any more, it builds it again from the saved source. Data is the part nothing brings back.
- **Why are functions deployed by hand?** They change rarely, and the deploy key for pages then can't touch them. With more changes, automate it.
- **Two weeks is long for a security fix.** Yes. A fix for something that affects you goes in at once. The rule is for ordinary updates.
