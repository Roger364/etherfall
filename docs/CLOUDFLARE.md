# Etherfall — déploiement Cloudflare

Ce document décrit le déploiement **en place** : un Worker dédié `etherfall`, le build Vite dans `dist/`, et le custom domain `etherfall.bissestudio.ch` sur la zone `bissestudio.ch`. Les commandes servent au redéploiement, à la vérification et au rollback.

## 1. Prérequis

- Un compte Cloudflare avec accès à la **zone** `bissestudio.ch`.
- Le sous-domaine confirmé : `etherfall.bissestudio.ch` (voir `INTAKE.md`).
- Un token API Cloudflare avec les droits Workers (ou `wrangler login` en interactif).
- Bun + Wrangler 4.x, ou Node 20+ avec `npx wrangler`.
- Le build `dist/` produit localement.

Le custom domain est actif : la zone `bissestudio.ch` est dans le compte Cloudflare Bisse et le Worker `etherfall` sert ce hostname. Si la zone change de compte, il faut soit la déplacer, soit utiliser un `workers.dev` provisoire, soit passer par une configuration DNS différente validée par Bisse.

## 2. Configuration Wrangler

Le fichier livré est :

```jsonc
{
  "name": "etherfall",
  "compatibility_date": "2025-09-01",
  "main": "worker/index.js",
  "ai": {
    "binding": "AI"
  },
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application"
  },
  "observability": {
    "enabled": true,
    "head_sampling_rate": 1
  },
  "routes": [
    {
      "pattern": "etherfall.bissestudio.ch",
      "custom_domain": true
    }
  ]
}
```

Points importants :

- Le binding `AI` est **indispensable** à la chaîne ARIA (`Pollinations → Workers AI → BlockRun`) : sans lui, le Worker saute Workers AI et perd le seul fournisseur qui ne dépend pas de l'IP de sortie. Ne pas le retirer lors d'un redéploiement.
- `main` et `assets.directory` sont relatifs au fichier de config. Si le projet est dans un sous-dossier du monorepo, lancer Wrangler depuis ce dossier ou adapter les chemins.
- `custom_domain: true` demande à Cloudflare de créer le DNS et le certificat du hostname. Le hostname ne doit pas déjà être attaché à un autre Worker/Pages.
- Ne pas mettre de `route` avec un pattern `*` qui capturerait tout le domaine ; garder un hostname dédié.
- `observability` est activé à 100 % (`head_sampling_rate: 1`) pour garder les traces du chat et des TTS.
- Aucun binding KV/D1/R2/DO/queue n'est nécessaire.
- Aucun `nodejs_compat` n'est nécessaire : le Worker utilise les APIs Web standard.

### Alternative dashboard (non utilisée)

La route est déjà dans `wrangler.jsonc`. Cette procédure ne sert qu'en cas de migration vers une configuration sans `routes` dans le dépôt.

> **Attention** : sur le Worker en production, retirer `routes` puis déployer détache le custom domain. Ne l'appliquer qu'à un premier déploiement ou après accord explicite.

1. Déployer le Worker sans `routes`.
2. Workers & Pages → le Worker → **Settings → Domains & Routes → Add custom domain**.
3. Saisir le hostname confirmé ; Cloudflare crée l'entrée DNS et le certificat.
4. Vérifier que le hostname n'est pas déjà utilisé par un autre service.

Le résultat doit être le même : le Worker sert `/` et les APIs sur ce hostname.

## 3. Installation et build

Depuis le dossier de l'application :

```bash
bun install --frozen-lockfile
bun run test
bun run test:voice
bun run test:engine
bun run test:assistant
bun run check:i18n
bunx tsc --noEmit
bun run build
```

Le build doit produire :

```text
dist/index.html
dist/assets/react-BdZgHC1P.js
dist/assets/index-wX9BIERl.js
dist/assets/style-B8HIwzB2.css
dist/fonts/fonts.css
dist/fonts/*.woff2
dist/aria/*.jpg
```

Vérification du hash de référence :

```bash
sha256sum dist/assets/index-wX9BIERl.js
# b8158971465ca55d146a3bee180ffb09a4f5cf5dd5c0eefb80a67acf65c1c280
```

`bun run test` exécute les 295 tests Vitest, dont `tests/worker-chat.test.ts` (chaîne de chat). Si le hash diffère sans modification de source, vérifier la version de Vite/Bun et le contenu de `dist/` avant de déployer. Ne pas déployer un `dist/` provenant d'un autre build que celui testé.

## 4. Déploiement

### 4.1 En interactif

```bash
bunx wrangler login
bunx wrangler deploy --message "release: $(git rev-parse --short HEAD)"
```

Wrangler affiche l'URL `*.workers.dev`, le nom du Worker et le custom domain s'il est configuré. `--message` inscrit le SHA dans les métadonnées du déploiement ; le déploiement du 2026-12-08 n'en avait pas, la correspondance version → commit est dans la PR #2.

### 4.2 En CI

