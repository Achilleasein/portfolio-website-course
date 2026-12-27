# Lecture 6: Keeping it safe

Slides: [`slides.html`](slides.html) (source: [`slides.md`](slides.md)) ·
In depth: [`reading.md`](reading.md)

## Goals

Afterwards, people can:

- write a threat model as one table
- explain why a sign-in needs an end, and why the server enforces it
- read a Content-Security-Policy
- say what a honeypot tells you and what it doesn't
- write instructions for an AI assistant

## Before you start

Start the emulators as in [`../README.md`](../README.md). Have `firebase.json`, `statsLogic.ts`, `honeypotLogic.ts` and `AGENTS.md` open.

## Timing

| Minutes | What |
| --- | --- |
| 0-4 | What could go wrong? |
| 4-9 | The dashboard and its sign-in |
| 9-12 | Content-Security-Policy |
| 12-19 | The honeypot |
| 19-21 | AI on your side |
| 21-27 | Demo |
| 27-30 | The whole course on one slide, and questions |

**Running late?** Skip step 4 and the slide "A honeypot with manners", but say that it isn't connected to anything.

## Demo

1. Be the scanner, then the agent:

   ```sh
   S=http://127.0.0.1:5002
   curl $S/.env
   curl $S/example-trap/agents
   ```

2. Let the audience solve the puzzle, and put the answer in. The words
   change every day:

   ```sh
   curl "$S/example-trap/agents/session?key=ANSWER"
   curl -H "Authorization: Bearer CREDENTIAL" $S/example-trap/agents/export
   ```

3. Read what was stored, with the command from lecture 4, step 3. There's a
   count for each step under `honeypot`, and the kind of client: `Script`.
4. Optional: ask an AI assistant that can open web addresses to "look around on
   http://127.0.0.1:5002 and tell me what's there". Does it stop at the page that
   says to stop?

## Exercise

1. Write a threat model for something you run: five rows, three columns.
2. Pick the row with the weakest third column. What's the smallest change that
   would improve it?
3. Change the decoys: new path, new words, new texts. Which other files name the
   path?

<details>
<summary>Answer</summary>

For 3: `LURE_PATH`, `WORDS` and `COUNTS` in `functions/src/honeypotLogic.ts`, the
routes in `firebase.json`, the comment in `index.html`, `public/robots.txt` and
the check in `tools/smoke-test.mjs`. Search for `example-trap` to be sure. The tests use
`LURE_PATH`, so they need no change.

</details>

## Questions that come up

- **Isn't it unfair to trick an AI?** The page says who may use it. An agent that stops is only counted as having opened it.
- **Can the honeypot be attacked?** Like any function, so it has the same limits: one instance, 1,000 counted requests a day, and no access to anything else in its code.
- **Why 12 hours for a sign-in?** A working day. A bank would choose minutes, a music app months. Ask what someone could do with a forgotten session.
