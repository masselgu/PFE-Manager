"""Live counts for filières and departments from whitelist, teams, and topics."""

from .models import Filiere, Team, Topic, WhitelistedUser, normalize_department_name, normalize_filiere_name
from .auth_views import get_department_for_filiere


def _norm(s: str) -> str:
    if not s:
        return ""
    import unicodedata
    return unicodedata.normalize("NFD", s).encode("ascii", "ignore").decode("utf-8").lower().strip()


def filieres_match(a: str, b: str) -> bool:
    if not a or not b:
        return False
    left = normalize_filiere_name(a) or a.strip()
    right = normalize_filiere_name(b) or b.strip()
    return _norm(left) == _norm(right)


def departments_match(a: str, b: str) -> bool:
    if not a or not b:
        return False
    left = normalize_department_name(a) or a.strip()
    right = normalize_department_name(b) or b.strip()
    return _norm(left) == _norm(right)


def _teacher_entries():
    return WhitelistedUser.objects.filter(is_active=True, role="Teacher")


def _encadrant_names_for_filiere(filiere_name: str) -> set[str]:
    """Active teachers assigned to this filière + supervisors on its teams."""
    names: set[str] = set()

    for entry in _teacher_entries():
        entry_filieres = entry.get_filieres()
        if any(filieres_match(f, filiere_name) for f in entry_filieres):
            name = (entry.full_name or "").strip()
            if name:
                names.add(name)
            continue
        dept_for_filiere = get_department_for_filiere(filiere_name)
        if entry.department and departments_match(entry.department, dept_for_filiere):
            name = (entry.full_name or "").strip()
            if name:
                names.add(name)

    for team in Team.objects.all():
        if not filieres_match(team.filiere or "", filiere_name):
            continue
        enc = (team.encadrant or "").strip()
        if enc:
            names.add(enc)

    return names


def count_teachers_for_filiere(filiere_name: str) -> int:
    return len(_encadrant_names_for_filiere(filiere_name))


def count_teams_for_filiere(filiere_name: str) -> int:
    return sum(1 for t in Team.objects.all() if filieres_match(t.filiere or "", filiere_name))


def _topics_for_filiere(filiere_name: str):
    return [t for t in Topic.objects.all() if filieres_match(t.filiere or "", filiere_name)]


def count_topics_for_filiere(filiere_name: str) -> int:
    return len(_topics_for_filiere(filiere_name))


def count_approved_topics_for_filiere(filiere_name: str) -> int:
    return sum(
        1 for t in _topics_for_filiere(filiere_name) if t.status in ("Approved", "Accepted")
    )


def filieres_for_department(department_name: str):
    return [
        f for f in Filiere.objects.all()
        if departments_match(f.department or "", department_name)
    ]


def count_filieres_for_department(department_name: str) -> int:
    return len(filieres_for_department(department_name))


def count_teams_for_department(department_name: str) -> int:
    filiere_names = [f.name for f in filieres_for_department(department_name)]
    return sum(
        1 for t in Team.objects.all()
        if any(filieres_match(t.filiere or "", fn) for fn in filiere_names)
    )


def count_encadrants_for_department(department_name: str) -> int:
    names: set[str] = set()
    for filiere in filieres_for_department(department_name):
        names.update(_encadrant_names_for_filiere(filiere.name))

    for entry in _teacher_entries():
        if entry.department and departments_match(entry.department, department_name):
            name = (entry.full_name or "").strip()
            if name:
                names.add(name)

    return len(names)


def filiere_stats(filiere_name: str) -> dict:
    return {
        "teacherCount": count_teachers_for_filiere(filiere_name),
        "teamCount": count_teams_for_filiere(filiere_name),
        "topicCount": count_topics_for_filiere(filiere_name),
        "topicsApproved": count_approved_topics_for_filiere(filiere_name),
    }


def department_stats(department_name: str) -> dict:
    return {
        "filiereCount": count_filieres_for_department(department_name),
        "teamCount": count_teams_for_department(department_name),
        "encadrantCount": count_encadrants_for_department(department_name),
    }
