#!/bin/sh
# Costruisce il sito da sorgente/ e copia nella radice (quella che GitHub Pages pubblica):
# index.html, pagine legali, assets/, img/, fonts/. CNAME non si tocca. I suoni non si pubblicano.
# Poi: git add -A && git commit && git push
set -e
cd "$(dirname "$0")"
cd sorgente
[ -d node_modules ] || npm ci
npm run build
cd ..
[ -f sorgente/dist/index.html ] && [ -d sorgente/dist/assets ]
rm -rf assets img fonts
cp -R sorgente/dist/assets sorgente/dist/img sorgente/dist/fonts ./
cp sorgente/dist/index.html sorgente/dist/privacy.html sorgente/dist/termini.html ./
echo "Sito aggiornato nella radice del repository."
