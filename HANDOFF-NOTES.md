# Notes de l’auteur — revue du modèle et du prompt d’Aria

Portée : `src/game/assistantConfig.ts` (nouveau), `src/game/assistant.ts`, `scripts/test-assistant-*.ts`, `package.json`.

Objectif : rendre le texte d’Aria configurable sans jamais rendre le noyau de lore négociable. `CORE` reste codé en dur ; `STYLE` dérive des réglages ; l’état de jeu est délimité comme donnée ; l’historique est nettoyé et borné.

Hors périmètre volontaire : l’interface de réglage, les clés i18n, le Worker et la CI —ils viennent aux sous-étapes suivantes.

Vérification attendue : `bun run test:assistant` couvre les bornes, les profils, le rejet des modèles libres, la présence du CORE, le marquage des données, le nettoyage de l’historique, la langue explicite du brief et la longueur des réponses locales.

Point à relire en priorité : `cleanReply()` rejette une réponse qui contient des marqueurs du prompt système quand `loreStrict` est vrai ; confirmer que cela ne supprime pas des réponses légitimes.

## Suite de la première revue

- Constat `applyProfile` écarté : le preset est étalé **après** les défauts, donc `applyProfile('technicien').maxWords === 110` ; `scripts/test-assistant-config.ts` et `scripts/test-assistant-prompt.ts` le vérifient et passent.
- Constat `sanitizeHistory(..., 0)` accepté et corrigé : `slice(-0)` renvoyait tout l’historique ; un test dédié couvre désormais le cas zéro.
