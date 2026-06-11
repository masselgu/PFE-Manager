# Guide d'Installation et de Démarrage — Manager PFE

Ce guide explique **chaque commande mot par mot** pour installer et lancer le projet Manager PFE sur votre machine.

---

## Table des matières

1. [Prérequis à installer](#1-prérequis-à-installer)
2. [Étape 1 — Démarrer MySQL avec XAMPP](#2-étape-1--démarrer-mysql-avec-xampp)
3. [Étape 2 — Préparer le backend Python/Django](#3-étape-2--préparer-le-backend-pythondjango)
4. [Étape 3 — Démarrer le frontend React](#4-étape-3--démarrer-le-frontend-react)
5. [Premier lancement — Données initiales](#5-premier-lancement--données-initiales)
6. [Vérification — Tout fonctionne ?](#6-vérification--tout-fonctionne-)
7. [Commandes du quotidien](#7-commandes-du-quotidien)
8. [Résolution de problèmes fréquents](#8-résolution-de-problèmes-fréquents)

---

## 1. Prérequis à installer

Avant de commencer, vous devez avoir installé ces logiciels sur votre machine.

### XAMPP (pour MySQL)

**Qu'est-ce que XAMPP ?**
XAMPP est un pack qui installe Apache (serveur web), MySQL (base de données) et PHP ensemble. Nous avons seulement besoin de MySQL.

**Télécharger :** https://www.apachefriends.org/

**Vérifier l'installation :**
```bash
mysql --version
# Doit afficher : mysql  Ver 8.x.x ...
```

### Python 3.12

**Télécharger :** https://www.python.org/downloads/

**Vérifier l'installation :**
```bash
python3 --version
# Doit afficher : Python 3.12.x

pip3 --version
# Doit afficher : pip 24.x.x from ... (python 3.12)
```

### Node.js 22

**Télécharger :** https://nodejs.org/

**Vérifier l'installation :**
```bash
node --version
# Doit afficher : v22.x.x

npm --version
# Doit afficher : 10.x.x
```

---

## 2. Étape 1 — Démarrer MySQL avec XAMPP

### Sur Linux

```bash
# Démarrer MySQL avec XAMPP
sudo /opt/lampp/lampp startmysql
```

**Explication mot par mot :**
- `sudo` → Exécuter en tant qu'administrateur (root) car XAMPP nécessite des droits élevés
- `/opt/lampp/lampp` → Chemin vers l'outil de contrôle de XAMPP (installé dans /opt/lampp/)
- `startmysql` → L'action : démarrer uniquement MySQL (pas Apache)

### Sur Windows

Ouvrir XAMPP Control Panel → Cliquer le bouton **Start** à côté de **MySQL**

### Vérifier que MySQL est démarré

```bash
mysql -u root -e "SHOW DATABASES;"
```

**Explication mot par mot :**
- `mysql` → Le programme client MySQL (pour se connecter à MySQL)
- `-u root` → (`-u` = user) Se connecter avec l'utilisateur "root" (super-admin MySQL)
- `-e "SHOW DATABASES;"` → (`-e` = execute) Exécuter cette commande SQL et afficher le résultat

Si MySQL fonctionne, vous verrez une liste de bases de données.

### Créer la base de données `pfe_db`

```bash
mysql -u root -e "CREATE DATABASE IF NOT EXISTS pfe_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

**Explication mot par mot :**
- `CREATE DATABASE` → Commande SQL : créer une nouvelle base de données
- `IF NOT EXISTS` → Ne rien faire si la base existe déjà (évite les erreurs)
- `pfe_db` → Le nom de notre base de données
- `CHARACTER SET utf8mb4` → Encodage qui supporte tous les caractères (français, arabe, emojis)
- `COLLATE utf8mb4_unicode_ci` → Règles de tri (insensible à la casse)

---

## 3. Étape 2 — Préparer le backend Python/Django

### 3.1 — Naviguer vers le dossier backend

```bash
cd pfe-backend
```

**Explication mot par mot :**
- `cd` → "Change Directory" — changer de dossier
- `pfe-backend` → Le nom du dossier vers lequel aller

**Vérifier qu'on est au bon endroit :**
```bash
ls
# Doit afficher : api/  backend/  manage.py  requirements.txt  venv/  ...
```

**Explication :**
- `ls` → "List" — afficher le contenu du dossier actuel

### 3.2 — Créer l'environnement virtuel Python (si pas encore fait)

```bash
python3 -m venv venv
```

**Explication mot par mot :**
- `python3` → Utiliser Python version 3
- `-m` → Exécuter un module Python (comme un plugin)
- `venv` → Le nom du module à exécuter (le gestionnaire d'environnements virtuels)
- `venv` (deuxième) → Le NOM du dossier où créer l'environnement virtuel

> **Note :** Cette commande crée un dossier `venv/` qui contient une copie isolée de Python.

### 3.3 — Activer l'environnement virtuel

```bash
# Sur Linux / Mac :
source venv/bin/activate

# Sur Windows :
venv\Scripts\activate
```

**Explication mot par mot (Linux) :**
- `source` → Exécuter le script dans le shell actuel (pas dans un nouveau processus)
- `venv/bin/activate` → Le script qui configure les variables d'environnement pour utiliser notre venv

**Comment savoir si le venv est activé ?**
Votre terminal affichera `(venv)` au début de la ligne :
```
Avant : user@machine:~/pfe-backend$
Après  : (venv) user@machine:~/pfe-backend$
```

### 3.4 — Installer les dépendances Python

```bash
pip install -r requirements.txt
```

**Explication mot par mot :**
- `pip` → Le gestionnaire de packages Python (Pip Installs Packages)
- `install` → L'action : installer des packages
- `-r` → (`-r` = requirements) Lire la liste depuis un fichier
- `requirements.txt` → Le fichier qui contient la liste des packages à installer

**Ce que cette commande installe :**
```
Django==6.0.4              ← Le framework web
djangorestframework==3.17.1 ← Extension pour les API REST
PyMySQL==1.1.2              ← Connecteur Python ↔ MySQL
django-cors-headers==4.9.0  ← Autorise le frontend à appeler le backend
```

### 3.5 — Appliquer les migrations (créer les tables)

```bash
./venv/bin/python manage.py migrate
```

**Explication mot par mot :**
- `python` → Utiliser Python (le venv est actif, donc c'est le Python du venv)
- `manage.py` → Le fichier de commandes Django (le "couteau suisse")
- `migrate` → La commande : appliquer toutes les migrations (créer/modifier les tables MySQL)

**Ce que ça fait :**
Django lit les fichiers dans `api/migrations/` et crée toutes les tables dans `pfe_db`.

**Vous verrez quelque chose comme :**
```
Operations to perform:
  Apply all migrations: admin, api, auth, authtoken, contenttypes, sessions
Running migrations:
  Applying contenttypes.0001_initial... OK
  Applying auth.0001_initial... OK
  Applying api.0001_initial... OK
  ...
  Applying api.0016_....... OK
```

### 3.6 — Créer un compte administrateur

```bash
./venv/bin/python manage.py createsuperuser
```

**Explication mot par mot :**
- `./venv/bin/python manage.py` → Lancer une commande Django
- `createsuperuser` → Créer un super-utilisateur (administrateur avec accès total)

**Vous serez invité à saisir :**
```
Username: admin
Email address: asselguiamin94@gmail.com
Password: ********
Password (again): ********
Superuser created successfully.
```

### 3.7 — Démarrer le serveur Django

```bash
./venv/bin/python manage.py runserver
```

**Explication mot par mot :**
- `python` → Utiliser Python
- `manage.py` → Fichier de commandes Django
- `runserver` → La commande : lancer le serveur web de développement

**Ce que vous verrez :**
```
Watching for file changes with StatReloader
Performing system checks...

System check identified no issues (0 silenced).
June 07, 2026 - 16:00:00
Django version 6.0.4, using settings 'backend.settings'
Starting development server at http://127.0.0.1:8000/
Quit the server with CONTROL-C.
```

**Le serveur est maintenant accessible sur :** `http://localhost:8000`

> **Pour l'arrêter :** Appuyer sur `CTRL + C`

---

## 4. Étape 3 — Démarrer le frontend React

**Ouvrir un NOUVEAU terminal** (gardez le backend qui tourne dans l'autre).

### 4.1 — Naviguer vers le dossier frontend

```bash
cd pfe-frontend
```

**Explication :** Même logique que pour le backend — aller dans le bon dossier.

### 4.2 — Installer les dépendances JavaScript (première fois seulement)

```bash
npm install
```

**Explication mot par mot :**
- `npm` → Node Package Manager — le gestionnaire de packages JavaScript
- `install` → Lire `package.json` et installer toutes les bibliothèques listées

**Ce que ça fait :**
Télécharge et installe toutes les bibliothèques dans `node_modules/` (React, Tailwind, etc.)

> **Note :** La première fois, cela peut prendre 2-5 minutes et créer ~200MB de fichiers dans `node_modules/`. C'est normal.

### 4.3 — Démarrer le serveur de développement React

```bash
npm run dev
```

**Explication mot par mot :**
- `npm` → Le gestionnaire de packages Node.js
- `run` → Exécuter un script défini dans `package.json`
- `dev` → Le nom du script à exécuter (défini dans `package.json` → `"scripts": { "dev": "vite" }`)

**Ce que fait cette commande en coulisses :**
1. Lance **Vite** (le serveur de développement)
2. Vite scanne tous les fichiers TypeScript/TSX
3. Vite transpile TypeScript → JavaScript à la volée
4. Vite démarre un serveur HTTP sur le port 8080
5. Vite active le "hot reload" (rechargement automatique à chaque modification)

**Ce que vous verrez :**
```
  VITE v5.x.x  ready in 500 ms

  ➜  Local:   http://localhost:8080/
  ➜  Network: use --host to expose
```

**Le frontend est maintenant accessible sur :** `http://localhost:8080`

---

## 5. Premier lancement — Données initiales

### Option A : Remplir avec des données de test

```bash
# Dans pfe-backend/ avec le venv activé
python seed.py
```

**Explication :**
- `python seed.py` → Exécuter le script `seed.py` qui crée automatiquement :
  - Des départements et filières
  - Des équipes d'étudiants fictives
  - Des sujets PFE
  - Des soumissions et soutenances

### Option B : Importer la liste blanche des étudiants

```bash
# Préparer le fichier CSV whitelist_users.csv avec vos données
python import_whitelist.py
```

**Format du fichier `whitelist_users.csv` :**
```csv
email,code_apogee,role,first_name,last_name
,MA003,student,Mohamed Amine,Asselgui
,SE004,student,Saad,Elhor
prof@estfbs.ma,,teacher,Ahmed,Prof
```

**Explication des colonnes :**
- `email` → Pour les enseignants (identifiant de connexion)
- `code_apogee` → Pour les étudiants (identifiant de connexion)
- `role` → `student` ou `teacher`
- `first_name`, `last_name` → Prénom et nom

### Option C : Utiliser l'interface d'administration Django

1. Aller sur `http://localhost:8000/admin`
2. Se connecter avec le superuser créé à l'étape 3.6
3. Aller dans "Whitelisted users" → Ajouter des utilisateurs

---

## 6. Vérification — Tout fonctionne ?

### Checklist

```
[ ] XAMPP MySQL est démarré (port 3306)
[ ] ./venv/bin/python manage.py runserver tourne (http://localhost:8000)
[ ] npm run dev tourne (http://localhost:8080)
```

### Tester le backend

```bash
# Test rapide depuis le terminal
curl http://localhost:8000/api/
# Doit retourner une liste des endpoints disponibles

# OU ouvrir dans le navigateur
http://localhost:8000/admin/   → Interface d'administration Django
```

**Explication de `curl` :**
- `curl` → Un outil en ligne de commande pour faire des requêtes HTTP
- `http://localhost:8000/api/` → L'URL à appeler

### Tester le frontend

Ouvrir `http://localhost:8080` dans le navigateur.
Vous devez voir la page de connexion de Manager PFE.

### Se connecter pour la première fois

Si vous avez utilisé `seed.py`, des comptes de test ont été créés.

Sinon, connectez-vous avec le superuser :
- **Identifiant :** email du superuser (ex: `asselguiamin94@gmail.com`)
- **Mot de passe :** celui que vous avez saisi lors du `createsuperuser`

---

## 7. Commandes du quotidien

### Chaque jour pour démarrer le projet

**Terminal 1 — Backend :**
```bash
cd pfe-backend
source venv/bin/activate   # Activer le venv
./venv/bin/python manage.py runserver # Démarrer Django
```

**Terminal 2 — Frontend :**
```bash
cd pfe-frontend
npm run dev                # Démarrer React
```

### Après modification des modèles (`models.py`)

```bash
# 1. Créer une nouvelle migration
./venv/bin/python manage.py makemigrations

# Explication :
# ./venv/bin/python manage.py → Lancer commande Django
# makemigrations → Détecter les changements dans models.py
#                  et créer un nouveau fichier de migration

# 2. Appliquer la migration
./venv/bin/python manage.py migrate
```

### Voir les migrations disponibles

```bash
./venv/bin/python manage.py showmigrations

# Explication :
# showmigrations → Afficher toutes les migrations et leur statut
# [X] = appliquée
# [ ] = pas encore appliquée
```

### Accéder au shell Python/Django interactif

```bash
./venv/bin/python manage.py shell

# Explication :
# shell → Ouvrir un interpréteur Python interactif
#         avec Django préchargé (modèles accessibles directement)

# Dans le shell, vous pouvez faire :
>>> from api.models import Team
>>> Team.objects.count()
>>> exit()
```

### Vider la base de données

```bash
./venv/bin/python manage.py flush

# Explication :
# flush → Supprimer TOUTES les données
#         Garder la structure (tables vides)
# ⚠️ ATTENTION : irréversible !
```

### Builder le frontend pour la production

```bash
cd pfe-frontend
npm run build

# Explication :
# npm run build → Exécuter le script "build" de package.json
#                 → Vite transpile et optimise tout
#                 → Génère le dossier dist/ avec les fichiers finaux
```

### Voir les dépendances Python installées

```bash
pip list

# Explication :
# pip list → Afficher tous les packages installés dans le venv actif
```

### Mettre à jour `requirements.txt` après ajout d'un package

```bash
pip freeze > requirements.txt

# Explication :
# pip freeze → Lister tous les packages avec leurs versions exactes
# > → Rediriger la sortie vers un fichier (au lieu de l'afficher à l'écran)
# requirements.txt → Le fichier de destination
```

---

## 8. Résolution de problèmes fréquents

### Problème : `./venv/bin/python manage.py migrate` — Erreur de connexion MySQL

**Erreur :**
```
django.db.utils.OperationalError: (2003, "Can't connect to MySQL server on 'localhost'")
```

**Solutions :**
```bash
# 1. Vérifier que XAMPP MySQL est démarré
sudo /opt/lampp/lampp statusmysql
# OU relancer MySQL :
sudo /opt/lampp/lampp startmysql

# 2. Vérifier que la base de données existe
mysql -u root -e "SHOW DATABASES;"
mysql -u root -e "CREATE DATABASE IF NOT EXISTS pfe_db;"
```

### Problème : `(venv) $ python` mais erreur `ModuleNotFoundError: No module named 'django'`

**Cause :** Le venv n'est pas activé ou les dépendances ne sont pas installées.

**Solutions :**
```bash
# Vérifier que le venv est bien activé (doit afficher (venv) au début)
source venv/bin/activate

# Réinstaller les dépendances
pip install -r requirements.txt
```

### Problème : `npm run dev` → `Error: Cannot find module`

**Cause :** Les dépendances JavaScript ne sont pas installées.

**Solution :**
```bash
cd pfe-frontend
npm install           # Installer les dépendances
npm run dev           # Relancer
```

### Problème : Le frontend affiche "Network Error" quand il essaie de se connecter

**Cause :** Le backend Django n'est pas démarré ou tourne sur un port différent.

**Vérifications :**
```bash
# 1. Vérifier que Django tourne
curl http://localhost:8000/api/
# Si erreur "Connection refused" → Django n'est pas démarré

# 2. Démarrer Django
cd pfe-backend
source venv/bin/activate
./venv/bin/python manage.py runserver
```

### Problème : `./venv/bin/python manage.py runserver` → `Error: Port 8000 is already in use`

**Solution :**
```bash
# Option 1 : Trouver et tuer le processus qui utilise le port 8000
sudo lsof -i :8000        # Trouver le PID du processus
sudo kill -9 <PID>        # Tuer le processus

# Option 2 : Utiliser un autre port
./venv/bin/python manage.py runserver 8001
# Puis mettre à jour src/api.ts :
# export const API_BASE_URL = "http://127.0.0.1:8001/api";
```

**Explication :**
- `lsof` → "List Open Files" — Affiche les processus qui utilisent des ports
- `-i :8000` → Filtrer sur le port 8000
- `kill -9 <PID>` → Terminer immédiatement le processus avec cet ID
- `-9` → Signal SIGKILL (force la fermeture, sans possibilité d'ignorer)

### Problème : Après `npm install`, `npm run dev` affiche une erreur de version

**Solution :**
```bash
# Vérifier la version de Node.js
node --version
# Doit être 22.x.x

# Si vous avez nvm (Node Version Manager) :
nvm use 22
```

---

## Résumé des ports utilisés

| Service | Port | URL |
|---------|------|-----|
| MySQL | 3306 | (pas d'URL, accès direct) |
| Django (Backend) | 8000 | http://localhost:8000 |
| Django Admin | 8000 | http://localhost:8000/admin |
| React (Frontend) | 8080 | http://localhost:8080 |

---

## Résumé des fichiers de configuration

| Fichier | Ce qu'il configure |
|---------|-------------------|
| `pfe-backend/backend/settings.py` | Base de données, CORS, médias, auth |
| `pfe-manager/vite.config.ts` | Port du serveur (8080), alias `@` |
| `pfe-frontend/src/api.ts` | URL du backend (http://127.0.0.1:8000/api) |
| `pfe-manager/tailwind.config.ts` | Design system (couleurs, typographie) |
| `pfe-manager/tsconfig.json` | Options du compilateur TypeScript |
