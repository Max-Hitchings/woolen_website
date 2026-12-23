# Hero render — progress

## Decisions
- Pre-rendered Blender (Cycles) frames, separate cameras for iPhone (1206x2622) and desktop (2560x1440).
- Hat rebuilt analytically from BXC2-R02 STEP poles (`scripts/hatgeo.py`); finished size 225.5 x 253.9 x 120.3 mm vs spec 226 x 254 x 120.
- Brim: felt turned under 11.5 mm, step on the inside, one lockstitch line 6.6 mm from the edge (299 stitches, 2.45 mm pitch).
- Felt: ~2.5 M modelled fibres on a displaced shell. Logo: 798 satin threads laid across the supplied SVG.
- Colour: #C5B9AC in linear light, fibres lifted so that multiple scattering lands on the swatch.
- Final look: blend of raw and denoised Cycles output (denoised alone goes waxy).
- Delivery idea: short-GOP video decoded with WebCodecs, plus a small motion field so in-between scroll positions are drawn, not stepped.

## How to run
- `blender -b --factory-startup -P scripts/build_hat.py -- 1.0` -> work/hat.blend
- `blender -b work/hat.blend -P scripts/server.py` then pipe python into `scripts/job.sh name`
- CC0 textures (Poly Haven: cherry_veneer, red_oak_veneer 4k) go in work/tex

## Status
- [x] hat, [x] sauna set first pass, [ ] choreography, [ ] player, [ ] approval, [ ] finals, [ ] checks
