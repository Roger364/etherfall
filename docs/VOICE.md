# Etherfall — voix d'ARIA

## 1. Résumé

| | |
|---|---|
| Voix française par défaut | **Denise** — `fr-FR-DeniseNeural` (Edge neural) |
| Fournisseur principal | Worker same-origin → Microsoft Edge Read Aloud |
| Clé/API payante | **aucune** |
| Fallback réseau | Google Translate TTS, puis `speechSynthesis` du navigateur |
| Option narrateur | Kokoro (Space Hugging Face public), désactivée par défaut |
| Langues d'interface | fr, en, it, de, es (voix régionales Edge disponibles) |
| Cache | LRU mémoire, 8 clips max, 4 Mo/clip, 24 Mo total |
| Découpage | 850 caractères par requête Worker, max 1 000 côté Worker, 2 600 côté client |

L'écoute humaine de Denise a été jugée **suffisante pour l'instant**. Les mesures ASR restent des mesures d'intelligibilité, pas une validation esthétique.

## 2. Fichiers concernés

| Fichier | Rôle |
|---|---|
| `src/game/voiceConfig.ts` | Liste des voix, voix par défaut par langue, bornes de vitesse, persistance `localStorage` |
| `src/game/voice.ts` | Découpage, normalisation `speechText`, appels Worker/Kokoro, cache LRU, lecture audio, fallback navigateur |
| `src/components/Assistant.tsx` (ou panneau ARIA) | Bouton parler/couper, réglages, sous-titres, annonce de fallback |
| `worker/index.js` | `/api/tts`, `/api/voice-config`, protocole Edge, Google, Kokoro, limiteur |
| `scripts/test-voice.ts` | Tests unitaires du lexique, du découpage, des fusions MP3/WAV |
| `scripts/prove-voice.ts` | Preuve réseau : voix exacte, locale, troncature, octets, durée, A/B |
| `scripts/prove-browser.ts` | Preuve navigateur : lecture, mute, cache, réponse longue |
| `scripts/prove-asr.py` | Preuve ASR optionnelle (Whisper) |

## 3. Chaîne de lecture

```text
ARIA produit un texte
  → speechText() normalise (français : ÆTHERFALL, Xylos-9, R&D, IA, unités, symboles)
  → speechChunks() découpe aux phrases (850 caractères)
  → pour chaque morceau : GET /api/tts?voice=…&rate=…&q=…
      → Worker : Edge (voix demandée) → Google Translate
      → cache mémoire si le fournisseur et la voix correspondent exactement
  → fusion MP3 (ou WAV Kokoro) → lecture via <audio>
  → si échec : message de fallback, puis speechSynthesis du navigateur
```

La voix Kokoro « Élodie » suit un chemin différent : elle est synthétisée **directement par le navigateur** sur `mowdep-kokoro-french.hf.space`, via la config renvoyée par `/api/voice-config`, avec un timeout de 75 s ; en cas d'échec rapide, le Worker Edge prend le relais. Ce mode est optionnel et plus lent (Space CPU, environ temps réel).

## 4. Contrat `/api/tts`

```http
GET /api/tts?voice=fr-FR-DeniseNeural&rate=1&q=Bonjour%20commandant.
```

| Paramètre | Règle |
|---|---|
| `voice` | Optionnel ; défaut `fr-FR-DeniseNeural`. Doit appartenir à `ALLOWED_VOICES`. |
| `rate` | 0,7 à 1,3 ; valeur hors borne ramenée dans la plage. |
| `q` | 1 à 1 000 caractères après `trim()`. |
| Locale | Déduite de la voix ; doit appartenir à `SUPPORTED_LOCALES` (`fr-*`, `en-*`, `it-IT`, `de-*`, `es-*`). |

Réponses :

