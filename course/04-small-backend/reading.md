# Reading: a small backend

## The line you can't move

A browser belongs to its user. They can read all the code you send, change it,
or leave it out and talk to your server directly with a program of their own.
This isn't an attack. It's how the web works.

So there's a line, and it runs exactly where the request leaves the browser.
Everything on the far side is public. Everything that crosses it is a claim.
"This form was checked", "this person is the owner", "this visit came from a
phone": each is a sentence somebody typed.

Decisions therefore belong on our side of the line. That gives a simple test
for whether you need a backend: *would it matter if someone lied?*

## Reading a function from top to bottom

`functions/src/contact.ts` is a good one to read slowly, because the order is
the design.

**Method, type and size** come first. They need no thinking and cost nothing.
A 16 KB limit means that nobody can keep the function busy with a huge message.

**The hidden field.** The form has an input called "website" that people can't
see. Programs that fill in every field fill in this one. The function then says
"sent" and throws the message away. An honest error message would be a lesson:
the author of the bot would leave the field empty next time. Whenever you
refuse something, think about what the refusal teaches.

**Validation** comes before the captcha. That may look wrong, but a captcha
check is a request to another company and takes time, whereas looking at a
string is free. Cheap checks protect expensive ones.

**The captcha** is checked with the provider, and then once more by us: was it
solved on *our* site? Otherwise somebody could solve it elsewhere and use the
result here.

**The rate limits** come last. If they came first, anyone could use up the
twenty messages a day with rubbish, and real people would be locked out. A
limit that attackers can use up is a weapon in their hands.

**Sending** has a fixed recipient. The visitor's address appears only as the
address to reply to. Even if everything before it failed, this function could
annoy one person: the owner. That's a better guarantee than any check, since it
can't be got around. Look for places where you can make the bad outcome
impossible rather than unlikely.

## An attack in one line

Email is text. Headers come first, one per line, then an empty line, then the
message. A program that writes `Subject: message from ` followed by a name has
a problem if the name contains a line break. What follows becomes a header of
its own. `Bcc: ` and a list of addresses turns a contact form into a machine
for sending spam, from your account.

The same mistake has many names. In a database it's SQL injection, in a page
it's cross-site scripting, in a shell it's command injection. The pattern is
always the same: **data is placed into a language, and part of it is read as
instructions.** The best answer is also always the same: don't build the text
yourself. Hand over the parts separately and let a library put them together.
Removing dangerous characters is the second layer. This site does both.

Keep the pattern in mind for lecture 6, where the language is English and the
reader is an AI.

## Counting, but not people

Analytics usually starts with "collect everything, we'll see what we need".
Then there are identifiers, a consent banner, a retention policy, and a
database you'd hate to lose.

Turn it round: which question do I want answered? Here: which pages are read,
where do people come from, phone or desktop. None of these needs to know
*who*. So the browser sends the page, the referring address and the width
of the screen. The server keeps a host name and one of three words, and adds
one to a few numbers. What arrives isn't written down anywhere, so it can't be
combined, subpoenaed or stolen later.

Something is lost. "Forty views" may be forty people or one person with a
reload habit. Before you regret that, ask what you'd do differently if you
knew. If the answer is "nothing", you didn't need it.

## Keeping numbers honest

A public counter invites nonsense. Each check removes a kind of it: other
sites, known bots, addresses that don't exist, and too many from one place.
The list of real pages comes from the site's own sitemap, so it's never out of
date, and nobody can fill the database with invented addresses.

Every refused request gets the same `204 No Content` as an accepted one. If you
build something like this, write that down for yourself. You'll spend an
afternoon wondering why your test isn't counted, and that's the feature working.

Limits have a limit of their own. They depend on knowing who's asking, and
usually all you have is a network address, which a whole office can share and
an attacker can change. So there are two layers: one per visitor, which is
polite, and one for the whole day, which is firm.

## Your own code is a visitor too

The limits were made for strangers. The first to run into them was the site
itself: a mistake in the dashboard made one open tab repeat a failed request
without a pause (lecture 2 has the details). One small instance refused most of
them with "too many requests", the cost stayed capped, and the public
functions weren't affected, because each has an instance of its own.

It went unnoticed for weeks. A limit that works quietly hides the problem it
protects you from. So look at the logs now and then, and ask of every "too many
requests" who sent it. If a request may be repeated by a program, give it a
longer pause each time and an end.

## Making decisions testable

`stats.ts` talks to the database and is awkward to test. `statsLogic.ts`
imports nothing: it takes values and returns values. All decisions are in the
second. "Is this the owner?" is a function with an object as input, and a test
for it is one line.

The tests concentrate on refusals: the wrong address, an address that isn't
verified, a different way of signing in. A test that the owner gets in is
useful, but if it breaks, you'll notice within a day. If the *refusal* breaks,
nobody will ever call you.

## To think about

1. The captcha keeps out bots and annoys people. What else could you try
   first, and how would you know if it's enough?
2. Find a form on a site you use. What would happen if you sent it without
   the browser?
3. What does your own product collect that no decision depends on?
