# Etherfall — paquet d'intégration Cloudflare

| | |
|---|---|
| Émetteur | Freebuff |
| Destinataire | Hermès / Bisse Studio |
| Date | 2026-11-29T02:15:00+01:00 |
| Objet | Reprendre le jeu complet **ÆTHERFALL** et le publier sur un sous-domaine Cloudflare |
| État Freebuff | Paquet source + preuves prêt ; **aucune source Hermès/Bisse modifiée ; aucun déploiement Cloudflare effectué** |
| Bloqueur | Le **hostname exact** et la **zone Cloudflare** restent à confirmer (voir `INTAKE.md`) |

## 1. Résultat attendu

À la fin, `https://<sous-domaine>` doit servir le jeu complet, avec :

- l'interface React/Vite et tous les assets sous `/` ;
- le Worker same-origin qui sert `/api/tts`, `/api/chat` et `/api/voice-config` ;
- le fallback SPA vers `index.html` ;
- la voix française par défaut **Denise** (`fr-FR-DeniseNeural`), sans clé ;
- le build servi identique au build produit localement ;
- les preuves de voix rejouées sur le nouveau hostname, pas seulement sur l'ancien Freebuff Sites.

Le jeu est une application statique + un Worker. Il n'y a **ni base de données, ni compte, ni authentification, ni état serveur**. Les sauvegardes sont dans le `localStorage` du navigateur.

## 2. Ce qui est livré

Tout est dans `C:/Hermes/.hermes/handoff/etherfall/` :

| Fichier | Rôle |
|---|---|
| `etherfall-source-2026-11-29.tar.gz` | Archive source autonome, avec `src`, `public`, `worker`, `scripts`, configs et preuves sélectionnées |
| `INTEGRATION.md` | Ce document : architecture, intégration, build, recette, provenance |
| `CLOUDFLARE.md` | Configuration Cloudflare, custom domain, secrets, commandes et rollback |
| `VOICE.md` | Contrat de voix, chaîne de fallback, résultats et limites connues |
| `INTAKE.md` | Formulaire à remplir par Hermès/Bisse (une seule question bloquante) |
| `SHA256SUMS.txt` | SHA-256 de l'archive et des documents, généré après empaquetage |

L'archive contient aussi `docs/` (copie de ces documents), `evidence/` (JSON et extraits audio sélectionnés) et `MANIFEST.sha256` (empreintes des fichiers extraits).

**Ne pas confondre** `deploy.json` (manifeste Freebuff Sites, non inclus) avec `wrangler.jsonc` (déploiement Cloudflare, inclus). Le présent paquet ne dépend pas de Freebuff pour être déployé.

## 3. Architecture

```text
Navigateur
  │
  ├─ GET /, /assets/*, /aria/* ───────► Worker (env.ASSETS) ──► dist/
  ├─ GET /api/tts?voice=…&rate=…&q=… ─► Worker ──► Edge Read Aloud
  │                                             ├─► Kokoro (selon voix)
  │                                             └─► Google Translate TTS
  ├─ GET /api/voice-config ───────────► Worker ──► URL Gradio Kokoro directe
  └─ POST /api/chat ──────────────────► Worker ──► Pollinations (optionnel)
                                                ├─► Workers AI (binding AI, gratuit)
                                                └─► BlockRun (gratuit, sans clé)
```

| Élément | Détail |
|---|---|
| Frontend | React + Vite, bundle dans `dist/` |
| Worker | `worker/index.js` (module ES, export default `fetch`) |
| Assets | binding `ASSETS`, dossier `./dist`, `not_found_handling: single-page-application` |
| Routes Worker | `/api/tts`, `/api/chat`, `/api/voice-config`, puis `env.ASSETS.fetch(request)` |
| Persistance | `localStorage` uniquement ; rien côté serveur |
| Secrets | aucun secret obligatoire ; `POLLINATIONS_TOKEN` est optionnel ; Workers AI et BlockRun ne demandent aucune clé |
| Réseau | appels sortants du Worker vers Edge/Google/Pollinations/BlockRun et Workers AI ; Kokoro direct depuis le navigateur si sélectionné |

