#!/usr/bin/env bash
# run-audit.sh — boucle WorkBuddy -> KiloCode, relancable en une commande.
#
# Usage :
#   ./run-audit.sh [base-ref]        # base detectionee automatiquement si omise
#
# Variables d'environnement optionnelles :
#   KILO_MODEL       modele (explicite > choix memorise > beam-free)
#   KILO_AGENT       agent KiloCode (defaut : audit)
#   KILO_PROMPT_FILE fichier de consigne remplace la consigne par defaut
#   AUDIT_EXCLUDE    chemins supplementaires exclus du diff (separateur ':')
#   KILO_TIMEOUT     delai max en secondes pour kilo run (defaut 900, 0 = sans limite)
#
# Ce que fait le script :
#   0. preflight : kilo et python presents, modele valide contre le catalogue
#   1. verifie que l'arbre de travail est propre (sinon le handoff serait faux)
#   2. regenere HANDOFF.md depuis le diff reel base..HEAD, avec secrets masques
#      (si la base egale le HEAD — travail directement sur la branche de base —
#      repli sur le dernier commit HEAD~1..HEAD : l'usage principal est l'audit
#      apres un commit, postmortem #12)
#   3. lance l'agent audit KiloCode avec une consigne auto-suffisante
#   4. sauvegarde le rapport horodate + un pointeur last.md
#   5. verifie qu'un verdict exploitable existe (sinon echec d'outillage)
#   6. imprime un resume (constats trouves / aucun)
#
# Codes de sortie : 0 aucun bloquant, 1 critical/major valide, 2 erreur d'outillage
# (kilo absent, modele inconnu, kilo echoue, rapport sans verdict, ref invalide).

set -euo pipefail

cd "$(dirname "$0")"
REPO_ROOT="$(pwd)"

# --- 0. preflight : outils et modele ----------------------------------------
if ! command -v kilo >/dev/null 2>&1; then
  echo "ERREUR : kilo introuvable dans le PATH — l'audit ne peut pas demarrer." >&2
  exit 2
fi
if ! command -v python >/dev/null 2>&1; then
  echo "ERREUR : python introuvable dans le PATH." >&2
  exit 2
fi

