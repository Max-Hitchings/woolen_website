# Architecture

## App Overview
The repo is a Next.js App Router site with a marketing-first homepage, a small set of supporting content pages, and a single API endpoint for waitlist capture. Styling is handled through CSS modules and the variables in `app/globals.css`, on top of Tailwind's base styles, with fonts loaded via `next/font/google`. Meta Pixel is injected globally at the layout level, while server-side conversion reporting stays behind the waitlist API boundary.

## Route Map
- `/` - homepage with all primary conversion and storytelling sections
- `/our-story` - brand origin and philosophy page
- `/the-science` - education-focused content page
- `/our-materials` - materials-focused content page
- `/contact` - contact page
- `/shipping` - shipping policy page
- `/returns` - returns policy page
- `/api/waitlist` - POST endpoint for waitlist submissions

## Homepage Composition
The homepage is assembled in `app/page.tsx`:
- `site-header.tsx` - the one header for every page, with the phone menu
- `hero.tsx` - the opening: one shot with five moments (intro, wool, brim, thread, heat)
- `home-body.tsx` - actual size, product with the main waitlist form, questions, founders, quote
- `pick-up.tsx` - the live hat, between actual size and product; `try-on.tsx` puts it on the visitor's head in a full-screen mirror
- `closing.tsx` - the opening shot played backwards, ending on a second waitlist form
- `site-footer.tsx` - the one footer; the source for the temperatures is in `source.tsx`

Styles: `opening.module.css` (opening and closing), `body.module.css` (homepage sections), `site.module.css` (header, footer, form, dialogs, supporting pages). Shared type, spacing edge and colours are variables at the top of `app/globals.css`. The section ids `product`, `waitlist` and `education` are linked to from other pages, so keep them.

### State shared through `<html>`
- `data-hero="dark|light"` - a film is under the header, and this is its tone
- `data-intro` - the opening's own button is showing, so the header hides its one
- `data-closing="dark|light"` - the closing shot is on screen

## Shared Layout Patterns
- `app/layout.tsx` defines global metadata and loads Cormorant Garamond plus DM Sans.
- `app/layout.tsx` applies `suppressHydrationWarning` on `<body>` to tolerate browser extensions that inject body attributes before client hydration.
- `app/layout.tsx` wraps `components/meta-pixel.tsx` in `Suspense` because the pixel component reads `useSearchParams()`, and Next.js 16 requires a suspense boundary for that client-side navigation state during prerendering.
- `components/meta-pixel.tsx` is mounted from `app/layout.tsx` and is responsible for Meta Pixel bootstrap, `PageView` tracking on client-side navigation, and persistence of `_fbc` from inbound `fbclid` params.
- `components/content-page-shell.tsx` provides the shared structure for supporting content pages: solid nav, page intro section, page content, optional waitlist section, and footer.
- Content pages use a repeated editorial section pattern with compact labels, serif headings, and light sans-serif body copy.

