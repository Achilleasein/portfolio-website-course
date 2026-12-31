---
marp: true
theme: course
paginate: true
title: "Shipping it"
footer: "Lecture 5 of 6"
---

<!-- _class: title -->

# Shipping it

Lecture 5 · Checks, previews, rollback, updates and cost

<!--
1 min. The code is done. Now it has to reach people, again and again, without drama.
-->

---

## The path to live

```text
commit on dev ──▶ checks ──▶ preview site ──▶ you look at it
                                                    │
        live site ◀── checks ◀── merge dev → main ◀─┘
             │
             └──▶ looked at in a real browser ──fails──▶ back to the old version
```

- Every change is seen on a real address before it's live
- Going live is one decision: the merge

<!--
3 min. Three workflows in .github/workflows. In this repository they're switched off until you set DEPLOY_ENABLED; only the checks run.
-->

---

## The same checks here and there

| Command | Takes | Finds |
| --- | --- | --- |
| `npm run check:quick` | seconds | types, logic, secrets, dead links, pages that grew too big |
| `npm run check` | under a minute | also: every page in Chrome, the functions with a real database |
| `npm run check:full` | a minute | also Safari and Firefox |

- A git hook runs the middle one before each push
- GitHub runs all of them, then publishes **the files it tested**

<!--
2 min. tools/checks/check.mjs and checks.yml. If checks are slow, people skip them, so they run side by side. "The files it tested" matters: build again for the deploy and you've tested something else. The hook can be skipped; GitHub can't.
-->

---

## The guard

The live deploy first asks: was this really a merge from `dev`?

```sh
pr=$(gh api "repos/$GITHUB_REPOSITORY/commits/$SHA/pulls" --jq "…")
if [ -z "$pr" ]; then
  echo "::error::$SHA isn't the merge of a dev -> main pull request"
  exit 1
fi
```

A rule that only lives in people's heads gets broken on a Friday evening.

<!--
1 min. firebase-hosting-merge.yml. Protected branches are the normal way to do this. If your plan doesn't include them, a few lines of script do the job.
-->

---

## "Deployed" doesn't mean "works"

First `tools/smoke-test.mjs` reads the live site:

- Is this the version I just built? Is every page there?
- Is the security header there? Is a missing page a 404?
- Do the functions answer, and **refuse** when they should?

Then `e2e/tests/live.spec.ts` opens it in a real browser:

- Does each page start, without an error?

If one fails: put the previous version back, and turn the run red.

<!--
3 min. The version to go back to is noted before the deploy; if that fails, nothing is deployed. Rolling back takes seconds because the old files are still there. Note the third check: "refuses without sign-in" is as important as "works".
-->

---

## Try the safety net before you fall

For a long time we only read the HTML. Then we tried a script that crashes:

| | Reads the HTML | Runs it in a browser |
| --- | --- | --- |
| A good version | passes | passes |
| A script that crashes | **passes** | fails |
| After the rollback | passes | passes |

The visitor sees nothing, and the old check says all is well. `rollback-drill.mjs` repeats this every month, on an address nobody visits.

<!--
3 min. The rollback would never have started, because nothing told it to. In the drill the old version was back after 13 seconds. The drill uses the same code as a real release: a copy would only prove that the copy works. Ask: who has ever restored one of their backups?
-->

---

## A true story: the tests that never ran

```sh
node --test lib/
```

- On a laptop with a new Node: runs all the tests
- In CI, on Node 22: loads the **folder as one module**, reports `pass 1`

Green for weeks. Not one test had run.

```sh
node --test "lib/**/*.test.js"
```

**Look at how many tests ran, not only at the colour.**

<!--
2 min. It surfaced only because a second folder had no index file, so there the same command failed. Two lessons: use the same version in CI and locally, and now and then break something on purpose to see the check go red.
-->

---

## Dependencies: other people's code, your site

- A direct dependency brings many more with it
- Popular packages do get hijacked; it's usually noticed within days

**The two-week rule:** only versions at least 14 days old.

- A bot opens one update a week
- A script checks the age of **every** package it brings in
- All fine: merged by itself. A new major version: a person looks

<!--
3 min. tools/dependabot/check-update.mjs. The exception is a security fix for something you're exposed to: then the risk of waiting is larger. Ask how people decide that today.
-->

---

## A tag can move, a commit can't

```yaml
# whoever owns the tag decides what runs with your deploy key
- uses: some/deploy-action@v0

# exactly this code, until you change it
- uses: some/deploy-action@500ac625ca2dd40cbd15f7659af953801858032a # v0.11.0
```

The comment keeps it readable, and the bot updates both.

**Look inside too:** our pinned action ran `firebase-tools@latest`. The box was sealed, the content wasn't.

<!--
2 min. An action gets the secrets you pass to it. The deploy action was pinned to a commit, and that commit downloaded the newest command-line tool on every deploy, with the deploy key in its hands. Now the tool comes from our own lock file, and a test refuses "@latest" in any workflow.
-->

---

## A bill that can't surprise you

```ts
export function shouldDisableBilling(n: BudgetNotification): boolean {
  if (!Number.isFinite(n.costAmount) || !Number.isFinite(n.budgetAmount)) return false;
  if (n.budgetAmount <= 0) return false;
  return n.costAmount >= n.budgetAmount;
}
```

- A budget alert only sends an email. This one **pulls the plug**
- The pages stay up; the functions stop
- Cost data is hours late, so it can go slightly over

<!--
2 min. functions/src/capBilling.ts. Unlinking billing is brutal and would be wrong for a business. Decide in advance what you'd rather lose: the extras or the money.
-->

---

## Demo: make the checks fail

```sh
npm run build && npx vite preview &
node tools/smoke-test.mjs http://localhost:4173 --build build
BASE_URL=http://localhost:4173 npm --prefix e2e run test:live
```

- Which checks pass on a plain file server? Which can't?
- Make the main script crash. Which of the two notices?
- Run the tests with the folder, then with the pattern, on Node 22

<!--
5 min. Script in README.md. The API, header and 404 checks fail from the start, because the preview server only hands out files.
-->

---

## Take away

- One path to live, and a machine guards it
- Check the live site as a visitor would, and be able to go back
- Try the way back before you need it
- A green check you've never seen red proves little
- Decide about old code, moving tags and cost in advance

**Next:** people who don't mean well.

<!--
3 min with questions.
-->
