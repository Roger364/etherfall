# Etherfall — déploiement Cloudflare

Ce document décrit le chemin **recommandé** : un Worker dédié `etherfall`, le build Vite dans `dist/`, et un custom domain sur la zone Bisse. Il ne crée rien : toutes les commandes ci-dessous sont à exécuter par Hermès après confirmation du hostname.

## 1. Prérequis

- Un compte Cloudflare avec accès à la **zone** qui contient le sous-domaine.
- Le sous-domaine exact, par exemple `etherfall.bissestudio.ch` (à confirmer dans `INTAKE.md`).
- Un token API Cloudflare avec les droits Workers (ou `wrangler login` en interactif).
- Bun + Wrangler 4.x, ou Node 20+ avec `npx wrangler`.
- Le build `dist/` produit localement.

Le sous-domaine doit appartenir à une zone **active dans le même compte Cloudflare** pour utiliser `custom_domain: true`. Si la zone est chez un autre registrar ou un autre compte, il faut soit la déplacer, soit utiliser un `workers.dev` provisoire, soit passer par une configuration DNS différente validée par Bisse.

## 2. Configuration Wrangler

Le fichier livré est :

```jsonc
{
  "name": "aetherfall",
  "compatibility_date": "2025-09-01",
  "main": "worker/index.js",
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application"
  }
}
```

Pour Bisse, remplacer `name` par un nom non conflictuel (`etherfall` ou `etherfall-bisse`) et ajouter la route du custom domain **après confirmation** :

