# Recent Decisions

## 2026-12-29
- Change: Join, the menu and the dialogs answer taps from the first paint, and an email sent before React has started is kept and sent (`lib/before-react.ts`). Entering the email field wakes the signup function. Scripts lost to a dropped connection are fetched again (`lib/retry-scripts.ts`).
- Why: On slow connections Join did nothing for up to 7.6 seconds and early emails were lost, a sleeping server added about 0.7 seconds, and one lost script left the page dead until a reload.
- Follow-up: Both files are written into the `<head>` as text. Recheck `retry-scripts.ts` when Next.js is upgraded.

- Change: A signup gives up on Loops after 8 seconds and on the connection after 20, with an error the visitor can act on. Addresses over 254 characters are refused.
- Why: When Loops did not answer, the form said "Joining..." for five minutes.
- Follow-up: Keep the browser's limit well above the server's. A real signup on a very slow phone took 13.9 seconds.

- Change: The film's shader is prepared without stopping the page, the page rests while it waits for the sharp film, and the opening's two edge colours sit on an element of their own.
- Why: The film froze the page for up to 281 ms at the start, and most frames restyled far more than they had to. Max chose to include these after preferring the site without them in one of two iPhone comparisons, so watch how smooth the film feels.
- Follow-up: If the film feels worse on a real iPhone, undo pull requests 24, 23 and 21 in that order. Pull requests 22, 26, 27 and 28 also change the film and are not merged; try each on its own on an iPhone first.

- Change: `/before` shows the site as it was on 26 December 2026, before the speed work (commit `a3136b5`). It is a finished build in `public/before/`, so nothing in the current site's code runs there. Its page loader sends a header called `x-before` instead of `rsc`, because Vercel answers `rsc` requests for plain files with a 404. Its opening films are back in `public/hero/`; its pictures and the other films are the current ones.
- Why: Max wanted a public link to the earlier version to share with someone on Android, for comparison. Vercel's own links ask for a login.
- Follow-up: Its waitlist form is real and signs people up. Search engines are told to leave it out. To remove it, delete `public/before/`, the two `/before` headers and the rewrite in `next.config.ts`, the line in `eslint.config.mjs`, and the four films `lib/films.ts` does not name. Until then, keep the names of the pictures in `public/home/` and `public/hero/`.

## 2026-12-28
- Change: Corrected the hat's motion in the four opening films, from where the camera first sees inside the hat. The pictures in the films are the same.
- Why: Max saw the right brim glitch towards the end of "100% merino wool". Where crown and brim meet, the moments drawn between two film frames showed a pale ghost that came and went with the scroll. The left brim had a small nick for a similar reason.
- Follow-up: After `shrink.py`, run `render/scripts/retouch.py` on the opening's films. To check a film, look between its frames, not at them.

## 2026-12-26
- Change: Added a link preview picture, `app/opengraph-image.jpg`: the hat on the sauna bench, standing in front of a large, light wordmark. Every page uses it.
- Why: Sending someone the link showed only a title and a description. The tagline is left out of the picture because it is already the title shown beside it.
- Follow-up: The photo is `public/hero/desktop.jpg` with its right edge extended. Keep any new version at 1200 x 630 with the hat inside the middle square, because some apps crop previews to one.

- Change: Updated Next.js and its lint config from 16.2.1 to 16.5.3, and moved the packages underneath them to their patched versions.
- Why: 16.2.1 had about 40 published security advisories, some critical, including in image optimization, which this site uses. The pages render the same as before.
- Follow-up: Next.js publishes security fixes most months. Run `npm audit` before a release, and stay on the newest patch of the current version.

## 2026-12-25
- Change: The closing shot starts higher, behind the last words of the page, so its hat follows Poppy's quote at the page's usual gap instead of about 320 pixels. The founders photo is back to its original colours, without the muting filter.
- Why: Max found too much white space before the final animation, and the photo washed out. The space was empty studio above the hat in the film.
- Follow-up: `--lap` in `home.module.css` is where the crown stands in the first frame of the closing shot. Update it if `AWAY` in `closing.tsx`, the films or the framing of the stage change.