## Styling / Animation Approach
- Components are styled with CSS modules. Tailwind supplies the base reset and is available for utility classes, but only `sr-only` is used.
- Brand styling emphasizes muted earth tones, large whitespace, serif-led headings, and subtle overlays.
- The homepage opening is the exception. `lib/film-player.ts` draws pre-rendered films from `public/hero/` with WebGL, filling in the moments between rendered frames. Upright and wide screens have their own films.
- Every film exists twice (`lib/films.ts`). The quick one is small, holds every fourth frame and is loaded first; all of it stays on the graphics chip, so any scroll position can be drawn at once. The sharp one is decoded around the playhead and fades in on top. The picture always travels to where the scroll is and never jumps.
- `lib/film-reel.ts` loads a film and resumes after a dropped connection, `lib/film-worker.ts` decodes off the main thread with WebCodecs, `lib/opening.ts` places the picture and the floors under the words, `lib/scroll.ts` is the one scroll listener. The first quick film is requested by a small inline script before React starts.
- On upright screens the first picture is framed in CSS (`.stage[data-scene="0"]` in `opening.module.css`), so it is right before any script runs. `dress` in `lib/opening.ts` lowers `--open` from 1 to 0 as the hat lifts off the bench, which hands the framing over to the film.
- Fine stitching is lost in the films, so at the temperatures `still-*-4.webp` fades in over the resting picture. Render it from the same frame as the last stop, or the two will not line up.
- Reduced motion, data saver and browsers without WebCodecs get one captioned still per stop.
- `--step`, `--linger` (the hold at the stitching) and `--hold` in `app/globals.css` set how far apart the moments are and how long the temperatures stay. There is no scroll snapping. `--hold` has to outlast the climb of the temperatures, 0.2 screens past their moment on phones and 0.4 on wide screens.
- Android: the header sets `theme-color`, so Chrome's bars follow the picture. The strips in `lib/strips.ts` are for iPhone only.
- The live hat is separate from the films. `lib/hat-view.ts` draws it with WebGL and is fetched, with 0.3 MB of data from `public/hat/`, only when the section is about a screen away. `lib/hat-model.ts` unfolds the shape from a stored quarter. Light is stored per point as 16 numbers (how much of the sky it sees, and what the wool passes on), so shadows and the glow inside stay right as it turns. It draws only while something moves, and lowers its resolution if frames come late.
- An upright swipe on the live hat scrolls the page; a sideways one turns it. Keep `touch-action: pan-y`.
- Try it on: `lib/face.ts` finds the head with MediaPipe's face landmarker and says where the hat sits (`FIT`), `HatView.wear` draws the camera's picture with the hat in it, and an average head (`HEAD` in `lib/mirror.ts`) hides what is behind it, with a soft edge. The picture is mirrored but the wordmark still reads. The hat's light follows the room's brightness and the lit side of the face.
- Everything about the face stays in the page: the engine is copied from `node_modules` to `public/try/engine/` before every build, the model is `public/try/face.task`, and no picture is uploaded. The page says so, so keep `@mediapipe/tasks-vision` at 0.10.21: from 1.x on it reports how it is used to Google. The 7 MB are fetched only after "Try it on" is tapped.
- To rebuild the live hat after a change to its pattern: `live_tile.py`, then `live_hat.py` in `render/scripts/`. They need no graphics card and take about a minute.
- The hat, the renders and the `.film` packer live in `render/scripts/`; start with `render/PROGRESS.md`. `render/work/` is scratch space and is not committed.

## Waitlist / Data Flow
- `home-waitlist-form.tsx` is the only form: in the product section, at the end of every page, and in the dialog that every join button opens (`join-dialog.tsx`). It submits through `lib/use-waitlist.ts`, which also remembers in the browser that someone has joined.
- The hook generates a client-side `eventId`, submits it with the email to `app/api/waitlist/route.ts`, and only fires a browser-side Meta `Lead` event after the API returns success.
- The API validates request shape and email format, creates or reuses a Loops contact, and returns JSON success or error responses.
- On successful or duplicate Loops responses, the API also sends a Meta Conversions API `Lead` event with the same `event_id` used by the browser event so Meta can deduplicate both signals.
- The Meta request runs after the signup response is sent, with a 10 second timeout. Its replies and failures are logged and never change what the visitor sees; only validation and Loops failures return an error.
- The API enriches Meta server events with hashed email plus request-derived matching fields such as IP address, user agent, and `_fbp` / `_fbc` cookies when available.

## Where Future Features Should Go
- New marketing or educational sections should usually be added as dedicated components under `components/` and composed into the relevant route.
- New long-form informational pages should follow the existing content-page-shell pattern unless there is a clear reason to diverge.
- Shared helpers and reusable logic should live in `lib/`.
- When a real waitlist provider is added, keep the API route as the integration boundary so the frontend form contract can remain stable.