Le token ne doit jamais être dans le dépôt. Le stocker dans le gestionnaire de secrets CI sous `CLOUDFLARE_API_TOKEN` (et `CLOUDFLARE_ACCOUNT_ID` si nécessaire).

```bash
bun install --frozen-lockfile
bun run build
bunx wrangler deploy
```

Droits utiles du token : lecture de zone, édition des Workers Scripts et des Workers Routes/DNS pour le custom domain. Utiliser un token dédié, révocable, limité à la zone Bisse.

### 4.3 Fournisseurs de chat

Le chat LLM enchaîne trois fournisseurs gratuits. Le premier qui répond avec un texte non vide gagne ; le détail est dans `docs/AI-TEXT.md`.

| Ordre | Fournisseur | Clé | Quota |
|---|---|---|---|
| 1 | Pollinations `text.pollinations.ai/openai` | aucune, `POLLINATIONS_TOKEN` améliore le débit | 1 réponse / 45 s / IP de sortie, 100 / jour / IP sans jeton |
| 2 | Workers AI, binding `AI`, modèle `@cf/meta/llama-3.3-70b-instruct-fp8-fast` | aucune (binding du compte) | 10 000 Neurons / jour, plan Free |
| 3 | BlockRun `blockrun.ai/api/v1/chat/completions` | aucune | modèles gratuits, limite par IP |

Le binding Workers AI est déclaré dans `wrangler.jsonc` : `"ai": { "binding": "AI" }`. Aucune activation supplémentaire n'est nécessaire au déploiement ; en local, `wrangler dev` utilise le binding distant et consomme le quota du compte.

Le chat LLM peut aussi utiliser un jeton Pollinations pour être plus fiable. Il est **facultatif** ; la voix et le jeu fonctionnent sans lui.

```bash
bunx wrangler secret put POLLINATIONS_TOKEN
```

- Ne jamais mettre le jeton dans `wrangler.jsonc`, `index.html`, le bundle JS ou un fichier commité.
- Le secret est lu côté Worker via `env.POLLINATIONS_TOKEN`.
- Le secret survit aux déploiements suivants ; le poser une fois après le premier déploiement suffit.
- Sans jeton, le Worker passe à Workers AI puis à BlockRun quand le tier anonyme est épuisé. `{"fallback":true}` n'arrive que si les trois fournisseurs échouent ; l'application répond alors localement.

## 5. Vérification locale avant Cloudflare

```bash
bun run build
bunx wrangler dev --port 8787
```

Puis, dans un autre terminal :

```bash
curl -fsSI http://127.0.0.1:8787/
curl -fsS  http://127.0.0.1:8787/api/voice-config
curl -fsS -D - \
  'http://127.0.0.1:8787/api/tts?voice=fr-FR-DeniseNeural&rate=1&q=Bonjour%20commandant.' \
  -o /tmp/etherfall-tts.mp3
stat -c '%s' /tmp/etherfall-tts.mp3
curl -fsS -D - -X POST http://127.0.0.1:8787/api/chat \
  -H 'Origin: http://127.0.0.1:8787' \
  -H 'Content-Type: application/json' \
  --data '{"model":"openai-fast","messages":[{"role":"user","content":"Statut de la colonie ?"}],"max_tokens":80}'
```

`wrangler dev` sert le Worker et les assets. Il ne faut pas confondre avec `bun run dev` (Vite), dont le proxy pointe désormais vers le Worker local (`http://127.0.0.1:8787`). Pour tester le jeu complet en local avec le Worker, utiliser `http://127.0.0.1:8787` après le build.

## 6. Vérification après déploiement

```bash
HOST=https://etherfall.bissestudio.ch

curl -fsSI "$HOST/"
curl -fsS  "$HOST/api/voice-config" | jq .
curl -fsS -D /tmp/etherfall-tts.headers \
  "$HOST/api/tts?voice=fr-FR-DeniseNeural&rate=1&q=Bonjour%20commandant." \
  -o /tmp/etherfall-tts.mp3

sha256sum /tmp/etherfall-tts.mp3
curl -fsS "$HOST/assets/index-wX9BIERl.js" | sha256sum
```

Contrôles :

- `200` HTML sur `/` ; `content-type: text/html`.
- `200` JSON sur `/api/voice-config`.
- `200` audio sur `/api/tts`, `X-TTS-Voice: fr-FR-DeniseNeural`, `X-TTS-Chars` exact, corps > 1 000 octets.
- Le hash de l'asset JS servi = `b8158971…c1c280`.
- Certificat TLS valide ; pas de redirection vers `workers.dev`.
- `curl -I` ne montre pas de `cf-mitigated: challenge`.

Puis rejouer les preuves depuis le dépôt :

```bash
VOICE_PROOF_BASE="$HOST" bun run prove:voice
VOICE_PROOF_BASE="$HOST" bun run prove:browser
```

Elles nécessitent `ffprobe` et Playwright/Chromium sur la machine Hermès. `prove:asr` est optionnel et plus lourd (Python, Whisper, ffmpeg).

