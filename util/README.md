# Manager PFE — Plateforme de Gestion des Projets de Fin d'Études

> **Réalisé par :** Mohamed Amine Asselgui & Saad Elhor
> **Encadrant :** Pr. R. AIT DAOUD
> **Établissement :** ESTFBS — Université Sultan Moulay Slimane
> **Année :** 2025-2026

---

## Table des matières

1. [Qu'est-ce que ce projet ?](#1-quest-ce-que-ce-projet-)
2. [Architecture générale](#2-architecture-générale)
3. [Structure du projet](#3-structure-du-projet)
4. [Technologies utilisées](#4-technologies-utilisées)
5. [Démarrage rapide](#5-démarrage-rapide)
6. [Rôles et accès](#6-rôles-et-accès)
7. [Documentation détaillée](#7-documentation-détaillée)

---

## 1. Qu'est-ce que ce projet ?

**Manager PFE** est une plateforme web complète qui numérise et centralise toute la gestion des Projets de Fin d'Études dans un établissement universitaire.

### Le problème résolu

Avant Manager PFE, la gestion des PFE dans les établissements était faite avec :
- Des fichiers Excel dispersés
- Des échanges par email non structurés
- Des documents stockés sur des clés USB ou des dossiers partagés

Cela causait des problèmes de : coordination difficile, perte d'information, manque de visibilité en temps réel.

### La solution

Manager PFE offre une plateforme unique où :

| Acteur | Ce qu'il peut faire |
|--------|---------------------|
| **Étudiant** | Former une équipe, choisir un sujet, soumettre son rapport |
| **Enseignant** | Proposer des sujets, encadrer des équipes, donner des feedbacks |
| **Chef de Filière** | Valider les sujets, affecter les encadrants |
| **Chef de Département** | Superviser toutes les filières, publier des annonces |
| **Administrateur** | Gérer tous les utilisateurs, les délais, les soutenances |

---

## 2. Architecture générale

```
┌──────────────────────────────────────────────────────────┐
│                    NAVIGATEUR WEB                        │
│                                                          │
│   ┌──────────────────────────────────────────────────┐   │
│   │              FRONTEND (React)                    │   │
│   │         Tourne sur le port 8080                  │   │
│   │   TypeScript + Tailwind CSS + shadcn/ui          │   │
│   └────────────────┬─────────────────────────────────┘   │
│                    │  Requêtes HTTP (JSON)                │
│                    ▼                                     │
│   ┌──────────────────────────────────────────────────┐   │
│   │              BACKEND (Django)                    │   │
│   │         Tourne sur le port 8000                  │   │
│   │      Python + Django REST Framework              │   │
│   └────────────────┬─────────────────────────────────┘   │
│                    │  SQL (requêtes)                      │
│                    ▼                                     │
│   ┌──────────────────────────────────────────────────┐   │
│   │           BASE DE DONNÉES (MySQL)                │   │
│   │         Tourne sur le port 3306                  │   │
│   │              Base: pfe_db                        │   │
│   └──────────────────────────────────────────────────┘   │
└──────────────────────────────────────────────────────────┘
```

**Comment ça fonctionne :**

1. L'utilisateur ouvre son navigateur et va sur `http://localhost:8080`
2. Le navigateur charge le frontend React
3. Quand l'utilisateur fait une action (ex: se connecter), React envoie une requête HTTP à Django sur `http://localhost:8000/api/auth/login/`
4. Django traite la requête, interroge MySQL, et renvoie une réponse JSON
5. React reçoit la réponse et met à jour l'affichage

---

## 3. Structure du projet

```
pfe-manager/           ← Dossier racine du projet
│
├── README.md                 ← Ce fichier (vue d'ensemble)
├── LANGUAGES.md              ← Explication de chaque langage utilisé
├── SETUP.md                  ← Guide complet d'installation et de démarrage
├── .gitignore                ← Fichiers ignorés par Git
│
├── pfe-backend/              ← Tout le code côté serveur (Python/Django)
│   ├── README.md             ← Documentation détaillée du backend
│   ├── manage.py             ← Outil de commandes Django (point d'entrée)
│   ├── requirements.txt      ← Liste des bibliothèques Python nécessaires
│   │
│   ├── backend/              ← Configuration principale de Django
│   │   ├── settings.py       ← Paramètres (base de données, CORS, etc.)
│   │   ├── urls.py           ← Routes principales (admin/, api/, media/)
│   │   ├── wsgi.py           ← Interface pour serveur de production
│   │   └── asgi.py           ← Interface pour WebSockets (futur)
│   │
│   ├── api/                  ← L'application Django (toute la logique)
│   │   ├── models.py         ← Définition des tables de la base de données
│   │   ├── views.py          ← Logique des endpoints API (CRUD)
│   │   ├── auth_views.py     ← Logique de connexion, inscription, profil
│   │   ├── serializers.py    ← Conversion Python ↔ JSON
│   │   ├── urls.py           ← Routes de l'API (/api/...)
│   │   ├── admin.py          ← Configuration du panneau d'administration
│   │   └── migrations/       ← Historique des modifications de la DB
│   │
│   ├── media/                ← Fichiers uploadés (rapports PDF)
│   │   └── submissions/      ← PDFs soumis par les étudiants
│   │
│   ├── venv/                 ← Environnement virtuel Python (ignoré par Git)
│   ├── seed.py               ← Script pour remplir la DB avec des données test
│   ├── import_whitelist.py   ← Script pour importer la liste blanche depuis CSV
│   ├── whitelist_users.csv   ← Exemple de liste blanche
│   └── topics_sample.csv     ← Exemple de sujets pour import CSV
│
└── pfe-manager/              ← Tout le code côté client (React/TypeScript)
    ├── README.md             ← Documentation détaillée du frontend
    ├── package.json          ← Liste des bibliothèques JavaScript nécessaires
    ├── vite.config.ts        ← Configuration du serveur de développement
    ├── tailwind.config.ts    ← Configuration du design Tailwind CSS
    ├── tsconfig.json         ← Configuration de TypeScript
    │
    ├── src/                  ← Code source React
    │   ├── main.tsx          ← Point d'entrée (charge App dans le navigateur)
    │   ├── App.tsx           ← Routes et structure principale
    │   ├── api.ts            ← Fonctions de communication avec le backend
    │   │
    │   ├── pages/            ← Une page = une URL (23 pages)
    │   ├── components/       ← Composants réutilisables (60 composants)
    │   ├── context/          ← Données partagées entre les pages
    │   ├── hooks/            ← Logique réutilisable (mobile, toast)
    │   └── lib/              ← Fonctions utilitaires (rôles, stats, etc.)
    │
    ├── public/               ← Fichiers statiques (images, favicon)
    ├── dist/                 ← Build de production (généré automatiquement)
    └── node_modules/         ← Bibliothèques JS installées (ignoré par Git)
```

---

## 4. Technologies utilisées

| Technologie | Rôle | Où ? |
|-------------|------|------|
| **Python 3.12** | Langage backend | `pfe-backend/` |
| **Django 6.0.4** | Framework web Python | `pfe-backend/` |
| **Django REST Framework** | Construction d'API REST | `pfe-backend/api/` |
| **MySQL** | Base de données relationnelle | Serveur XAMPP |
| **PyMySQL** | Connecteur Python → MySQL | `requirements.txt` |
| **TypeScript** | Langage frontend (super-ensemble de JS) | `pfe-frontend/src/` |
| **React 18** | Bibliothèque d'interface utilisateur | `pfe-frontend/src/` |
| **Vite 5** | Outil de build et serveur de développement | `pfe-manager/` |
| **Tailwind CSS** | Framework CSS utilitaire | `pfe-frontend/src/` |
| **shadcn/ui** | Composants UI pré-faits | `pfe-frontend/src/components/ui/` |
| **Radix UI** | Primitives d'accessibilité (base de shadcn) | `pfe-manager/` |
| **TanStack Query** | Gestion des requêtes API dans React | `pfe-frontend/src/` |
| **React Router 6** | Navigation entre les pages | `pfe-frontend/src/App.tsx` |
| **Zod + react-hook-form** | Validation de formulaires | `pfe-frontend/src/` |
| **Recharts** | Graphiques et statistiques | `pfe-frontend/src/pages/analytics.tsx` |
| **Git + GitHub** | Gestion de versions | Tout le projet |

> Pour une explication détaillée de chaque langage (compilé ? interprété ? pourquoi ?), lisez **[LANGUAGES.md](./LANGUAGES.md)**

---

## 5. Démarrage rapide

### Prérequis

- [ ] **XAMPP** installé (pour MySQL)
- [ ] **Python 3.12+** installé
- [ ] **Node.js 22+** installé

### Étape 1 — Démarrer MySQL via XAMPP

Ouvrir XAMPP → cliquer **Start** sur **MySQL**

### Étape 2 — Backend (Django)

```bash
# Aller dans le dossier backend
cd pfe-backend

# Activer l'environnement virtuel Python
source venv/bin/activate          # Linux/Mac
# OU : venv\Scripts\activate      # Windows

# Appliquer les migrations (créer les tables en base)
python manage.py migrate

# Démarrer le serveur Django
python manage.py runserver
```

→ Backend accessible sur : **http://localhost:8000**
→ Admin Django sur : **http://localhost:8000/admin**

### Étape 3 — Frontend (React)

```bash
# Aller dans le dossier frontend (dans un nouveau terminal)
cd pfe-frontend

# Installer les dépendances (première fois seulement)
npm install

# Démarrer le serveur de développement
npm run dev
```

→ Frontend accessible sur : **http://localhost:8080**

> Pour une explication **mot par mot** de chaque commande, lisez **[SETUP.md](./SETUP.md)**

---

## 6. Rôles et accès

| Rôle | Comment se connecter | Permissions |
|------|---------------------|-------------|
| **Admin** | Email `asselguiamin94@gmail.com` | Tout (gestion totale) |
| **Chef de Département** | Email (enseignant avec responsabilité) | Filières, annonces, vues globales |
| **Chef de Filière** | Email (enseignant avec responsabilité) | Validation sujets, affectation encadrants |
| **Enseignant / Encadrant** | Email | Proposer sujets, suivre équipes |
| **Étudiant** | Code Apogée (numéro étudiant) | Former équipe, choisir sujet, soumettre |

> Les étudiants doivent être dans la **liste blanche** pour pouvoir s'inscrire.

---

## 7. Documentation détaillée

| Fichier | Contenu |
|---------|---------|
| **[LANGUAGES.md](./LANGUAGES.md)** | Chaque langage expliqué : compilé/interprété, rôle, pourquoi il a été choisi |
| **[SETUP.md](./SETUP.md)** | Installation complète + toutes les commandes expliquées mot par mot |
| **[pfe-backend/README.md](./pfe-backend/README.md)** | Backend : modèles, endpoints API, comment fonctionne le login, Python et Django |
| **[pfe-frontend/README.md](./pfe-frontend/README.md)** | Frontend : toutes les pages, composants, navigation, comment React fonctionne |
