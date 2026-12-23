# Partie 1 — Caisse Sociale Femmes Espoir

## Installation et lancement

Installer les dépendances dans chaque dossier :

```bash
cd partie-1/backend && npm install
cd ../frontend && npm install
```

Depuis la racine du dépôt, démarrer dans deux terminaux :

```bash
cd partie-1/backend && npm run dev
```

```bash
cd partie-1/frontend && npm run dev
```

Ouvrir <http://localhost:5173>. L’API écoute sur le port `3001`.

## Tests

```bash
cd partie-1/backend && npm test
```

## Démo en 2 minutes

1. Avec **Mariama Sow**, enregistrer 5 000 FCFA pour Awa avec la référence `DEMO-REC-001`. Vérifier le nouveau solde global, l’historique et l’entrée d’audit.
2. Passer à **Aminata Fall** : vérifier l’historique complet et l’audit, puis cliquer sur « Tester une saisie non autorisée » et constater le refus `403`.
3. Passer à **Awa Diallo** : vérifier son solde et ses cotisations personnelles, puis tester également le refus `403`.

## Limites connues

- Le profil est simulé par l’en-tête `x-user-id` ; un client peut usurper un autre profil. Ce n’est pas une authentification réelle.
- Le store est en mémoire : redémarrer le backend réinitialise les données aux trois cotisations de démonstration.
- Le frontend propose trois profils de démonstration ; Fatou est présente dans les données et l’historique, sans profil sélectionnable.