Dernier déploiement de code vérifié (2026-12-08) : version `ef99bb7a-0ca3-4e05-ab80-13e801ede5f2`, commit `9df0448`, bindings `AI` + `ASSETS`. La version active après le drill est `dc020bb5-54ae-41ff-9099-2380590e39f6` (même code, sans secret). Le chat répond `200` avec `X-Chat-Provider: workers-ai` par défaut ; BlockRun a été forcé depuis l'egress Cloudflare le 2026-12-08 (`200`, `X-Chat-Provider: blockrun`) puis le secret a été supprimé. Preuve, commandes et contrôles : [`AI-TEXT.md`](AI-TEXT.md) §10. `/api/ai-config` répond `200 application/json`. Les preuves `prove:voice` / `prove:browser` n'ont pas encore été rejouées sur ce hostname.

## 7. DNS, TLS et cache

- Avec `custom_domain: true`, Cloudflare crée un enregistrement DNS proxied et un certificat managé. La propagation peut prendre quelques minutes.
- Ne pas créer manuellement un CNAME vers `workers.dev` en plus du custom domain : cela peut créer un conflit.
- Si un ancien enregistrement `etherfall` existe (A, AAAA, CNAME), il faut le supprimer ou le remplacer après accord Bisse.
- Les assets sont servis par le binding `ASSETS` ; les réponses TTS ont `Cache-Control: public, max-age=86400`. Cloudflare peut les mettre en cache au niveau du edge. Le contenu TTS est du dialogue de jeu, pas des données personnelles.
- `index.html` ne doit pas être figé par un cache long ; le binding d'assets gère les ETag. Si Bisse ajoute une règle de cache globale, exclure `/` et `/api/*` des règles agressives.

## 8. Logs et diagnostic

```bash
bunx wrangler tail
```

Le Worker journalise les échecs TTS (`kokoro`, `edge`, `google`) et les échecs de chat. Les erreurs attendues :

- `429` TTS : limite locale de 30 req/min par isolate ; attendre `Retry-After`.
- `502 TTS unavailable` : les trois fournisseurs ont échoué ; vérifier `wrangler tail` et la connectivité sortante.
- `403` chat : `Origin` différente du hostname ; appeler l'API same-origin.
- `X-Chat-Provider` : fournisseur qui a répondu (`pollinations`, `workers-ai`, `blockrun`).
- `fallback: true` : les trois fournisseurs ont échoué (quota, réseau, binding `AI` absent) ; comportement normal, l'application répond localement et retente après 50 s.
- `chat_provider_failed` dans `wrangler tail` : un fournisseur a échoué, le suivant a pris le relais ; seul `chat_all_providers_failed` est une panne complète.
- `/api/ai-config` renvoie `text/html` après déploiement : une ancienne entrée SPA peut rester en cache edge. Vérifier avec un cache-buster (`?v=<timestamp>`) et purger l'URL si nécessaire ; `/api/chat` n'est pas mis en cache (`Cache-Control: no-store`).

## 9. Rollback

```bash
bunx wrangler versions list
bunx wrangler rollback <version-id>
```

`wrangler rollback` attend un **version-id** (pas un deployment-id). Le custom domain reste attaché au Worker ; le rollback ne change que la version servie. En cas de doute, redéployer l'archive/build précédent et vérifier le hash servi. Ne pas supprimer le Worker pour « annuler » : cela retirerait aussi le custom domain et le secret.

Dernier déploiement de code : `ef99bb7a-0ca3-4e05-ab80-13e801ede5f2` (2026-12-08, commit `9df0448`) ; version active après le drill : `dc020bb5-54ae-41ff-9099-2380590e39f6` (même code, sans secret). Cible de rollback code : `ef99bb7a-0ca3-4e05-ab80-13e801ede5f2`.

```bash
bunx wrangler rollback ef99bb7a-0ca3-4e05-ab80-13e801ede5f2
```

## 10. Décisions prises

- **Hostname** : `etherfall.bissestudio.ch`, zone `bissestudio.ch`, custom domain actif.
- **Worker** : `etherfall`.
- **Dépôt / CI** : `Roger364/etherfall`, GitHub Actions (`.github/workflows/ci.yml`), Bun avec `bun.lock`.
- **CSP** : définie dans la balise `meta` de `index.html` — `default-src 'self'`, `script-src 'self'`, `font-src 'self'` (polices auto-hébergées dans `public/fonts/`), `connect-src 'self'` plus les quatre Spaces Kokoro (`mowdep-kokoro-french`, `pendrokar-kokoro-tts`, `leonelhs-kokoro-tts-italian`, `leonelhs-kokoro-tts-spanish`). Aucune origine Google Fonts.
- **Chat** : activé ; chaîne Pollinations → Workers AI → BlockRun, sans clé obligatoire.
- **Sauvegardes** : `localStorage` par origine ; pas de migration depuis Freebuff.

Reste optionnel : la règle de rate limiting distribuée et les alertes de `AI-TEXT.md` §9, à appliquer dans le dashboard Cloudflare avec l'accord de Ro.
