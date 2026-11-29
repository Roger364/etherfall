#!/usr/bin/env python3
"""Liste les modeles gratuits du moment chez KiloCode.

Interroge `kilo models --verbose`, garde les modeles explicitement gratuits
(':free', '-free', '/free') dont le cout input/output est 0, et affiche
contexte + capacites. Catalogue mis en cache 1 heure, choix du modele
memorise dans ~/.workbuddy-ai/skills/audit-collab-kilocode/.state.json.

Usage :
    python list_free_models.py                  # liste groupee + recommandations
    python list_free_models.py --json           # brut JSON
    python list_free_models.py --refresh        # force le refresh du catalogue
    python list_free_models.py --preferred      # affiche seulement le choix memorise
    python list_free_models.py --save <id>      # memorise un choix

La liste n'est jamais figee dans le skill : elle est lue chez Kilo, avec
un cache de 1h pour eviter 2,6 s d'attente a chaque lancement.
"""

import json
import shutil
import subprocess
import sys
import time
from pathlib import Path

PROVIDERS_AFFICHES = ("kilo", "openrouter", "omnirouterapi")
CACHE_TTL = 3600
# Etat global au skill, meme quand ce script est copie dans un repo :
# un seul choix de modele pour tous les projets, aucun fichier ajoute au repo.
RACINE = Path.home() / ".workbuddy-ai" / "skills" / "audit-collab-kilocode"
ETAT_FICHIER = RACINE / ".state.json"
CACHE_FICHIER = RACINE / ".models-cache.json"
DEFAUT = "kilo/reflection/beam-free"


