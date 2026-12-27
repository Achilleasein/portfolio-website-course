---
marp: true
theme: course
paginate: true
title: "A small backend"
footer: "Lecture 4 of 6"
---

<!-- _class: title -->

# A small backend

Lecture 4 · Functions, validation and counting without tracking

<!--
1 min. Until now everything was files. Today: the few things files can't do.
-->

---

## When do you need a server?

When the browser can't be **trusted** with it.

| Function | Why not in the browser? |
| --- | --- |
| `sendContact` | the mail password would be public |
| `downloadCv` | the captcha answer must be checked by someone else |
| `recordHit` | anyone could write any number |
| `adminStats` | "am I the owner?" can't be the visitor's decision |

<!--
3 min. Everything sent to the browser is public, and everything coming from it can be made up. That sentence explains the whole lecture.
-->

---

## A function is a request handler

```ts
export const recordHit = onRequest(
  { region: "us-central1", maxInstances: 1, concurrency: 1,
    memory: "256MiB", timeoutSeconds: 10 },
  async (req, res) => {
    if (req.method !== "POST") {
      res.set("Allow", "POST").status(405).send("Method Not Allowed");
      return;
    }
    …
```

- Runs only when called, sleeps for free
- `maxInstances: 1` caps the cost, whatever happens

<!--
3 min. functions/src/stats.ts. A normal service scales up under load. Here we refuse to: a flood makes the site's extras slow, not expensive. For a shop this would be wrong. For a personal site it's right.
-->

---

## The contact form: cheapest check first

1. Right method, JSON, under 16 KB?
2. Hidden field filled in? A bot. Say "sent" and drop it.
3. Name, email and message valid?
4. Captcha correct? *(asks Google: slow)*
5. Under the limits: 3 per visitor per 10 minutes, 20 a day?
6. Send, only ever to the owner

<!--
3 min. functions/src/contact.ts. Order matters: free checks first, network calls last. The limits come after the captcha so that failed attempts can't use up the day's 20 messages. Ask why the bot gets "sent" instead of an error: an error would teach it.
-->

---

## Validation: remove what can hurt

```ts
const CONTROL_SINGLE_LINE = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]/g;
const name = str(b.name).replace(CONTROL_SINGLE_LINE, " ").trim();
```

An email header ends at a line break. So this "name" is an attack:

```text
Bob\r\nBcc: ten-thousand@victims.example
```

The browser checks too, but only to be helpful. **The server's check is the one that counts.**

<!--
3 min. Header injection. Without it, a contact form becomes a spam cannon. Second layer: the visitor's address is only ever a structured Reply-To, never a recipient.
-->

---

## Counting visits without tracking people

```json
{ "date": "2026-11-29", "views": 42,
  "pages": { "/": 20, "/cv": 12 },
  "referrers": { "github.com": 2 },
  "devices": { "desktop": 30, "mobile": 10 } }
```

One document a day. No cookies, no IP addresses, no user agents, no IDs.

**You can't leak what you never stored.** And there's nothing to ask consent for.

<!--
3 min. What we lose: unique visitors, sessions, paths through the site. Do we need them? No decision depends on them. Consent rules differ by country and this isn't legal advice, but storing nothing personal is a good place to start.
-->

---

## Keep junk out of the counts

- The request must come from our own site
- Bots and scripts are ignored
- Only pages listed in `sitemap.xml` count
- Per visitor: 60 in 10 minutes. In total: 10,000 a day

Ignored requests get the **same** answer as counted ones: `204`.

<!--
2 min. The sitemap trick: without it, anyone could fill the database with made-up addresses. None of these stops a determined person. They keep the numbers useful and the cost bounded.
-->

---

## Logic apart from plumbing

```text
stats.ts        request, database, answer     hard to test
statsLogic.ts   decisions, no imports         easy to test
```

```ts
test("only the owner's verified Google account is the owner", () => {
  assert.equal(isOwner(owner, "owner@example.com"), true);
  assert.equal(isOwner({ ...owner, email_verified: false }, …), false);
});
```

45 tests, well under a second, no emulator.

<!--
2 min. The pattern has a name, functional core and imperative shell, but the idea is just: put the decisions where a test can reach them.
-->

---

## Demo: a visit, end to end

```sh
npm run test:functions
npx firebase emulators:start --project demo-course \
  --only auth,firestore,functions,hosting
```

- Send a visit with `curl`, read the document it made
- Send a made-up page: same answer, nothing stored
- Break a check, and see which test notices

<!--
7 min. Script and one-time setup in README.md. Start the emulators before the lecture. A project name starting with "demo-" never touches the cloud and needs no account.
-->

---

## Take away

- Never trust the browser; check on the server
- Cheap checks first
- Store the least that answers your question
- Put decisions where tests can reach them

**Next:** getting all this live without breaking it.

<!--
3 min with questions.
-->
