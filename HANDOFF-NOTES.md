# Notes de l’auteur — suite de l’audit KiloCode ciblé

Portée : `src/game/assistant.ts`, `src/game/assistantConfig.ts`, `src/components/Assistant.tsx`, `scripts/test-assistant-config.ts`, `scripts/test-assistant-prompt.ts`, `docs/AI-TEXT.md`, `build.ref.json`, docs de build.

Objectif : corriger les deux constats bloquants de la revue 2/3 — détection de fuite de prompt trop étroite et réponses locales encore personnalisées en daily challenge.

Détail :
- `cleanReply()` détecte désormais les marqueurs structurels n’importe où dans la réponse, avec variantes d’accent et d’espacement, tout en exigeant la ponctuation structurante pour ne pas rejeter « L’état de la colonie est stable ».
- `effectiveTextSettings()` remplace les réglages joueur par les défauts et désactive l’IA dès que `state.daily` est posé ; `Assistant.tsx` l’utilise pour `askAria()` **et** `localAnswer()`.
- Tests ajoutés : marqueur noyé dans une phrase, `REGLES DU JEU:` sans accent, et identité des réglages daily.

Hors périmètre volontaire : moteur/sauvegarde (revue 1/3 propre) et gameplay/build/CI (revue 3/3 à lancer). Le bundle est recalculé : `index-D0PUr_Nh.js`, SHA-256 `2ff8f414…60a8`.

Point à relire en priorité : la regex de fuite est volontairement large sur les marqueurs avec ponctuation ; confirmer qu’elle ne rejette pas une citation légitime du joueur.
