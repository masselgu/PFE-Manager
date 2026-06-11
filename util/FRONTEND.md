# Frontend — Manager PFE (React / TypeScript)

Ce fichier explique **tout ce qui concerne le frontend** du projet Manager PFE :
- Comment React fonctionne dans ce projet
- Toutes les pages et ce qu'elles font
- Les composants importants
- Comment la communication avec le backend est faite
- Comment lancer et builder le frontend

---

## Table des matières

1. [Structure du dossier frontend](#1-structure-du-dossier-frontend)
2. [Comment React fonctionne dans ce projet](#2-comment-react-fonctionne-dans-ce-projet)
3. [Le point d'entrée — main.tsx et App.tsx](#3-le-point-dentrée--maintsx-et-apptsx)
4. [Toutes les pages (23 pages)](#4-toutes-les-pages-23-pages)
5. [Les composants importants](#5-les-composants-importants)
6. [Communication avec le backend (api.ts)](#6-communication-avec-le-backend-apits)
7. [Le contexte utilisateur (UserContext)](#7-le-contexte-utilisateur-usercontext)
8. [Les utilitaires (lib/)](#8-les-utilitaires-lib)
9. [Commandes importantes](#9-commandes-importantes)
10. [Configuration Vite](#10-configuration-vite)

---

## 1. Structure du dossier frontend

```
pfe-manager/
│
├── package.json          ← LISTE des bibliothèques JS nécessaires + scripts
├── vite.config.ts        ← Configuration du serveur de développement
├── tailwind.config.ts    ← Configuration du design CSS
├── tsconfig.json         ← Configuration de TypeScript
├── components.json       ← Configuration de shadcn/ui
│
├── src/                  ← TOUT le code source est ici
│   │
│   ├── main.tsx          ← POINT D'ENTRÉE : charge React dans le navigateur
│   ├── App.tsx           ← ROUTES : définit quelle page = quelle URL
│   ├── App.css           ← Styles globaux de l'app
│   ├── index.css         ← Styles de base + variables CSS Tailwind
│   │
│   ├── api.ts            ← Fonctions pour parler au backend Django
│   │
│   ├── pages/            ← UNE PAGE = UNE URL (23 pages)
│   │   ├── Index.tsx             → /             (login)
│   │   ├── SignUp.tsx            → /sign-up
│   │   ├── ForgotPassword.tsx    → /forgot-password
│   │   ├── ResetPassword.tsx     → /reset-password
│   │   ├── dashboard.tsx         → /dashboard
│   │   ├── departments.tsx       → /departments
│   │   ├── filieres.tsx          → /filieres
│   │   ├── teams.tsx             → /teams
│   │   ├── my-teams.tsx          → /my-teams
│   │   ├── topics.tsx            → /topics
│   │   ├── submissions.tsx       → /submissions
│   │   ├── defenses.tsx          → /defenses
│   │   ├── announcements.tsx     → /announcements
│   │   ├── messages.tsx          → /messages
│   │   ├── analytics.tsx         → /analytics
│   │   ├── academic-year.tsx     → /academic-year
│   │   ├── profile.tsx           → /profile
│   │   ├── users.tsx             → /users
│   │   ├── admin.tsx             → /admin
│   │   ├── Terms.tsx             → /terms
│   │   ├── Privacy.tsx           → /privacy
│   │   ├── LegalDocumentPage.tsx → (page légale réutilisable)
│   │   └── NotFound.tsx          → /* (404)
│   │
│   ├── components/       ← COMPOSANTS RÉUTILISABLES (60 fichiers)
│   │   ├── auth/         ← Composants de la page de connexion
│   │   ├── pfe/          ← Composants spécifiques à Manager PFE
│   │   ├── ui/           ← 48 composants shadcn/ui (boutons, modales, etc.)
│   │   ├── NavLink.tsx   ← Lien de navigation
│   │   └── ThemeToggle.tsx← Basculer mode sombre/clair
│   │
│   ├── context/          ← DONNÉES PARTAGÉES entre les pages
│   │   └── UserContext.tsx ← Qui est connecté ? (accessible partout)
│   │
│   ├── hooks/            ← LOGIQUE RÉUTILISABLE
│   │   ├── use-mobile.tsx  ← Détecter si l'appareil est mobile
│   │   └── use-toast.ts    ← Afficher des notifications temporaires
│   │
│   └── lib/              ← FONCTIONS UTILITAIRES
│       ├── roles.ts           ← Gestion des rôles et permissions
│       ├── academicStats.ts   ← Calcul des statistiques
│       ├── passwordPolicy.ts  ← Règles de mot de passe
│       ├── searchMatch.ts     ← Algorithme de recherche
│       ├── navBadges.ts       ← Badges de notification dans la nav
│       ├── userDirectory.ts   ← Annuaire des utilisateurs
│       ├── announcementVisibility.ts ← Filtrage des annonces
│       └── utils.ts           ← Utilitaires généraux (cn, etc.)
│
├── public/               ← Fichiers statiques (images, favicon)
├── dist/                 ← Build de production (généré par npm run build)
└── node_modules/         ← Bibliothèques installées (ignoré par Git)
```

---

## 2. Comment React fonctionne dans ce projet

### React = Interface basée sur des composants

Tout dans React est un **composant** — une fonction TypeScript qui retourne du HTML (JSX).

```tsx
// Exemple simple d'un composant React
function BoutonConnexion() {
  const [chargement, setChargement] = useState(false);

  const handleClick = async () => {
    setChargement(true);
    await login();                    // Appel API
    setChargement(false);
  };

  return (
    <button onClick={handleClick} disabled={chargement}>
      {chargement ? "Connexion..." : "Se connecter"}
    </button>
  );
}
```

### SPA — Single Page Application

Manager PFE est une **SPA** (Application à Page Unique). Contrairement à un site web classique où chaque lien charge une nouvelle page HTML, ici :

```
Site classique :
  Cliquer "Équipes" → Navigateur charge /teams.html (rechargement complet)
  Cliquer "Sujets" → Navigateur charge /topics.html (rechargement complet)

Manager PFE (SPA) :
  Cliquer "Équipes" → React change seulement le contenu (pas de rechargement)
  Cliquer "Sujets" → React change seulement le contenu (pas de rechargement)
  → Beaucoup plus rapide et fluide !
```

React Router gère cette navigation sans rechargement.

### Hooks React — Mémoire des composants

Les **hooks** sont des fonctions spéciales qui donnent de la mémoire aux composants :

```tsx
// useState — garder en mémoire une valeur qui peut changer
const [equipes, setEquipes] = useState([]);  // Commence vide
// Quand setEquipes([...]) est appelé → le composant se réaffiche

// useEffect — faire quelque chose quand le composant charge
useEffect(() => {
  // Charger les équipes depuis l'API au démarrage
  fetchFromApi("/teams/").then(data => setEquipes(data));
}, []);  // [] = s'exécute une seule fois au montage

// useContext — accéder aux données globales
const { currentUser } = useContext(UserContext);
```

---

## 3. Le point d'entrée — main.tsx et App.tsx

### `main.tsx` — Ce qui se passe au démarrage

```tsx
// pfe-frontend/src/main.tsx
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import './index.css'

// Trouve l'élément <div id="root"> dans index.html
// Et monte l'application React dedans
createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
```

### `App.tsx` — Toutes les routes

```tsx
// pfe-frontend/src/App.tsx (simplifié)
import { BrowserRouter, Routes, Route } from "react-router-dom";

function App() {
  return (
    <BrowserRouter>           {/* Gestionnaire de navigation */}
      <UserProvider>          {/* Données utilisateur disponibles partout */}
        <Routes>
          <Route path="/"                element={<Index />} />
          <Route path="/sign-up"         element={<SignUp />} />
          <Route path="/dashboard"       element={<Dashboard />} />
          <Route path="/teams"           element={<Teams />} />
          <Route path="/topics"          element={<Topics />} />
          {/* ... 19 autres routes */}
          <Route path="*"               element={<NotFound />} />
        </Routes>
      </UserProvider>
    </BrowserRouter>
  );
}
```

---

## 4. Toutes les pages (23 pages)

### Pages d'authentification (sans connexion requise)

#### `/` — Page de connexion (`Index.tsx`)

**Ce qu'elle fait :**
- Affiche le formulaire de connexion
- Demande : identifiant (email ou code apogée) + mot de passe
- Envoie une requête `POST /api/auth/login/`
- Si succès → sauvegarde le token → redirige vers `/dashboard`
- Si échec → affiche un message d'erreur

**Visible par :** Tout le monde (non connecté)

#### `/sign-up` — Inscription (`SignUp.tsx`)

**Ce qu'elle fait :**
- Affiche le formulaire d'inscription
- Vérifie que l'utilisateur est dans la liste blanche
- Envoie `POST /api/auth/register/`
- Si succès → connecte automatiquement → redirige vers `/dashboard`

**Visible par :** Utilisateurs dans la liste blanche (non encore inscrits)

#### `/forgot-password` — Mot de passe oublié (`ForgotPassword.tsx`)

**Ce qu'elle fait :**
- L'utilisateur entre son email
- Django envoie un email avec un lien de réinitialisation
- Envoie `POST /api/auth/forgot-password/`

#### `/reset-password` — Réinitialiser le mot de passe (`ResetPassword.tsx`)

**Ce qu'elle fait :**
- Reçoit le token de réinitialisation depuis l'URL
- L'utilisateur saisit son nouveau mot de passe
- Envoie `POST /api/auth/reset-password/`

---

### Pages principales (connexion requise)

#### `/dashboard` — Tableau de bord (`dashboard.tsx`)

**Ce qu'elle fait :**
- Page d'accueil après connexion
- Affiche des statistiques globales (nombre d'équipes, sujets, soumissions)
- Affiche les notifications récentes
- Affiche les annonces importantes
- Montre l'étape actuelle de l'année académique

**Données chargées depuis :**
- `GET /api/teams/` — Statistiques des équipes
- `GET /api/topics/` — Statistiques des sujets
- `GET /api/announcements/` — Annonces récentes
- `GET /api/notifications/` — Notifications personnelles
- `GET /api/academic-years/` — Étape actuelle du workflow

**Visible par :** Tous les rôles (contenu adapté selon le rôle)

#### `/departments` — Départements (`departments.tsx`)

**Ce qu'elle fait :**
- Liste tous les départements de l'université
- Permet à l'admin de créer/modifier/supprimer des départements
- Affiche les filières de chaque département

**Données :** `GET/POST/PATCH/DELETE /api/departments/`

**Visible par :** Admin, Chef de Département

#### `/filieres` — Filières (`filieres.tsx`)

**Ce qu'elle fait :**
- Liste toutes les filières
- Chaque filière a : nom, code, département parent
- L'admin peut créer/modifier/supprimer des filières
- Affiche le nombre d'équipes et d'étudiants par filière

**Données :** `GET/POST/PATCH/DELETE /api/filieres/`

**Visible par :** Admin, Chef de Département, Chef de Filière

#### `/teams` — Toutes les équipes (`teams.tsx`)

**Ce qu'elle fait :**
- Liste toutes les équipes PFE
- Filtrable par filière, statut, encadrant
- Affiche pour chaque équipe : membres, sujet, encadrant, statut
- L'admin/Chef de Filière peut affecter des encadrants
- Recherche par nom d'équipe ou membre

**Données :** `GET/PATCH/DELETE /api/teams/`

**Visible par :** Admin, Chef de Filière, Encadrant (ses équipes)

#### `/my-teams` — Mes équipes (`my-teams.tsx`)

**Ce qu'elle fait :**
- Vue personnelle de l'étudiant
- Créer une nouvelle équipe (si l'étape le permet)
- Inviter des membres via leur code apogée
- Voir l'équipe actuelle : membres, sujet choisi, encadrant
- Voir les invitations reçues (accepter/refuser)

**Données :**
- `POST /api/teams/` — Créer une équipe
- `PATCH /api/teams/{id}/` — Modifier (inviter membres)
- `GET /api/teams/?mine=true` — Mes équipes

**Visible par :** Étudiants

#### `/topics` — Sujets PFE (`topics.tsx`)

**Ce qu'elle fait :**
- Liste tous les sujets disponibles
- Proposer un nouveau sujet (étudiants et enseignants)
- Valider/Rejeter les sujets (Chef de Filière, Admin)
- Sélectionner un sujet pour son équipe (FCFS — premier arrivé, premier servi)
- Filtre par statut : proposé, approuvé, pris, rejeté

**Données :** `GET/POST/PATCH/DELETE /api/topics/`

**Visible par :** Tous (selon rôle, certaines actions sont restreintes)

#### `/submissions` — Soumissions (`submissions.tsx`)

**Ce qu'elle fait :**
- Les étudiants soumettent leur rapport final (PDF) et leur lien GitHub
- Upload du fichier PDF
- L'encadrant voit les soumissions de ses équipes
- L'encadrant peut donner un feedback
- L'admin peut valider ou rejeter une soumission
- Suivi des statuts : brouillon, soumis, validé, rejeté

**Données :**
- `POST /api/submissions/` — Créer une soumission
- `PATCH /api/submissions/{id}/` — Modifier/donner feedback

**Visible par :** Étudiants (leurs soumissions), Encadrant, Admin

#### `/defenses` — Soutenances (`defenses.tsx`)

**Ce qu'elle fait :**
- L'admin planifie les soutenances (date, heure, salle, jury)
- Affiche le calendrier des soutenances
- Les étudiants voient leur planning de soutenance
- L'admin saisit les notes finales
- Filtrable par filière et date

**Données :** `GET/POST/PATCH /api/defenses/`

**Visible par :** Tous (étudiants voient leur soutenance, admin gère tout)

#### `/announcements` — Annonces (`announcements.tsx`)

**Ce qu'elle fait :**
- Affiche les annonces publiées
- Le Chef de Département/Filière peut publier des annonces
- Les annonces sont filtrées selon l'audience (tous, étudiants, enseignants, filière spécifique)
- Chaque utilisateur ne voit que les annonces qui le concernent

**Données :** `GET/POST/DELETE /api/announcements/`

**Visible par :** Tous (contenu filtré)

#### `/messages` — Messagerie (`messages.tsx`)

**Ce qu'elle fait :**
- Messagerie interne entre utilisateurs
- Messages directs (1-à-1)
- Messages vers une équipe entière
- Liste des conversations
- Indicateur de messages non lus

**Données :** `GET/POST /api/messages/`

**Visible par :** Tous

#### `/analytics` — Statistiques (`analytics.tsx`)

**Ce qu'elle fait :**
- Tableau de bord statistique avec graphiques (Recharts)
- Répartition des équipes par filière
- Taux de validation des sujets
- Avancement des soumissions
- Distribution des notes de soutenance

**Données :** `GET /api/teams/`, `/api/topics/`, `/api/submissions/`, `/api/defenses/`

**Visible par :** Admin, Chef de Département, Chef de Filière

#### `/academic-year` — Année académique (`academic-year.tsx`)

**Ce qu'elle fait :**
- Gère le workflow de l'année académique (5 étapes)
- L'admin peut avancer/reculer l'étape actuelle
- Chaque étape débloque/bloque certaines fonctionnalités
- Affiche les jalons (milestones) avec dates limites

**Étapes du workflow :**
1. Formation des équipes → étudiants peuvent créer des équipes
2. Sujets → les équipes peuvent proposer/choisir des sujets
3. Développement → suivi des projets
4. Soumissions → upload des rapports
5. Soutenances → planification et notation

**Données :** `GET/PATCH /api/academic-years/`, `GET /api/milestones/`

**Visible par :** Admin

#### `/profile` — Mon profil (`profile.tsx`)

**Ce qu'elle fait :**
- Voir et modifier ses informations personnelles
- Changer sa photo de profil
- Changer son mot de passe
- Voir son rôle et sa filière

**Données :** `GET/PATCH /api/auth/me/`, `POST /api/auth/change-password/`

**Visible par :** Tous (chacun modifie son propre profil)

#### `/users` — Gestion des utilisateurs (`users.tsx`)

**Ce qu'elle fait :**
- Lister tous les utilisateurs du système
- Filtrer par rôle (admin, étudiant, enseignant)
- Modifier le rôle d'un utilisateur
- Voir le profil détaillé d'un utilisateur
- Activer/Désactiver des comptes

**Données :** `GET/PATCH /api/auth/users/`

**Visible par :** Admin uniquement

#### `/admin` — Administration (`admin.tsx`)

**Ce qu'elle fait :**
- Panneau d'administration complet
- Gestion de la liste blanche (ajouter/importer des étudiants)
- Gérer les délais et étapes du workflow
- Statistiques globales du système

**Visible par :** Admin uniquement

---

### Pages secondaires

#### `/terms` — Conditions d'utilisation (`Terms.tsx`)

Affiche les conditions générales d'utilisation de la plateforme.

#### `/privacy` — Politique de confidentialité (`Privacy.tsx`)

Affiche la politique de confidentialité.

#### `*` — Page 404 (`NotFound.tsx`)

Affichée quand l'URL n'existe pas. Propose un bouton pour retourner au dashboard.

---

## 5. Les composants importants

### `DashboardLayout.tsx` — La mise en page principale

C'est le composant le plus important après `App.tsx`. Il constitue **l'enveloppe** de toutes les pages internes (dashboard, teams, topics, etc.) :

```
┌─────────────────────────────────────────────────────┐
│  DashboardLayout                                    │
│                                                     │
│  ┌──────────┐  ┌──────────────────────────────────┐ │
│  │          │  │  HEADER                          │ │
│  │ SIDEBAR  │  │  (Recherche, Notifications, User)│ │
│  │          │  ├──────────────────────────────────┤ │
│  │ - Home   │  │                                  │ │
│  │ - Teams  │  │  CONTENU DE LA PAGE              │ │
│  │ - Topics │  │  (Ce que la page affiche)        │ │
│  │ - ...    │  │                                  │ │
│  │          │  │                                  │ │
│  └──────────┘  └──────────────────────────────────┘ │
└─────────────────────────────────────────────────────┘
```

La sidebar s'adapte selon le rôle de l'utilisateur connecté.

### `SplashScreen.tsx`

Écran de chargement affiché pendant l'initialisation de l'application (vérification du token, chargement des données de base).

### `Modal.tsx`

Composant modal réutilisable pour les formulaires de création/modification.

### `UserProfileModal.tsx`

Modale qui affiche le profil détaillé d'un utilisateur quand on clique sur son nom.

---

## 6. Communication avec le backend (api.ts)

Le fichier `src/api.ts` centralise toutes les communications avec Django :

```typescript
// src/api.ts
export const API_BASE_URL = "http://127.0.0.1:8000/api";

// Fonction principale pour faire des requêtes
export async function fetchFromApi(
  endpoint: string,
  options: RequestInit = {}
) {
  // Récupère le token sauvegardé lors du login
  const token = localStorage.getItem("pfe_token");

  const response = await fetch(`${API_BASE_URL}${endpoint}`, {
    headers: {
      "Content-Type": "application/json",
      // Ajoute le token à chaque requête
      ...(token ? { "Authorization": `Token ${token}` } : {}),
    },
    ...options,
  });

  if (!response.ok) {
    throw new Error(`API Error: ${response.status}`);
  }

  return response.json();
}
```

**Utilisation dans une page :**

```tsx
// Dans pages/teams.tsx
const [teams, setTeams] = useState([]);

useEffect(() => {
  // GET http://localhost:8000/api/teams/
  fetchFromApi("/teams/")
    .then(data => setTeams(data))
    .catch(err => console.error(err));
}, []);
```

---

## 7. Le contexte utilisateur (UserContext)

`src/context/UserContext.tsx` rend les infos de l'utilisateur connecté disponibles partout dans l'app sans passer des props à chaque composant.

```tsx
// Comment accéder à l'utilisateur connecté dans n'importe quelle page
import { useContext } from "react";
import { UserContext } from "@/context/UserContext";

function MaPage() {
  const { currentUser } = useContext(UserContext);

  if (currentUser.role === "Admin") {
    return <div>Vue administrateur</div>;
  }
  return <div>Bienvenue, {currentUser.username}</div>;
}
```

**Ce que UserContext contient :**
- `currentUser` — Données de l'utilisateur connecté (nom, rôle, filière, etc.)
- `setCurrentUser` — Fonction pour mettre à jour les données
- `logout()` — Déconnexion (supprime le token, redirige vers login)

---

## 8. Les utilitaires (lib/)

### `roles.ts` — Gestion des permissions

```typescript
// Vérifie si l'utilisateur peut faire une action
export function canManageTopics(user: User): boolean {
  return user.role === "Admin" ||
         user.responsibilities === "Chef_Filiere";
}

export function isStudent(user: User): boolean {
  return user.role === "Student";
}
```

### `passwordPolicy.ts` — Règles de mot de passe

Définit les règles de sécurité du mot de passe : longueur minimale, majuscules, chiffres, caractères spéciaux.

### `searchMatch.ts` — Recherche

Algorithme de recherche qui trouve des correspondances dans les listes (équipes, sujets, utilisateurs).

### `utils.ts` — Utilitaires généraux

```typescript
import { clsx } from "clsx";
import { twMerge } from "tailwind-merge";

// Fonction cn() — combine des classes CSS Tailwind proprement
export function cn(...inputs) {
  return twMerge(clsx(inputs));
}

// Utilisation :
// <div className={cn("base-class", condition && "extra-class")} />
```

---

## 9. Commandes importantes

### Installer les dépendances (première fois)

```bash
cd pfe-frontend
npm install
```

### Démarrer le serveur de développement

```bash
npm run dev
```

→ Frontend accessible sur **http://localhost:8080**
→ Hot reload : les changements de code s'affichent instantanément

### Builder pour la production

```bash
npm run build
```

→ Génère le dossier `dist/` avec les fichiers optimisés pour la production

### Prévisualiser le build de production

```bash
npm run preview
```

→ Sert le dossier `dist/` sur http://localhost:4173 pour tester

### Lancer les tests

```bash
npm run test
# OU pour mode watch (relance les tests à chaque modification)
npm run test:watch
```

### Vérifier la qualité du code (linting)

```bash
npm run lint
```

---

## 10. Configuration Vite

Le fichier `vite.config.ts` configure le serveur de développement :

```typescript
// vite.config.ts (simplifié)
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react-swc";  // Transpileur rapide (Rust)
import path from "path";

export default defineConfig({
  plugins: [react()],
  server: {
    host: "localhost",
    port: 8080,     // Frontend sur le port 8080
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      // Permet d'écrire : import X from "@/components/..."
      // Au lieu de    : import X from "../../components/..."
    },
  },
});
```

### `package.json` — Les bibliothèques utilisées

```json
{
  "dependencies": {
    "react": "^18.3.1",                    // Bibliothèque UI
    "react-dom": "^18.3.1",               // React pour le navigateur
    "react-router-dom": "^6.26.2",        // Navigation entre pages
    "@tanstack/react-query": "^5.56.2",   // Gestion des requêtes API
    "tailwindcss": "^3.4.11",             // Framework CSS
    "recharts": "^2.12.7",                // Graphiques et charts
    "zod": "^3.23.8",                     // Validation de schémas
    "react-hook-form": "^7.53.0",         // Gestion des formulaires
    "lucide-react": "^0.462.0",           // Icônes SVG
    "date-fns": "^3.6.0",                 // Manipulation de dates
    "sonner": "^1.5.0"                    // Notifications toast
  },
  "devDependencies": {
    "vite": "^5.4.2",                     // Outil de build
    "@vitejs/plugin-react-swc": "^3.5.0", // Plugin React + SWC pour Vite
    "typescript": "^5.5.3",              // Compilateur TypeScript
    "vitest": "^2.0.5",                  // Framework de tests
    "eslint": "^9.9.0"                   // Vérification du code
  }
}
```