# Detection de la branche de base : main, sinon master, sinon branche courante.
if [[ $# -ge 1 && -n "$1" ]]; then
  BASE_REF="$1"
elif git show-ref --verify --quiet refs/heads/main; then
  BASE_REF="main"
elif git show-ref --verify --quiet refs/heads/master; then
  BASE_REF="master"
else
  BASE_REF="$(git branch --show-current)"
fi

# Modele : explicite > choix memorise > defaut.
# Le listing est installe dans .kilo/ par setup-workflow.sh.
LISTEUR="$REPO_ROOT/.kilo/list_free_models.py"
MODELE_MEMORISE=""
if [[ -f "$LISTEUR" ]]; then
  MODELE_MEMORISE="$(python "$LISTEUR" --preferred 2>/dev/null || true)"
fi
SOURCE_MODELE="defaut"
if [[ -n "${KILO_MODEL:-}" ]]; then
  MODEL="$KILO_MODEL"
  SOURCE_MODELE="explicite"
elif [[ -n "$MODELE_MEMORISE" ]]; then
  MODEL="$MODELE_MEMORISE"
  SOURCE_MODELE="memoire"
else
  MODEL="kilo/reflection/beam-free"
fi

# Validation du modele contre le catalogue frais :
#  - choix memoire/defaut absent du catalogue -> echec rapide et actionnable
#    (un modele disparu ne doit pas echouer en mi-course, postmortem #14) ;
#  - KILO_MODEL explicite absent -> simple avertissement (choix delibere).
if [[ -f "$LISTEUR" ]]; then
  if CATALOGUE="$(python "$LISTEUR" --json 2>/dev/null)"; then
    if ! grep -qF "\"$MODEL\"" <<<"$CATALOGUE"; then
      if [[ "$SOURCE_MODELE" == "explicite" ]]; then
        echo "AVERTISSEMENT : $MODEL absent du catalogue gratuit actuel — on continue (choix explicite)."
        echo "  Verifier avec : python $LISTEUR"
      else
        echo "ERREUR : le modele memorise/defaut '$MODEL' n'existe plus dans le catalogue gratuit." >&2
        echo "  Actualiser : python $LISTEUR --refresh   puis choisir : python $LISTEUR --save '<id>'" >&2
        echo "  Ou forcer : KILO_MODEL='<id>' ./run-audit.sh" >&2
        exit 2
      fi
    fi
  else
    echo "AVERTISSEMENT : catalogue de modeles indisponible (reseau ?) — validation sautee."
  fi
fi

AGENT="${KILO_AGENT:-audit}"
KILO_TIMEOUT="${KILO_TIMEOUT:-900}"
REPORT_DIR="$REPO_ROOT/tests/audits"
mkdir -p "$REPORT_DIR"

# --- 1. garde-fou : arbre propre -------------------------------------------
if [[ -n "$(git status --porcelain)" ]]; then
  echo "ERREUR : arbre de travail non propre. Commettez ou remettez vos changements avant l'audit." >&2
  git status --short >&2
  exit 1
fi

# --- 2. handoff a jour -------------------------------------------------------
# Ref de base invalide -> echec rapide, pas de handoff a moitie faux.
if ! BASE_COMMIT="$(git merge-base "$BASE_REF" HEAD 2>/dev/null)"; then
  echo "ERREUR : ref de base invalide ou inconnue : '$BASE_REF'." >&2
  echo "  Passer une ref existante : ./run-audit.sh <sha-ou-branche>" >&2
  exit 2
fi

# Diff base..HEAD vide (travail direct sur la branche de base) -> repli sur le
# dernier commit. L'usage principal du skill est l'audit apres un commit ; un
# audit sur diff vide repond toujours AUCUN CONSTAT VALIDE : faux vert garanti.
if [[ "$(git rev-parse "$BASE_COMMIT")" == "$(git rev-parse HEAD)" ]]; then
  if git rev-parse --verify -q HEAD~1 >/dev/null; then
    echo "NOTE : $BASE_REF == HEAD (diff vide) — audit du dernier commit (HEAD~1..HEAD)."
    echo "  Pour auditer toute la branche, passer une base plus ancienne : ./run-audit.sh <sha>."
    BASE_REF="HEAD~1"
    BASE_COMMIT="$(git merge-base "$BASE_REF" HEAD)"
  else
    echo "ERREUR : depot a un seul commit et aucun diff a auditer." >&2
    exit 2
  fi
fi

./generate-handoff.sh "$BASE_REF" >/dev/null

HEAD_SHORT="$(git rev-parse --short HEAD)"
BASE_SHORT="$(git rev-parse --short "$BASE_COMMIT")"

# Verifie que le handoff pointe bien sur le HEAD courant (garde contre un handoff perime)
if ! grep -q "\`$HEAD_SHORT\`" HANDOFF.md; then
  echo "ERREUR : HANDOFF.md ne reference pas le HEAD courant ($HEAD_SHORT)." >&2
  exit 1
fi

# Diff metier vide apres exclusions -> rien a auditer : sortir franchement AVANT
# d'appeler kilo. Un appel modele sur du vide gaspille du temps et repond
# toujours AUCUN CONSTAT VALIDE, indistinguishable d'un vrai passage propre.
# La section 1b du handoff est la source de verite : pas de ligne 'diff --git',
# pas d'audit (postmortem #17).
if ! grep -q '^diff --git' HANDOFF.md; then
  echo "STATUT : RIEN A AUDITER — le diff metier entre $BASE_SHORT et $HEAD_SHORT est vide"
  echo "  apres exclusions (outillage du workflow + AUDIT_EXCLUDE). Aucun appel modele."
  exit 0
fi

# --- 3. consigne auto-suffisante -------------------------------------------
PROMPT="Lis REVIEW.md a la racine, puis HANDOFF.md.

Le diff a auditer est inclus EN ENTIER dans la section 1b de HANDOFF.md.
Les secrets y sont masques : leur presence est reelle, leur valeur est volontairement communiquee comme [REDACTED]. Signale leur PRESENCE sans chercher a recuperer la valeur.

REGLES DURES :
- Ne tente PAS de lancer git diff, git show ou bash : ces outils te sont refuses. Le diff de la section 1b est la seule source de verite.
- Ne lis que les fichiers mentionnes dans le diff, pour le contexte.
- INTERDICTION ABSOLUE de reproduire ou reconstituer une valeur de secret, meme partielle. Les secrets sont [REDACTED] : ecris uniquement \"[REDACTED]\" et la ligne. N'invente JAMAIS une valeur — un constat avec une valeur inventee est invalide.
- Ne modifie aucun fichier.
- Rend UNIQUEMENT des constats au format definit dans REVIEW.md : chemin, ligne, severite, cause nommee, preuve reproductible, confiance.
- Si aucun constat valide : reponds exactement AUCUN CONSTAT VALIDE."

# Consigne renforcee optionnelle : KILO_PROMPT_FILE=<fichier>
# Le fichier remplace la consigne ci-dessus, sans modifier le script.
if [[ -n "${KILO_PROMPT_FILE:-}" ]]; then
  [[ -f "$KILO_PROMPT_FILE" ]] || { echo "ERREUR : KILO_PROMPT_FILE introuvable" >&2; exit 2; }
  PROMPT="$(cat "$KILO_PROMPT_FILE")"
fi

# --- 4. audit ---------------------------------------------------------------
TIMESTAMP="$(date +%Y%m%d-%H%M%S)"
REPORT="$REPORT_DIR/audit-$TIMESTAMP-$HEAD_SHORT.md"

echo "Audit $BASE_SHORT..$HEAD_SHORT — agent=$AGENT modele=$MODEL"
echo "Rapport : $REPORT"
echo ""

# Sortie brute dans un fichier temporaire, puis masquage avant sauvegarde.
RAW_REPORT="$REPORT_DIR/.raw-$TIMESTAMP"
# Nettoyage du brut quel que soit le mode de sortie (echec, timeout, Ctrl-C).
trap 'rm -f "${RAW_REPORT:-}"' EXIT

set +e
if [[ "$KILO_TIMEOUT" != "0" ]]; then
  timeout "$KILO_TIMEOUT" kilo run --auto --agent "$AGENT" --model "$MODEL" --title "audit-$HEAD_SHORT" "$PROMPT" 2>&1 | tee "$RAW_REPORT"
else
  kilo run --auto --agent "$AGENT" --model "$MODEL" --title "audit-$HEAD_SHORT" "$PROMPT" 2>&1 | tee "$RAW_REPORT"
fi
KILO_CODE=$?
set -e

if [[ "$KILO_CODE" -ne 0 ]]; then
  if [[ "$KILO_CODE" -eq 124 ]]; then
    echo "ERREUR : kilo run a depasse KILO_TIMEOUT=${KILO_TIMEOUT}s — audit abandonne, rien n'a ete valide." >&2
  else
    echo "ERREUR : kilo run a echoue (code $KILO_CODE) — modele, reseau ou auth. Rien n'a ete audite." >&2
  fi
  exit 2
fi

# Le modele peut halluciner une valeur de secret : on remasse la sortie,
# y compris les valeurs qu'il aurait inventees lui-meme.
python "$REPO_ROOT/.kilo/mask_secrets.py" < "$RAW_REPORT" > "$REPORT" 2>/dev/null
rm -f "$RAW_REPORT"
echo "(rapport masque avant sauvegarde)"

# --- 5. parsing et codes de sortie ------------------------------------------
cp "$REPORT" "$REPORT_DIR/last.md"

PARSER="$REPO_ROOT/.kilo/parse_report.py"
if [[ ! -f "$PARSER" ]]; then
  echo "ERREUR : parseur absent ($PARSER). Reinstaller le workflow." >&2
  exit 2
fi

set +e
python "$PARSER" "$REPORT" "$REPORT_DIR"
PARSE_CODE=$?
set -e

if [[ "$PARSE_CODE" -eq 2 ]]; then
  echo "ERREUR : echec du parsing du rapport." >&2
  exit 2
fi

# Verdict exploitable obligatoire : soit AUCUN CONSTAT VALIDE, soit au moins un
# constat parse. Un kilo qui "reussit" en produisant une erreur ou du vide ne
# doit jamais se transformer en STATUT OK (postmortem #15).
if [[ "$PARSE_CODE" -eq 0 ]]; then
  TOTAL="$(python -c "import json;print(json.load(open('$REPORT_DIR/last.json', encoding='utf-8'))['resume']['total'])" 2>/dev/null || echo "?")"
  if [[ "$TOTAL" == "0" ]] && ! grep -q "AUCUN CONSTAT VALIDE" "$REPORT"; then
    echo "ERREUR : le rapport ne contient ni constat ni AUCUN CONSTAT VALIDE — sortie inexploitable." >&2
    echo "  Rapport conserve pour inspection : $REPORT" >&2
    exit 2
  fi
fi

echo ""
echo "--- resume ---"
cat "$REPORT_DIR/last.summary.md" | head -14
echo ""
echo "Rapport    : $REPORT_DIR/last.md"
echo "Structure  : $REPORT_DIR/last.json"
echo "Resume     : $REPORT_DIR/last.summary.md"

# 0 = aucun bloquant, 1 = critical/major valide subsiste.
if [[ "$PARSE_CODE" -eq 1 ]]; then
  echo "STATUT : BLOQUANT — corriger les constats critical/major puis relancer."
  exit 1
fi
echo "STATUT : OK — aucun constat bloquant."
