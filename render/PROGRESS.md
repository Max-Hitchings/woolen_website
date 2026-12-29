# Hero render — progress

## Decisions
- Pre-rendered Blender (Cycles) frames, separate cameras for iPhone (1206x2622) and desktop (2560x1440).
- Hat rebuilt analytically from BXC2-R02 STEP poles (`scripts/hatgeo.py`); finished size 225.5 x 253.9 x 120.3 mm vs spec 226 x 254 x 120.
- Brim: felt turned under 11.5 mm, step on the inside, one lockstitch line 6.6 mm from the edge (299 stitches, 2.45 mm pitch).
- Felt: ~2.5 M modelled fibres on a displaced shell. Logo: 798 satin threads laid across the supplied SVG.
- Colour: #C5B9AC in linear light, fibres lifted so that multiple scattering lands on the swatch.
- Final look: blend of raw and denoised Cycles output (denoised alone goes waxy).
- Delivery idea: short-GOP video decoded with WebCodecs, plus a small motion field so in-between scroll positions are drawn, not stepped.

- Speed lessons: Cycles light linking is ~10x slower on this GPU (use separate light passes); keep the hat static and move the world, so the fibre index is not rebuilt.
- Passes per frame: T = studio light on hat, H = sauna light on hat, B = set with hat shadow. `comp.py` mixes them, adds vapour and cream.
- Safari on iOS 26 fills the bands behind the Dynamic Island and toolbar with the pinned stage's background colour, so the film carries an edge colour per frame and the page fades into it.
- One persistent CTA: cream on the dark set, charcoal once the scene is light. Captions follow shot time, not scroll.

## How to run (from render/scripts)
- Build hat: `blender -b --factory-startup -P build_hat.py -- 1.0` -> work/hat.blend
- Schedule: `motion.schedule(fmt, step)` -> work/us_m.npy (147 frames), work/us_d.npy (111)
- Render (resumable): `blender -b ../work/hat.blend -P batch.py -- m ../work/us_m.npy ../work/fm 64 100 48`
- Composite: `python3 comp.py m ../work/fm ../work/cm`
- Pack: `DYLD_LIBRARY_PATH=/Applications/OBS.app/Contents/Frameworks python3 pack.py m ../work/cm ../../public/hero/iphone.film 22`
- Test the page: `node page.mjs shots|smooth|record|scroll|load <WxH@dpr> …` (own headless Chrome, temp profile)
- Review video: `node page.mjs record 402x874@3 ../work/rec 150 .5 && ../work/movie ../work/rec 150 24 out.mp4`
- CC0 textures (Poly Haven: cherry_veneer, red_oak_veneer 4k) go in work/tex

## Status
- [x] hat, [x] set, [x] choreography, [x] player written, [ ] approval, [ ] finals, [ ] checks

## Review point (23 Dec 2026)
- Waiting for approval before the long final renders. Review set: `render/work/review/` (page openings, 8 stage stills per format, 2 movement previews).
- `public/hero/*.film` are low-quality previews; the opening stills (`.avif`, `.jpg`) are full quality.
- Safari bands: fixed strips are replaced on each colour step (`Strips` in `components/hero.tsx`), because Safari reads each element's colour only once.
- Dissolve pacing is blended in square-root light and measured with `page.mjs smooth`; the peak sits near u .25.
- iPhone Safari plays the film over plain http on the local network (checked in the simulator), so a real phone can open `http://<Mac address>:3100`. Chrome needs https or localhost.

