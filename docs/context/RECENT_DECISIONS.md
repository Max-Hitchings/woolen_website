# Recent Decisions

## 2026-12-25
- Change: The temperatures in the opening now stay on screen for 2.7 screens of scroll, reach 95 and 77 degrees early, and on phones follow the scroll instead of waiting for the film.
- Why: Max found the section easy to scroll past on a phone. It was up for about one screen, less than one swipe travels.
- Follow-up: Keep the section longer than one hard swipe (about 2.5 screens) if the scroll map changes.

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