def lire_json(chemin: Path) -> dict:
    try:
        return json.loads(chemin.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {}


def ecrire_json(chemin: Path, donnees: dict) -> None:
    chemin.write_text(json.dumps(donnees, ensure_ascii=False, indent=2), encoding="utf-8")


def choix_prefere() -> str:
    etat = lire_json(ETAT_FICHIER)
    return etat.get("modele_prefere", "")


def memoriser(identifiant: str) -> None:
    etat = lire_json(ETAT_FICHIER)
    etat["modele_prefere"] = identifiant
    etat["choisi_le"] = time.strftime("%Y-%m-%dT%H:%M:%S%z")
    ecrire_json(ETAT_FICHIER, etat)
    print(f"Modele memorise : {identifiant}")


def collecter(refresh: bool = False) -> tuple[list[dict], str]:
    """Retourne (catalogue complet, origine)."""
    cache = lire_json(CACHE_FICHIER)
    age = time.time() - cache.get("horodatage", 0)

    if not refresh and cache.get("modeles") and age < CACHE_TTL:
        return cache["modeles"], f"cache ({int(age)}s)"

    binaire = shutil.which("kilo")
    if not binaire:
        raise RuntimeError("binaire kilo introuvable dans le PATH (et cache absent)")

    cmd = [binaire, "models", "--verbose"]
    if refresh:
        cmd.append("--refresh")
    resultat = subprocess.run(cmd, capture_output=True, text=True, check=False)
    if resultat.returncode != 0:
        raise RuntimeError(f"kilo models a echoue : {resultat.stderr.strip()}")

    modeles: list[dict] = []
    tampon: list[str] | None = None
    profondeur = 0
    for brut in resultat.stdout.splitlines():
        ligne = brut.rstrip("\r")
        if tampon is None:
            if ligne.strip().startswith("{"):
                tampon = [ligne]
                profondeur = ligne.count("{") - ligne.count("}")
                if profondeur == 0:
                    _ajouter(modeles, tampon)
                    tampon = None
        else:
            tampon.append(ligne)
            profondeur += ligne.count("{") - ligne.count("}")
            if profondeur == 0:
                _ajouter(modeles, tampon)
                tampon = None

    ecrire_json(CACHE_FICHIER, {"horodatage": time.time(), "modeles": modeles})
    return modeles, "kilo models --verbose (frais)"


def _ajouter(modeles: list[dict], tampon: list[str]) -> None:
    try:
        modeles.append(json.loads("\n".join(tampon)))
    except json.JSONDecodeError:
        pass


def gratuits(modeles: list[dict]) -> list[dict]:
    resultat = []
    pourvus = set()
    for m in modeles:
        identifiant = m.get("id", "")
        cout = m.get("cost", {})
        if not (":free" in identifiant or identifiant.endswith("-free") or identifiant.endswith("/free")):
            continue
        if cout.get("input") != 0 or cout.get("output") != 0:
            continue
        if m.get("status") not in (None, "active"):
            continue
        cle = (m.get("providerID", ""), identifiant)
        if cle in pourvus:
            continue
        pourvus.add(cle)
        resultat.append(
            {
                "provider": m.get("providerID", ""),
                "id": identifiant,
                "complet": f"{m.get('providerID', '')}/{identifiant}",
                "nom": m.get("name", identifiant),
                "contexte": m.get("limit", {}).get("context"),
                "outils": bool(m.get("capabilities", {}).get("toolcall")),
                "vision": bool(m.get("capabilities", {}).get("input", {}).get("image")),
                "raisonnement": bool(m.get("capabilities", {}).get("reasoning")),
            }
        )
    return resultat


def recommandes(liste: list[dict], prefere: str) -> list[dict]:
    complets = {m["complet"]: m for m in liste}
    choix = []
    for identifiant in (prefere, DEFAUT):
        if identifiant in complets and complets[identifiant] not in choix:
            choix.append(complets[identifiant])
    # Un modele vision utile pour la revue d'image, et un modele raisonnement.
    for predicate in (
        lambda m: m["vision"] and m["outils"],
        lambda m: m["raisonnement"] and m["outils"],
    ):
        for m in liste:
            if predicate(m) and m not in choix:
                choix.append(m)
                break
    return choix[:3]


def afficher(liste: list[dict], origine: str, prefere: str) -> None:
    ordre = {p: i for i, p in enumerate(PROVIDERS_AFFICHES)}
    liste = sorted(liste, key=lambda m: (ordre.get(m["provider"], 99), m["id"]))

    print(f"{len(liste)} modeles gratuits — {origine}\n")

    recos = recommandes(liste, prefere)
    if recos:
        print("Recommandes :")
        for m in recos:
            marqueur = " (memoire)" if m["complet"] == prefere else ""
            print(f"  - {m['complet']}{marqueur}")
        print()

    par_provider: dict[str, list[dict]] = {}
    for m in liste:
        par_provider.setdefault(m["provider"], []).append(m)

    for provider in sorted(par_provider, key=lambda p: ordre.get(p, 99)):
        print(f"[{provider}]")
        for m in par_provider[provider]:
            ctx = f"{m['contexte'] // 1000}k" if m["contexte"] else "-"
            cap = ("outils" if m["outils"] else "-") + ("/vision" if m["vision"] else "")
            print(f"  {m['complet']:<62} {ctx:>7}  {cap}")
        print()

    print("Choisir : python list_free_models.py --save '<identifiant>'")
    print("Puis    : ./run-audit.sh  (le choix memorise est utilise)")
    print("Forcer  : KILO_MODEL='<identifiant>' ./run-audit.sh")
    print("Frais   : python list_free_models.py --refresh")


def main() -> int:
    args = sys.argv[1:]

    if "--save" in args:
        idx = args.index("--save")
        if idx + 1 >= len(args):
            print("ERREUR : --save necessite un identifiant", file=sys.stderr)
            return 2
        memoriser(args[idx + 1])
        return 0

    if "--preferred" in args:
        choix = choix_prefere() or DEFAUT
        print(choix)
        return 0

    try:
        donnees, origine = collecter(refresh="--refresh" in args)
    except RuntimeError as e:
        print(f"ERREUR : {e}", file=sys.stderr)
        return 1

    liste = gratuits(donnees)
    if not liste:
        print("Aucun modele gratuit trouve. Verifier `kilo models --verbose`.", file=sys.stderr)
        return 1

    if "--json" in args:
        print(json.dumps(liste, ensure_ascii=False, indent=2))
    else:
        afficher(liste, origine, choix_prefere())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
