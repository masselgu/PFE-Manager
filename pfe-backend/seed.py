import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')
django.setup()

from api.models import Filiere, Team, Topic, Submission, Defense, Department, Announcement, AcademicYear

def run():
    print("Seeding database...")
    
    filieres = ["Génie Informatique","Intelligence Artificielle","Réseaux & Systèmes","Mathématiques & Modélisation","Statistiques & Data","Systèmes Embarqués","Télécommunications"]
    for f in filieres:
        Filiere.objects.get_or_create(name=f, defaults={"code": f[:3].upper(), "department": "General"})

    teams = [
        {"name":"wlad lkhayriya",  "filiere":"Génie Informatique",          "members":["Achraf B.","Sara K."],  "topic":"AI PFE Platform",              "status":"Active"},
        {"name":"Team Alpha",       "filiere":"Intelligence Artificielle",    "members":["Karim M."],             "topic":"",                           "status":"Forming"},
        {"name":"DataMinds",        "filiere":"Statistiques & Data",          "members":["Nadia O.","Hassan R."], "topic":"Predictive Analytics Dashboard","status":"Submitted"},
        {"name":"EmbedTech",        "filiere":"Systèmes Embarqués",           "members":["Yassine C.","Imane L."],"topic":"IoT Smart Campus",             "status":"Defended"},
        {"name":"NetCore",          "filiere":"Réseaux & Systèmes",           "members":["Amine T."],             "topic":"",                           "status":"Forming"},
        {"name":"MathFlow",         "filiere":"Mathématiques & Modélisation", "members":["Leila H.","Omar S."],   "topic":"Numerical Simulation Tool",    "status":"Active"},
    ]
    for t in teams:
        Team.objects.get_or_create(name=t['name'], defaults=t)

    topics = [
        {"title": "AI PFE Platform", "filiere": "Génie Informatique", "proposer": "Dr. Smith", "proposerType": "Teacher", "status": "Approved", "assignedTeam": "wlad lkhayriya", "description": "Manage PFEs"},
        {"title": "IoT Smart Campus", "filiere": "Systèmes Embarqués", "proposer": "Prof. Alan", "proposerType": "Teacher", "status": "Approved", "assignedTeam": "EmbedTech", "description": "IoT campus"},
        {"title": "Predictive Analytics Dashboard", "filiere": "Statistiques & Data", "proposer": "DataMinds", "proposerType": "Student", "status": "Under Review", "assignedTeam": "DataMinds", "description": "Dashboard for performance tracking."},
    ]
    for t in topics:
        Topic.objects.get_or_create(title=t['title'], defaults=t)

    submissions = [
        {"title": "report_v2.pdf", "team": "wlad lkhayriya", "topic": "AI PFE Platform", "size": "2.4 MB", "date": "Apr 20, 2026", "status": "Waiting", "hasRepo": True, "repoUrl": "github.com/achraf/ai-pfe", "reportType": "Final Report", "abstract": "Intelligent platform", "keywords": "AI", "pageCount": "72", "filiere": "Génie Informatique"},
        {"title": "final_report.pdf", "team": "DataMinds", "topic": "Predictive Analytics Dashboard", "size": "3.1 MB", "date": "Apr 18, 2026", "status": "Accepted", "hasRepo": True, "repoUrl": "github.com/dataminds/pred-dash", "reportType": "Final Report", "abstract": "Dashboard", "keywords": "Data", "pageCount": "85", "filiere": "Statistiques & Data"},
    ]
    for s in submissions:
        Submission.objects.get_or_create(title=s['title'], defaults=s)

    defenses = [
        {"team": "wlad lkhayriya", "topic": "AI PFE Platform", "room": "Amphi A", "date": "Jun 15, 2026", "time": "09:00 AM", "jury": ["Dr. Smith", "Prof. Alan"], "status": "Scheduled", "grade": 0, "filiere": "Génie Informatique"},
        {"team": "EmbedTech", "topic": "IoT Smart Campus", "room": "Room 102", "date": "Jun 16, 2026", "time": "14:30 PM", "jury": ["Dr. Roberts", "Prof. Alan"], "status": "Done", "grade": 17.5, "filiere": "Systèmes Embarqués"},
    ]
    for d in defenses:
        Defense.objects.get_or_create(team=d['team'], defaults=d)

    departments = [
        {"name": "Informatique", "head": "Prof. Mohammed Alami", "filieres": 3, "teams": 12, "teachers": 10, "accentBorder": "border-chart-3/30", "accentBg": "bg-chart-3/5", "iconColor": "text-chart-3", "iconBg": "bg-chart-3/15"},
        {"name": "Mathématiques Appliquées", "head": "Prof. Fatima Benali", "filieres": 2, "teams": 6, "teachers": 8, "accentBorder": "border-chart-4/30", "accentBg": "bg-chart-4/5", "iconColor": "text-chart-4", "iconBg": "bg-chart-4/15"},
        {"name": "Électronique & Systèmes", "head": "Prof. Youssef Chakir", "filieres": 2, "teams": 4, "teachers": 6, "accentBorder": "border-success/30", "accentBg": "bg-success/5", "iconColor": "text-success", "iconBg": "bg-success/15"},
    ]
    for dept in departments:
        Department.objects.get_or_create(name=dept['name'], defaults=dept)

    announcements = [
        {"title": "PFE Defense Schedule Published", "body": "The final defense schedule for 2025-2026 has been published. All teams must confirm attendance before April 27.", "author": "Asselgui Amin", "audience": "All Users", "time": "2 hours ago", "pinned": True},
        {"title": "Topic Submission Deadline Extended", "body": "The deadline for submitting PFE topic proposals has been extended to April 30, 2026.", "author": "Asselgui Amin", "audience": "Students", "time": "1 day ago", "pinned": True},
        {"title": "Jury Assignment Update", "body": "Jury members for the May session have been assigned. Please review your defense schedule.", "author": "Asselgui Amin", "audience": "Teachers", "time": "2 days ago", "pinned": False},
        {"title": "System Maintenance Notice", "body": "The PFE Manager will be down for maintenance on Sunday Apr 27 from 02:00–04:00 AM.", "author": "Asselgui Amin", "audience": "All Users", "time": "3 days ago", "pinned": False},
    ]
    for a in announcements:
        Announcement.objects.get_or_create(title=a['title'], defaults=a)

    academic_years = [
        {"label": "2025-2026", "step": 2, "active": True},
        {"label": "2024-2025", "step": 5, "active": False},
        {"label": "2023-2024", "step": 5, "active": False},
    ]
    for y in academic_years:
        AcademicYear.objects.get_or_create(label=y['label'], defaults=y)

    print("Seeding complete!")

if __name__ == '__main__':
    run()
