#!/usr/bin/env bash
# check-workflow.sh — verifie les invariants du workflow d'audit.
# Un test qui peut echouer : il sort non-zero des que'un invariant est viole.

set -euo pipefail
cd "$(dirname "$0")/.."

FAIL=0
check() {
  local label="$1" result="$2"
  if [[ "$result" == "0" ]]; then
    echo "OK   $label"
  else
    echo "FAIL $label"
    FAIL=1
  fi
}

# 1. le masqueur existe et est executable via python
[[ -f .kilo/mask_secrets.py ]] && python -c "import ast; ast.parse(open('.kilo/mask_secrets.py').read())" >/dev/null 2>&1
check "masqueur present et syntaxiquement valide" "$?"

# 2. le masqueur supprime bien une cle Stripe
#    Attention : le grep porte sur la VALEUR du fixture, sinon le test ne peut pas echouer.
OUT="$(printf '%s\n' 'key = "sk_live_abcdefgh12345678";' | python .kilo/mask_secrets.py 2>/dev/null)"
# Comparaison EXACTE de la sortie attendue : le masqueur est deterministe, la sortie
# doit valoir exactement ca. Chercher "l'absence de la valeur" est insuffisant : dans
# un environnement qui filtre les secrets en vol, un tel test devient vide de sens
# (il passe meme sur un masqueur no-op — constate le 22/11/2026, postmortem #11).
ATTENDU='key = "[REDACTED]";'
if [[ "$OUT" == "$ATTENDU" ]]; then R=0; else R=1; fi
check "cle Stripe masquee (sortie exacte)" "$R"

# 2b. noms avec underscore et valeurs non quotees (constat reel de l'audit beam-free)
OUT="$(printf '%s\n' 'STRIPE_SECRET = "abcdefghij1234"' 'TOKEN=abcdefghij1234' | python .kilo/mask_secrets.py 2>/dev/null)"
ATTENDU=$'STRIPE_SECRET = "[REDACTED]"\nTOKEN=[REDACTED]'
if [[ "$OUT" == "$ATTENDU" ]]; then R=0; else R=1; fi
check "secret underscore et non quote masque (sortie exacte)" "$R"

# 2c. `token: cardToken` est un identifiant, pas un secret (faux positif réel)
OUT="$(printf '%s\n' 'body: JSON.stringify({ token: cardToken, amount }),' | python .kilo/mask_secrets.py 2>/dev/null)"
if echo "$OUT" | grep -q 'token: cardToken'; then R=0; else R=1; fi
check "identifiant cardToken intact" "$R"

# 2d. regressions : secret en minuscules et sans majuscule, reference apiKey
OUT="$(printf '%s\n' 'token = "abcdefgh12345678"' 'apiKey = cardToken' | python .kilo/mask_secrets.py 2>/dev/null)"
ATTENDU=$'token = "[REDACTED]"\napiKey = cardToken'
if [[ "$OUT" == "$ATTENDU" ]]; then R=0; else R=1; fi
check "secret minuscule masque et reference intacte (sortie exacte)" "$R"

# 2e. le compteur ne doit pas annoncer une reference preservee comme un secret
COUNT="$(printf '%s\n' 'const token = cardToken;' | python .kilo/mask_secrets.py 2>&1 >/dev/null | sed -n 's/.*=\([0-9]*\).*/\1/p')"
check "compteur ignore les references" "$([[ "$COUNT" == "0" ]] && echo 0 || echo 1)"

# 3. le masqueur ne touche pas une chaine normale
OUT="$(printf '%s\n' 'const label = "pasUnSecret";' | python .kilo/mask_secrets.py 2>/dev/null)"
ATTENDU='const label = "pasUnSecret";'
if [[ "$OUT" == "$ATTENDU" ]]; then R=0; else R=1; fi
check "chaine normale intacte (sortie exacte)" "$R"

# 3b. cle JSON a cle quotee ("apiKey": "valeur") — style JSON/config, gap historique
OUT="$(printf '%s\n' '"apiKey": "JsonSecret8888",' | python .kilo/mask_secrets.py 2>/dev/null)"
ATTENDU='"apiKey": "[REDACTED]",'
if [[ "$OUT" == "$ATTENDU" ]]; then R=0; else R=1; fi
check "cle JSON quotee masquee (sortie exacte)" "$R"

# 3c. identifiants embarques dans une URL de connexion — gap reel constate le 22/11/2026
OUT="$(printf '%s\n' 'const url = "postgres://bob:UrlPass9999@db.erp.local:5432/erp";' | python .kilo/mask_secrets.py 2>/dev/null)"
ATTENDU='const url = "postgres://bob:[REDACTED]@db.erp.local:5432/erp";'
if [[ "$OUT" == "$ATTENDU" ]]; then R=0; else R=1; fi
check "mot de passe d URL de connexion masque (sortie exacte)" "$R"

