# Manager PFE — Utility & Helper Files

All documentation, test data, and helper resources are stored here.

---

## 📚 Documentation

| File | Description |
|------|-------------|
| `README.md` | Full project overview, architecture, roles, quick-start |
| `LANGUAGES.md` | Every language used (Python, JS, TS, SQL, CSS) — compiled vs interpreted |
| `SETUP.md` | Step-by-step setup with word-by-word command explanations |
| `RUNME.md` | Copy-paste commands to start the whole project in minutes |
| `BACKEND.md` | Deep-dive into Django backend: models, endpoints, login flow, migrations |
| `FRONTEND.md` | Deep-dive into React frontend: all 23 pages, components, hooks, routing |

---

## 📥 Data Files (CSV / JSON)

All CSV and JSON files for testing and seeding the platform live here.

| File | Used for | How to use |
|------|----------|------------|
| `test-students-import.csv` | 10 sample students (new format) | Admin → Whitelist → Import CSV |
| `test-students-import.json` | Same 10 students as JSON | Raw API import via Postman / curl |
| `test-teachers-import.csv` | 6 sample teachers/chefs (reference) | Admin → Whitelist → Add User (manually) |
| `test-topics-import.csv` | 13 topics in English | Admin → Topics → Import CSV |
| `topics-sample-french.csv` | 26 topics in French (full set) | Admin → Topics → Import CSV |
| `whitelist-users-sample.csv` | Full sample whitelist (students + teachers) | Used by `import_whitelist.py` script |

---

### Students — CSV format (new academic format)

```
NumApogee, nom, prenom, filiere, anneeUniversitaire
```

| Column | Example | Notes |
|--------|---------|-------|
| `NumApogee` | `20210001` | Student ID — used as login username |
| `nom` | `El Amrani` | Last name |
| `prenom` | `Youssef` | First name |
| `filiere` | `Génie Informatique` | Must match a filière in the system |
| `anneeUniversitaire` | `2024-2025` | Academic year label |

> **How to import students:**
> 1. Open the app → Admin → Whitelist → **Import CSV**
> 2. Upload `test-students-import.csv`
> 3. Confirm

---

### Teachers — CSV format (legacy whitelist format)

```
full_name, email, role, filiere, department, responsibilities
```

| Column | Example | Notes |
|--------|---------|-------|
| `full_name` | `Hassan El Ouali` | Display name |
| `email` | `h.elouali@univ.ma` | Login email |
| `role` | `Teacher` | Always `Teacher` for encadrants |
| `filiere` | `Génie Informatique` | Their filière |
| `department` | `Département Informatique` | Their department |
| `responsibilities` | `Chef_Filiere` | Optional: `Chef_Filiere` or `Chef_Departement` |

---

### Topics — CSV format

```
filiere, title, description
```

> **How to import topics:**
> 1. Admin → Topics → **Import CSV** (top-right button)
> 2. Upload `test-topics-import.csv` or `topics-sample-french.csv`
> 3. Preview rows → click **Import X Topics**
> 4. Topics go directly to **Available** status

---

## 🛠 Helper Scripts

| File | What it does |
|------|--------------|
| `import_whitelist.py` | Bulk-imports `whitelist-users-sample.csv` directly into the database via Django ORM |

### How to run `import_whitelist.py`

```bash
cd /home/masselgu/pfe-manager/pfe-backend
source venv/bin/activate
python ../util/import_whitelist.py
# or with a custom file:
python ../util/import_whitelist.py ../util/whitelist-users-sample.csv
```

---

## 🚀 Start Script

`start.sh` is at the root of `pfe-manager/` (not in this folder).

```bash
cd /home/masselgu/pfe-manager
bash start.sh
```

Starts MySQL, runs migrations, launches backend (port 8000) and frontend (port 8080).

---

## 🔑 Default Logins

| Role | Username | Password |
|------|----------|----------|
| Admin | `asselguiamin94@gmail.com` | (set at setup) |
| Teacher | their email e.g. `h.elouali@univ.ma` | (set at registration) |
| Student | their NumApogee e.g. `20210001` | same as NumApogee (first login) |

---

## 📋 Quick Test Checklist

- [ ] Start the app: `bash /home/masselgu/pfe-manager/start.sh`
- [ ] Log in as admin
- [ ] Whitelist → Import CSV → upload `test-students-import.csv` (10 students)
- [ ] Whitelist → Add User → add teachers from `test-teachers-import.csv`
- [ ] Topics → Import CSV → upload `test-topics-import.csv` (13 topics)
- [ ] Log out → log in as student `20210001` / `20210001`
- [ ] Join a team → select a topic
- [ ] Back as admin → check Analytics page
