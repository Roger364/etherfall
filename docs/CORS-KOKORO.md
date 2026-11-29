# Etherfall — CORS direct Kokoro (documentation)

## Chemin direct

La voix Kokoro « Élodie » est synthétisée directement par le navigateur sur `mowdep-kokoro-french.hf.space` (Space Hugging Face public), via la config renvoyée par `/api/voice-config`. Ce mode est optionnel et plus lent (Space CPU, environ temps réel).

## Fallback

En cas d'échec rapide (timeout 75 s ou erreur réseau/CORS), le Worker Edge prend le relais. Le fallback est transparent pour l'utilisateur (annonce `onFallback`).

## Risques

- Dépend des headers CORS du Space HF. Si le Space change sa politique CORS, le mode direct échoue et bascule sur Edge.
- Pas de contrôle sur la disponibilité du Space (cold start possible).

## CSP

`connect-src 'self' https://*.hf.space` couvre les Spaces HF. Aucun appel direct vers `text.pollinations.ai`, `translate.google.com` ou `huggingface.co` depuis le client — ces hôtes ne sont atteints que par le Worker.
"