- `200` : `audio/mpeg` (Edge/Google) ou `audio/wav` (Kokoro), avec `X-TTS-Provider`, `X-TTS-Voice`, `X-TTS-Lang`, `X-TTS-Chars`, `X-TTS-Upstream` ; `Cache-Control: public, max-age=86400`.
- `400` : texte vide/trop long, voix ou locale non supportée.
- `429` : plus de 30 requêtes/minute pour l'isolate ; `Retry-After` en secondes.
- `502` : tous les fournisseurs ont échoué ; `X-TTS-Chain` indique l'ordre tenté.

Le client vérifie `X-TTS-Chars` et refuse un audio tronqué ; un corps de moins de 1 000 octets est considéré comme vide.

Ordre des fournisseurs dans le Worker :

- voix Kokoro → `kokoro`, `edge`, `google` ;
- voix Edge explicite → `edge`, `google` ;
- requête sans `voice` → `google`, `edge` (compatibilité avec l'ancien comportement basse latence).

La voix par défaut du jeu envoie toujours `voice=fr-FR-DeniseNeural`, donc l'ordre réel est **Edge puis Google**.

## 5. Voix et réglages

- `DEFAULT_EDGE_VOICE = fr-FR-DeniseNeural`.
- `DEFAULT_VOICE_ID` (français) = `edge-denise`.
- La vitesse est bornée côté client à **0,8–1,2** et côté Worker à **0,7–1,3**.
- Le choix de voix et la vitesse sont persistés dans `localStorage` (`voiceConfig`), pas côté serveur.
- Le cache ne conserve que les clips dont le fournisseur **et** la voix correspondent exactement à l'option choisie : un fallback temporaire n'est pas rejoué comme si c'était la voix demandée.
- Aucun audio n'est préchargé au démarrage ; la première réplique déclenche la synthèse.

## 6. Normalisation française

`speechText()` applique notamment :

- `ÆTHERFALL` / `AETHERFALL` → « Étherfall » ;
- `Xylos-9` / `Xylos 9` → « Xylos neuf » ;
- `R&D` → « recherche et développement » ; `IA` → « intelligence artificielle » ;
- `FE` → « ferrite » ; `CR` → « cristal » ;
- virgule décimale (`0.6` → `0,6`), `±` → « plus ou moins », `+` → « plus », `%` → « pour cent » ;
- `≥` → « au moins », `≤` → « au plus », `×` → « fois », `⚡` → « unités d'énergie » ;
- `—`/`–` → pause, `·`/`•` → virgule, ratios `a/b` → « a sur b » (selon la langue).

La normalisation est **française uniquement** pour les remplacements de mots ; les autres langues ne reçoivent pas ces mots français. Les symboles communs sont nettoyés dans toutes les langues.

## 7. Preuves du paquet

Toutes les preuves ci-dessous ont été faites sur l'ancienne origine Freebuff, avec le build `index-CmV90r1Z.js` (SHA-256 `61bf5dca…e7bf`). Le site est désormais en ligne sur `https://etherfall.bissestudio.ch`, mais ces preuves n'ont pas encore été rejouées sur ce hostname.

Le build courant du dépôt est `index-wX9BIERl.js` (SHA-256 `b8158971…c1c280`, avec `react-BdZgHC1P.js`) : ces preuves restent historiques et ne valident pas encore la version livrée sur le sous-domaine Bisse.

### 7.1 Voix automatisée — `bun run prove:voice`

- Date : `2026-11-29T00:38:10.397Z`.
- Denise : **412 704 octets**, **34,392 s**, première réponse **1 214 ms**.
- A/B de six voix françaises ; médiane de démarrage ~1 032 ms.
- Vérifie : provider, voix exacte, locale `fr-*`, `X-TTS-Chars`, octets, durée, absence de troncature.

### 7.2 Navigateur — `bun run prove:browser`

- Date : `2026-11-29T00:39:53.606Z`.
- Mute : audio coupé en **209 ms**.
- Cache : relecture **297 ms** contre **1 397 ms** au premier démarrage ; **0 nouvelle requête TTS**.
- Réponse longue : 1 106 caractères, deux requêtes (822 + 283), fusion **76,92 s**, durée navigateur cohérente, 0 erreur console, 0 échec TTS.

### 7.3 ASR — `bun run prove:asr`

- Date : `2026-11-29T00:52:39.925Z`.
- Modèle : Whisper (voir `evidence/asr-voice-proof.json` pour la version exacte).

| Extrait | WER strict | WER canonique | Lecture |
|---|---:|---:|---|
| Courte réplique | 21,4 % | **0 %** | Orthographe/accents ASR, pas d'écart phonétique |
| Longue réplique | 6,6 % | **0 %** | 13 écarts stricts, tous expliqués |
| Sonde lexicale | 17,5 % | **5 %** | 2 écarts canoniques visibles |

Les deux écarts canoniques de la sonde lexicale sont **conservés et visibles**, pas masqués :

- `etherfall` → `eterphale` (le nom du jeu) ;
- `fois` → `x` (le symbole `×`).

25 écarts bruts classés au total, 0 non résolu. Le score canonique ne remplace pas le score strict : les deux sont rapportés. Limite explicite : Whisper mesure l'intelligibilité, pas la naturalité ; l'écoute humaine reste le juge final.

## 8. Dépendances et limites

- **Edge TTS** : protocole Read Aloud non contractuel, sans clé ; peut casser. Fallback Google.
- **Google Translate TTS** : non contractuel, sans SLA ; dernier recours réseau.
- **Kokoro** : Spaces publics, cold start, disponibilité variable ; option, pas défaut. En navigateur, appelle `mowdep-kokoro-french.hf.space` : CSP à autoriser ou option à désactiver.
- **`speechSynthesis`** : dépend des voix installées sur l'appareil ; qualité variable ; dernier recours.
- **Limiteur** : 30 req/min par isolate, en mémoire ; pas de quota global.
- **Audio** : TTS mis en cache public 24 h au edge ; le texte est dans l'URL. Ne pas y mettre de données personnelles (le jeu n'en envoie pas).
- **Latence** : Edge ~1 à 4 s selon la charge ; une longue réplique est découpée et fusionnée, donc le démarrage dépend du premier morceau, pas de la durée totale.

