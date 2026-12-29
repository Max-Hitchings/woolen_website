#!/bin/zsh
# job.sh name < python source : run in the open Blender and print its log
J=${0:A:h}/../work/jobs; mkdir -p $J; rm -f $J/$1.done; cat > $J/$1.tmp; mv $J/$1.tmp $J/$1.py
for i in {1..2800}; do [ -f $J/$1.done ] && { cat $J/$1.done; rm $J/$1.done; exit 0; }; sleep .2; done; echo TIMEOUT
