# Reading: shipping it

## Small steps on a railing

Deploying is frightening when it's rare, large and done by hand. It gets
boring when it's frequent, small and done by a machine, and boring is the goal.
Each release here goes through the same steps. None of them is clever. Together
they mean that a mistake is caught by the cheapest step that can catch it.

| Step | Catches | Time until you know |
| --- | --- | --- |
| Types | a missing field, a wrong name | seconds |
| Unit tests | a wrong decision | seconds |
| Build | a page that comes out empty | a minute |
| Tests in a browser | a button that does nothing, a page that jumps | a minute |
| Preview | "it looks odd on my phone" | minutes, needs a person |
| Smoke test | a missing route, header or file | minutes |
| Browser on the live site | a script that crashes | minutes |
| Rollback | everything else, before many see it | minutes |

A new kind of mistake usually means a new line in one of these steps. Choose
the highest one that could have caught it.

## Checks people really run

The best check is worth nothing if it's skipped, and slow checks get skipped.
`npm run check` does in 40 seconds what would take a few minutes one after the
other, because whatever doesn't depend on something else runs at the same
time. If one step fails, the others still finish. Nothing is more tiring than
repairing one fault to learn about the next.

There are three sizes. The small one takes seconds and is for while you work.
The middle one runs by itself before each push. The large one adds the other
browsers. GitHub runs the same steps again, because "it passed on my
computer" is a sentence about your computer.

One detail there is easy to miss. The checks build the site once and the
deploy publishes *those* files. If the deploy built the site again, you'd be
publishing something nobody has tested. Nearly always it would be the same.

Some of the cheapest checks compare the project with itself. The list of pages
is written down in five places. The form and the server each know how long a
message may be. A dozen lines read both and compare them. They take
milliseconds, and find the mistake that otherwise looks like a
mysterious fault two weeks later.

A test that sometimes fails is a different matter. It's tempting to run it
again. But it's telling you something: either the test is guessing, or the site is
sometimes broken. After the third "just run it again", nobody believes red
any more.

## A preview is worth more than a description

Each push to `dev` updates a real address with real hosting. You can open it on
a phone, send it to a friend and leave it overnight. It finds what tests don't
look for: a line that breaks badly, a word that's wrong.

It isn't the live site, though, and it's good to know where it differs. The
captcha accepts only listed domains, so forms don't work on a preview. The
functions are the live ones, shared by both. A preview shows the new pages
against the current backend, which happens to be exactly the situation right
after a release.

## Two halves that change separately

Pages and functions are deployed at different moments. For a while, a new page
talks to an old function, or the other way round. And there's always somebody
who opened the page an hour ago and still has the old one in a tab.

So any change to what they say to each other has to work in both directions.
Add before you remove. Deploy the function that understands both forms, then
the page that uses the new one, and remove the old form later. With one user it
looks like pedantry. With a thousand it's the only way that doesn't break
something for a few minutes each time.

The tab from an hour ago has another problem. Its pages are split into files
(lecture 2), and the names contain a fingerprint of the content. A release
replaces them. When the visitor clicks on "Projects", the old tab asks for a
file that's gone. On this site the screen simply went empty. Now the page
notices, loads itself again and shows the new version. It does so once a
minute at most, since a page that reloads for ever is worse than one that says
"this didn't load".

## What a smoke test is for

Unit tests ask: is the logic right? A smoke test asks: is it switched on? It
opens the real address, after the real deploy, and looks at it from outside.

Its quality depends on what it compares. "The server answered 200" says very
little. Some servers answer 200 to everything. "The page contains the site's
name" is better. "It contains the name of the script I built two minutes ago"
is better still, because it proves that *this* version is live, not the one from
yesterday.

Some of the checks want a refusal. `/api/admin/stats` without a sign-in must
answer 401. If it ever answers 200, the site looks perfectly healthy and is
wide open. Things that must not happen need a check as much as things that
must.

And all of these only *read* the page. None of them runs it. If the script
crashes on its first line, the HTML still looks perfect, every file is there, and
the smoke test is content. The visitor has a page where nothing works. So a real
browser opens the main pages as well, right after the deploy.

