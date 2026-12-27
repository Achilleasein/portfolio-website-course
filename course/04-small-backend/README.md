# Lecture 4: A small backend

Slides: [`slides.html`](slides.html) (source: [`slides.md`](slides.md)) ·
In depth: [`reading.md`](reading.md)

## Goals

Afterwards, people can:

- decide what belongs on a server and what doesn't
- put checks in a sensible order
- count visits without storing personal data
- separate decisions from plumbing so they can be tested

## Before you start

Do the emulator setup in [`../README.md`](../README.md) and start the emulators. Have `contact.ts`, `stats.ts` and `statsLogic.ts` open.

## Timing

| Minutes | What |
| --- | --- |
| 0-7 | When you need a server, and what a function is |
| 7-13 | The contact form and validation |
| 13-18 | Counting without tracking |
| 18-20 | Logic apart from plumbing |
| 20-27 | Demo |
| 27-30 | Take away and questions |

**Running late?** Skip step 1, and the slide "Keep junk out of the counts" (the demo shows it).

## Demo

1. Run the tests: `npm run test:functions`. 45 tests, well under a second.
2. Send a visit. The user agent is needed, or it's ignored as a script:

   ```sh
   S=http://127.0.0.1:5002
   hit() { curl -s -o /dev/null -w '%{http_code}\n' -A 'Mozilla/5.0 Safari' -X POST $S/api/hit \
     -H 'Content-Type: application/json' -d "{\"p\":\"$1\",\"w\":390}"; }
   hit /cv          # 204
   hit /made-up     # 204 as well
   ```

3. Read what was stored. Only `/cv` is there, as one mobile visit:

   ```sh
   curl -s -H 'Authorization: Bearer owner' \
     "http://127.0.0.1:8080/v1/projects/demo-course/databases/(default)/documents/stats_daily"
   ```

   (`Bearer owner` is the emulator's administrator. A browser gets nothing: see
   `firestore.rules`.)
4. In `functions/src/statsLogic.ts`, delete the `email_verified` line from
   `isOwner` and run the tests. One fails and says why. Undo it.

## Exercise

Add a limit of 5 links to the contact form's message. Where does the code go,
what does the visitor see, and which tests do you write?

<details>
<summary>Answer</summary>

In `validateContact` in `functions/src/contactValidation.ts`: count matches of
`/https?:\/\//gi` and return `{ ok: false, error: "too-many-links" }`. Add the
text for that error to `ERRORS` in `src/components/ContactForm.tsx`, or the
visitor only sees "Something went wrong". Test exactly 5 (accepted), 6
(refused) and capitals such as `HTTPS://`.

</details>

## Questions that come up

- **Is an in-memory limit good enough?** Only because there is one instance. It resets when that restarts. With more, the counters belong in a shared store.
- **What about slow first requests?** A sleeping function needs a second or two to start. For a contact form that's fine. That's also why the pages don't depend on one.
