#!/bin/bash
# ─────────────────────────────────────────────
#   Manager PFE — Start Script
#   Run: ./start.sh
# ─────────────────────────────────────────────

BACKEND="/home/masselgu/pfe-manager/pfe-backend"
FRONTEND="/home/masselgu/pfe-manager/pfe-frontend"

echo ""
echo "╔══════════════════════════════════════╗"
echo "║        Manager PFE — Starting        ║"
echo "╚══════════════════════════════════════╝"
echo ""

# ── 1. Start MySQL if not already running ──
echo "[1/3] Starting MySQL..."
if /opt/lampp/bin/mysqladmin -u root status &>/dev/null; then
    echo "      MySQL already running ✓"
else
    sudo /opt/lampp/lampp startmysql
    sleep 2
    echo "      MySQL started ✓"
fi

# ── 2. Start Django backend ──
echo ""
echo "[2/3] Starting Django backend on http://localhost:8000 ..."
cd "$BACKEND"
source venv/bin/activate
./venv/bin/python manage.py makemigrations --check &>/dev/null || ./venv/bin/python manage.py makemigrations
./venv/bin/python manage.py migrate
./venv/bin/python manage.py runserver &
BACKEND_PID=$!
sleep 2
echo "      Django running ✓  (PID: $BACKEND_PID)"

# ── 3. Start React frontend ──
echo ""
echo "[3/3] Starting React frontend on http://localhost:8080 ..."
cd "$FRONTEND"
npm run dev &
FRONTEND_PID=$!
sleep 3

echo ""
echo "╔══════════════════════════════════════════════════╗"
echo "║              ✅ Everything is running!           ║"
echo "║                                                  ║"
echo "║  App:      http://localhost:8080                 ║"
echo "║  Backend:  http://localhost:8000                 ║"
echo "║  Admin:    http://localhost:8000/admin           ║"
echo "║                                                  ║"
echo "║  Press Ctrl+C to stop everything                 ║"
echo "╚══════════════════════════════════════════════════╝"
echo ""

# Wait — keep script alive, stop both on Ctrl+C
trap "echo ''; echo 'Stopping...'; kill $BACKEND_PID $FRONTEND_PID 2>/dev/null; exit" INT
wait
