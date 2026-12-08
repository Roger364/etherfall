# Etherfall — formulaire d'admission Bisse / Hermès

## 1. Question bloquante (une seule)

**Quel hostname exact et quelle zone Cloudflare doivent servir Etherfall ?**

Réponse attendue, par exemple :

```text
hostname : etherfall.bissestudio.ch
zone     : bissestudio.ch
compte   : <nom/ID du compte Cloudflare>
```

Variantes acceptables :

- un autre sous-domaine de `bissestudio.ch` ;
- un domaine Bisse différent, si sa zone est active dans le compte Cloudflare cible ;
- un `workers.dev` **provisoire** pour tester, à condition de le signaler comme provisoire (cela ne répond pas à la demande de sous-domaine).

Si la zone n'est pas dans le compte Cloudflare Bisse, l'indiquer : le déploiement `custom_domain` ne pourra pas être finalisé sans action DNS/zone.

## 2. Hypothèses de départ (à corriger si faux)

| Sujet | Hypothèse |
|---|---|
| Type d'intégration | Sous-domaine dédié, racine `/`, Worker dédié |
| Nom du Worker | `etherfall` |
| Dossier | `apps/etherfall` ou dépôt dédié |
| Gestionnaire | **Bun** (`bun.lock` fourni) |
| Build | `bun install --frozen-lockfile && bun run build` |
| Assets | `dist/`, binding `ASSETS`, SPA fallback |
| Custom domain | `custom_domain: true` dans `wrangler.jsonc` |
| Secret | `POLLINATIONS_TOKEN` optionnel ; Workers AI (binding `AI`) et BlockRun sans clé ; pas de clé TTS |
| Sauvegardes | Nouvelle origine ; pas de migration des parties Freebuff |
| CSP | À confirmer ; autoriser Google Fonts et, si Kokoro direct reste actif, `mowdep-kokoro-french.hf.space` |
| Chat LLM | Optionnel ; chaîne Pollinations → Workers AI → BlockRun, réponse locale si les trois échouent |

## 3. Contexte utile (non bloquant)

- Le dépôt/CI cible et le chemin exact :
- Le compte Cloudflare et le token CI (nom du secret, pas la valeur) :
- Un Worker ou un enregistrement DNS existe déjà sur ce hostname ? :
- La politique CSP actuelle de Bisse :
- Le chat LLM doit-il être activé en production ? :
- Faut-il reprendre les sauvegardes de l'ancienne origine Freebuff ? :
- Contraintes de marque/copie (titre, meta, portrait ARIA) :

## 4. Réponse à renvoyer

```text
hostname :
zone :
compte Cloudflare :
dépôt/chemin :
gestionnaire (Bun/npm) :
Worker name :
CSP : inchangée / à adapter / inconnue
POLLINATIONS_TOKEN : oui / non
migration des sauvegardes : oui / non
remarques :
```

Dès que la question 1 est répondue, Hermès peut suivre `CLOUDFLARE.md` sans autre décision de produit.
