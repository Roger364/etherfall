# Etherfall — Performance et bundle

## Bundle (build de référence)

- `dist/assets/index-BW9y4V9Z.js` : 607 590 B (197,29 KB gzip), SHA-256 `f856e621…a008` — warning Vite attendu, acceptable.
- `dist/assets/style-B8HIwzB2.css` : 76 929 B (16,20 KB gzip).
- Pas de code-splitting configuré ; React + application dans un seul chunk.
- Le bundle est sous 1 MB minifié ; pas de split nécessaire à ce stade. Si Bisse ajoute des contraintes de performance, envisager `manualChunks` pour Cosmos/Board (composants lourds) et lazy-loading des modals.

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