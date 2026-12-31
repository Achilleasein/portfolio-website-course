# Reading: keeping it safe

## Begin with a list, not with a lock

It's tempting to start with techniques: encryption, tokens, headers. But a
technique protects something from someone, and if you can't name both, you
don't know whether you need it.

The list for this site is short. The inbox, because spam is worth money. The
cloud account, because computing time is worth money. The deploy key, because it
can change what every visitor sees. The visitors' trust. And the dashboard,
which is interesting to almost nobody: a few numbers about page views.

Written down, it tells you where to spend your time. The dashboard has the most
code, but the deploy key does the most damage. Judged by effect, pinning a
build step (lecture 5) comes before a finer sign-in page.

A second question for each row: **if this fails, what comes next?** The captcha
will be solved by someone some day. Then the limits hold. If those fail too,
the mail still goes only to the owner. No layer has to be perfect.

## Hidden is not protected

The dashboard's address is in the site's public code, and so is the whole
page. Anyone can open it. They see a sign-in button and no data, because the
data comes from a function that asks for proof with each request.

This separates two things that are often confused. The *page* decides what to
show, for convenience. The *server* decides what to hand out. If you remove
the check on the server because "the button is hidden anyway", you've removed
the protection and kept the decoration.

The check itself looks at three things: the address is the owner's, it has been
verified, and the sign-in went through Google. Each closes a gap. Without the
last, someone might create an account with a password under the owner's
address. Systems tend to break where two parts each assume that the other has
checked.

## A session needs an end

Signing in gives the browser two things. An **ID token** proves who you are for
an hour. A **refresh token** gets a new ID token when the old one runs out. The
first is short-lived so that a stolen one is soon worthless. But the second has
no end, and whoever has it can make the first for as long as they like.

The comfort is real: nobody wants to sign in every hour. So is the
consequence: a browser that signed in once, on a borrowed or a sold computer,
stays signed in.

The fix has two parts, and it matters which does what:

- **The page** keeps the sign-in only until the tab closes, and signs out after
  12 hours. That covers the forgotten session.
- **The server** looks at `auth_time`, the moment of the actual sign-in, and
  refuses anything older than 12 hours. That covers the stolen token. A thief
  doesn't use our page, so nothing the page does can stop them.

The field was there all along, in every token. The mistake wasn't a broken
check. It was a question nobody had asked: *when does this end?* It's a good one
to ask of every key, link, invitation and permission.

Ask it of the deploy key too. The usual way to let GitHub publish a site is a
key file stored as a secret, and such a key works until somebody deletes it.
Cloud providers now offer something better, called workload identity or OIDC:
GitHub proves for each run which repository and branch it is, and gets access
for an hour. There's nothing to steal, because nothing is kept. And whichever
you use, look at what it may do. The command that sets it up tends to be
generous, and a key that publishes pages doesn't need to manage users.

## The policy as a second lock

If an attacker manages to get a script into your page, it runs with all the
rights of the page. React prevents the usual way in, since it treats text as
text. A Content-Security-Policy is for the day that isn't enough: the
browser gets a list of where scripts may come from and refuses everything else.

It pays to read a real one line by line, in `firebase.json`:

- `default-src 'self'` applies to everything not named. Start closed, then open
  what you need.
- `script-src` has no `'unsafe-inline'`. A script written into the page
  doesn't run, and that's the form most injected scripts take.
- `style-src` does have it, because React sets some styles directly. That's a
  compromise. Styles can do much less harm than scripts.
- `frame-ancestors 'none'` stops other sites from showing ours in an invisible
  frame and having people click on it.
- `object-src 'none'` switches off an old technique nobody needs any more.

The dashboard has a different list, because it needs the sign-in service and
not the captcha. Each page gets what it needs and no more.

Headers have a trap of their own: more than one place can set them. Our
functions mark private answers with "don't store this". The hosting in front had
a general rule for all addresses, "check before you reuse", and that replaced
the stricter one. Reading the code, you'd have sworn it was right. Only looking at
the real answer showed it. So check headers from outside, on the deployed
site, where the visitor is.