Le Worker ne fait aucun CORS : les APIs sont prévues pour être appelées **same-origin**. `/api/chat` refuse explicitement une `Origin` différente.

## 4. Intégration recommandée

### Option A — sous-domaine dédié, Worker dédié (recommandée)

1. Créer un dossier d'application, par exemple `apps/etherfall` ou un dépôt dédié.
2. Extraire l'archive dedans.
3. Garder le Worker et les assets ensemble : le Worker doit être déployé avec le dossier `dist` courant.
4. Choisir un nom de Worker non conflictuel (`etherfall` ou `etherfall-bisse`).
5. Ajouter le custom domain dans `wrangler.jsonc` (ou via le dashboard) après confirmation du hostname.
6. Déployer. Le sous-domaine pointe directement sur ce Worker ; aucune autre application n'est touchée.

### Option B — monorepo Bisse existant

- Copier l'application comme **unité autonome**, sans mélanger ses assets avec ceux d'un autre site.
- Ne pas fusionner `worker/index.js` dans un Worker existant sans préfixer les routes : `/api/tts` et `/api/chat` sont des chemins génériques qui pourraient entrer en collision.
- Si le sous-domaine doit être servi par un Worker existant, monter les handlers sous un préfixe et adapter `ttsUrl()` / `API_URL` dans le frontend ; ce n'est pas la voie par défaut.

### À éviter

- **Ne pas** monter le jeu sous un chemin du type `https://bissestudio.ch/etherfall/` sans changer `base` dans Vite et les chemins d'assets. Le build actuel suppose la racine `/`.
- **Ne pas** copier `node_modules/` ni `dist/` depuis le poste Freebuff : l'archive ne les contient pas, et le build doit être refait dans l'environnement Bisse.
- **Ne pas** réutiliser `deploy.json` : c'est un artefact Freebuff Sites, pas une configuration Cloudflare.

### Sauvegardes des joueurs

Changer d'origine (Freebuff → sous-domaine Bisse) crée un nouveau `localStorage`. Les sauvegardes de l'ancienne origine ne suivent pas automatiquement. Le jeu n'expose pas d'export/import de sauvegarde dans ce paquet ; il faut le prévoir séparément si la reprise des parties existantes est demandée.

## 5. Build local

Prérequis : Bun (le dépôt a été construit avec Bun 1.4.x), Node 20+ pour Vite si Bun n'est pas utilisé, `wrangler` 4.x pour le déploiement.

```bash
bun install --frozen-lockfile
bun run test:voice
bun run test:engine
bun run test:assistant
bun run check:i18n
bunx tsc --noEmit
bun run build
```

Résultats attendus sur la source livrée :

```text
dist/index.html                   2.67 kB
dist/assets/style-B8HIwzB2.css   76.93 kB
dist/assets/react-BdZgHC1P.js   141.61 kB
dist/assets/index-wX9BIERl.js   394.94 kB
```

Empreintes du build de référence :

```text
02650a84e54a06322b948e2ac3f425984b3b9a8f12b29b0a1f4758c0e82175d5  dist/assets/react-BdZgHC1P.js
b8158971465ca55d146a3bee180ffb09a4f5cf5dd5c0eefb80a67acf65c1c280  dist/assets/index-wX9BIERl.js
f5d220247844efd66b47046164753c6cdc6bde08690e984b3bac7ae1c82c85e8  dist/assets/style-B8HIwzB2.css
```

Le split React/application supprime l'avertissement « chunk > 500 kB » : le plus gros chunk fait désormais 465,46 kB (151,96 kB gzip).

### Développement local

- `bun run dev` lance Vite. Le proxy Vite (`vite.config.ts`) pointe désormais vers le Worker local (`http://127.0.0.1:8787`). Pour travailler contre le Worker Bisse local, lancer `bun run build` puis `bunx wrangler dev --port 8787`, et pointer le proxy Vite vers `http://127.0.0.1:8787` (ou utiliser directement `http://127.0.0.1:8787`).
- `bun run preview` sert le build statique ; les `/api/*` ne fonctionnent que si un Worker/proxy est derrière.
- `bunx wrangler dev` sert le Worker + `dist` et permet de tester les trois routes API en local, sans compte Cloudflare.

