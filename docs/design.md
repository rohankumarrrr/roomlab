# How Roomlab's interface works

What the interface is trying to be, what it may look like, how it's put together and what shows that it holds.

## The idea

**The room is the interface.** The old window gave the room a third of itself and spent the rest on five tabs, two
panels and two bars. Now the room fills the window, controls float over it, and a thing is changed where it stands:

- Click a thing to change it. Click a wall to paint it. A lamp has its switch where it hangs. A size is typed over
  where it's drawn.
- Nothing is open until it's asked for. One thing is open at a time. Esc backs out of it, a level at a time.
- When something opens, the room moves and shrinks to stay in the clear part of the window, so it's never behind
  what you're reading.
- Trying something isn't doing it. **Try others** and **Paint** show a choice in the real room, with its price beside
  the old one's, and keep nothing until **Keep**. However many are tried, keeping one is a single undo.
- Whatever can be done by pointing can also be done from the List or ⌘K with a keyboard.

## What it may look like

Every colour and type size is named in `:root` in `src/styles.css`, and `npm run check` refuses one written anywhere
else. The interface has no orange, and that's checked too.

| | |
| --- | --- |
| Behind everything | violet-black `#020109` |
| Glass | `rgba(20, 17, 27, .86)`, blurred 24 px. Only what floats is glass. It's this near to solid so that text holds 4.5:1 over a white wall at noon |
| Violet `#7458E8` | the one filled button: what you most likely want next. Never two at once |
| `#A48CFF` | what's picked, and the keyboard's focus |
| Mint `#7FE3C4`, pale yellow `#F3E6A8`, rose `#FF97B1` | fits, worth a look, doesn't fit. Never by colour alone: each says it in words |
| Type | Avenir Next at 32, 20, 14 and 12 px, and 13 for the distances drawn in the room |
| Icons | drawn for this app, 1.6 px lines |
| The logo | the window sill with the sun on it, in sky `#7FBDE4`, on a 16-pixel grid. Pixels are for the mark only |

## How it's put together

- `src/shell.ts` is what's open: a pure function from the state and what you did to the next state.
- `src/place.ts` is where each part goes: a pure function from the window's size, the shell and how wide a few words
  are. No part positions itself, and there are no breakpoints in the CSS.
- `src/ui/` draws the parts where they're told to be. `src/three/InRoom.tsx` moves what's attached to a thing (its bar,
  its distances, the lamp switches) every frame, and keeps those off each other.

A reader who sets larger text gets a larger interface, not just larger letters, for as far as the window has room.

## What proves it

Being pure functions, the first two can be tried exhaustively, with no browser.

| Claim | How it's shown |
| --- | --- |
| Nothing leaves the window, overlaps or is squeezed under its least size, and the room keeps a share of the window | `scripts/models/place.mjs`: every width from 320 to 2,560 px, a spread of heights, every state of the shell, with notes and notches. `npm run prove` |
| At most one thing is open, Esc always gets back to the room in four presses or fewer, and typing never sets off a shortcut | `scripts/models/shell.mjs`: every state that can be reached, and every key in each |
| Lamp switches and distances come apart, however they crowd | `scripts/models/place.mjs`: 60,000 made-up crowds of each |
| A fix Fit offers mends its problem, breaks nothing else, and carries along what stands on the piece | `scripts/models/fix.mjs`: every floor piece in every layout, put down all over the room |
| Real text in real fonts fits too, each control is named, big enough and not covered, and text has its contrast | the sweep in `scripts/ux/sweep.mjs`: every state at nine sizes, three kinds of content, text at 200% |
| Each control does what it says | `scripts/ux/window.mjs` |
| Glass costs nothing you'd notice | `scripts/ux/pace.mjs` |
| Only this app's own pages can read or save the design, and the product reader opens no private address | `scripts/models/server.mjs` |
| A size on a store's page reads as the size it says, in feet and inches, inches, feet or metric, and fills the form only if the page says it's the product's | `scripts/models/sizes.mjs` |
| An option on the list with no saved size gets the one its name says, or the usual size marked as a guess, and a saved size is never changed | `scripts/models/names.mjs` |

Not covered: Safari and Firefox, a screen reader heard by a person, and real fingers on a real phone.
