# PFE Manager Platform

Welcome to the **PFE Manager** project! This platform consists of a **Django REST API backend**, a **React/Vite frontend**, and uses a **MySQL** database (via XAMPP) to handle data isolation, multi-tenancy, and user authentication.

Follow these step-by-step instructions to get the entire platform up and running on your local machine.

---

## 1. Start the Database (MySQL)
Before starting any code, your database server must be running. We use XAMPP to host the MySQL database.

Open a terminal and start XAMPP's MySQL server:
```bash
sudo /opt/lampp/lampp startmysql
```
*(Alternatively, you can open the XAMPP GUI using `sudo /opt/lampp/manager-linux-x64.run` and click "Start" next to MySQL).*

---

## 2. Run the Backend (Django)
The backend manages the API, database models, and authentication system.

Open a new terminal window and run the following commands:

```bash
# 1. Navigate to the backend folder
cd ~/Downloads/pfe-pages-no-login/pfe-backend

# 2. Activate the virtual environment
source venv/bin/activate

# 3. Apply any pending database migrations (CRITICAL for new setups!)
python3 manage.py makemigrations
python3 manage.py migrate

# 4. (Optional) Run the seed script if you want to generate mock data
# python3 seed.py

# 5. Start the backend server
python3 manage.py runserver
```
**Status:** The backend is now running at `http://127.0.0.1:8000`. Leave this terminal open.

---

## 3. Run the Frontend (React / Vite)
The frontend is the visual dashboard you interact with.

Open a **second, completely new terminal window** and run the following commands:

```bash
# 1. Navigate to the frontend folder
cd ~/Downloads/pfe-pages-no-login/pfe-manager

# 2. Install dependencies (only required the first time)
npm install

# 3. Start the Vite development server
npm run dev
```
**Status:** The frontend is now running at `http://localhost:5173`. 

---

## 4. Usage & Administrator Access

Once both servers are running, open your browser and go to `http://localhost:5173`.

### 👑 Administrator Account
To access the Admin features (manage users, delete items, see all global data), register an account with the following exact email:
- **Email:** `asselguiamin94@gmail.com`

The system will automatically detect this email, bypass the verification lock, and grant you full `Admin` privileges.

### 👤 Standard Users
Any other email that registers will be assigned the `Student` role. 
1. Their account will be locked by default (`Pending Verification`).
2. The Admin (you) must log in, go to the **User Management** page, and click **Verify User** to let them in.
3. Standard users have an isolated workspace. They will only see the Teams, Topics, and Defenses that they create themselves, and they cannot delete anything.
