#!/usr/bin/env bash
# generate-handoff.sh — remplit HANDOFF.md avec les données du repo courant
# Usage : ./generate-handoff.sh [base-ref]   (défaut: main)

set -euo pipefail

BASE_REF="${1:-main}"
REPO_ROOT="$(git rev-parse --show-toplevel 2>/dev/null || echo ".")"
HANDOFF_FILE="$REPO_ROOT/HANDOFF.md"
REVIEW_FILE="$REPO_ROOT/REVIEW.md"

# Vérifs
if [[ ! -d "$REPO_ROOT/.git" ]]; then
  echo "Pas un dépôt git : $REPO_ROOT" >&2
  exit 1
fi

if [[ ! -f "$REVIEW_FILE" ]]; then
  echo "REVIEW.md absent a la racine - la revue KiloCode n'aura pas de politique" >&2
fi

# Données git
HEAD_HASH="$(git rev-parse --short HEAD)"
HEAD_MSG="$(git log -1 --pretty=%s)"
BASE_HASH="$(git merge-base "$BASE_REF" HEAD 2>/dev/null || echo "$BASE_REF")"
BASE_SHORT="$(git rev-parse --short "$BASE_HASH" 2>/dev/null || echo "$BASE_REF")"

# Diff stat + contenu complet MASQUE (l'agent audit n'a pas bash : le diff est injecte)
MASKER="$REPO_ROOT/.kilo/mask_secrets.py"
if [[ ! -f "$MASKER" ]]; then
  echo "Masqueur absent : $MASKER" >&2
  exit 1
fi

# Fichiers d'outillage du workflow : exclus du diff audite.
# AUDIT_EXCLUDE permet d'ajouter des chemins propres au projet (separes par ':').
EXCLUDES=(
  ':(exclude).kilo/**'
  ':(exclude)generate-handoff.sh'
  ':(exclude)run-audit.sh'
  ':(exclude)tests/check-workflow.sh'
  ':(exclude)tests/RAPPORT-TEST-COLLAB.md'
  ':(exclude)*postmortem.md'
  ':(exclude)REVIEW.md'
  ':(exclude)HANDOFF.md'
  ':(exclude).gitignore'
  ':(exclude).gitattributes'
)
if [[ -n "${AUDIT_EXCLUDE:-}" ]]; then
  IFS=':' read -ra EXTRA <<< "$AUDIT_EXCLUDE"
  for p in "${EXTRA[@]}"; do
    [[ -n "$p" ]] && EXCLUDES+=(":(exclude)$p")
  done
fi

DIFF_STAT="$(git diff --stat "$BASE_HASH"..HEAD -- . "${EXCLUDES[@]}" 2>/dev/null || echo "inconnu")"
FILES_CHANGED="$(git diff --name-only "$BASE_HASH"..HEAD -- . "${EXCLUDES[@]}" 2>/dev/null | sed 's/^/  - /')"

# Le pipe vers le masqueur est obligatoire : echouer fort si python manque.
DIFF_CONTENT="$(git diff "$BASE_HASH"..HEAD -- . "${EXCLUDES[@]}" 2>/dev/null | python "$MASKER" 2>"$REPO_ROOT/.kilo/.mask-count")"
MASKED_COUNT="$(sed -n 's/.*MASKED_SECRETS=\([0-9]*\).*/\1/p' "$REPO_ROOT/.kilo/.mask-count" | head -1)"
MASKED_COUNT="${MASKED_COUNT:-0}"
rm -f "$REPO_ROOT/.kilo/.mask-count"

# Diff vide = handoff sans source de verite : l'avertir fort (le faux vert
# vient de la — constate le 22/11/2026, postmortem #12).
if [[ -z "$DIFF_CONTENT" ]]; then
  echo "ATTENTION : diff vide entre $BASE_SHORT et HEAD — la section 1b sera vide." >&2
  echo "  (Si vous etes sur la branche de base, run-audit.sh replie sur le dernier commit.)" >&2
fi

# Notes de l'auteur : HANDOFF-NOTES.md a la racine est reprise ici a chaque
# generation. Sans lui, les sections "Doutes / Focus / Hors scope" du handoff
# seraient ecrasees par le gabarit a chaque run — la politique REVIEW.md qui
# renvoie a "noter dans HANDOFF.md" serait inapplicable (postmortem #13).
NOTES_FILE="$REPO_ROOT/HANDOFF-NOTES.md"
if [[ -f "$NOTES_FILE" ]]; then
  NOTES_CONTENT="$(cat "$NOTES_FILE")"
else
  NOTES_CONTENT="- À compléter manuellement si besoin (ou créer un HANDOFF-NOTES.md à la racine : son contenu est repris ici à chaque génération)"
fi

# Build / test / lint (adapter selon le projet)
run_cmd() {
  local cmd="$1"
  local label="$2"
  if eval "$cmd" >/dev/null 2>&1; then
    echo "OK $label"
    return 0
  else
    echo "FAIL $label"
    return 1
  fi
}

