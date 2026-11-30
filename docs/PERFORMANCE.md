# Etherfall — Performance et bundle

## Bundle (build de référence)

- `dist/assets/react-BdZgHC1P.js` : 141 614 B (45,44 KB gzip), SHA-256 `02650a84…75d5`.
- `dist/assets/index-IWCbVcWa.js` : 465 464 B (151,96 KB gzip), SHA-256 `85a03f3c…9a6bc9`.
- `dist/assets/style-B8HIwzB2.css` : 76 929 B (16,20 KB gzip).
- `manualChunks` sépare React de l’application : plus aucun chunk > 500 kB, chargement initial total ≈ 213 KB gzip avec la CSS.
- Piste suivante si nécessaire : lazy-load de `Cosmos`, `Board` et `Overlays`, et self-hosting des polices.

## Cache

- Worker TTS : `Cache-Control: public, max-age=86400` pour audio réussi.
- `voice-config` : `max-age=300`.
- Chat : `no-store`.
- Client : cache mémoire LRU (8 clips / 24 MB).

## TTS

- Direct Kokoro : timeout 75 s ; fallback Edge 6 s.
- Worker chaîne : jusqu'à 55 s (30 + 25).
- `speechChunks` découpe par phrase ; `fetchWorkerAudio` parallélise.
"