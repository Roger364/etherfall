# Notes de l’auteur — revue du Worker, de la CI et de la documentation

Portée : `worker/index.js`, `vite.config.ts`, `.github/workflows/ci.yml`, `docs/AI-TEXT.md`.

Objectif : le Worker ne relaie plus aveuglément le corps client — il valide le modèle contre une allowlist, borne température/tokens/historique/taille des messages, normalise les rôles et ajoute des en-têtes d’observation. Il expose aussi `GET /api/ai-config` pour les valeurs par défaut. La CI exécute désormais `test:assistant`.

Hors périmètre volontaire : le modèle de configuration, le prompt et l’interface, déjà audités.

Vérification attendue : `node --check worker/index.js`, `bun run build`, `bun run test:engine`, `bun run test:assistant`, `bun run test:voice`, `bun run check:i18n` — tous verts.

Point à relire en priorité : le Worker accepte un message `system` venant du client (c’est le prompt CORE/STYLE construit côté navigateur). Confirmer que la limite à un seul message système et le filtrage des rôles empêchent un client hostile d’ajouter des instructions système multiples.
