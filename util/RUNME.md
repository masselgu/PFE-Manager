# Comment lancer Manager PFE — Guide complet

> Toutes les commandes expliquées **mot par mot**

---

## Les commandes pour lancer le projet (copier-coller)

### Terminal 1 — MySQL + Backend

```bash
sudo /opt/lampp/lampp startmysql
cd /home/masselgu/pfe-manager/pfe-backend
source venv/bin/activate
./venv/bin/python manage.py migrate
./venv/bin/python manage.py runserver
```

### Terminal 2 — Frontend (ouvrir un NOUVEAU terminal)

```bash
cd /home/masselgu/pfe-manager/pfe-frontend
npm run dev
```

### Ouvrir le navigateur

→ **http://localhost:8080**

---

## Explication de chaque commande mot par mot

---

### `sudo /opt/lampp/lampp startmysql`

| Mot | Signification |
|-----|---------------|
| `sudo` | **Super User DO** — Exécuter la commande avec les droits administrateur (root). Demande votre mot de passe Linux. |
| `/opt/lampp/lampp` | Le chemin vers le programme de contrôle de XAMPP. `/opt/` est le dossier des logiciels optionnels. `lampp` est l'outil de gestion XAMPP. |
| `startmysql` | L'action à effectuer : démarrer uniquement MySQL (pas Apache). |

**Ce que ça fait :** Démarre le serveur de base de données MySQL sur le port 3306. Sans MySQL, Django ne peut pas lire ni écrire les données.

**Si erreur PID :** Taper d'abord :
```bash
sudo rm -f /opt/lampp/var/mysql/Driwch.pid
sudo /opt/lampp/lampp startmysql
```

---

### `cd /home/masselgu/pfe-manager/pfe-backend`

| Mot | Signification |
|-----|---------------|
| `cd` | **Change Directory** — Changer de dossier courant. |
| `/home/masselgu/` | Votre dossier personnel (home). |
| `pfe-manager/` | Le dossier racine du projet. |
| `pfe-backend/` | Le sous-dossier qui contient tout le code Python/Django. |

**Ce que ça fait :** Naviguer dans le dossier du backend. Vous devez être dans ce dossier pour que les commandes Django fonctionnent.

**Vérification :** Après cette commande, votre terminal affiche :
```
masselgu@Driwch:~/pfe-manager/pfe-backend$
```

---

### `source venv/bin/activate`

| Mot | Signification |
|-----|---------------|
| `source` | Exécuter le script dans le terminal actuel (pas dans un nouveau processus). |
| `venv/` | Le dossier de l'environnement virtuel Python. |
| `bin/` | Le sous-dossier qui contient les programmes exécutables. |
| `activate` | Le script qui configure l'environnement virtuel. |

**Ce que ça fait :** Active l'environnement virtuel Python — une copie isolée de Python avec toutes les bibliothèques du projet (Django, PyMySQL, etc.) déjà installées.

**Signe de succès :** Votre terminal affiche `(venv)` au début :
```
(venv) masselgu@Driwch:~/pfe-manager/pfe-backend$
```

---

### `./venv/bin/python manage.py migrate`

| Mot | Signification |
|-----|---------------|
| `./` | "Dans le dossier actuel" (pfe-backend/). |
| `venv/bin/python` | Le programme Python de l'environnement virtuel. On l'appelle directement pour être sûr d'utiliser le bon Python (celui qui a PyMySQL et Django installés). |
| `manage.py` | Le fichier de commandes Django — le "couteau suisse" de Django. |
| `migrate` | La commande Django : appliquer les migrations = créer ou mettre à jour les tables dans MySQL. |

**Ce que ça fait :** Lit tous les fichiers dans `api/migrations/` et crée les tables dans la base de données `pfe_db`. Django compare ce qui existe en base avec ce qui devrait exister, et applique les différences.

**La première fois**, vous verrez :
```
Operations to perform:
  Apply all migrations: admin, api, auth, authtoken...
Running migrations:
  Applying api.0001_initial... OK
  Applying api.0002_...      OK
  ...
  Applying api.0016_...      OK
```

**Les fois suivantes** (si aucune migration nouvelle) :
```
No migrations to apply.
```

---

### `./venv/bin/python manage.py runserver`

| Mot | Signification |
|-----|---------------|
| `./venv/bin/python` | Le Python de l'environnement virtuel (même explication que ci-dessus). |
| `manage.py` | Le fichier de commandes Django. |
| `runserver` | La commande Django : lancer le serveur web de développement. |