- Change: Removed files the site no longer uses: the March photos in `public/images/`, the first setup guide, the first design reference and its Figma screenshot, `lib/utils.ts`, and the `clsx` and `tailwind-merge` packages.
- Why: The rebuilt homepage and supporting pages use none of them, and the photos were still being published with the site.
- Follow-up: The originals are in git at `e560aa4`, including the full-size founders photo and the 3712 x 4608 `hero.jpeg`. The scripts in `render/scripts/` stay, because they make the films.

- Change: On folding phones the first picture always fills the screen, the words stand closer together, and the hat starts lower in the picture's height so its crown stays in view as it lifts. On every phone only the film is moved during the opening, not the still picture under it.
- Why: The first version of the new framing shrank the picture on folded phones, which left dark margins, cut the crown while scrolling and cost frames in the Android emulator.
- Follow-up: The starting height for folding phones is in two places, `--py` in `opening.module.css` and `py0` in `lib/opening.ts`. Keep them the same.

- Change: On upright screens the first picture is framed so the whole hat, brim and embroidery included, stands in the middle of the space between the header and the headline, up to 14% larger. On folding phones the headline takes one line to make room.
- Why: Max found the hat too hidden. On a Galaxy S22 Ultra the brim was lost in the dark behind the words, because the picture was placed by the size of the screen and not by the room the words leave.
- Follow-up: If the words on the first screen change height, update `--words` in `opening.module.css`. Check a Galaxy at 360 pixels wide and a folded phone, which have the least room.

- Change: Films are decoded in software on Android.
- Why: On an Android emulator the video hardware returned one picture for many frames, which drew the hat twice and froze the scroll for up to a second.
- Follow-up: Check on a real Android phone. If software is refused, the page falls back to whatever decoder there is.

- Change: Removed the stops from the opening on phones, and the settling of the picture in the opening and closing on every device. Scroll and picture are now one continuous move. The close view of the stitching holds for 0.25 screens and the temperatures for 0.625 on phones, both tuned by Max on an iPhone.
- Why: Max found it jumpy on Android and iPhone: a swipe that did not reach the next stop was pulled back.
- Follow-up: Do not bring scroll snapping back. This replaces the entries below about stops.

- Change: Rebuilt the homepage opening around five stops and two versions of every film, a quick one for the whole shot and a sharp one on top.
- Why: On a phone, scrolling straight after the page opened missed the first animation and then jumped, because 15 MB of film had to arrive in order. The whole shot can now be drawn after 0.45 MB.
- Follow-up: Make both versions with `render/scripts/shrink.py`; keep file names tied to content, because they are cached for a year.

- Change: The temperatures have a stop of their own and stay for 1.2 screens of scroll after it (0.9 on wide screens), and on phones appear without waiting for the picture. The figures climb with the scroll and are complete 0.4 screens past the stop.
- Why: Max found them easy to scroll past, and wants the figures to rise as the reader scrolls, quickly. Two screens turned out too long, 0.9 a little short.
- Follow-up: Keep the snap stop there. This replaces the 2.7-screen scroll map from pull request 7.

- Change: The closing form stays pinned for 0.7 screens more of scroll once the hat has landed.
- Why: Max wanted the last screen to hold a bit longer.
- Follow-up: Keep `HOLD` in `closing.tsx` and the height in `opening.module.css` in step.

- Change: Removed the seam that ran down the page, the waitlist bar and the framed photo; one header, footer, form, join dialog and grid now serve every page.
- Why: The seam forced uneven margins and empty stretches. The strip and the brim photo keep the actual-size idea.
- Follow-up: New sections use the variables in `app/globals.css` and start on its edges.

- Change: Brought the supporting pages in line with the homepage: 95 and 77 degrees with their source, a stitched brim, not launched yet. Removed figures without a source.
- Why: Pages contradicted each other.
- Follow-up: Add figures only with a source.

- Change: Replaced the homepage sections after the hero with the "Actual Size" redesign, and extended the hero with a second film in which the hat rises from 77 to 95 degrees.
- Why: One idea, the real hat at its real size, carries the page from the opening shot to the waitlist.
- Follow-up: The temperatures rest on one study, cited in the footer; keep the two together.

- Change: Homepage copy no longer uses the word "felt".
- Why: Max's decision; "wool" is the plainer word. The science and materials pages keep it.
- Follow-up: Keep new homepage copy to "wool".