```jsonc
{
  "name": "etherfall",
  "compatibility_date": "2025-09-01",
  "main": "worker/index.js",
  "assets": {
    "directory": "./dist",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application"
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

- `main` et `assets.directory` sont relatifs au fichier de config. Si le projet est dans un sous-dossier du monorepo, lancer Wrangler depuis ce dossier ou adapter les chemins.
- `custom_domain: true` demande à Cloudflare de créer le DNS et le certificat du hostname. Le hostname ne doit pas déjà être attaché à un autre Worker/Pages.
- Ne pas mettre de `route` avec un pattern `*` qui capturerait tout le domaine ; garder un hostname dédié.
- Aucun binding KV/D1/R2/DO/queue n'est nécessaire.
- Aucun `nodejs_compat` n'est nécessaire : le Worker utilise les APIs Web standard.

### Alternative dashboard

Si Bisse préfère ne pas mettre la route dans le dépôt :

1. Déployer le Worker sans `routes`.
2. Workers & Pages → le Worker → **Settings → Domains & Routes → Add custom domain**.
3. Saisir le hostname confirmé ; Cloudflare crée l'entrée DNS et le certificat.
4. Vérifier que le hostname n'est pas déjà utilisé par un autre service.

Le résultat doit être le même : le Worker sert `/` et les APIs sur ce hostname.

## 3. Installation et build

Depuis le dossier de l'application :

```bash
bun install --frozen-lockfile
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
dist/assets/index-IWCbVcWa.js
dist/assets/style-B8HIwzB2.css
dist/aria/*.jpg
```

Vérification du hash de référence :

```bash
sha256sum dist/assets/index-IWCbVcWa.js
# 85a03f3cdeee4ba3d4f145c75ccd25aa06143a01396f47b3da4581b0bf9a6bc9
```

Si le hash diffère sans modification de source, vérifier la version de Vite/Bun et le contenu de `dist/` avant de déployer. Ne pas déployer un `dist/` provenant d'un autre build que celui testé.

## 4. Déploiement

### 4.1 En interactif

```bash
bunx wrangler login
bunx wrangler deploy
```

Wrangler affiche l'URL `*.workers.dev`, le nom du Worker et le custom domain s'il est configuré.

### 4.2 En CI

Le token ne doit jamais être dans le dépôt. Le stocker dans le gestionnaire de secrets CI sous `CLOUDFLARE_API_TOKEN` (et `CLOUDFLARE_ACCOUNT_ID` si nécessaire).

```bash
bun install --frozen-lockfile
bun run build
bunx wrangler deploy
```

Droits utiles du token : lecture de zone, édition des Workers Scripts et des Workers Routes/DNS pour le custom domain. Utiliser un token dédié, révocable, limité à la zone Bisse.

### 4.3 Secret optionnel

Le chat LLM peut utiliser un jeton Pollinations pour être plus fiable. Il est **facultatif** ; la voix et le jeu fonctionnent sans lui.

```bash
bunx wrangler secret put POLLINATIONS_TOKEN
```

- Ne jamais mettre le jeton dans `wrangler.jsonc`, `index.html`, le bundle JS ou un fichier commité.
- Le secret est lu côté Worker via `env.POLLINATIONS_TOKEN`.
- Le secret survit aux déploiements suivants ; le poser une fois après le premier déploiement suffit.
- Sans jeton, `/api/chat` renvoie `{"fallback":true}` quand le tier anonyme est épuisé ; l'application répond localement.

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
```

`wrangler dev` sert le Worker et les assets. Il ne faut pas confondre avec `bun run dev` (Vite), dont le proxy pointe désormais vers le Worker local (`http://127.0.0.1:8787`). Pour tester le jeu complet en local avec le Worker, utiliser `http://127.0.0.1:8787` après le build.

## 6. Vérification après déploiement

```bash
HOST=https://etherfall.bissestudio.ch   # remplacer par le hostname confirmé

curl -fsSI "$HOST/"
curl -fsS  "$HOST/api/voice-config" | jq .
curl -fsS -D /tmp/etherfall-tts.headers \
  "$HOST/api/tts?voice=fr-FR-DeniseNeural&rate=1&q=Bonjour%20commandant." \
  -o /tmp/etherfall-tts.mp3

sha256sum /tmp/etherfall-tts.mp3
curl -fsS "$HOST/assets/index-IWCbVcWa.js" | sha256sum
```

Contrôles :

- `200` HTML sur `/` ; `content-type: text/html`.
- `200` JSON sur `/api/voice-config`.
- `200` audio sur `/api/tts`, `X-TTS-Voice: fr-FR-DeniseNeural`, `X-TTS-Chars` exact, corps > 1 000 octets.
- Le hash de l'asset JS servi = `85a03f3c…9a6bc9`.
- Certificat TLS valide ; pas de redirection vers `workers.dev`.
- `curl -I` ne montre pas de `cf-mitigated: challenge`.

Puis rejouer les preuves depuis le dépôt :

```bash
VOICE_PROOF_BASE="$HOST" bun run prove:voice
VOICE_PROOF_BASE="$HOST" bun run prove:browser
```

Elles nécessitent `ffprobe` et Playwright/Chromium sur la machine Hermès. `prove:asr` est optionnel et plus lourd (Python, Whisper, ffmpeg).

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
- `fallback: true` : quota/indisponibilité Pollinations ; comportement normal sans jeton.

## 9. Rollback

```bash
bunx wrangler versions list
bunx wrangler rollback <version-id>
```

`wrangler rollback` attend un **version-id** (pas un deployment-id). Le custom domain reste attaché au Worker ; le rollback ne change que la version servie. En cas de doute, redéployer l'archive/build précédent et vérifier le hash servi. Ne pas supprimer le Worker pour « annuler » : cela retirerait aussi le custom domain et le secret.

## 10. Ce qui reste à décider

- Le **hostname exact** (`etherfall.bissestudio.ch` ? autre ?).
- La **zone** qui le contient et le compte Cloudflare cible.
- Le **nom du Worker** (`etherfall`, `etherfall-bisse`, autre) pour éviter un conflit.
- L'emplacement du dépôt/CI et le gestionnaire de paquets (Bun recommandé, lockfile fourni).
- La politique CSP de Bisse, notamment :
  - `fonts.googleapis.com` / `fonts.gstatic.com` pour les polices ;
  - `mowdep-kokoro-french.hf.space` si l'option Kokoro directe reste activée ;
  - sinon, désactiver l'option directe ou la proxifier par le Worker.

Répondre dans `INTAKE.md` ; c'est la seule dépendance externe du paquet.
