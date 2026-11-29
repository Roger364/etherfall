# Notes de l’auteur — revue de l’interface de configuration texte

Portée : `src/components/Assistant.tsx` et `src/game/i18n.ts`.

Objectif : exposer les réglages déjà validés (profil, ton, style, détail, langue, longueur, créativité, interrupteur IA, lore strict) dans le panneau d’ARIA, avec un test local sans réseau et un accusé de réception accessible.

Hors périmètre volontaire : le modèle de configuration, le prompt et les tests associés, déjà audités ; le Worker et la CI viennent à la sous-étape suivante.

Vérification attendue : `bun run build` et `bun run check:i18n` passent ; le nombre de clés UI passe de 804 à 834, toutes en 5 langues.

Point à relire en priorité : le bouton « Tester localement » ajoute un message `local: true` au journal ; confirmer qu’aucun appel réseau n’est déclenché et que le badge local reste honnête.

## Suite de la revue

- Le sélecteur de profil utilise désormais `aria.textProfile` ; `aria.textTitle` sert de titre au panneau.
