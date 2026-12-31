# Reading: the front end

## The idea behind React

Without a framework, changing a page means giving orders: find this element,
change its text, remove that one. It works until there are twenty things that
can change in any order, and then nobody knows what the page looks like after
a given series of clicks.

React turns it around. You write a function that answers one question: *given
this data, what should the page look like?* When the data changes, React asks
again, compares the answer with what's on the screen and changes only the
difference. You describe states, not transitions. The number of things to
think about falls from "every path that leads here" to "what's true now".

That explains rules that otherwise look arbitrary. A component shouldn't
change things while it's being drawn, because React may ask twice. Items in a
list need a `key`, because React has to recognise the same item when the order
changes. Side effects such as timers and requests live in `useEffect`, because
they belong to a moment, not to a description.

An effect runs again when something it depends on changes, and that needs
care. The dashboard once had an effect that said "if the document isn't loaded
yet, fetch it". When the server refused, the state changed to "error". That's
a change, and the document still wasn't loaded, so the effect fetched it again.
One open tab sent thousands of requests in half an hour. The mistake is easy to
make, because nobody had tried what happens when the server says no. The effect now
fetches only when it's asked to, and a failure ends with a "Try again" button.
A person clicks slowly. An effect doesn't.

## Content as data

Look at `src/content/home/Experience.tsx`. On top there's a list of plain
objects, below it the markup that draws one entry. It's a small step with
large consequences:

- A new entry can't be formatted differently from the others by accident.
- The compiler knows what an entry needs. Leave out the description and the
  build stops, with the line number.
- Someone who doesn't know React can still edit it.

Projects work the same way, and there the type demands an `imageAlt`. A rule
that would otherwise be a reminder in a style guide is now impossible to
forget.

When is this no longer enough? When people who don't use git need to edit it,
when it changes without a release, or when it's too much to send to every
visitor. None of these holds for a list of ten projects.

## The file system as a database

Articles go one step further. There's no list at all.
`import.meta.glob('./articles/*.tsx')` is answered by the build tool: it looks
in the folder and writes the imports for you. The file name carries the date
and the address.

A fact written in one place can't disagree with itself. If the date were
inside the file as well as in its name, one day they'd differ, and somebody
would have to know which one wins.

It has a price too, and you should know it when you choose it. The address is
tied to the file name, so renaming breaks links. And all articles are in one
bundle, so with a thousand of them, opening one would download all. For a
dozen short ones, a single small file is quicker than a dozen requests.

## Loading what's needed

Everything you import ends up in what the visitor downloads. The dashboard
needs a sign-in library, and its file is about 36 KB compressed, many times the
size of any other page's. Written as an ordinary import, every visitor would
download it for a page only the owner opens.

`lazy(() => import(…))` cuts the bundle at that point. The code becomes a
separate file and is fetched when the route is first shown. `Suspense` says
what to show meanwhile; here nothing, because it's a matter of milliseconds.

"Nothing" turned out to be a choice with consequences. With no content, the
footer moved up to the top of the window, and jumped down again when the page
arrived. React also waits up to 300 milliseconds before it replaces a
fallback, so that it doesn't flicker. So the site has a small helper, `page()`
in `AppRouter.tsx`. For the first page it fetches the code *before* drawing
anything, and a page that's already there is drawn at once. The pre-rendered
copy asks for that file together with the main one, so nobody waits for the
second after the first.

Things that move while you read have a name, layout shift, and a number:
below 0.1 counts as good. This site had up to 0.25 on a phone, in a place no
developer looks, because on a fast computer it's over before you see it.

The home page is deliberately *not* split off. It's what most people see first, and
an extra round trip there would only make it slower. Splitting isn't good in
itself. It's good where there's a real chance the code won't be needed.

## Where state should live

Every piece of information has a natural lifetime. Trouble starts when it's
kept longer or shorter than that.

The text of a half-written message belongs to the form. "The intro has been
shown" belongs to this visit: forget it on every page and it's annoying,
remember it for ever and it's gone after one time. "Don't count my visits"
should outlast the visit. A count belongs on the server, since it isn't the
visitor's at all.

Two details in the code are worth copying. Every access to storage is wrapped
in `try`/`catch`, because browsers may refuse it in private windows, and a
refusal is an exception, not an empty answer. And each case has a sensible
result for when the storage isn't there: play the intro again, count the
visit. The feature gets slightly worse; the page doesn't break.

Lecture 6 comes back to this table. A sign-in is state as well, and its
natural lifetime is shorter than most systems assume.

## Small effects without a library

The terminal in the header looks like a video. It's a list of frames, worked
out in advance: at this moment, this text, with the cursor here. A timer
walks through the list. Because every frame is complete, nothing can drift
apart, and "reduce motion" is simply "show the last frame".

The site once used an animation library for the button at the bottom of the
page: 34 KB, more than the text of all articles. A few lines of CSS do the
same. Libraries are a fine thing when they solve a hard problem. Ask which
problem that is, and what each visitor pays for it.

## To think about

1. `pages`, the routes and the menu are three lists of nearly the same thing.
   What would one list look like? What would become harder?
2. Open the largest website you use with the Network panel. How much of what
   it loads did you need?
3. Which of your own data has a longer life than it should?
