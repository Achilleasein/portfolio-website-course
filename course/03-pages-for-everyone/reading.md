# Reading: pages for everyone

## Who reads a page?

We build pages while looking at a large screen, with a mouse, a fast
connection and good eyesight. Then we send them to a search engine, to the
program in a chat app that wants a title and a picture, to someone with a
screen reader, to someone on a train, and to someone holding a baby with one
arm. Most of what helps one of them helps the others. That's the theme of this
lecture.

## Printing the application

An application that draws itself in the browser starts as an empty page.
Everyone who doesn't run the program sees nothing.

React components are functions, and functions can run anywhere. So the build
makes a second copy of the app for Node.js, starts it once for each address
and writes down the HTML that comes out. That's all pre-rendering is: running
the program in advance and keeping the result.

Three details in `tools/prerender.mjs` separate a script that works from one you
can rely on:

**It checks its own result.** A page with fewer than 200 characters stops the
build. Without that line, a component that fails quietly would publish an
empty page, and you'd learn about it from a search engine, weeks later.

**It replaces exactly one thing or refuses.** Each page needs its own title, so
the script replaces the one in the template. If somebody later adds a second
`<title>`, or reformats the line, an ordinary replace would do the wrong thing
or nothing at all, in silence. `replaceOnce` counts first.

**It escapes.** An article may be called `"Quotes" & <tags>`. Placed in HTML
as it is, it breaks the page. The same mistake with text from a stranger is a
security hole, so it's a good habit even where you wrote the text yourself.

## The handover

Now there's real HTML, and then the app starts and wants to draw the same page.
There are two ways to go on.

**Hydration** keeps the HTML and attaches the program to it. The visitor sees
the page at once. In exchange, the program must produce exactly the same HTML
in the browser as it did during the build. Anything that depends on the
visitor, such as the screen width, the time or "have you seen the intro",
breaks that promise, and the errors are hard to track down.

**Drawing again** ignores the HTML. This site does that: a style hides the
pre-rendered copy and the app draws from scratch. The logic stays simple. The
visitor waits for the script, as with any single-page app, and the copy serves
everyone who has no script.

For a site where the first second decides whether people stay, hydration is
worth the trouble. Here it wasn't. What matters is knowing what you gave up.

`<noscript>` is easily misunderstood, by the way. It means "scripting is
switched off", not "the script failed". In a tunnel, behind a strict company
filter or during a bad release, scripting is on and the file still doesn't
come. For a long time this site stayed dark in that case. Now the style that
hides the copy also ends after five seconds, by itself. It's a CSS animation
and not a timer in JavaScript, because the thing that catches a failure
shouldn't depend on what failed.

## There, and still not visible

This happened too. The build wrote the whole home page into the HTML and
checked that the text was long enough. Everything was green. Without
JavaScript, visitors saw a menu and a footer with nothing between them.

React has a clever way to send large pages. It sends the frame first, puts the
rest in a hidden block, and adds a tiny script that moves it into place. The
site has a strict security policy that blocks scripts written into the page
(lecture 6). Each of the two is a good idea. Together they left the text in the
hidden block for ever.

Nobody had made a mistake you could point to. The check asked the wrong question:
"is the text in the file?" instead of "can somebody read it?" Those are the
same until they aren't. So now a real browser opens each page with JavaScript
off and counts the visible text. And because the cause is known, the build also
stops if a page contains an inline script at all.

When you write a check, ask how it could pass while the visitor sees nothing.

## The honesty of a 404

A status code is the machine-readable part of an answer. People see "Page not
found"; programs see a number.

Single-page apps are often set up so that every unknown address returns the
home page, because the router in the browser will sort it out. For people it
does. For programs, every address now exists. Search engines find the same
page under many names. A tool that looks for broken links finds none. And your
own checks lose their meaning, because "does it answer 200?" is always true.

The fix is a list of what really exists: each page has its file, the few
special routes are named one by one, and everything else gets `404.html` with a
404 status. That file starts the app too, so visitors see the site's own
friendly page.

## Accessibility as good construction

Much of it is simply using the right element. A `<button>` can be reached with
the keyboard, reacts to Enter and Space, and is announced as a button. A
`<div>` with a click handler looks the same and does none of it. You'd have to
add each of these by hand, and you'd forget one.

A few cases where this site had to do more:

- **Headings that type themselves.** To a screen reader, letters appearing one
  by one are noise. The full text is in `aria-label`, and the animation is
  hidden.
- **Five links that all say "GitHub Repository".** Obvious when you can see the
  card around each one. In a list of links read aloud, they're all the
  same. Each has the project's name in text only a screen reader gets.
- **Errors.** Red text below a form is easy to miss if you can't see it.
  `role="alert"` has it read out when it appears.
- **Navigation.** When a browser loads a page, a screen reader starts again at the
  top. A single-page app loads nothing, so the app has to move the focus itself.

That last one is a pattern beyond accessibility. The platform does many things
nobody mentions. When you replace a part of it, you inherit its duties, and you
often find out what they were from the people who relied on them.

**Reduced motion** is a setting people choose because movement makes some of
them ill. Respecting it means more than switching off an animation: the page
must also make sense without it. The terminal shows its final frame, not an
empty window.

## What tools can and can't tell you

Automatic checkers are quick and tireless. They find missing labels, weak
contrast and headings in the wrong order. They can't tell whether an `alt`
text says anything useful, whether the focus moves in a sensible order or
whether the page can be understood. Run the tool first so that people don't
waste time on what it can find. Then use the page yourself, without a mouse.

## To think about

1. Share a link to your favourite site in a chat. What does the preview say?
   Who wrote that text?
2. Name something your browser does for you that you've never thought about. What
   would break if a site took it over?
3. If a page can't be both quick to show and simple to build, which would you
   choose for a hospital's emergency page?