- Change: Moved the Meta Conversions API request to run after the waitlist response is sent, with a 10 second timeout and logged failures.
- Why: If the request to Meta could not connect, people already added to the Loops waitlist were shown "Something went wrong", and retrying gave the same error.
- Follow-up: Keep tracking calls out of the signup response path; look for "Meta Conversions API request failed" in the server logs if Lead events go missing.

## 2026-12-23
- Change: Built the hero as a pre-rendered film in its own `.film` format instead of a scrubbed video or live 3D.
- Why: Individual wool fibres are far too heavy to draw live on a phone, and iPhone Safari cannot scrub a normal video smoothly. The format carries the hat's motion alongside the frames, so any scroll position can be drawn at 60 fps from about 170 frames.
- Follow-up: Rebuild films with `render/scripts/pack.py`; a change to the format needs the matching change in `lib/hero-film.ts`.

## 2026-03-29
- Change: Updated the site support email from `hello@woolen.co` to `hello@wearwoolen.com` across the contact, shipping, and returns pages.
- Why: The live contact address needed to match the correct brand domain and avoid routing users to the wrong inbox.
- Follow-up: Keep any future visible email references and `mailto:` links aligned to the same canonical support address.

- Change: Reworded the homepage lifestyle benefit headline from "Stay longer, go deeper" to "Longer sessions, deeper recovery."
- Why: The revised line states the user benefit more clearly and aligns better with Woolen's calm, factual wellness positioning.
- Follow-up: Keep future homepage benefit copy specific and benefit-led rather than abstract or slogan-like.

- Change: Wrapped the global Meta Pixel component in a React `Suspense` boundary from the root layout.
- Why: Next.js 16 fails static prerendering for `/_not-found` when a layout-mounted client component calls `useSearchParams()` without suspense, which was breaking Vercel builds.
- Follow-up: Keep any future layout-level consumers of `useSearchParams()` or similar client navigation hooks inside suspense boundaries to avoid regressions during prerender.

- Change: Added Meta Pixel and Meta Conversions API tracking for waitlist signups with deduplicated `Lead` events.
- Why: Meta ads need reliable browser and server conversion signals so waitlist campaigns can optimize toward real signups instead of weaker click proxies.
- Follow-up: Populate `META_PIXEL_ID`, `META_ACCESS_TOKEN`, and optional `META_TEST_EVENT_CODE`, then verify deduplication in Meta Events Manager before scaling spend.

- Change: Replaced the default tab icon with a custom Woolen favicon.
- Why: The live site needed a browser tab icon that matched the brand rather than the default framework mark.
- Follow-up: If a final monogram or brand icon is introduced, update `app/icon.svg` to match it.

- Change: Added `192.168.0.15` to Next.js `allowedDevOrigins` in `next.config.ts`.
- Why: Local development needed to accept requests from that LAN host without Next.js blocking the origin.
- Follow-up: If the dev machine address changes or more devices need access, keep the allowlist in sync and restart the dev server after edits.

- Change: Added a founders introduction section to the homepage using public/images/founders.jpg.
- Why: The homepage needed a brief, personal founder touchpoint that supports brand trust and premium positioning without replacing the broader brand story.
- Follow-up: Keep founder copy restrained and update the section if a more formal brand or founder narrative is introduced elsewhere.

- Change: Added a dual-agent documentation system with AGENTS.md, a trimmed CLAUDE.md, and shared canonical docs under docs/context/.
- Why: The repo is edited by multiple AI tools and needed one live, tool-agnostic source of truth for current state, goals, and architecture.
- Follow-up: Keep the shared docs updated whenever meaningful behavior, structure, or priority changes are made.
- Change: Added suppressHydrationWarning to the root <body> in app/layout.tsx.
- Why: Browser extensions can inject data-* attributes onto <body> before React hydrates, which was causing a false-positive hydration mismatch in local development.
- Follow-up: If hydration warnings reappear, verify whether they come from extension-mutated HTML or from a real server/client render mismatch inside app components.
- Change: Made the shared header wordmark link back to the homepage.
- Why: The top-left brand mark should behave like a standard home navigation affordance across the site.
- Follow-up: Keep shared header navigation behavior consistent if additional clickable brand elements are introduced.