## 6. Déploiement Cloudflare

La procédure détaillée est dans **`CLOUDFLARE.md`**. Résumé :

```bash
bun install --frozen-lockfile
bun run build
bunx wrangler deploy
```

- Config : `wrangler.jsonc` (`main: worker/index.js`, assets `./dist`, binding `ASSETS`, SPA fallback).
- Custom domain : `etherfall.<zone>` (nom exact à confirmer) via `routes` + `custom_domain: true`, ou via Workers → Custom Domains dans le dashboard.
- Secret optionnel : `bunx wrangler secret put POLLINATIONS_TOKEN` (jamais dans le client, jamais dans le dépôt).
- Binding `AI` (Workers AI) déclaré dans `wrangler.jsonc` ; 10 000 Neurons/jour inclus dans le plan Free, aucune clé.
- Aucun KV, D1, R2, Durable Object, cron ou queue n'est nécessaire.

## 7. Configuration runtime

| Nom | Obligatoire | Usage |
|---|---|---|
| `ASSETS` | oui (géré par Wrangler) | Sert `dist/` et le fallback SPA |
| `POLLINATIONS_TOKEN` | non | Améliore la fiabilité de `/api/chat` ; sans lui, le Worker enchaîne Workers AI puis BlockRun |
| `AI` | non | Binding Workers AI, fallback gratuit sans clé (10 000 Neurons/jour) |
| BlockRun | **aucune** | Modèles gratuits, sans clé ni compte |
| Clé TTS | **aucune** | Edge, Google et Kokoro sont sans clé |

La voix par défaut ne dépend d'aucun secret. Le chat LLM est optionnel et ne bloque ni le jeu ni la voix.

## 8. Recette d'acceptation

### 8.1 Build et tests locaux

- [ ] `bun install --frozen-lockfile` réussit sans modifier le lockfile.
- [ ] `bun run test:voice` → exit 0.
- [ ] `bun run test:engine` → exit 0.
- [ ] `bun run test:assistant` → exit 0.
- [ ] `bun run check:i18n` → exit 0 (836 clés UI, 293 chaînes de contenu, 5 langues).
- [ ] `bunx tsc --noEmit` → exit 0.
- [ ] `bun run build` → exit 0 ; hash JS = `b8158971…c1c280` si la source n'a pas changé.
- [ ] `bunx wrangler dev --port 8787` répond sur `/`, `/api/voice-config`, `/api/ai-config` et `/api/tts`.

### 8.2 Smoke test sur le sous-domaine

```bash
HOST=https://<sous-domaine>

curl -fsSI "$HOST/" | sed -n '1,20p'
curl -fsS  "$HOST/api/voice-config" | jq .
curl -fsS -D /tmp/tts.headers \
  "$HOST/api/tts?voice=fr-FR-DeniseNeural&rate=1&q=Bonjour%20commandant." \
  -o /tmp/tts.mp3
sed -n '1,30p' /tmp/tts.headers
stat -c '%s' /tmp/tts.mp3
```

Attendu :

- `/` → `200`, `content-type: text/html` ;
- `/api/voice-config` → `200`, JSON avec `endpoint`, `voice`, `provider` ;
- `/api/tts` → `200`, `content-type: audio/mpeg`, `X-TTS-Voice: fr-FR-DeniseNeural`, `X-TTS-Provider` renseigné, `X-TTS-Chars` = longueur de `q`, corps > 1 000 octets ;
- l'asset JS servi a le même SHA-256 que `dist/assets/index-wX9BIERl.js` ;
- HTTPS valide sur le custom domain.

Test same-origin de `/api/chat` :

```bash
curl -fsS -X POST "$HOST/api/chat" \
  -H "Origin: $HOST" \
  -H 'Content-Type: application/json' \
  --data '{"model":"openai-fast","messages":[{"role":"user","content":"Statut de la colonie ?"}],"max_tokens":80}'
```

