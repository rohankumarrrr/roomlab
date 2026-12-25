<p align="center"><img src="public/icon.svg" width="88" alt=""></p>
<h1 align="center">Roomlab</h1>
<p align="center">Plan a real room in 3D. Furnish it, paint it, light it, and see what fits before you buy anything.</p>
<p align="center"><b><a href="https://rohankumarrrr.github.io/roomlab/">Open the demo</a></b> · nothing to install, and what you change stays in your browser</p>

![A bedroom drawn in 3D, with a few small controls floating at its edges](docs/pictures/room.jpg)

This is a real bedroom, measured with a tape. The demo has it twice: **Today**, as it was, and the plan that came out of
using this. Drag the bed. Paint a wall. Press **Try others** on the desk.

## What it does

| | |
| --- | --- |
| ![Trying other beds in the room](docs/pictures/try.jpg) | **Try things where they'd stand.** Pick a piece, press **Try others**, and each option goes in the room with its price beside the old one's. Nothing changes until you press **Keep**. |
| ![Painting a wall](docs/pictures/paint.jpg) | **Paint a wall by clicking it.** Hold a button to see how it was. It works out the gallons from the walls' real area. |
| ![The room at night, with a switch on each lamp](docs/pictures/light.jpg) | **See it at any hour.** The sun is where it would be for the room's latitude and the way its window faces, and each lamp switches where it hangs. |
| ![The plan from above, with sizes](docs/pictures/plan.jpg) | **Trust the tape.** Every size is in inches and can be typed where it's drawn. **Fit** checks doors, drawers, walkways and overlaps, and can move a thing to where it does fit. |
| ![Two layouts with a divider between them](docs/pictures/compare.jpg) | **Compare two layouts** in one picture, with a list of what's different. |

You can also walk around at your own eye level, render a clean picture with a path tracer, print a page with the plan and
the shopping list, check the sizes against an iPhone room scan, and send the whole room to an iPhone to stand in it.

## Run it

```sh
npm install
npm run dev
```

That opens at `http://127.0.0.1:5199`. It needs Node 22.18 or newer. Run this way it has a small server, which does two
things the demo can't: it saves your design to `data/design.json`, and it reads a piece's name, size and price from a
product link you paste. If a store refuses a plain request, it opens the page in your own Chrome.

`npm run build` makes the static demo in `dist/`.

## Make it your room

1. Measure your walls, window, closet and door, then type them under **Room**. The walls are checked against each other,
   and it tells you if they don't add up.
2. In **Layouts**, start from an empty room and add pieces from **Furnish**. Anything that isn't there can be a box with the right size.
3. To change what the app starts with, save your design from the **Share** menu and put it in `src/data/sample.json`.

The room has one window wall, one door and one sliding closet, so an L-shaped room won't fit yet.

`src/home.ts` is the only file that knows whose room this is. It can also connect a budget or shopping list you keep
elsewhere: `src/connector.ts` is the whole interface, and with none connected Roomlab keeps its own list.

## How it's built

React, three.js through [react-three-fiber](https://github.com/pmndrs/react-three-fiber), and Vite. Furniture, wood,
fabric and light are drawn in code, so there are no model files to download.

**The room is the interface.** It fills the window, and the controls float over it. Two pure functions decide what you see:
`src/shell.ts` says what's open, and `src/place.ts` says where each part goes. As neither touches the page, both can be
tried in every state at every window size, without a browser. [docs/design.md](docs/design.md) has the reasoning.

| Command | What it checks | Takes about |
| --- | --- | --- |
| `npm run check` | types, the rules in [AGENTS.md](AGENTS.md), and the 12 models: where parts go, what's open, saving, opening damaged or older designs, the fixes Fit offers, list costs and walkways, undo and edits, desk cables, product sizes, and who may call the server | 20 seconds |
| `npm run prove` | the same models at every window width from 320 to 2,560 px | 90 seconds |
| `npm run check:window` | the app in Chrome: that each control works, then every state at nine sizes for overlaps, clipping, target size and contrast | 2 minutes |

It hasn't been checked in Safari or Firefox, or by someone who uses a screen reader. If you try either, an issue saying how it went would help.

## Licence

The code is [MIT](LICENSE). The posters and record covers in `public/posters` belong to their artists and labels. They're
here because they hang in this room, and the licence doesn't cover them. Product names belong to their makers, and prices
are what a store listed in late 2026.
