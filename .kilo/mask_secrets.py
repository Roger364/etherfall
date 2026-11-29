#!/usr/bin/env python3
"""Masque les secrets dans un diff avant injection dans HANDOFF.md.

L'agent audit doit pouvoir voir QU'UN secret existe (pour le signaler),
jamais sa valeur. Le masquage est determinantiste : la meme entree donne
toujours la meme sortie, ce qui permet de le tester.

Regle structurelle, pas heuristique de casse :
  - valeur entre guillemets et assez longue = secret potentiel -> masquee
    (la cle peut elle-meme etre quotee : style JSON `"apiKey": "..."`) ;
  - valeur nue qui ressemble a un identifiant (lettres/underscore, sans
    chiffre) = reference de variable -> laissee (ex. `token: cardToken`) ;
  - valeur nue avec chiffres ou prefixe connu = secret -> masquee ;
  - cle composee (prefixe _ ou camelCase) masquee, faux positifs preserves ;
  - identifiants embarques dans une URL de connexion (postgres://user:x@host,
    mysql, mongo, redis, amqp, http...) -> mot de passe masque, user garde ;
  - JWT brut (eyJ....) -> masque, quel que soit le contexte.

Cas reels deja rencontres (voir references/postmortem.md) :
  - une URL de connexion postgres avec identifiants passait en clair (22/11/2026) ;
  - `"apiKey": "..."` (cle JSON quotee) n'etait pas couvert par `[:=]`.

Usage : cat diff.txt | python mask_secrets.py > diff_masque.txt
"""

import re
import sys

LONGUEUR_MIN = 8

PREFIXES = [
    re.compile(r'\b(sk|rk|pk)_(live|test)_[A-Za-z0-9]{8,}'),
    re.compile(r'\bgh[pousr]_[A-Za-z0-9]{20,}'),
    re.compile(r'\bAKIA[0-9A-Z]{16}\b'),
]

# JWT en trois segments base64url (le plus courant ; deux segments = rare, laissé).
JWT = re.compile(r'\beyJ[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\.[A-Za-z0-9_\-]{10,}\b')

# Mot de passe embarque dans une URL de connexion : scheme://user:x@host
# Le nom d'utilisateur reste visible (presence), seul le mot de passe part.
URL_CREDS = re.compile(
    r'\b([A-Za-z][A-Za-z0-9+.\-]{1,30}://[^\s:/@"\']{0,64}):([^\s:@"\']{3,})@'
)

# Le separateur accepte une cle quotee (JSON) : `"apiKey": "valeur"`.
SEP = r"([\"']?\s*[:=]\s*[\"']?)"
CLE = re.compile(
    r"(?i)(?<![A-Za-z0-9])"
    r"(api[_-]?key|api[_-]?secret|client[_-]?secret|access[_-]?token|"
    r"auth[_-]?token|refresh[_-]?token|secret(?:[_-][A-Za-z]+|(?-i:[A-Z])[A-Za-z]*)?|password(?:[_-][A-Za-z]+|(?-i:[A-Z])[A-Za-z]*)?|"
    r"token(?:[_-][A-Za-z]+|(?-i:[A-Z])[A-Za-z]*)?|private[_-]?key)"
    + SEP +
    r"(?:([\"'])([^\"']{8,})\3|([A-Za-z0-9_\-]{8,}))"
)

IDENTIFIANT = re.compile(r"^[A-Za-z_][A-Za-z0-9_]*$")


def est_reference(valeur: str) -> bool:
    """Vrai pour un identifiant de variable, faux pour un secret."""
    if not IDENTIFIANT.match(valeur):
        return False
    # `cardToken`, `apiKeyName` : lettres seules, court, pas de chiffre.
    # Un secret avec chiffres ou un prefixe connu n'est pas une reference.
    return not any(ch.isdigit() for ch in valeur) and len(valeur) < 24


def remplacer_cle(m: re.Match) -> str:
    cle, separateur, guillemet, valeur_quotee, valeur_nue = m.groups()
    if guillemet:
        return f"{cle}{separateur}{guillemet}[REDACTED]{guillemet}"
    if est_reference(valeur_nue):
        return m.group(0)
    return f"{cle}{separateur}[REDACTED]"


def remplacer_url(m: re.Match) -> str:
    schema_user, mot_de_passe = m.groups()
    return f"{schema_user}:[REDACTED]@"


def mask(text: str) -> tuple[str, int]:
    """Retourne (texte masque, nombre de remplacements effectifs)."""
    avant = text

    for motif in PREFIXES:
        text = motif.sub("[REDACTED]", text)

    text = re.sub(r'(Bearer\s+)[A-Za-z0-9._\-]{10,}', r'\1[REDACTED]', text)
    text = JWT.sub("eyJ[REDACTED]", text)
    text = URL_CREDS.sub(remplacer_url, text)
    text = CLE.sub(remplacer_cle, text)

    # Compter les lignes modifiees, pas les correspondances : une reference
    # preservee ne doit pas etre annoncee comme un secret masque.
    modifiees = sum(
        1 for a, b in zip(avant.splitlines(), text.splitlines()) if a != b
    )
    return text, modifiees


def main() -> int:
    # I/O binaire : en mode texte, Windows traduit \n en \r\n a l'ecriture
    # (constate le 22/11/2026 — la sortie exacte ne valait pas l'attendu a cause
    # de \r injectes) et peut crasher sur du non-ASCII selon l'encodage console.
    # Binaire = sortie byte-deterministe sur toutes les plateformes.
    data = sys.stdin.buffer.read().decode("utf-8", errors="replace")
    masked, count = mask(data)
    sys.stdout.buffer.write(masked.encode("utf-8"))
    sys.stdout.buffer.flush()
    # Le compte est sur stderr : il ne doit pas polluer le diff injecte.
    print(f"MASKED_SECRETS={count}", file=sys.stderr)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