# 3c-bis. URL sans nom d'utilisateur (redis://:pass@host) — gap corrige le 22/11/2026 :
# l'ancienne regex exigeait >=1 caractere avant ':', laissait le mot de passe en clair.
OUT="$(printf '%s\n' 'const url = "redis://:secretredis@redis:6379";' | python .kilo/mask_secrets.py 2>/dev/null)"
ATTENDU='const url = "redis://:[REDACTED]@redis:6379";'
if [[ "$OUT" == "$ATTENDU" ]]; then R=0; else R=1; fi
check "mot de passe URL sans utilisateur masque (sortie exacte)" "$R"

# 3d. JWT brut (eyJ...) masque
OUT="$(printf '%s\n' 'Authorization: eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.sigValue12345' | python .kilo/mask_secrets.py 2>/dev/null)"
ATTENDU='Authorization: eyJ[REDACTED]'
if [[ "$OUT" == "$ATTENDU" ]]; then R=0; else R=1; fi
check "JWT masque (sortie exacte)" "$R"

# 3e. cle composee avec prefixe (secret_key, token_value, password_hash)
OUT="$(printf '%s\n' 'secret_key = "abcdefghij1234"' 'token_value = "abcdefghij1234"' 'password_hash = "abcdefghij1234"' | python .kilo/mask_secrets.py 2>/dev/null)"
ATTENDU=$'secret_key = "[REDACTED]"\ntoken_value = "[REDACTED]"\npassword_hash = "[REDACTED]"'
if [[ "$OUT" == "$ATTENDU" ]]; then R=0; else R=1; fi
check "cle composee prefixee masquee (sortie exacte)" "$R"

# 3f. cle composee camelCase (secretKey, passwordHash, tokenValue)
OUT="$(printf '%s\n' 'secretKey = "abcdefghij1234"' 'passwordHash = "abcdefghij1234"' 'tokenValue = "abcdefghij1234"' | python .kilo/mask_secrets.py 2>/dev/null)"
ATTENDU=$'secretKey = "[REDACTED]"\npasswordHash = "[REDACTED]"\ntokenValue = "[REDACTED]"'
if [[ "$OUT" == "$ATTENDU" ]]; then R=0; else R=1; fi
check "cle composee camelCase masquee (sortie exacte)" "$R"

# 3g. faux positifs preserves (secretly, tokenize ne sont pas des cles)
OUT="$(printf '%s\n' 'secretly = "abcdefghij1234"' 'tokenize = "abcdefghij1234"' | python .kilo/mask_secrets.py 2>/dev/null)"
ATTENDU=$'secretly = "abcdefghij1234"\ntokenize = "abcdefghij1234"'
if [[ "$OUT" == "$ATTENDU" ]]; then R=0; else R=1; fi
check "faux positifs preserves (sortie exacte)" "$R"

# 4. le generateur de handoff produit un fichier non vide
if git show-ref --verify --quiet refs/heads/main; then
  BASE_REF="main"
elif git show-ref --verify --quiet refs/heads/master; then
  BASE_REF="master"
else
  BASE_REF="$(git branch --show-current)"
fi
./generate-handoff.sh "$BASE_REF" >/dev/null 2>&1
check "generate-handoff.sh reussi" "$?"
[[ -s HANDOFF.md ]]
check "HANDOFF.md non vide" "$?"

# 5. le handoff reference le HEAD courant
HEAD_SHORT="$(git rev-parse --short HEAD)"
if grep -q "\`$HEAD_SHORT\`" HANDOFF.md; then R=0; else R=1; fi
check "handoff reference le HEAD courant" "$R"

# 6. le handoff ne contient aucun secret en clair
if grep -qE "sk_live_[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9]{20,}|Bearer [A-Za-z0-9]{10,}" HANDOFF.md; then R=1; else R=0; fi
check "aucun secret en clair dans le handoff" "$R"

# 7. le handoff contient le diff integre, ET le vrai diff si sa base declaree differe du HEAD
if grep -q "Diff complet MASQUE" HANDOFF.md; then R=0; else R=1; fi
check "diff integre dans le handoff" "$R"
HEAD_SHA="$(git rev-parse --short HEAD)"
# Le format reel est : - **Commit de base** : `xxxxxxx` (ref)
BASE_DECLAREE="$(sed -n 's/- \*\*Commit de base\*\* : `\([0-9a-f]*\)`.*/\1/p' HANDOFF.md | head -1)"
if [[ -n "$BASE_DECLAREE" && "$BASE_DECLAREE" != "$HEAD_SHA" ]]; then
  # Le handoff pretend auditer une range reelle : elle doit contenir des lignes de diff.
  if grep -q '^diff --git' HANDOFF.md; then R=0; else R=1; fi
  check "section 1b contient le diff metier (base declaree $BASE_DECLAREE != HEAD)" "$R"
