#!/bin/sh
# Usage: build.sh <scratch_dir with race/ pov/ and js/node_modules (three, esbuild)>
set -e; H=$(cd "$(dirname "$0")" && pwd); S=$1
(cd "$S" && python3 -I "$H/build_scenes.py" . pov/scenes.json)
NODE_PATH="$S/js/node_modules" "$S/js/node_modules/.bin/esbuild" "$H/main.js" --bundle --minify --format=iife --outfile="$S/pov/bundle.js" --log-level=warning
python3 -I - "$H" "$S" <<'P'
import sys
h,s=sys.argv[1:];t=open(h+'/template.html').read().replace('__DATA__',open(s+'/pov/scenes.json').read()).replace('__JS__',open(s+'/pov/bundle.js').read().replace('</script','<\\/script'))
open(h+'/racepace-pov.html','w').write(t);print(len(t)//1000,'KB')
P
