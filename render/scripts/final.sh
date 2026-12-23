#!/bin/zsh
# Final render in short runs: a fresh Blender every 20 passes, so the swap it builds up is handed back. Resumable.  final.sh <m|d> [frame list] [folder]
cd /Users/maxhitchings/Projects/woolen_website/render/scripts
F=${1:-m}; U=${2:-us_${F}f.npy}; O=${3:-f$F}; W=/Users/maxhitchings/Projects/woolen_website/render/work; L=$W/final_$F.log
while true; do
  PASSES=20 nice -n 5 caffeinate -i /Applications/Blender-4.2.22.app/Contents/MacOS/Blender -b $W/hat.blend -P batch.py -- $F $W/$U $W/$O 56 100 64 > $W/run_$F.log 2>&1
  cat $W/run_$F.log >> $L; N=$(grep -ac "^DONE [THB][0-9]" $W/run_$F.log)
  [ "$N" -eq 0 ] && break
done
grep -a "LEFT\|rror" $W/run_$F.log | tail -4