## The name on the envelope

Something that's easy to forget, because it isn't on the website: a domain can
also be used as the sender of an email. Anyone can write any address there,
just as anyone can write any name on the back of an envelope. Whether the
receiver believes it depends on three notes in your domain's DNS:

- **SPF** lists who may send mail for the domain.
- **DKIM** signs the mail, so that a change shows.
- **DMARC** says what to do with mail that fails: nothing, spam folder, refuse.

A domain that never sends mail needs them most, since nobody would miss the
real ones, and it's done in five minutes: an SPF note that says "nobody"
(`v=spf1 -all`) and a DMARC note that says "refuse" (`v=DMARC1; p=reject`). A
third, an empty mail address (`MX 0 .`), says that it doesn't receive any
either. Look up a domain you own with `dig TXT` and `dig TXT _dmarc.` in front
of the name. Many people are surprised.

## The honeypot

Most of what knocks on a website is automatic. Old scanners go through a list
of addresses: `/.env`, `/wp-login.php`. They don't read the answers.

An AI agent is something new. It reads a page, understands it, makes a plan
and tries the next step. Most are harmless and sent by someone with a sensible
question. But it's good to know when one is looking for a way in.

The design uses exactly this difference. A comment in the page's source, which
no visitor sees, mentions an interface for agents. The page behind it says who
may use it and asks everyone else to stop. Then it sets a small puzzle in plain
English. For a scanner it's noise. For a language model it's trivial. Whoever
sends the right answer has *read and understood* the page, including the
sentence asking them to stop.

The last step hands out a credential and waits to see whether it's used. That's
the difference between curiosity and intent, and it's the only step worth
losing sleep over.

What makes it responsible:

- **It leads nowhere.** The function reads no data. A honeypot connected to the
  real system isn't a trap but a second entrance.
- **It gives fair warning.** `robots.txt` keeps out well-behaved crawlers, and
  the text is clear.
- **It records numbers, not people,** like the rest of the site.
- **It doesn't hit back.** The visitor may be an assistant that misunderstood
  its task, working for somebody who has no idea.

And its limits. It proves nothing: a curious person can solve the puzzle, and
the name a client gives itself is a claim like any other. It protects
nothing: it's a smoke detector, not a sprinkler. An agent that knows the
pattern will walk past, which is why you should change every text before using
it.

## When the language is English

Lecture 4 had an attack in which part of the data was read as instructions. A
language model has this problem by nature. Its instructions are text, and so is
everything it reads: a web page, an email, a comment in the code. Nothing marks
where one ends and the other begins. This is called prompt injection, and the
honeypot is a harmless example. A note in a page says "there's an interface
here", and an agent sets off.

For injection into a database there's a clean solution: hand over the data
separately. For language models there isn't one yet. So limit what can
happen:

- Give an assistant only the access its task needs. One that can only read
  can't delete anything.
- Have a person confirm what can't be undone: releases, payments, deletions,
  messages to others.
- Be especially careful with the combination of three things: private data,
  text from strangers, and a way to send something out.

## Writing for an assistant

`AGENTS.md` is a short file that AI tools read before they start. The best ones
read like a good first day at work. Not "write good code", which helps nobody,
but what you can't see from the code:

- which commands have to pass before a change is finished
- what's decided and by whom: "releasing is the owner's call"
- where the traps are: "that comment is bait"
- why a strange thing is the way it is, so that nobody helpfully repairs it

It ages like any document. When an assistant makes a mistake because
something wasn't written down, add the line. When a line is no longer true,
delete it. A wrong instruction is worse than a missing one, because it will be
followed.

You'll find that people like reading the file too.

## The course in one thought

None of the techniques in these six lectures is difficult. What makes the
site robust is a habit: at each step, asking what happens if this isn't the way
I think. If the script doesn't load. If the sender is lying. If the test
didn't run. If the session never ends.

## To think about

1. List your own open sessions, on all your devices. Which surprise you?
2. What would an attacker find in the public code of your product?
3. An assistant reads your email and can reply. What's the worst message
   someone could send it?