## Finals
- 23 Dec: approved for iPhone first, then show the user before desktop.
- `render/scripts/final.sh m` renders `us_mf.npy` into `work/fm` (56 / 100% / 64). It restarts Blender every 20 passes to hand swap space back: Blender needs about 13 GB from the first pass on this 16 GB Mac, and one long run left 10 GB of swap on the disk. Restarting does not make passes faster; they take 20 s for the outside of the hat and up to 80 s once the inside is in view. Just run it again to resume. Desktop: make `us_df.npy`, then `final.sh d`.
- The lift (u < .17) has twice the frames, to stop pale slivers under the brim as it leaves the bench.
- Player fixes found while testing in-between frames: wool entering at the picture's edge now comes from the frame that has it (it streaked before), and the film carries a tiny hat-free background per room frame so what the hat uncovers matches the steam (there was a dark halo above the crown). Costs about 100 kB.
- Desktop finals are rendered on the user's Windows PC, not with `final.sh d` here. Frame list: `work/us_df.npy` (118 frames, 181 passes). They arrive as a `desktop-frames` folder laid out like `work/fd`: check all passes load and `us.npy` matches before compositing. Do not change hat, light or choreography for desktop without telling the user.
- User asked (23 Dec): when the iPhone film passes its checks, push to `master` (Vercel serves wearwoolen.com from it), confirm it is live, then email them. Wide screens show the opening still until the desktop film exists.
- 23 Dec, after review round 2: deeper focus for u .34 to .80 and a later pan on phones (`choreo.py`), so T044 to T135 of `us_mf2.npy` are redone into `work/fm3`; the rest are links to earlier passes. Then: `comp.py m ../work/fm3 ../work/cfm3 6`, `pack.py m ../work/cfm3 ../../public/hero/iphone.film`, new `iphone.avif/.jpg` from frame 000, rebuild, review round 3, all checks, push, email. Desktop needs the same `choreo.py` (its T035 to T102 change).
- `comp.py` `finish()` holds highlights, brings out the felt, smooths colour noise and gives the logo thread its sheen.
- Films are named after their content (`public/hero/iphone-<first 8 of md5>.film`, set as `FILM` in `components/hero.tsx`). During a deploy an old page once met a new film at the same address and the hero froze; a new name per film rules that out. Delete the old file when adding a new one.
- Final iPhone set: `us_mf4.npy` (179 frames), passes in `work/fm4`, graded in `work/cfm4`.
- Final desktop set: `us_df4.npy` (141 frames), passes in `work/fd4`, graded in `work/cfd4`, film `public/hero/desktop-c27ffe1e.film`. Shown to the user before going live.
- The motion map follows the outer stitch line (`SEAM` in `motion.py`); before, the line doubled between frames (up to 17 px off, now under 1). Both films got the new map with `pack.py ... refresh`, which leaves the pictures untouched.
- 24 Dec: a Galaxy S23 Ultra showed only the still. Android's decoder gives frames that cannot be copied, so the worker now draws each once on arrival and sends an ImageBitmap instead. `OPAQUE=1 node page.mjs ...` simulates this in desktop Chrome; it reproduced the fault on the old build. Not yet confirmed on a real Android phone.
- 24 Dec: the felt shimmered and warped while scrolling. The motion map was wrong, not the pictures: `motion.py` decided what is visible from sample points spaced wider than its own grid, so points on the far side of the hat (moving the other way) showed through and pulled the crown's motion off by 9 to 18 px on average, up to 85. It now tests against a closed surface (`solid()`), and the felt lands within 1 px on average. The inside of the hat also has a motion of its own (`flow` returns three fields, `layers()` says which part is where), because it turns against the near brim. The player draws it as a second layer (`inner` in `lib/hero-film.ts`). Films were refreshed with `pack.py ... refresh`; pictures are unchanged, nothing was rendered again.
- To check felt between frames, never judge from film frames or stills alone: capture a quarter, half and three quarters of the way between two entries of `us.npy`.
- 25 Dec: the site no longer serves the packer's output. `shrink.py` turns each full-size film into two: `quick` (every 4th frame, small, all of it kept on the graphics chip) and `sharp` (every 2nd, faded in on top). The full-size films are in git at `f5d1268:public/hero/`. Used: phone quick 400 wide crf 32, sharp 960 crf 29; wide quick 768 crf 31, sharp 1920 crf 28. File names go into `lib/films.ts`, and stop frames in `components/hero.tsx` count full-size frames. The closing plays the opening's first film backwards. `page.mjs` still expects the old player.
- 28 Dec: the right brim ghosted between frames in the opening, worst around frames 44 to 96. One smooth field cannot follow crown and brim where they part, and `shrink.py` chains several into one, which adds to it. `retouch.py` fits both fields of the hat again to the frames `shrink.py` dropped. Run it on the opening's four light films: `python3 retouch.py <master.film> <light.film> <out dir>`.