## 9. Ce qu'il faut vérifier après déploiement

```bash
VOICE_PROOF_BASE=https://etherfall.bissestudio.ch bun run prove:voice
VOICE_PROOF_BASE=https://etherfall.bissestudio.ch bun run prove:browser
```

Critères minimaux :

- `X-TTS-Provider: microsoft-edge-neural`, `X-TTS-Voice: fr-FR-DeniseNeural` ;
- `X-TTS-Chars` égal à la longueur du texte, audio > 1 000 octets ;
- première réponse sous quelques secondes (réseau Bisse) ;
- mute sous 1 s, cache sans nouvelle requête ;
- aucune erreur console, aucun fallback navigateur inattendu ;

À ce jour (2026-12-08), ces deux commandes n'ont pas encore été exécutées contre le hostname Bisse.
- réponse longue lue jusqu'au bout, sans troncature.

Si Edge est bloqué depuis la zone/le réseau Bisse, le Worker doit basculer sur Google ; le vérifier dans `wrangler tail` et dans les en-têtes. Si les deux sont bloqués, `speechSynthesis` reste disponible mais la qualité n'est plus celle de Denise.

## 10. Réutilisation dans un autre projet Bisse

Le module de voix est couplé à l'i18n et aux types du jeu. Pour le réutiliser seul :

1. Copier `voice.ts`, `voiceConfig.ts` et les clés i18n `voice.*` / `speech.*`.
2. Copier les handlers `/api/tts` et `/api/voice-config` du Worker (ou garder le Worker Etherfall tel quel).
3. Conserver le contrat `X-TTS-*` et le découpage 850/1 000 caractères.
4. Vérifier la CSP et le same-origin.

Pour ce handoff, le plus simple reste de déployer **l'application entière** sur son sous-domaine : la voix, le jeu et les assets sont déjà cohérents.