Attendu : `200` JSON avec `choices[0].message.content` non vide et un en-tête `X-Chat-Provider` (`pollinations`, `workers-ai` ou `blockrun`). `{"fallback":true}` ne doit apparaître que si les trois fournisseurs échouent ; l'application bascule alors sur sa réponse locale. Une requête avec une `Origin` étrangère doit renvoyer `403`.

### 8.3 Preuves de voix sur le nouveau host

```bash
VOICE_PROOF_BASE="$HOST" bun run prove:voice
VOICE_PROOF_BASE="$HOST" bun run prove:browser
VOICE_PROOF_BASE="$HOST" bun run prove:asr   # optionnel, Python + ffmpeg
```

- `prove:voice` exige `ffprobe` ; vérifie voix, locale `fr-*`, absence de troncature, octets et durée.
- `prove:browser` exige Playwright/Chromium ; vérifie lecture, mute, cache et réponse longue.
- `prove:asr` est une mesure d'intelligibilité par Whisper, pas une écoute humaine ; les seuils et les écarts sont documentés dans `VOICE.md`.
- Les preuves du paquet ont été faites sur l'ancienne origine Freebuff. **Elles ne prouvent pas encore le nouveau sous-domaine** : il faut les rejouer après déploiement.

### 8.4 Critères de sortie

