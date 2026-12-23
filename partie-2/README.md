# Partie 2 — Caisse Sociale Femmes Espoir

## Installation et lancement

Installer les dépendances :

```bash
cd partie-2/backend && npm install
cd ../frontend && npm install
```

Depuis `partie-2/`, copier le modèle et y mettre une valeur produite par `openssl rand -hex 32` :

```bash
cp backend/.env.example backend/.env
```

Lancer `openssl rand -hex 32`, puis copier sa sortie après `JWT_SECRET=` dans `backend/.env`. Le secret reste dans `.env`, ignoré par Git ; ne pas utiliser le texte d’exemple comme clé.

Depuis la racine du dépôt, démarrer dans deux terminaux :

```bash
cd partie-2/backend && npm run dev
```

```bash
cd partie-2/frontend && npm run dev
```

Ouvrir <http://localhost:5173>. L’API écoute sur le port `3001`.

## Tests

```bash
cd partie-2/backend && npm test
```

## Démo en 2 minutes

Connexion de démonstration (raccourcis marqués « mode démo cours ») :

- Mariama : `mariama.sow@femmes-espoir.demo`
- Aminata : `aminata.fall@femmes-espoir.demo`
- Awa : `awa.diallo@femmes-espoir.demo`
- Mot de passe de cours : `FemmesEspoir-cours-2026!`

## Limites connues

- Le store reste en mémoire : les membres et cotisations créées sont réinitialisées au redémarrage.
- Les comptes de démo et leur mot de passe partagé sont destinés au cours uniquement.
