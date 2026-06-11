# Backend — Manager PFE (Django / Python)

Ce fichier explique **tout ce qui concerne le backend** du projet Manager PFE :
- Comment il est organisé
- Comment fonctionne la connexion (login)
- Comment Django et Python travaillent ensemble
- Tous les modèles (tables de base de données)
- Tous les endpoints API
- Comment lancer le backend

---

## Table des matières

1. [Structure du dossier backend](#1-structure-du-dossier-backend)
2. [Comment fonctionne Django ?](#2-comment-fonctionne-django-)
3. [Comment fonctionne le login ?](#3-comment-fonctionne-le-login-)
4. [Les modèles (tables de base de données)](#4-les-modèles-tables-de-base-de-données)
5. [Les endpoints API](#5-les-endpoints-api)
6. [Les sérialiseurs](#6-les-sérialiseurs)
7. [Les migrations](#7-les-migrations)
8. [L'environnement virtuel Python](#8-lenvironnement-virtuel-python)
9. [Commandes importantes](#9-commandes-importantes)
10. [Scripts utilitaires](#10-scripts-utilitaires)

---

## 1. Structure du dossier backend

```
pfe-backend/
│
├── manage.py              ← POINT D'ENTRÉE principal de Django
│                            C'est toujours par lui qu'on commence
│
├── requirements.txt       ← Liste des bibliothèques Python nécessaires
│
├── backend/               ← "Projet" Django (configuration globale)
│   ├── __init__.py        ← Dit à Python que c'est un package
│   ├── settings.py        ← TOUTE la configuration (DB, CORS, etc.)
│   ├── urls.py            ← Routes racines (admin/, api/, media/)
│   ├── wsgi.py            ← Interface serveur de production (Apache/Nginx)
│   └── asgi.py            ← Interface pour WebSockets (futur)
│
├── api/                   ← L'APPLICATION Django (toute la logique)
│   ├── __init__.py
│   ├── models.py          ← Définition des tables en Python
│   ├── views.py           ← Logique CRUD (Create/Read/Update/Delete)
│   ├── auth_views.py      ← Logique de login, inscription, profil
│   ├── serializers.py     ← Conversion Python ↔ JSON
│   ├── urls.py            ← Routes de l'API (/api/...)
│   ├── admin.py           ← Ce qui apparaît dans /admin
│   ├── academic_stats.py  ← Calculs de statistiques
│   ├── tests.py           ← Tests automatiques
│   └── migrations/        ← Historique des modifications de la DB
│       ├── 0001_initial.py
│       ├── 0002_...
│       └── ... (16 migrations au total)
│
├── media/                 ← Fichiers uploadés par les utilisateurs
│   └── submissions/       ← PDFs des rapports soumis
│
├── venv/                  ← Environnement virtuel Python (NE PAS toucher)
│
├── seed.py                ← Remplit la DB avec des données de test
├── import_whitelist.py    ← Importe la liste blanche depuis CSV
├── whitelist_users.csv    ← Exemple de liste blanche
├── topics_sample.csv      ← Exemple de sujets PFE
└── check_api.py           ← Outil de débogage de l'API
```

### Différence entre "projet" et "application" Django

- **`backend/`** = Le **projet** Django → C'est la configuration globale. Il sait que l'application `api` existe.
- **`api/`** = L'**application** Django → C'est là où est toute la logique métier.

Un projet Django peut avoir plusieurs applications. Ici, on n'en a qu'une : `api`.

---

## 2. Comment fonctionne Django ?

### Le cycle complet d'une requête HTTP

Quand le frontend envoie une requête (ex: "GET /api/teams/"), voici ce qui se passe étape par étape :

```
FRONTEND (React)                     BACKEND (Django)
─────────────────────────────────────────────────────────
Envoie :                             Reçoit :
GET http://localhost:8000/api/teams/ ──────────────────►
Authorization: Token abc123                              │
                                                         ▼
                                    backend/urls.py
                                    Voit : /api/ → redirige vers api/urls.py
                                                         │
                                                         ▼
                                    api/urls.py
                                    Voit : /api/teams/ → TeamViewSet
                                                         │
                                                         ▼
                                    api/views.py → TeamViewSet.list()
                                    1. Vérifie le token d'auth
                                    2. Appelle Team.objects.all()
                                    3. Applique les filtres de rôle
                                                         │
                                                         ▼
                                    Django ORM traduit en SQL :
                                    SELECT * FROM api_team WHERE ...
                                                         │
                                                         ▼
                                    MySQL renvoie les données
                                                         │
                                                         ▼
                                    api/serializers.py
                                    Convertit les objets Python en JSON
                                                         │
◄──────────────────────────────── Répond avec JSON:      │
200 OK                              [{id:1, name:"..."}, ...]
[{...}, {...}]
```

### Le fichier `settings.py` — Configuration principale

```python
# pfe-backend/backend/settings.py — Points importants

# Base de données MySQL
DATABASES = {
    'default': {
        'ENGINE': 'django.db.backends.mysql',  # Utiliser MySQL
        'NAME': 'pfe_db',                       # Nom de la base
        'USER': 'root',                         # Utilisateur MySQL
        'PASSWORD': '',                         # Mot de passe (vide pour dev local)
        'HOST': 'localhost',                    # Serveur MySQL (même machine)
        'PORT': '3306',                         # Port MySQL standard
    }
}

# CORS (autoriser le frontend à appeler le backend)
CORS_ALLOW_ALL_ORIGINS = True  # Autorise tous les origines (dev seulement !)

# Authentification par token
REST_FRAMEWORK = {
    'DEFAULT_AUTHENTICATION_CLASSES': [
        'rest_framework.authentication.TokenAuthentication',
        'rest_framework.authentication.SessionAuthentication',
    ],
}

# Médias (fichiers uploadés)
MEDIA_URL = '/media/'
MEDIA_ROOT = BASE_DIR / 'media'
```

---

## 3. Comment fonctionne le login ?

### Vue d'ensemble du système d'authentification

Manager PFE utilise l'**authentification par token** (Token Authentication) de Django REST Framework.

```
┌──────────────────────────────────────────────────────────────────┐
│                   SYSTÈME D'AUTHENTIFICATION                     │
│                                                                  │
│  ÉTAPE 1 : CONNEXION                                             │
│  ───────────────────                                             │
│  Frontend envoie :                                               │
│    POST /api/auth/login/                                         │
│    { "identifier": "MA003", "password": "mon_mot_de_passe" }     │
│                              │                                   │
│                              ▼                                   │
│  Django (auth_views.py) :                                        │
│    1. Reçoit l'identifiant (email OU code apogée)               │
│    2. Cherche l'utilisateur dans la DB                           │
│    3. Vérifie le mot de passe (hashé avec PBKDF2)               │
│    4. Génère un TOKEN unique (chaîne aléatoire de 40 chars)     │
│    5. Renvoie : { "token": "abc123...", "user": {...} }          │
│                              │                                   │
│  Frontend :                                                      │
│    Sauvegarde le token dans localStorage                         │
│    localStorage.setItem("pfe_token", "abc123...")                │
│                                                                  │
│  ÉTAPE 2 : REQUÊTES SUIVANTES                                    │
│  ─────────────────────────────                                   │
│  Frontend ajoute le token à chaque requête :                     │
│    GET /api/teams/                                               │
│    Authorization: Token abc123...                                │
│                              │                                   │
│  Django :                                                        │
│    1. Lit le token dans le header Authorization                  │
│    2. Cherche le token dans la table authtoken_token             │
│    3. Trouve l'utilisateur associé                               │
│    4. Autorise (ou non) selon ses permissions                    │
│                                                                  │
│  ÉTAPE 3 : DÉCONNEXION                                           │
│  ──────────────────────                                          │
│  Frontend supprime le token du localStorage                      │
│  localStorage.removeItem("pfe_token")                            │
└──────────────────────────────────────────────────────────────────┘
```

### Différence d'identifiant selon le rôle

```python
# Dans auth_views.py — Logique de login
def login(request):
    identifier = request.data.get('identifier')  # Email ou code apogée
    password = request.data.get('password')

    # Chercher par email (enseignants, admins)
    user = User.objects.filter(email=identifier).first()

    # Si pas trouvé, chercher par code apogée (étudiants)
    if not user:
        profile = UserProfile.objects.filter(code_apogee=identifier).first()
        if profile:
            user = profile.user

    # Vérifier le mot de passe
    if user and user.check_password(password):
        token, _ = Token.objects.get_or_create(user=user)
        return Response({'token': token.key, 'user': ...})
    else:
        return Response({'error': 'Identifiants incorrects'}, status=401)
```

### Liste blanche (Whitelist)

Les étudiants ne peuvent pas s'inscrire librement. L'administrateur doit d'abord les ajouter à la liste blanche via :
- L'interface admin (`/admin`)
- Import CSV avec `import_whitelist.py`
- L'endpoint API `/api/auth/whitelist/`

```python
# Modèle WhitelistedUser
class WhitelistedUser(models.Model):
    email = models.EmailField(blank=True)        # Pour enseignants
    code_apogee = models.CharField(blank=True)   # Pour étudiants
    role = models.CharField(...)                 # 'student' ou 'teacher'
```

---

## 4. Les modèles (tables de base de données)

Les modèles sont définis dans `api/models.py`. Chaque classe Python = une table MySQL.

### UserProfile — Profil utilisateur

```
Table : api_userprofile
```

| Champ | Type | Description |
|-------|------|-------------|
| `user` | OneToOne → auth_user | Lien vers le compte Django |
| `role` | CharField | `Admin`, `Student`, `Teacher` |
| `department` | CharField | Nom du département |
| `phone` | CharField | Téléphone |
| `bio` | TextField | Biographie |
| `avatar` | ImageField | Photo de profil |
| `code_apogee` | CharField | Code étudiant (identifiant login) |
| `responsibilities` | CharField | `Chef_Filiere`, `Chef_Departement` |
| `filiere` | CharField | Filière de l'étudiant |

### Filiere — Filière académique

```
Table : api_filiere
```

| Champ | Type | Description |
|-------|------|-------------|
| `name` | CharField | Nom (ex: "Génie Informatique") |
| `code` | CharField | Code court (ex: "GI") |
| `department` | CharField | Département parent |

### Team — Équipe PFE

```
Table : api_team
```

| Champ | Type | Description |
|-------|------|-------------|
| `name` | CharField | Nom de l'équipe |
| `members` | JSONField | Liste des IDs des membres |
| `topic` | ForeignKey → Topic | Sujet assigné |
| `encadrant` | ForeignKey → User | Encadrant assigné |
| `filiere` | CharField | Filière de l'équipe |
| `repo_url` | URLField | Lien GitHub |
| `created_at` | DateTimeField | Date de création |

### Topic — Sujet PFE

```
Table : api_topic
```

| Champ | Type | Description |
|-------|------|-------------|
| `title` | CharField | Titre du sujet |
| `description` | TextField | Description complète |
| `proposer` | ForeignKey → User | Qui a proposé |
| `status` | CharField | `proposed`, `approved`, `rejected`, `taken` |
| `assigned_team` | ForeignKey → Team | Équipe qui a pris le sujet |
| `filiere` | CharField | Filière cible |
| `is_hidden` | BooleanField | Masquer des étudiants |

### Submission — Soumission de rapport

```
Table : api_submission
```

| Champ | Type | Description |
|-------|------|-------------|
| `team` | ForeignKey → Team | Équipe qui soumet |
| `title` | CharField | Titre du rapport |
| `file` | FileField | Fichier PDF uploadé |
| `github_link` | URLField | Lien dépôt de code |
| `status` | CharField | `draft`, `submitted`, `validated`, `rejected` |
| `feedback` | TextField | Commentaires de l'encadrant |
| `submitted_at` | DateTimeField | Date de soumission |

### Defense — Soutenance

```
Table : api_defense
```

| Champ | Type | Description |
|-------|------|-------------|
| `team` | ForeignKey → Team | Équipe qui soutient |
| `date` | DateTimeField | Date et heure |
| `room` | CharField | Salle |
| `jury` | JSONField | Liste des membres du jury |
| `grade` | DecimalField | Note finale |
| `status` | CharField | `scheduled`, `completed` |

### Department — Département

```
Table : api_department
```

| Champ | Type | Description |
|-------|------|-------------|
| `name` | CharField | Nom du département |
| `code` | CharField | Code |
| `color` | CharField | Couleur d'accent (UI) |

### Announcement — Annonce

```
Table : api_announcement
```

| Champ | Type | Description |
|-------|------|-------------|
| `title` | CharField | Titre |
| `content` | TextField | Contenu |
| `author` | ForeignKey → User | Auteur |
| `audience` | CharField | `all`, `students`, `teachers`, `filiere:GI` |
| `created_at` | DateTimeField | Date de publication |

### AcademicYear — Année académique

```
Table : api_academicyear
```

| Champ | Type | Description |
|-------|------|-------------|
| `year` | CharField | Ex: "2025-2026" |
| `current_step` | IntegerField | Étape actuelle du workflow (1 à 5) |

**Les 5 étapes du workflow :**
1. Formation des équipes
2. Proposition et sélection des sujets
3. Développement et suivi
4. Soumission des livrables
5. Soutenances

### Message — Message interne

```
Table : api_message
```

| Champ | Type | Description |
|-------|------|-------------|
| `sender` | ForeignKey → User | Expéditeur |
| `receiver` | ForeignKey → User | Destinataire (optionnel) |
| `team` | ForeignKey → Team | Équipe cible (optionnel) |
| `content` | TextField | Contenu |
| `is_read` | BooleanField | Lu ou non |
| `created_at` | DateTimeField | Date d'envoi |

### WhitelistedUser — Liste blanche

```
Table : api_whitelisteduser
```

| Champ | Type | Description |
|-------|------|-------------|
| `email` | EmailField | Email (pour enseignants) |
| `code_apogee` | CharField | Code apogée (pour étudiants) |
| `role` | CharField | `student` ou `teacher` |
| `first_name` | CharField | Prénom |
| `last_name` | CharField | Nom |

### Notification — Notification

```
Table : api_notification
```

| Champ | Type | Description |
|-------|------|-------------|
| `user` | ForeignKey → User | Destinataire |
| `title` | CharField | Titre |
| `message` | TextField | Corps |
| `is_read` | BooleanField | Lu ou non |
| `created_at` | DateTimeField | Date |

---

## 5. Les endpoints API

Toutes les routes commencent par `http://localhost:8000/api/`

### Authentification (`/api/auth/`)

| Méthode | URL | Description |
|---------|-----|-------------|
| `POST` | `/api/auth/login/` | Se connecter (retourne un token) |
| `POST` | `/api/auth/register/` | S'inscrire (utilisateurs de la liste blanche) |
| `GET` | `/api/auth/me/` | Voir son propre profil |
| `PATCH` | `/api/auth/profile/` | Modifier son profil |
| `POST` | `/api/auth/change-password/` | Changer son mot de passe |
| `POST` | `/api/auth/forgot-password/` | Demander réinitialisation par email |
| `POST` | `/api/auth/reset-password/` | Réinitialiser avec le lien reçu |
| `GET` | `/api/auth/users/` | Lister tous les utilisateurs (admin) |
| `GET/POST` | `/api/auth/whitelist/` | Voir/ajouter à la liste blanche |
| `POST` | `/api/auth/whitelist/import/` | Importer liste blanche depuis CSV |

### Ressources principales (CRUD)

Pour chaque ressource, Django REST Framework génère automatiquement :

| Méthode | URL | Action |
|---------|-----|--------|
| `GET` | `/api/teams/` | Lister toutes les équipes |
| `POST` | `/api/teams/` | Créer une équipe |
| `GET` | `/api/teams/1/` | Voir l'équipe #1 |
| `PATCH` | `/api/teams/1/` | Modifier l'équipe #1 |
| `DELETE` | `/api/teams/1/` | Supprimer l'équipe #1 |

Les ressources disponibles :

| Resource | URL de base |
|----------|-------------|
| Filières | `/api/filieres/` |
| Équipes | `/api/teams/` |
| Sujets | `/api/topics/` |
| Soumissions | `/api/submissions/` |
| Soutenances | `/api/defenses/` |
| Départements | `/api/departments/` |
| Annonces | `/api/announcements/` |
| Années académiques | `/api/academic-years/` |
| Messages | `/api/messages/` |
| Notifications | `/api/notifications/` |
| Jalons | `/api/milestones/` |

### Import de sujets

| Méthode | URL | Description |
|---------|-----|-------------|
| `POST` | `/api/topics/import/` | Importer des sujets depuis un fichier CSV |

### Format des requêtes

```bash
# Exemple : Se connecter
curl -X POST http://localhost:8000/api/auth/login/ \
  -H "Content-Type: application/json" \
  -d '{"identifier": "MA003", "password": "monmotdepasse"}'

# Réponse :
# { "token": "abc123...", "user": { "id": 1, "username": "..." } }

# Exemple : Lister les équipes (avec token)
curl http://localhost:8000/api/teams/ \
  -H "Authorization: Token abc123..."
```

---

## 6. Les sérialiseurs

Le fichier `api/serializers.py` convertit les objets Python (modèles Django) en JSON et vice-versa.

```python
# Exemple de sérialiseur
class TeamSerializer(serializers.ModelSerializer):
    class Meta:
        model = Team           # Quel modèle sérialiser
        fields = '__all__'     # Tous les champs

# Utilisation dans une vue
teams = Team.objects.all()
serializer = TeamSerializer(teams, many=True)
return Response(serializer.data)
# Renvoie : [{"id": 1, "name": "Team Alpha", ...}, ...]
```

---

## 7. Les migrations

Les migrations sont des fichiers Python dans `api/migrations/` qui décrivent l'évolution de la base de données.

```
migrations/
├── 0001_initial.py          ← Création initiale de toutes les tables
├── 0002_announcement_...    ← Ajout du modèle Announcement
├── 0003_department.py       ← Ajout du modèle Department
├── 0004_userprofile_...     ← Modification de UserProfile
├── ...
└── 0016_...                 ← Dernière modification
```

**Commandes de migration :**

```bash
# Voir quelles migrations existent et lesquelles sont appliquées
./venv/bin/python manage.py showmigrations

# Créer de nouvelles migrations (après modification de models.py)
./venv/bin/python manage.py makemigrations

# Appliquer les migrations à la base de données
./venv/bin/python manage.py migrate
```

---

## 8. L'environnement virtuel Python

### Qu'est-ce qu'un environnement virtuel ?

Un environnement virtuel (`venv`) est un dossier qui contient une **copie isolée de Python** avec ses propres bibliothèques. Cela évite les conflits entre différents projets.

```
Sans venv (problématique) :
├── Projet A nécessite Django 4.0
└── Projet B nécessite Django 6.0
    → CONFLIT ! Impossible d'avoir les deux

Avec venv (solution) :
├── Projet A → son propre venv/ avec Django 4.0
└── Projet B → son propre venv/ avec Django 6.0
    → Pas de conflit, chaque projet est isolé
```

### Contenu de `requirements.txt`

```
asgiref==3.11.1           # Utilitaires async pour Django
Django==6.0.4             # Framework web Python
django-cors-headers==4.9.0# Gestion des CORS (permettre l'accès depuis React)
djangorestframework==3.17.1# Extension pour créer des API REST
PyMySQL==1.1.2            # Connecteur Python → MySQL
sqlparse==0.5.5           # Formateur SQL (utilisé par Django)
```

### Commandes de l'environnement virtuel

```bash
# Créer l'environnement virtuel (première fois seulement)
python3 -m venv venv

# Activer l'environnement virtuel
source venv/bin/activate      # Linux / Mac
# OU
venv\Scripts\activate          # Windows

# Vérifier que le venv est actif (le prompt change)
# Avant : user@machine:~$
# Après  : (venv) user@machine:~$

# Installer les dépendances
pip install -r requirements.txt

# Désactiver le venv
deactivate
```

---

## 9. Commandes importantes

### Démarrer le serveur Django

```bash
# 1. Aller dans le dossier backend
cd pfe-backend

# 2. Activer le venv
source venv/bin/activate

# 3. Appliquer les migrations (si nouvelles)
./venv/bin/python manage.py migrate

# 4. Démarrer le serveur
./venv/bin/python manage.py runserver
# Le serveur écoute sur http://localhost:8000

# Pour un port différent
./venv/bin/python manage.py runserver 8001
```

### Créer un super-utilisateur (admin)

```bash
./venv/bin/python manage.py createsuperuser
# Vous serez invité à saisir : username, email, password
# Puis accédez à http://localhost:8000/admin
```

### Vider et remplir la base de données

```bash
# Supprimer toutes les données (garder la structure)
./venv/bin/python manage.py flush

# Remplir avec des données de test
./venv/bin/python manage.py shell < seed.py
# OU directement
python seed.py
```

### Débogage de l'API

```bash
# Vérifier que l'API répond correctement
python check_api.py
```

---

## 10. Scripts utilitaires

### `seed.py` — Données de test

Ce script crée des données fictives pour tester l'application :
- Départements et filières
- Équipes d'étudiants
- Sujets PFE
- Soumissions et soutenances

```bash
python seed.py
```

### `import_whitelist.py` — Import de la liste blanche

Importe les utilisateurs autorisés depuis `whitelist_users.csv` :

```bash
python import_whitelist.py
```

Format du CSV (`whitelist_users.csv`) :
```csv
email,code_apogee,role,first_name,last_name
,MA003,student,Mohamed Amine,Asselgui
,SE004,student,Saad,Elhor
prof.dupont@estfbs.ma,,teacher,Ahmed,Dupont
```

### `check_api.py` — Vérification de l'API

```bash
python check_api.py
# Teste les endpoints principaux et affiche les résultats
```