- [ ] Le build servi correspond au hash attendu (ou l'écart est expliqué).
- [ ] Les trois routes API répondent, sans erreur console ni requête same-origin cassée.
- [ ] Le custom domain est `200` en HTTPS, sans challenge ni boucle de redirection.
- [ ] `prove:voice` et `prove:browser` passent sur le nouveau host.
- [ ] Le retour Hermès contient l'URL, l'ID de déploiement, le hash servi et les sorties de preuve.

## 9. Provenance des résultats Freebuff

Les chiffres ci-dessous proviennent des preuves du dépôt ; ils ne sont pas des mesures faites sur un sous-domaine Bisse.

| Preuve | Date (UTC) | Commande | Résultat |
|---|---|---|---|
| Tests + build (historique) | 2026-11-29T01:13:34Z | `bun run test:voice` ; `bun run check:i18n` ; `bunx tsc --noEmit` ; `bun run build` | 4× exit 0 ; JS `61bf5dca…e7bf` ; CSS `f5d22024…f404` |
| Tests + build (courant) | 2026-11-30T22:00:00Z | `node --check worker/index.js` ; `bun run test:engine` ; `bun run test:assistant` ; `bun run test:voice` ; `bun run check:i18n` ; `bun run build` | 6× exit 0 ; JS `b8158971…c1c280` + `02650a84…75d5` ; CSS `f5d22024…f404` |
| Worker local | 2026-11-29T01:19:33Z | `bunx wrangler dev --port 8789 --ip 127.0.0.1` + `curl` | `/` 200 HTML ; `/api/voice-config` 200 ; `/api/tts` 200, Denise, 24 480 B |
| Production Freebuff | 2026-11-29T00:37:52Z | déploiement Freebuff Sites `7c6956ab-8ab2-42ba-821d-09832c825f41` | `published: true`, build `CmV90r1Z` |
| Voix automatisée | 2026-11-29T00:38:10Z | `bun run prove:voice` | Denise : 412 704 B, 34,392 s, 1 214 ms |
| Navigateur | 2026-11-29T00:39:53Z | `bun run prove:browser` | mute 209 ms ; cache 297 ms vs 1 397 ms ; longue réplique 76,92 s ; 0 erreur console |
| ASR | 2026-11-29T00:52:39Z | `bun run prove:asr` | strict 21,4 % / 6,6 % / 17,5 % ; canonique 0 % / 0 % / 5 % |

Les fichiers sources de ces preuves sont dans `evidence/` : `lot3-online-proof.json`, `voice-automation-proof.json`, `browser-voice-proof.json`, `asr-voice-proof.json`, `asr-transcripts.txt`.

## 10. Limites et risques connus

- **Edge TTS** utilise le protocole Read Aloud non contractuel de Microsoft. Il est gratuit et sans clé, mais peut changer ou limiter ; le Worker retombe sur Google puis sur `speechSynthesis` côté navigateur.
- **Google Translate TTS** est un service non contractuel, sans SLA ; dernier recours réseau.
- **Chaîne de chat** : Pollinations est optionnel et son tier anonyme est limité (une réponse toutes les 45 s par IP de sortie, 100 par jour) ; le Worker enchaîne alors Workers AI (10 000 Neurons/jour gratuits) puis BlockRun (modèles gratuits sans clé). Une réponse locale n'arrive que si les trois échouent, et l'application retente après 50 s. La voix n'est pas affectée.
- **Kokoro** dépend de Spaces Hugging Face publics, parfois froids/lents. La voix par défaut reste Edge/Denise ; Kokoro est une option. En navigateur, le mode direct appelle `mowdep-kokoro-french.hf.space` : une CSP Bisse stricte doit l'autoriser, sinon désactiver l'option directe ou la remplacer par un proxy Worker.
- **Limiteur TTS** : 30 requêtes/minute par isolate, en mémoire. Ce n'est pas un quota global ; Cloudflare fournit la protection périmétrique mais aucun compteur partagé.
- **CORS** : les APIs sont same-origin. Si Bisse veut les appeler depuis un autre domaine, il faut ajouter une allowlist explicite et revoir `/api/chat` ; ce n'est pas le mode livré.
- **ASR** : 5 % d'écart canonique sur la sonde lexicale (`etherfall → eterphale`, `fois → x`) ; ce sont des variantes visibles, pas un score masqué. L'écoute humaine a été jugée suffisante pour l'instant.
- **Sauvegardes** : `localStorage` par origine ; pas de migration automatique depuis Freebuff.
- **Polices** : Google Fonts est chargé depuis le navigateur ; une CSP stricte doit autoriser `fonts.googleapis.com` / `fonts.gstatic.com`, ou les polices doivent être auto-hébergées.
- **Taille** : le bundle JS principal est > 500 kB minifié (192,52 kB gzip) ; acceptable pour ce jeu, mais à surveiller si Bisse ajoute des contraintes de performance.

## 11. Prochaine action Hermès

1. Lire `INTAKE.md`, confirmer le hostname et la zone.
2. Extraire l'archive dans le dépôt choisi.
3. Adapter uniquement : nom du Worker, route/custom domain, cible du proxy Vite local si utilisée, et éventuelle CSP.
4. Exécuter la recette locale puis déployer via `CLOUDFLARE.md`.
5. Rejouer `prove:voice` et `prove:browser` sur le sous-domaine.
6. Écrire le retour `0147-hermes-freebuff.md` avec : URL, ID de déploiement, hash servi, sorties de preuve, écarts éventuels.

Si le hostname/zone ne peut pas être confirmé, Hermès peut déployer sur un `workers.dev` de test, mais **cela ne répond pas à la demande Bisse** et doit être signalé comme provisoire.

## 12. Ce que Freebuff n'a pas fait

- Aucune lecture/écriture dans les sources Hermès ou Bisse en dehors de `.hermes/handoff/`.
- Aucun commit, aucune modification de branche, aucun push.
- Aucun déploiement Cloudflare, aucune création de zone/DNS/custom domain.
- Aucune promesse que l'ancienne production Freebuff et le futur sous-domaine partagent les sauvegardes.

## 13. Contenu de l'archive

```text
etherfall/
  src/                 # jeu complet (React/TS)
  public/              # portraits ARIA
  worker/              # Worker Cloudflare
  scripts/             # tests et preuves
  evidence/            # JSON de preuve + extraits audio sélectionnés
  docs/                # INTEGRATION / CLOUDFLARE / VOICE / INTAKE
  index.html
  package.json
  bun.lock
  tsconfig.json
  vite.config.ts
  wrangler.jsonc
  MANIFEST.sha256
```

Exclus volontairement : `node_modules/`, `dist/`, `.wrangler/`, `deploy.json`, captures d'écran historiques, fichiers de probing (`chat.json`, `probe.json`, `r*.json`, `akash*`) et anciens builds.

<!-- END · Etherfall integration package -->
