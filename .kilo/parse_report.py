#!/usr/bin/env python3
"""Parse un rapport d'audit KiloCode en constats structures.

Le rapport brut melange les traces de l'agent (→ Read ..., ✱ Grep ...)
et les constats au format REVIEW.md. Ce script extrait uniquement les
constats, valide les champs obligatoires et produit :
  - last.json   : donnees structurees
  - last.summary.md : resume lisible

Codes de sortie :
  0  aucun constat valide critical/major
  1  au moins un constat valide critical/major
  2  erreur de parsing

Usage : python parse_report.py <rapport-brut> <dir-sortie>
"""

import json
import re
import sys
from pathlib import Path

CHAMPS = {
    "fichier": "fichier",
    "ligne": "ligne",
    "sévérité": "severite",
    "severite": "severite",
    "cause": "cause",
    "preuve": "preuve",
    "confiance": "confiance",
    "correctif suggéré": "correctif",
    "correctif suggere": "correctif",
}
OBLIGATOIRES = ("fichier", "ligne", "severite", "cause", "preuve")
SEVERITES = ("critical", "major", "minor", "info")
REGEX_CHAMP = re.compile(r"^\*\*([^*]+)\*\*\s*:\s*(.*)$")


def parser(texte: str) -> list[dict]:
    constats: list[dict] = []
    courant: dict | None = None

    for brut in texte.splitlines():
        ligne = brut.rstrip("\r").strip()

        # Trace de l'agent : on l'ignore, mais elle termine un bloc eventuel.
        if ligne.startswith(("→", "✱", "> audit", "(rapport")):
            if courant is not None:
                _clore(constats, courant)
                courant = None
            continue

        m = REGEX_CHAMP.match(ligne)
        if not m:
            # Une ligne vide ou de la prose apres un bloc le termine aussi.
            if courant is not None and not ligne:
                _clore(constats, courant)
                courant = None
            continue

        cle_brute = m.group(1).strip().lower().rstrip(":")
        cle = CHAMPS.get(cle_brute)
        if cle is None:
            continue

        # Un nouveau **Fichier** demarre un constat.
        if cle == "fichier" and courant is not None:
            _clore(constats, courant)
            courant = None
        if courant is None:
            courant = {}

        # Doublons de cles deja vus (le modele en produit parfois) : garder le 1er.
        if cle in courant:
            continue

        valeur = m.group(2).strip()
        if cle == "severite":
            valeur = valeur.lower()
            if valeur not in SEVERITES:
                valeur = "inconnue"
        courant[cle] = valeur

    if courant is not None:
        _clore(constats, courant)

    return constats


def _clore(constats: list[dict], bloc: dict) -> None:
    if not bloc:
        return
    manquants = [c for c in OBLIGATOIRES if not bloc.get(c)]
    if bloc.get("severite") == "inconnue":
        manquants.append("severite reconnue")
    bloc["valide"] = not manquants
    bloc["champs_manquants"] = manquants
    constats.append(bloc)


def resumer(constats: list[dict]) -> dict:
    valides = [c for c in constats if c["valide"]]
    par_severite = {s: 0 for s in SEVERITES}
    par_severite["inconnue"] = 0
    for c in valides:
        par_severite[c["severite"]] = par_severite.get(c["severite"], 0) + 1
    bloquants = par_severite["critical"] + par_severite["major"]
    return {
        "total": len(constats),
        "valides": len(valides),
        "invalides": len(constats) - len(valides),
        "par_severite": par_severite,
        "bloquants": bloquants,
    }


def ecrire_summary(chemin: Path, constats: list[dict], resume: dict) -> None:
    lignes = [
        "# Resume de l'audit",
        "",
        f"- constats bruts : {resume['total']}",
        f"- constats valides : {resume['valides']}",
        f"- constats invalides (champs manquants) : {resume['invalides']}",
        f"- **bloquants (critical/major) : {resume['bloquants']}**",
        "",
        "| Sev | Nombre |",
        "|---|---:|",
    ]
    for sev in SEVERITES:
        lignes.append(f"| {sev} | {resume['par_severite'].get(sev, 0)} |")

    lignes += ["", "## Constats valides", ""]
    valides = [c for c in constats if c["valide"]]
    if not valides:
        lignes.append("Aucun constat valide.")
    for i, c in enumerate(valides, 1):
        lignes += [
            f"### {i}. [{c['severite']}] {c['fichier']}:{c['ligne']}",
            "",
            f"- **Cause** : {c['cause']}",
            f"- **Preuve** : {c['preuve']}",
            f"- **Confiance** : {c.get('confiance', '-')}",
        ]
        if c.get("correctif"):
            lignes.append(f"- **Correctif** : {c['correctif']}")
        lignes.append("")

    invalides = [c for c in constats if not c["valide"]]
    if invalides:
        lignes += ["## Constats ignores", ""]
        for c in invalides:
            lignes.append(
                f"- {c.get('fichier', '?')}:{c.get('ligne', '?')} "
                f"— champs manquants : {', '.join(c['champs_manquants'])}"
            )
        lignes.append("")

    chemin.write_text("\n".join(lignes), encoding="utf-8")


def main() -> int:
    if len(sys.argv) != 3:
        print("Usage : parse_report.py <rapport-brut> <dir-sortie>", file=sys.stderr)
        return 2

    source = Path(sys.argv[1])
    sortie = Path(sys.argv[2])
    if not source.exists():
        print(f"Rapport introuvable : {source}", file=sys.stderr)
        return 2
    sortie.mkdir(parents=True, exist_ok=True)

    constats = parser(source.read_text(encoding="utf-8", errors="replace"))
    resume = resumer(constats)

    payload = {
        "source": str(source),
        "resume": resume,
        "constats": constats,
    }
    (sortie / "last.json").write_text(
        json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    ecrire_summary(sortie / "last.summary.md", constats, resume)

    print(
        f"{resume['valides']} constat(s) valide(s), "
        f"{resume['bloquants']} bloquant(s) — {sortie / 'last.json'}"
    )
    return 1 if resume["bloquants"] > 0 else 0


if __name__ == "__main__":
    raise SystemExit(main())
