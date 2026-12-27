# Lecture 5: Shipping it

Slides: [`slides.html`](slides.html) (source: [`slides.md`](slides.md)) ·
In depth: [`reading.md`](reading.md)

## Goals

Afterwards, people can:

- draw the path from a commit to the live site
- explain what a smoke test adds to unit tests
- say why a green check can be worthless
- decide how to handle updates and pinned actions

## Before you start

Start the emulators as in [`../README.md`](../README.md). Have the three workflows and `tools/smoke-test.mjs` open.

## Timing

| Minutes | What |
| --- | --- |
| 0-6 | The path to live, and the guard |
| 6-12 | "Deployed" isn't "works", and the tests that never ran |
| 12-17 | Dependencies and pinned actions |
| 17-19 | A bill that can't surprise you |
| 19-26 | Demo |
| 26-30 | Take away and questions |

**Running late?** Skip step 1. Don't skip step 4: it's what people remember.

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
2. The same on the emulators: `node tools/smoke-test.mjs http://127.0.0.1:5002 --build build`.
   Everything passes.
3. Break the site: `mv build/cv.html /tmp/` and run step 2 again. `/cv` fails
   with a 404. On the live site, this is where the old version comes back. Move the
   file back.
4. The tests that never ran. Compare the number of tests:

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

## Questions that come up

- **Why are functions deployed by hand?** They change rarely, and the deploy key for pages then can't touch them. With more changes, automate it.
- **Two weeks is long for a security fix.** Yes. A fix for something that affects you goes in at once. The rule is for ordinary updates.