else
  echo "SKIP section 1b : base declaree egale au HEAD (range vide legitime, run-audit.sh gere le repli)"
fi

# 8. les scripts d'orchestration sont executables
[[ -x run-audit.sh && -x generate-handoff.sh ]]
check "scripts executables" "$?"

# 9. l'outillage et la documentation de reference ne sont pas audites
if grep -qE '^diff --git a/(\.kilo/|generate-handoff\.sh|run-audit\.sh|REVIEW\.md|.*postmortem\.md|\.gitattributes)' HANDOFF.md; then R=1; else R=0; fi
check "outillage et postmortem exclus du diff" "$R"

# 9b. le resultat build/test/lint doit refléter l'outillage reellement present.
# Piège corrige le 22/11/2026 apres relecture croisee : exiger "N/A" en dur
# faisait echouer le test sur tout depot avec un package.json, ou le resultat
# est legitiment OK/FAIL. La verification est donc conditionnelle.
OUTILLAGE_DETECTE=0
for marqueur in package.json pyproject.toml setup.py Cargo.toml go.mod; do
  [[ -f "$marqueur" ]] && OUTILLAGE_DETECTE=1
done
if [[ "$OUTILLAGE_DETECTE" -eq 1 ]]; then
  if grep -qE 'Build=(OK|FAIL) Tests=(OK|FAIL) Lint=(OK|FAIL)' HANDOFF.md; then R=0; else R=1; fi
  check "build/test/lint OK ou FAIL quand outillage detecte" "$R"
else
  if grep -q "Build=N/A Tests=N/A Lint=N/A" HANDOFF.md; then R=0; else R=1; fi
  check "build/test/lint N/A quand aucune commande detectee" "$R"
fi

# 9c. la checklist doit dire la meme chose que CHECK_RESULT : "[ ] Build passe"
# alors que le statut est N/A etait le pendant, dans la checklist, du faux FAIL
# corrige en 9b (constat mineur de la relecture croisee du 22/11/2026).
if [[ "$OUTILLAGE_DETECTE" -eq 0 ]]; then
  if grep -qE '^- \[x\] Build passe .*\(non applicable\)' HANDOFF.md; then R=0; else R=1; fi
else
  if grep -qE '^- \[.\] Build passe .*\(non applicable\)' HANDOFF.md; then R=1; else R=0; fi
fi
check "checklist coherente avec le statut build" "$R"

# 10. le parseur extrait les constats et renvoie 1 sur un bloquant
TMPDIR_CHECK="$(mktemp -d)"
printf '%s\n' '**Fichier** : src/a.js' '**Ligne** : 12' '**Sévérité** : major' \
  '**Cause** : cause nommee' '**Preuve** : grep -n x src/a.js' > "$TMPDIR_CHECK/rapport.md"
set +e
python .kilo/parse_report.py "$TMPDIR_CHECK/rapport.md" "$TMPDIR_CHECK/out" >/dev/null 2>&1
PARSE_TEST_CODE=$?
set -e
check "parseur code 1 sur bloquant" "$([[ $PARSE_TEST_CODE -eq 1 ]] && echo 0 || echo 1)"
if grep -q '"severite": "major"' "$TMPDIR_CHECK/out/last.json" 2>/dev/null; then R=0; else R=1; fi
check "parseur extrait la severite" "$R"
# Les temporaires systeme ne sont pas supprimes ici : le garde-fou securite
# refuse les chemins Windows mixtes. Ils restent dans %TEMP%.

# 11. le parseur renvoie 0 sur un rapport propre
TMPDIR_CLEAN="$(mktemp -d)"
printf '%s\n' 'AUCUN CONSTAT VALIDE' > "$TMPDIR_CLEAN/rapport.md"
set +e
python .kilo/parse_report.py "$TMPDIR_CLEAN/rapport.md" "$TMPDIR_CLEAN/out" >/dev/null 2>&1
CLEAN_TEST_CODE=$?
set -e
check "parseur code 0 sur rapport propre" "$([[ $CLEAN_TEST_CODE -eq 0 ]] && echo 0 || echo 1)"

# 12. les scripts shell ne contiennent aucun CRLF (core.autocrlf casse bash au prochain checkout)
CR_FOUND=0
for f in run-audit.sh generate-handoff.sh tests/check-workflow.sh; do
  if grep -q $'\r' "$f" 2>/dev/null; then CR_FOUND=1; fi
done
check "scripts shell sans CRLF" "$CR_FOUND"

# 13. kilo est accessible : sans lui l'audit echoue en mi-course
if command -v kilo >/dev/null 2>&1; then R=0; else R=1; fi
check "kilo dans le PATH" "$R"

echo ""
if [[ "$FAIL" -eq 0 ]]; then
  echo "Tous les invariants sont respectes."
  exit 0
else
  echo "ECHEC : au moins un invariant est viole." >&2
  exit 1
fi