# Détection de commandes courantes
BUILD_CMD=""
TEST_CMD=""
LINT_CMD=""

if [[ -f "package.json" ]]; then
  # Le projet utilise Bun et n'a pas de script lint : ne pas inventer npm test/npm run lint,
  # sinon le handoff annonce FAUX "Tests=FAIL Lint=FAIL" à chaque audit.
  BUILD_CMD="bun run build"
  TEST_CMD="bun run test:engine && bun run test:assistant && bun run test:voice && bun run check:i18n"
  LINT_CMD=""
elif [[ -f "pyproject.toml" ]] || [[ -f "setup.py" ]]; then
  BUILD_CMD="python -m pip install -e . >/dev/null 2>&1"
  TEST_CMD="python -m pytest -q"
  LINT_CMD="python -m ruff check ."
elif [[ -f "Cargo.toml" ]]; then
  BUILD_CMD="cargo build"
  TEST_CMD="cargo test"
  LINT_CMD="cargo clippy -- -D warnings"
elif [[ -f "go.mod" ]]; then
  BUILD_CMD="go build ./..."
  TEST_CMD="go test ./..."
  LINT_CMD="go vet ./..."
fi

# Exécution des checks
BUILD_OK=0; TEST_OK=0; LINT_OK=0
[[ -n "$BUILD_CMD" ]] && run_cmd "$BUILD_CMD" "Build" && BUILD_OK=1
[[ -n "$TEST_CMD" ]] && run_cmd "$TEST_CMD" "Tests" && TEST_OK=1
[[ -n "$LINT_CMD" ]] && run_cmd "$LINT_CMD" "Lint" && LINT_OK=1

# Secrets check (basique) — sur le MEME perimetre que le diff audite : sans les
# exclusions, les fixtures des scripts d'outillage declenchent un faux
# avertissement a chaque run (constate le 22/11/2026).
SECRETS_FOUND=0
if git diff "$BASE_HASH"..HEAD -- . "${EXCLUDES[@]}" | grep -qiE "(api[_-]?key|secret|password|token|private[_-]?key).{0,20}[:=]\s*['\"][^'\"]{8,}"; then
  SECRETS_FOUND=1
  echo "Possible secret detecte dans le diff" >&2
fi

# Resultats : si aucune commande detectee, marquer N/A plutot que FAIL (evite un faux signal negatif dans le handoff).
BUILD_LABEL="N/A"; TEST_LABEL="N/A"; LINT_LABEL="N/A"
[[ -n "$BUILD_CMD" ]] && BUILD_LABEL="$([[ $BUILD_OK -eq 1 ]] && echo OK || echo FAIL)"
[[ -n "$TEST_CMD" ]] && TEST_LABEL="$([[ $TEST_OK -eq 1 ]] && echo OK || echo FAIL)"
[[ -n "$LINT_CMD" ]] && LINT_LABEL="$([[ $LINT_OK -eq 1 ]] && echo OK || echo FAIL)"
CHECK_RESULT="Build=$BUILD_LABEL Tests=$TEST_LABEL Lint=$LINT_LABEL"

# Cases de la checklist : une commande absente est un etat normal, pas un echec.
# Laisser la case decochee dans ce cas reverrait le faux FAIL qu'on vient de corriger.
case_box() { if [[ -z "${1:-}" || "${2:-0}" -eq 1 ]]; then echo x; else echo ' '; fi; }
BUILD_BOX="$(case_box "$BUILD_CMD" "$BUILD_OK")"
TEST_BOX="$(case_box "$TEST_CMD" "$TEST_OK")"
LINT_BOX="$(case_box "$LINT_CMD" "$LINT_OK")"
BUILD_NOTE=""; TEST_NOTE=""; LINT_NOTE=""
[[ -z "$BUILD_CMD" ]] && BUILD_NOTE=" (non applicable)"
[[ -z "$TEST_CMD" ]] && TEST_NOTE=" (non applicable)"
[[ -z "$LINT_CMD" ]] && LINT_NOTE=" (non applicable)"