If a check fails, the previous version comes back by itself. That's possible
because a version is a complete set of files that is never changed, only
replaced. Rolling back means pointing to the old set again. For the functions
it's harder, as the next section shows, and the data doesn't have it at all. That's worth remembering when you
decide where to be careful.

## Practising the fall

This site had a rollback for a long time. It was well thought out, it was
described in the handbook, and it had never been used. When we finally tried it
with a script that crashes, the checks passed and the rollback never began.
Nothing in it was wrong. Nobody had woken it up.

Looking closer brought up more. If the version to go back to couldn't be read,
the release went ahead anyway, without a net. If the checks were cancelled or
took too long, that didn't count as a failure. And nobody asked afterwards
whether the old version was really back.

So there's a drill. A script publishes a good version on a temporary address,
then one that crashes, and expects the checks to refuse it. It rolls back, and
expects them to pass. It runs once a month by itself and takes the same path as
a real release. The first time, the old version was back after 13 seconds.

Then we tried the same with the functions, and that rollback didn't work either.
Google deletes the built image of an old version after a day, so there was
nothing left to start. The failed attempt also blocked the next deploy. And after
a rollback that did work, the next version was deployed and never reached anyone.
All the tests had passed, because they tested our idea of how Google Cloud
behaves. Now the script keeps the old source and can build it again.

It's the same with backups, spare keys and fire exits. Having them is a
feeling. Having used them is knowledge.

## The tests that never ran

This happened. The command `node --test lib/` ran all tests on a laptop. The
build server used an older version of Node, where the same command means "load
this folder as one module". The folder had an `index.js`, which loaded without
trouble. One test, one pass, green.

It was found by accident. A second folder of tests was added that had no
`index.js`, and there the same command failed.

It's worth asking what would have found it earlier:

- **The same version everywhere.** The command wasn't wrong. It was right in
  one place and wrong in another.
- **Looking at the number.** "1 passed" was in the log every time.
- **Seeing it fail.** Break a rule on purpose, push, and watch the check turn
  red. It takes five minutes, and you'd have known on the first day.

A check is a claim: "if this breaks, I'll tell you". Until you've seen it
happen, it's only a claim.

## Other people's code

A small project has about ten direct dependencies and many hundreds of
indirect ones. Each was written by someone whose account can be taken over. It
happens several times a year with popular packages. A harmful version is
published, and thousands of build servers install it within the hour.

Such versions are usually found within days. So a simple rule removes most of
the risk: don't be among the first. Here, a version has to be two weeks old.

The rule has to include what an update *brings along*. The package you know may
be a month old and depend on one from yesterday. `check-update.mjs` compares
the lock files before and after and looks up the age of every version that's
new.

There's a real tension here. A fix for a security hole is also a new version.
Waiting two weeks with a known hole may be worse than the small risk of a
harmful release. The question is whether the hole can be reached in *your*
use. In a tool that runs only on your own machine, with your own files, often
not. In something that reads requests from strangers, yes.

A related point is names that can move. `@v0` of a build step is a label, and
its owner can attach it to different code tomorrow. That code then runs with
your deploy key. A commit hash can't be moved.

Pinning goes only as deep as you look. The step that deployed this site was
pinned to a commit. That commit contained a line which downloaded the *newest*
version of a command-line tool, on every deploy, and handed it the key. The
label was fixed and the content wasn't. When you pin something, read what it
fetches while it runs. Here a small script replaced it, which uses the version in
the project's own lock file.

## The bill as part of the design

Cloud services charge by use, and use isn't in your hands. A loop in your own
code or a stranger with a script can run up a bill overnight.

An alert by email doesn't help while you're asleep. So there are two layers
that act by themselves. The first limits speed: one small instance for each function,
however many requests come. The second is a cut-off: when the month's cost reaches
the budget, a function disconnects the project from its billing account.

That's drastic, and right for a personal site: the pages stay, the extras stop.
A company would never do it, because an outage costs more than the bill. What
both have in common is that the choice was made on a quiet day and written down
in code.

## To think about

1. Which of your checks have you seen fail? When was the last time? And your
   rollback: when did it last run?
2. What's the one step in your deploy that only one person knows?
3. Your cloud bill is ten times as high tomorrow. Who notices, and when?