**Ce que ça fait :** Démarre le serveur Django sur `http://localhost:8000`. Django écoute les requêtes HTTP venant de React et répond en JSON.

**Ce que vous verrez :**
```
Watching for file changes with StatReloader
Performing system checks...

System check identified no issues (0 silenced).
Django version 6.0.4, using settings 'backend.settings'
Starting development server at http://127.0.0.1:8000/
Quit the server with CONTROL-C.
```

> ⚠️ **Laissez ce terminal ouvert.** Le backend doit rester actif pendant toute la session.
> Pour l'arrêter : appuyer sur `Ctrl + C`

---

### `cd /home/masselgu/pfe-manager/pfe-frontend`

| Mot | Signification |
|-----|---------------|
| `cd` | **Change Directory** — Changer de dossier. |
| `pfe-manager/` | Le dossier qui contient tout le code React/TypeScript (frontend). |

**Ce que ça fait :** Naviguer dans le dossier du frontend, dans un **nouveau terminal** (le backend doit continuer à tourner dans l'autre).

---

### `npm run dev`

| Mot | Signification |
|-----|---------------|
| `npm` | **Node Package Manager** — Le gestionnaire de packages JavaScript. C'est lui qui gère les bibliothèques React, Tailwind, etc. |
| `run` | Dire à npm d'exécuter un script. |
| `dev` | Le nom du script à exécuter, défini dans `package.json` → `"dev": "vite"`. |

**Ce que `vite` fait en coulisses :**
1. Lit tous les fichiers `.tsx` (TypeScript + React)
2. Traduit TypeScript → JavaScript (que le navigateur comprend)
3. Démarre un serveur web sur le port **8080**
4. Active le "hot reload" : chaque fois que vous modifiez un fichier, la page se met à jour automatiquement sans recharger

**Ce que vous verrez :**
```
  VITE v5.x.x  ready in 500 ms

  ➜  Local:   http://localhost:8080/
  ➜  Network: use --host to expose
```

> ⚠️ **Laissez ce terminal ouvert aussi.** Le frontend doit rester actif.
> Pour l'arrêter : appuyer sur `Ctrl + C`

---

## Résumé des 3 services actifs

| Service | Terminal | Port | URL |
|---------|----------|------|-----|
| MySQL | (en arrière-plan) | 3306 | (pas d'URL) |
| Django Backend | Terminal 1 | 8000 | http://localhost:8000 |
| React Frontend | Terminal 2 | 8080 | http://localhost:8080 |

---

## Pour arrêter le projet

Dans chaque terminal, appuyer sur `Ctrl + C` puis :

```bash
# Arrêter MySQL
sudo /opt/lampp/lampp stopmysql
```

| Mot | Signification |
|-----|---------------|
| `stopmysql` | L'action opposée à `startmysql` — arrêter MySQL proprement. |

---

## Problèmes fréquents et solutions

### Erreur : `ModuleNotFoundError: No module named 'pymysql'`

**Cause :** `python` ne pointe pas vers le Python du venv.
**Solution :** Utiliser `./venv/bin/python` au lieu de `python` :

```bash
# ❌ Ne pas faire :
python manage.py runserver

# ✅ Faire à la place :
./venv/bin/python manage.py runserver
```

---

### Erreur : `Can't connect to MySQL server`

**Cause :** MySQL n'est pas démarré.
**Solution :**
```bash
sudo rm -f /opt/lampp/var/mysql/Driwch.pid   # Supprimer le verrou bloquant
sudo /opt/lampp/lampp startmysql              # Redémarrer MySQL
```

---

### Erreur : `Address already in use` (port 8000 ou 8080)

**Cause :** Un serveur tourne déjà sur ce port.
**Solution :**
```bash
# Trouver et tuer le processus sur le port 8000
kill $(lsof -t -i:8000)

# Ou pour le port 8080
kill $(lsof -t -i:8080)
```

| Mot | Signification |
|-----|---------------|
| `kill` | Terminer un processus. |
| `$(...)` | Exécuter la commande entre parenthèses et utiliser son résultat. |
| `lsof -t -i:8000` | **List Open Files** : trouver l'ID du processus utilisant le port 8000. `-t` = afficher seulement l'ID. `-i:8000` = filtrer sur le port 8000. |

---

### Le frontend affiche une page blanche

**Cause :** Le backend Django n'est pas démarré.
**Solution :** Vérifier que le Terminal 1 est actif avec Django qui tourne sur `:8000`.