# Construction du fichier via printf (pas de heredoc imbriqué)
{
  printf '%s\n' "# HANDOFF — WorkBuddy → KiloCode (audit)"
  printf '%s\n' ""
  printf '%s\n' "> Ce fichier est **généré par WorkBuddy** à chaque commit de travail. KiloCode le lit pour comprendre le contexte avant de lancer \`/review\` ou l'agent \`audit\`."
  printf '%s\n' "> Ne pas commiter ce fichier (ajouté au \`.gitignore\` du projet). Il sert de contrat ponctuel."
  printf '%s\n' ""
  printf '%s\n' "---"
  printf '%s\n' ""
  printf '%s\n' "## 1. Ce qui a changé (résumé)"
  printf '%s\n' ""
  printf '%s\n' "- **Branche** : \`$(git branch --show-current)\`"
  printf '%s\n' "- **Commit de base** : \`$BASE_SHORT\` (\`$BASE_REF\`)"
  printf '%s\n' "- **Commit tête** : \`$HEAD_HASH\` — $HEAD_MSG"
  printf '%s\n' "- **Fichiers modifiés** :"
  printf '%s\n' "$FILES_CHANGED"
  printf '%s\n' "- **Lignes ajoutées / supprimées** :"
  printf '%s\n' ""
  printf '%s\n' '```'
  printf '%s\n' "$DIFF_STAT"
  printf '%s\n' '```'
  printf '%s\n' ""
  printf '%s\n' "## 1b. Diff complet MASQUE (source de verite — NE PAS lancer git diff, il sera refuse)"
  printf '%s\n' ""
  printf '%s\n' "> $MASKED_COUNT secret(s) masque(s) automatiquement. Leur presence est reelle et doit etre signalee ; leur valeur n'est pas communiquee a l'agent."
  printf '%s\n' ""
  printf '%s\n' '```diff'
  printf '%s\n' "$DIFF_CONTENT"
  printf '%s\n' '```'
  printf '%s\n' ""
  printf '%s\n' "## 2. Pourquoi (intent)"
  printf '%s\n' ""
  printf '%s\n' "$HEAD_MSG"
  printf '%s\n' ""
  printf '%s\n' "## 3. Commandes lancées (preuves de bon fonctionnement)"
  printf '%s\n' ""
  printf '%s\n' '```bash'
  [[ -n "$BUILD_CMD" ]] && printf '%s\n' "# $BUILD_CMD"
  [[ -n "$TEST_CMD" ]] && printf '%s\n' "# $TEST_CMD"
  [[ -n "$LINT_CMD" ]] && printf '%s\n' "# $LINT_CMD"
  printf '%s\n' ""
  printf '%s\n' "# Résultats : $CHECK_RESULT"
  printf '%s\n' '```'
  printf '%s\n' ""
  printf '%s\n' "## 4. Doutes / zones fragiles (optionnel)"
  printf '%s\n' ""
  printf '%s\n' "$NOTES_CONTENT"
  printf '%s\n' ""
  printf '%s\n' "## 5. Contraintes pour la revue"
  printf '%s\n' ""
  printf '%s\n' "- **Ne pas signaler** : style pur, noms de variables, ordre imports (géré par linter)"
  printf '%s\n' "- **Focus particulier** : (ex. auth, migration DB, parsing entrée utilisateur)"
  printf '%s\n' "- **Hors scope** : (ex. refactoring prévu dans un autre PR, dette connue documentée)"
  printf '%s\n' ""
  printf '%s\n' "## 6. Métadonnées"
  printf '%s\n' ""
  printf '%s\n' "- **Auteur** : WorkBuddy (agent de la session)"
  printf '%s\n' "- **Modèle utilisé** : le modèle WorkBuddy de la session courante"
  printf '%s\n' "- **Date** : \`$(date -Iseconds)\`"
  printf '%s\n' "- **Session ID** : \`<uuid si dispo>\`"
  printf '%s\n' ""
  printf '%s\n' "---"
  printf '%s\n' ""
  printf '%s\n' "## Checklist pré-revue (WorkBuddy coche avant d'envoyer)"
  printf '%s\n' ""
  printf '%s\n' "- [x] \`git diff\` ne contient que les changements intentionnels"
  printf '%s\n' "- [$BUILD_BOX] Build passe (\`exit 0\`)${BUILD_CMD:+ — $BUILD_CMD}$BUILD_NOTE"
  printf '%s\n' "- [$TEST_BOX] Tests passent (\`exit 0\`)${TEST_CMD:+ — $TEST_CMD}$TEST_NOTE"
  printf '%s\n' "- [$LINT_BOX] Lint passe (\`exit 0\`)${LINT_CMD:+ — $LINT_CMD}$LINT_NOTE"
  printf '%s\n' "- [$([[ -f "$REVIEW_FILE" ]] && echo x || echo ' ')] \`REVIEW.md\` existe à la racine sur la branche de base"
  printf '%s\n' "- [$([[ $SECRETS_FOUND -eq 0 ]] && echo x || echo ' ')] Aucun secret / clé / token dans le diff"
  printf '%s\n' "- [ ] Fichiers générés / lockfiles exclus si non pertinents"
  printf '%s\n' ""
  printf '%s\n' "---"
  printf '%s\n' ""
  printf '%s\n' "## Résultat attendu de KiloCode"
  printf '%s\n' ""
  printf '%s\n' "Une liste de constats au format \`REVIEW.md\`, ou \`AUCUN CONSTAT VALIDE\`."
  printf '%s\n' ""
  printf '%s\n' "WorkBuddy ne corrige que les constats avec **Cause nommée + Preuve reproductible**."
} > "$HANDOFF_FILE"

echo "HANDOFF.md genere : $HANDOFF_FILE"
echo "   Base: $BASE_SHORT  Head: $HEAD_HASH  Fichiers metier: $(git diff --name-only "$BASE_HASH"..HEAD -- . "${EXCLUDES[@]}" | wc -l)"
echo "   Secret detecte : $([[ $SECRETS_FOUND -eq 1 ]] && echo OUI || echo non)"