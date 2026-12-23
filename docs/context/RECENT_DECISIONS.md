# Recent Decisions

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

## 2026-12-22
- Kept the existing homepage and added a scroll-controlled lift, tilt and wordmark close-up to the hero only. Using the original photograph preserves the starting appearance and avoids loading a CAD model. The turn is a perspective effect with no rear view.
- Used neutral wordmark copy because the requested embroidery description differs from the existing product image description.
- Follow-up on 2026-12-22 replaced the cutout with a Blender sequence from BXC2-R02.step. The 1 December sampling pack supersedes the raised front and confirms flat satin embroidery, 33.63 × 8 mm at an 18 mm baseline. STEP SHA-256 is `e06c99421706954d1f95e42465ad4500c0ff16be7e8d696f5c02c5297d16bc89`.
- Kept the bench composition and waitlist path. The felt fibres, tonal stitches and warm light are visual approximations for the web, without a claim of physical sample approval.
- 2026-12-22. The revised website renders show a turned-under hem with lockstitching as requested. The interior return and seam depth were inferred from earlier A/B/C prototype photos, particularly IMG_0140, IMG_0144 and IMG_0152. Their geometry is not proof of the finished Rev 02 sample. Keep the original manufacturing STEP and tech pack separate from the visual variant.
- Updated the shader using the manufactured-hat texture reference and the thread paths using the original wordmark SVG. Replaced the approximate CSS contact shadow with a separately rendered shadow pass.
- Relit the hero and turn sequence with brighter directional daylight and softer fill so the pale wool, lockstitching and embroidery remain visible. Limited the desktop text gradient to the left side of the image.
