# Turned-hem website renders

BXC2 Rev 02 supplies the master meridians, nominal 5 mm wall and level trim. The visual model adds a compressed, turned-under return, lockstitching, a pressed transition at the brim and slight variations in form. No manufacturing file is overwritten.

The close views of IMG_0140 and IMG_0152 show the inside lip. IMG_0144 shows the outside line of stitches. The visual model assumes about 3 mm stitch spacing and a seam about 5.5 mm vertically above the bottom. These are art-direction choices based on earlier samples. The photographs do not establish the dimensions or supplier construction of a Rev 02 hat.

The Blender scene projects a patch of felt from the local manufactured-hat photograph onto the shell, adds short curled strands, and renders two-ply thread along satin rails derived from the Woolen vector. The images represent daylight with a warm bounce from the sauna, not a calibrated fabric swatch.

## Reproduce locally

Use a scratch directory for the intermediate meshes. The existing CAD workspace supplies its Python environment, the Rev 02 STEP, the BXC2 master control poles, the original SVG and the sample felt photograph. The rendering environment is Blender 4.2 with Metal. Set SRC to this source directory and WEB to the website checkout before running the commands below. Use an empty scratch directory as the working directory.

```sh
PY="$HOME/Documents/ChatGPT/woolen_astra_test/.venv/bin/python"
BLENDER="/Applications/Blender-4.2.22.app/Contents/MacOS/Blender"
"$PY" "$SRC/extract.py"
"$PY" "$SRC/profile.py"
"$PY" "$SRC/stitch.py"
"$BLENDER" -b --factory-startup --python-exit-code 1 -P "$SRC/verify.py"
"$BLENDER" -b --factory-startup --python-exit-code 1 -P "$SRC/shadow.py"
"$BLENDER" -b --factory-startup --python-exit-code 1 -P "$SRC/render.py" -- 1152 0 0 37
node "$SRC/encode.mjs" "$PWD" "$PWD/web"
```

Review the web files before copying them to the site's public/images/bxc2-r02 folder. The fourth Blender argument after the separator is the inclusive last frame. A sample count of zero selects the per-angle settings. Frame 37 uses double focal length with a vertical offset so the crop aligns with the lower centre of frame 36. The receiver image uses a wider gate for the cast shadow.
