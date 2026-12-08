# Etherfall — formulaire d'admission Bisse / Hermès

> **État au 2026-12-08 : répondu, déployé et vérifié.** Le jeu est en ligne sur `https://etherfall.bissestudio.ch` (Worker `etherfall`, version active `dc020bb5-54ae-41ff-9099-2380590e39f6`, code `9df0448`, 295 tests). BlockRun a été forcé depuis Cloudflare puis la production est revenue au défaut `workers-ai` ; preuve et commandes dans `AI-TEXT.md` §10. Voir les PR #2, #5 et #8.

## 1. Question bloquante — résolue

**Quel hostname exact et quelle zone Cloudflare doivent servir Etherfall ?**

```text
hostname : etherfall.bissestudio.ch
zone     : bissestudio.ch
compte   : Cloudflare Bisse
worker   : etherfall
```

Le custom domain est actif : le Worker sert `/` et les APIs sur ce hostname, avec un certificat TLS managé. Aucun `workers.dev` provisoire n'est utilisé.

## 2. Hypothèses de départ — validées

| Sujet | Décision |
|---|---|
| Type d'intégration | Sous-domaine dédié, racine `/`, Worker dédié |
| Nom du Worker | `etherfall` |
| Dépôt | `Roger364/etherfall` (dépôt dédié, public) |
| Gestionnaire | **Bun** (`bun.lock`) |
| Build | `bun install --frozen-lockfile && bun run build` |
| Assets | `dist/`, binding `ASSETS`, SPA fallback |
| Custom domain | `custom_domain: true` dans `wrangler.jsonc` |
| Secret | `POLLINATIONS_TOKEN` optionnel ; Workers AI (`AI`) et BlockRun sans clé ; pas de clé TTS |
| Sauvegardes | Nouvelle origine ; pas de migration des parties Freebuff |
| CSP | Définie dans `index.html` : `default-src 'self'`, polices auto-hébergées, Kokoro direct autorisé |
| Chat LLM | Activé ; Pollinations → Workers AI → BlockRun ; réponse locale si les trois échouent |

## 3. Contexte utile — réponses

- **Dépôt / CI** : `Roger364/etherfall`, GitHub Actions (`.github/workflows/ci.yml`), Bun.
- **Compte Cloudflare** : compte Bisse, zone `bissestudio.ch` ; le token CI reste dans les secrets GitHub, jamais dans le dépôt.
- **Worker / DNS existant** : Worker `etherfall` et custom domain `etherfall.bissestudio.ch` ; aucun autre service sur ce hostname.
- **CSP** : portée par la balise `meta` de `index.html` (pas d'en-tête global) ; elle autorise `'self'` et les quatre Spaces Kokoro.
- **Chat LLM en production** : oui, activé.
- **Sauvegardes Freebuff** : non migrées ; `localStorage` par origine.
- **Marque / copie** : titre, meta et portrait ARIA du build courant.

## 4. Réponse à renvoyer — remplie

```text
hostname : etherfall.bissestudio.ch
zone : bissestudio.ch
compte Cloudflare : Bisse
dépôt/chemin : Roger364/etherfall
gestionnaire (Bun/npm) : Bun
Worker name : etherfall
CSP : définie dans index.html
POLLINATIONS_TOKEN : non (optionnel)
migration des sauvegardes : non
remarques : déployé le 2026-12-08, version active dc020bb5-54ae-41ff-9099-2380590e39f6, code 9df0448, 295 tests
```

La procédure de redéploiement, de vérification et de rollback est dans `CLOUDFLARE.md`.
