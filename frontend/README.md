# Frontend

Next.js App Router, JavaScript, Tailwind CSS 4. Colours and sizes are in `src/app/globals.css`.

- `npm run dev`: http://localhost:3002, data in the browser
- `npm run dev:api`: the same with the API of `../backend` (`npm run dev` there first)

| Place | What |
| --- | --- |
| `src/app/(office)/` | Pages of the administrator and manager |
| `src/app/step/` | The tablet screen of a step employee |
| `src/components/ui/kit.jsx` | Buttons, cards, tables, fields, dialogs |
| `src/components/figures.jsx` | The key numbers at the top of a page, with an icon or the mark of a state |
| `src/components/line-board.jsx`, `marks.jsx` | The line on the dashboard: a mark for every instrument, with its own shape for each state |
| `src/components/finder.jsx` | Find (Ctrl K or `/`), and scanning on any office page while no field is in use |
| `src/components/tip.jsx` | The label under the mouse in charts and on the line; it never holds anything that is not also on the page or one click away |
| `src/lib/back.js`, `keep.js` | The Back button of every page; tabs, filters and searches kept while moving between pages |
| `src/lib/api.js` | All requests, shared cache, refresh every 5 seconds when something changed |
| `src/lib/local-backend.js` | Local use: runs the backend in the browser. Left out of production builds |
| `src/lib/sheets.js`, `export.js` | Excel and PDF files |

RFID and barcode readers must work as a keyboard: they type the code and press Enter. Letters that follow each other within 60 ms count as a scan.

The look follows the ssi-events admin: cards are glass (`glass` in `globals.css`) over a soft SSI backdrop on a fixed layer. The cards use no blur, so long pages scroll lightly. The light greys (`line`, `subtle`, `mist2`, `tint`) are see-through and work on every surface. Text on the backdrop itself is `ink` or `ink2`, not `grey`.

Colours of a state (`--color-work`, `wait`, `held`, `done`) are the same in marks, charts and bars, and are only for states. They were checked together for colour blindness.
