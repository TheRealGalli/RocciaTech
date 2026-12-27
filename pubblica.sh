#!/bin/sh
# Costruisce il sito da sorgente/ e copia nella radice (quella che GitHub Pages pubblica):
# Include solo le quattro demo audio della homepage. CNAME e suoni/ restano separati.
# Poi: git add -A && git commit && git push
set -e
cd "$(dirname "$0")"
cd sorgente
[ -d node_modules ] || npm ci
npm run build
cd ..
[ -f sorgente/dist/index.html ] && [ -d sorgente/dist/assets ]
rm -rf assets img fonts
mkdir -p audio vision
for model in cuffie occhiali corona vinile citta rete; do
  cp "sorgente/dist/vision/$model.bin" vision/
done
cp sorgente/dist/audio/supercastle-[1234].mp3 audio/
cp -R sorgente/dist/assets sorgente/dist/img sorgente/dist/fonts ./
cp sorgente/dist/index.html sorgente/dist/privacy.html sorgente/dist/termini.html ./
echo "Sito aggiornato nella radice del repository."
