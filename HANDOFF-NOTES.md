# Notes de l’auteur — revue du modèle et du prompt d’Aria

Portée : `src/game/assistantConfig.ts` (nouveau), `src/game/assistant.ts`, `scripts/test-assistant-*.ts`, `package.json`.

Objectif : rendre le texte d’Aria configurable sans jamais rendre le noyau de lore négociable. `CORE` reste codé en dur ; `STYLE` dérive des réglages ; l’état de jeu est délimité comme donnée ; l’historique est nettoyé et borné.

Hors périmètre volontaire : l’interface de réglage, les clés i18n, le Worker et la CI —ils viennent aux sous-étapes suivantes.

Vérification attendue : `bun run test:assistant` couvre les bornes, les profils, le rejet des modèles libres, la présence du CORE, le marquage des données, le nettoyage de l’historique, la langue explicite du brief et la longueur des réponses locales.

Point à relire en priorité : `cleanReply()` rejette une réponse qui contient des marqueurs du prompt système quand `loreStrict` est vrai ; confirmer que cela ne supprime pas des réponses légitimes.

## Suite de la première revue

- Constat `applyProfile` écarté : le preset est étalé **après** les défauts, donc `applyProfile('technicien').maxWords === 110` ; `scripts/test-assistant-config.ts` et `scripts/test-assistant-prompt.ts` le vérifient et passent.
- Constat `sanitizeHistory(..., 0)` accepté et corrigé : `slice(-0)` renvoyait tout l’historique ; un test dédié couvre désormais le cas zéro.

## Suite de la deuxième revue

- La détection de fuite exige désormais un marqueur structural en début de ligne, pour ne pas rejeter « L’état de la colonie est stable ».
- `sanitizeHistory` traite `ARIA:` ligne par ligne avant de supprimer les retours à la ligne, et neutralise les balises `<etat_de_colonie>`.
- Les retours anticipés de `localAnswer` passent par la même fonction de troncature que le chemin principal.
- Le libellé « atterrisseur seul » est traduit, et les noms de structures du brief suivent la langue demandée.

## Suite de la troisième revue

- `sanitizeHistory` force désormais le rôle à `user` ou `assistant`, pour empêcher qu’un message `system` forgé atteigne le modèle.
- Le marqueur d’état est neutralisé avec ou sans accent sur le `E` ; deux tests couvrent ces cas.
- Le garde-fou de `cleanReply()` utilise la même regex insensible aux accents, pour rejeter aussi la forme non accentée d’une fuite de prompt.
