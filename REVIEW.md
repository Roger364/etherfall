# Règles de revue partagées (WorkBuddy ↔ KiloCode)

Ce fichier vit à la racine du dépôt, sur la branche de base. Il est lu par les deux agents.
La branche en cours **ne doit jamais** modifier ce fichier.

## Portée
- La revue ne porte **que sur le diff** (changements non commités ou branche vs base).
- Hors diff : aucun commentaire, même si le code sent mauvais.

## Format de chaque constat (obligatoire)
```
**Fichier** : chemin/relatif/vers/fichier.ext
**Ligne**   : 123
**Sévérité** : critical | major | minor | info
**Cause**    : description précise et nommable du problème (ex. "division par zéro si x==0", "clé API en dur", "course condition sur cache")
**Preuve**   : commande ou test reproductible qui fait échouer le code actuel
**Confiance** : high | medium | low
**Correctif suggéré** : (optionnel) une ligne de code ou pointeur, **pas de patch complet**
```

## Règles dures
- **Aucun constat sans Cause nommée + Preuve reproductible.** Un test qui ne peut pas échouer ne prouve rien.
- Pas de constat purement stylistique (formatage, noms, ordre des imports) sauf si l'outil de formatage du projet le signale.
- Pas de constat sur du code non modifié.
- L'agent de revue **n'applique jamais de correctif**. Il ne rend que des constats.
- L'auteur (WorkBuddy) ne corrige que les constats dont la Cause est nommée et la Preuve reproductible.

## Déclencheurs d'arrêt
La boucle s'arrête quand :
1. Il ne reste plus de constat `critical` ni `major`.
2. Ou l'auteur juge qu'un constat restant n'a pas de Cause nommable / Preuve reproductible (il le note dans HANDOFF.md et passe à la suite).

## Sous-agents (KiloCode)
- Par défaut : 0 sous-agent pour diffs ≤ 2 fichiers et < 100 lignes changées.
- 1 sous-agent ciblé pour 3–5 fichiers ou 100–300 lignes sur une zone à risque (auth, paiement, migrations, parsing sensible).
- 3 sous-agents max pour API + modèle de données + UI (ex. : relecteur API/données, relecteur UI, relecteur tests).
- 6 sous-agents seulement pour changements transverses > 800 lignes ou sécurité critique.
- Chaque sous-agent reste **lecture seule**, ne poste pas de commentaires, renvoie ses constats au relecteur principal.

## Zones à surveiller particulièrement (à adapter par projet)
- Authentification / autorisation / secrets
- Migrations de base de données / schéma
- Parsing / désérialisation d'entrées externes
- Concurrence / cache / verrous
- Gestion d'erreurs silencieuses (try/catch vide, `or null`)
- Performance : boucles N+1, requêtes non indexées, allocations lourdes en boucle

## Exemple de constat valide
```
**Fichier** : src/payment/gateway.ts
**Ligne**   : 87
**Sévérité** : critical
**Cause**    : la clé API Stripe est concaténée dans l'URL de log (ligne 87) → fuite dans les logs applicatifs
**Preuve**   : `grep -n "stripe.*key" src/payment/gateway.ts && LOG_LEVEL=debug npm test 2>&1 | grep -i stripe`
**Confiance** : high
**Correctif suggéré** : masquer la clé avant log (utiliser `redactSecrets()` déjà dispo dans `src/utils/logging.ts`)
```

## Exemple de constat invalide (sera ignoré)
- "La fonction est trop longue" (pas de Cause nommable, pas de Preuve)
- "Préférer `const` à `let`" (style pur)
- "Ce fichier n'a pas de tests" (hors diff, sauf si le diff ajoute une fonction sans test)