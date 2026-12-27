# Reading: from the browser to the cloud

The slides give the outline. This is the longer version, to read before or
after the lecture.

## What a visit is made of

Someone clicks a link to `/cv`. Before any of our work counts, their browser
has looked up the domain, opened an encrypted connection and asked a server
near them for one path. That server belongs to a content delivery network: a
large set of machines around the world that all hold copies of the same files.
It finds `cv.html`, sends it, and is done. No program of ours has run.

This is the most important fact about the site. A file has no bugs at run
time, no memory to run out of and no version of a language to update. If a
million people come at once, the network hands out a million copies.

What arrives is a complete page: the title, the text, the links. The browser
can show it before anything else has loaded. It also names a script and some
styles. The browser fetches those, React starts, and from here on the page is
an application: a click on "Articles" no longer asks for a page. The program
that's already running changes the address and draws the new content.

So the site is two things in turn. First a document, then an application. Most
of the interesting decisions are about the moment between the two.

## Why not a server that builds each page?

That's how much of the web works, and for good reasons. A shop must show the
stock as it is now. A mailbox is different for each person. If the content
depends on *when* it's asked for or *who* is asking, somebody has to compute
it at that moment.

A personal site is the same for everyone and changes a few times a month. All
that computing would produce the same result every time. So it's done once,
when the content changes, and the result is stored as files. The question to
ask of any page isn't "is it dynamic?" but **"how long does the answer stay
true?"** A second, a day and a month lead to different designs.

The price is that a new sentence on the home page needs a build and a deploy.
Lecture 5 makes that a matter of minutes. If ten editors changed text all day,
it would be the wrong trade.

## The part that does run

Four things can't be files. An email needs a password that visitors mustn't
see. A captcha's answer must be checked by someone the visitor doesn't
control. A count has to be kept somewhere. And the private dashboard needs
someone to decide who the owner is.

Each is a function: a small program that runs when its address is asked for,
and otherwise doesn't exist. No machine is waiting, so there's nothing to pay
while nobody calls. The drawback is that a function that has been asleep takes
a second or two to answer. That's acceptable when sending a message. It
wouldn't be for showing a page, which is one more reason the pages don't
depend on one.

In `firebase.json`, the `rewrites` list connects the two worlds. `/api/contact`
looks like any other address of the site, but is passed on to a function. The
browser sees a single site, which keeps things simple: no permissions between
different domains, and one security policy.

## Caching, properly understood

A browser keeps copies of what it has downloaded. The question is when it may
use a copy without asking.

For pages the answer is "never without asking" (`no-cache`). The browser sends
the fingerprint of its copy, and if nothing changed, the server answers with
an empty "304 Not Modified". It costs a short round trip and nothing more.

For scripts and styles the answer is "for a year, don't even ask"
(`immutable`). That sounds dangerous: what if there's a fix? The build solves
it by putting a hash of the content in the name. A changed file is a *new*
file. The old name will never have different content, so a copy of it can't be
out of date.

The two rules only work together. The page is always fresh, and it names
exactly the assets that belong to it. Turn them around, with a page cached for a
year and assets under fixed names, and you get the classic mess: visitors with an
old page asking for scripts that no longer exist.

## Thinking about failure

Draw the parts and cross one out. What still works?

- **A function:** the pages are fine. The form says it couldn't send.
- **The database:** the pages are fine. Visits aren't counted, and nobody is
  told, because a visitor can do nothing about it.
- **The captcha provider:** the page explains and offers email instead. This
  happens more often than you'd think: some company networks block it.
- **The hosting:** everything is down. It's the one thing we truly depend on, so
  it's also the simplest and the best tested by others.

A useful order for any system: list what it does by importance, and check that
the top of the list depends on the fewest parts.

## Look it up in the code

- `firebase.json`: `rewrites`, `redirects` and the cache headers
- `src/index.tsx`: where the document becomes an application
- `src/recaptcha.ts`: what careful handling of an unreliable outside service
  looks like, with two sources and two time limits

## To think about

1. Which page of a site you use could be a file, and isn't?
2. The home page plays a two-second intro on the first visit. What does that
   cost, and who pays?
3. What would you have to change if the site had to work offline?
