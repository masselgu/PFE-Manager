from rest_framework import viewsets, permissions, views, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.decorators import action
from django.contrib.auth.models import User
from django.db import models
from .models import Filiere, Team, Topic, Submission, Defense, Department, Announcement, AcademicYear, Message, UserProfile, Notification, Milestone, WhitelistedUser
from .serializers import (
    FiliereSerializer, TeamSerializer, TopicSerializer, SubmissionSerializer,
    DefenseSerializer, DepartmentSerializer, AnnouncementSerializer, AcademicYearSerializer,
    MessageSerializer, UserProfileSerializer, NotificationSerializer, MilestoneSerializer
)
from .auth_views import get_whitelist_entry, _student_viewer_filieres

def get_user_responsibilities(user):
    """Helper: returns the list of responsibilities for a user."""
    profile = getattr(user, 'profile', None)
    if not profile:
        return []
    return profile.responsibilities or []

def is_admin(user):
    profile = getattr(user, 'profile', None)
    role = (profile.role if profile else '') or ''
    return user.is_staff or role in ('Admin', 'Administrator')

def is_teacher(user):
    """Teacher profile role (every teacher is a PFE encadrant)."""
    profile = getattr(user, 'profile', None)
    role = (profile.role if profile else '') or ''
    return role in ('Teacher', 'Encadrant')


def is_encadrant(user):
    """All teachers supervise PFE teams; admins have full access."""
    return is_admin(user) or is_teacher(user)


def is_chef_filiere(user):
    return is_admin(user) or "Chef_Filiere" in get_user_responsibilities(user)


def is_chef_departement(user):
    return is_admin(user) or "Chef_Departement" in get_user_responsibilities(user)


def check_member_conflicts(new_members: list, exclude_team_id=None) -> list:
    """Returns list of member names already in another team."""
    conflicts = []
    for member in new_members:
        qs = Team.objects.filter(members__contains=member)
        if exclude_team_id:
            qs = qs.exclude(id=exclude_team_id)
        if qs.exists():
            conflicts.append(member)
    return conflicts


def _norm_filiere(name: str) -> str:
    if not name:
        return ""
    import unicodedata
    return unicodedata.normalize('NFD', name).encode('ascii', 'ignore').decode('utf-8').lower().strip()


def _filieres_match(a: str, b: str) -> bool:
    return _norm_filiere(a) == _norm_filiere(b)


def _get_user_filieres(user) -> list:
    from .auth_views import get_whitelist_entry
    entry = get_whitelist_entry(user)
    if entry:
        return entry.get_filieres()
    return []


def _get_user_department(user) -> str:
    entry = get_whitelist_entry(user)
    return (entry.department if entry else '') or ''


def _get_department_filieres(department: str) -> list:
    if not department:
        return []
    filiere_names = list(
        Filiere.objects.filter(department__iexact=department).values_list('name', flat=True)
    )
    if filiere_names:
        return filiere_names
    return list(
        WhitelistedUser.objects.filter(department__iexact=department, is_active=True)
        .exclude(filiere='')
        .exclude(filiere__isnull=True)
        .values_list('filiere', flat=True)
        .distinct()
    )


def _topic_in_filieres(topic_filiere: str, filieres: list) -> bool:
    if not filieres:
        return False
    return any(_filieres_match(topic_filiere or '', f) for f in filieres)


def _teams_in_filieres(filieres: list) -> list:
    if not filieres:
        return []
    return [
        team.name for team in Team.objects.all()
        if any(_filieres_match(team.filiere or '', f) for f in filieres)
    ]


def _announcement_in_team_scope(announcement, scoped_team_names: list) -> bool:
    """True when an announcement targets teams in scope or is broadcast by their encadrant."""
    if not scoped_team_names:
        return False

    author = announcement.author or ''
    aud = _norm_audience(getattr(announcement, 'audience', '') or 'All Users')
    scoped_norm = {_norm_person_name(n) for n in scoped_team_names}
    aud_norm = _norm_person_name(aud)

    if aud_norm in scoped_norm:
        return True

    supervised_in_scope = Team.objects.filter(encadrant__iexact=author, name__in=scoped_team_names).exists()
    if aud == 'My Teams':
        return supervised_in_scope
    if aud in ('All Users', 'Students', 'Teachers'):
        return supervised_in_scope
    return False


def _user_managed_filieres(user) -> list | None:
    """Return filière names this user may manage. None = all (admin)."""
    if is_admin(user):
        return None
    if is_chef_departement(user):
        return _get_department_filieres(_get_user_department(user))
    if is_chef_filiere(user):
        return _get_user_filieres(user)
    return []


def _user_can_manage_filiere(user, filiere_name: str) -> bool:
    if is_admin(user):
        return True
    managed = _user_managed_filieres(user)
    if managed is None:
        return True
    return _topic_in_filieres(filiere_name, managed)


def _user_can_manage_department(user, department_name: str) -> bool:
    if is_admin(user):
        return True
    if is_chef_departement(user):
        dept = _get_user_department(user)
        return bool(dept) and _norm_person_name(dept) == _norm_person_name(department_name)
    return False


def _user_can_validate_topic(user, topic) -> bool:
    if is_admin(user):
        return True
    if is_chef_departement(user):
        return _topic_in_filieres(topic.filiere, _get_department_filieres(_get_user_department(user)))
    if is_chef_filiere(user):
        return _topic_in_filieres(topic.filiere, _get_user_filieres(user))
    return False


def _user_can_manage_team(user, team) -> bool:
    if is_admin(user):
        return True
    filiere = getattr(team, 'filiere', '') or ''
    if is_chef_departement(user):
        return _topic_in_filieres(filiere, _get_department_filieres(_get_user_department(user)))
    if is_chef_filiere(user):
        return _topic_in_filieres(filiere, _get_user_filieres(user))
    return False


def _user_can_manage_team_filiere(user, filiere_name: str) -> bool:
    if is_admin(user):
        return True
    if is_chef_departement(user):
        return _topic_in_filieres(filiere_name, _get_department_filieres(_get_user_department(user)))
    if is_chef_filiere(user):
        return _topic_in_filieres(filiere_name, _get_user_filieres(user))
    return False


def _user_can_manage_submission(user, submission) -> bool:
    if is_admin(user):
        return True
    team = Team.objects.filter(name=submission.team).first()
    return bool(team and _user_can_manage_team(user, team))


def _user_can_manage_defense(user, defense) -> bool:
    if is_admin(user):
        return True
    team = Team.objects.filter(name=defense.team).first()
    return bool(team and _user_can_manage_team(user, team))


def _user_can_manage_announcement(user, announcement) -> bool:
    if is_admin(user):
        return True
    author_name = _display_name(user)
    if _norm_person_name(announcement.author or '') == _norm_person_name(author_name):
        return True
    if is_chef_departement(user):
        scoped = _teams_in_filieres(_get_department_filieres(_get_user_department(user)))
        return _announcement_in_team_scope(announcement, scoped)
    if is_chef_filiere(user):
        scoped = _teams_in_filieres(_get_user_filieres(user))
        return _announcement_in_team_scope(announcement, scoped)
    return False


def _user_can_manage_topic(user, topic) -> bool:
    if is_admin(user):
        return True
    return _user_can_validate_topic(user, topic)


def _user_has_chef_responsibility(user) -> bool:
    if is_admin(user):
        return False
    resp = get_user_responsibilities(user)
    return 'Chef_Filiere' in resp or 'Chef_Departement' in resp


def _filiere_queryset_for_user(user):
    if is_admin(user):
        return Filiere.objects.all()
    managed = _user_managed_filieres(user)
    if managed:
        ids = [f.pk for f in Filiere.objects.all() if _topic_in_filieres(f.name, managed)]
        return Filiere.objects.filter(pk__in=ids)
    return Filiere.objects.all()


def _department_queryset_for_user(user):
    if is_admin(user):
        return Department.objects.all()
    if is_chef_departement(user):
        dept = _get_user_department(user)
        if dept:
            return Department.objects.filter(name__iexact=dept)
        return Department.objects.none()
    return Department.objects.all()


def _user_in_team_filiere(user, team_filiere: str) -> bool:
    if not team_filiere:
        return True
    user_filieres = _get_user_filieres(user)
    if not user_filieres:
        return False
    return any(_filieres_match(f, team_filiere) for f in user_filieres)


def _find_user_by_display_name(name: str):
    name = (name or '').strip()
    if not name:
        return None
    user = User.objects.filter(first_name__iexact=name).first()
    if user:
        return user
    return User.objects.filter(username__iexact=name).first()


def _display_name(user) -> str:
    return (user.first_name or user.username or "").strip()


def _norm_person_name(name: str) -> str:
    if not name:
        return ""
    import unicodedata
    return unicodedata.normalize('NFD', name).encode('ascii', 'ignore').decode('utf-8').lower().strip()


def _contact_profile_payload(display_name: str):
    """Resolve a display name to profile fields for the directory / messaging UI."""
    from .models import WhitelistedUser

    name = (display_name or "").strip()
    if not name:
        return None
    name_norm = _norm_person_name(name)

    for entry in WhitelistedUser.objects.filter(is_active=True):
        if _norm_person_name(entry.full_name) == name_norm:
            return {
                'full_name': entry.full_name,
                'email': entry.email or '',
                'role': entry.role,
                'code_apogee': entry.code_apogee or '',
                'filiere': entry.filiere or '',
                'filieres': entry.get_filieres(),
                'department': entry.department or '',
                'responsibilities': entry.responsibilities or [],
                'is_active': entry.is_active,
            }

    for u in User.objects.filter(is_active=True).select_related('profile'):
        if _norm_person_name(_display_name(u)) != name_norm:
            continue
        prof = getattr(u, 'profile', None)
        entry = None
        from .auth_views import get_whitelist_entry
        entry = get_whitelist_entry(u)
        return {
            'full_name': _display_name(u),
            'email': u.email or '',
            'role': prof.role if prof else 'Student',
            'code_apogee': prof.code_apogee if prof else '',
            'filiere': entry.filiere if entry else '',
            'filieres': entry.get_filieres() if entry else [],
            'department': prof.department if prof else '',
            'responsibilities': prof.responsibilities if prof else [],
            'is_active': u.is_active,
        }
    return None


def _participant_q(display_name: str):
    """Messages where this person is sender or receiver (case-insensitive)."""
    name = (display_name or '').strip()
    return models.Q(sender__iexact=name) | models.Q(receiver__iexact=name)


def _is_message_sender(user, message) -> bool:
    """True when the authenticated user sent this message."""
    name = _display_name(user)
    if not name:
        return False
    return _norm_person_name(message.sender) == _norm_person_name(name)


def _get_message_thread_partners(user) -> list:
    """Anyone the user already has a direct message thread with."""
    name = _display_name(user)
    me_norm = _norm_person_name(name)
    partners: dict[str, str] = {}
    for msg in Message.objects.filter(_participant_q(name), chat_type=Message.CHAT_DIRECT):
        if _norm_person_name(msg.sender) == me_norm:
            other = (msg.receiver or '').strip()
        else:
            other = (msg.sender or '').strip()
        if other and _norm_person_name(other) != me_norm:
            partners[_norm_person_name(other)] = other
    return list(partners.values())


def _user_accessible_teams(user):
    """Teams whose group chat this user can see."""
    me = _display_name(user)
    profile = getattr(user, 'profile', None)
    role = profile.role if profile else 'Student'

    if is_admin(user):
        return list(Team.objects.all().order_by('name'))

    if role == 'Teacher' or is_encadrant(user):
        return list(Team.objects.filter(encadrant__iexact=me).order_by('name'))

    for team in Team.objects.all():
        if me in (team.members or []):
            return [team]
    return []


def _team_payload(team) -> dict:
    return {
        'name': team.name,
        'filiere': team.filiere or '',
        'members': team.members or [],
        'encadrant': team.encadrant or '',
    }


def _get_allowed_team_groups(user) -> list:
    return [_team_payload(t) for t in _user_accessible_teams(user)]


def _can_access_team(user, team_name: str) -> bool:
    if not team_name:
        return False
    target = _norm_person_name(team_name)
    for team in _user_accessible_teams(user):
        if _norm_person_name(team.name) == target:
            return True
    return False


def _can_message_team(user, team_name: str) -> bool:
    return _can_access_team(user, team_name)


def _add_admin_contacts(contacts: dict, me_norm: str):
    """Students and teachers can reach whitelisted administrators only."""
    from .models import WhitelistedUser

    seen: set[str] = set()
    for entry in WhitelistedUser.objects.filter(is_active=True, role='Admin'):
        display = (entry.full_name or '').strip()
        if entry.email:
            u = User.objects.filter(email__iexact=entry.email, is_active=True).select_related('profile').first()
            if u:
                display = _display_name(u) or display
        key = _norm_person_name(display)
        if key and key != me_norm and key not in seen:
            seen.add(key)
            contacts[key] = display


def _iter_whitelisted_admin_names():
    """Display names of active whitelisted administrators."""
    from .models import WhitelistedUser

    seen: set[str] = set()
    for entry in WhitelistedUser.objects.filter(is_active=True, role='Admin'):
        display = (entry.full_name or '').strip()
        if entry.email:
            u = User.objects.filter(email__iexact=entry.email, is_active=True).select_related('profile').first()
            if u:
                display = _display_name(u) or display
        key = _norm_person_name(display)
        if key and key not in seen:
            seen.add(key)
            yield display


def _lookup_person_role(name: str) -> str:
    """Resolve role by display name (whitelist, user profile, or team encadrant)."""
    from .models import WhitelistedUser

    n = (name or '').strip()
    if not n:
        return ''
    n_norm = _norm_person_name(n)

    for entry in WhitelistedUser.objects.filter(is_active=True):
        if _norm_person_name(entry.full_name) == n_norm:
            return entry.role or ''

    for u in User.objects.filter(is_active=True).select_related('profile'):
        if _norm_person_name(_display_name(u)) == n_norm:
            prof = getattr(u, 'profile', None)
            return (prof.role if prof else '') or ''

    if Team.objects.filter(encadrant__iexact=n).exists():
        return 'Teacher'
    return ''


def _is_student_name(name: str) -> bool:
    """True if this person should only be reached via team group chat."""
    role = _lookup_person_role(name)
    if role == 'Student':
        return True
    if role in ('Teacher', 'Encadrant', 'Admin', 'Administrator'):
        return False
    return Team.objects.filter(members__contains=(name or '').strip()).exists()


def _iter_teacher_names():
    """All active teacher / encadrant display names."""
    from .models import WhitelistedUser

    seen: set[str] = set()
    for entry in WhitelistedUser.objects.filter(is_active=True, role__in=('Teacher', 'Encadrant')):
        key = _norm_person_name(entry.full_name)
        if key and key not in seen:
            seen.add(key)
            yield entry.full_name
    for u in User.objects.filter(is_active=True).select_related('profile'):
        prof = getattr(u, 'profile', None)
        if not prof or prof.role not in ('Teacher', 'Encadrant'):
            continue
        display = _display_name(u)
        key = _norm_person_name(display)
        if key and key not in seen:
            seen.add(key)
            yield display


def _is_teacher_name(name: str) -> bool:
    role = _lookup_person_role(name)
    return role in ('Teacher', 'Encadrant')


def _is_admin_name(name: str) -> bool:
    n_norm = _norm_person_name(name)
    if not n_norm:
        return False
    for display in _iter_whitelisted_admin_names():
        if _norm_person_name(display) == n_norm:
            return True
    return False


def _norm_audience(aud: str) -> str:
    raw = (aud or '').strip()
    lower = raw.lower()
    if lower in ('all', 'all users'):
        return 'All Users'
    if lower in ('students', 'student'):
        return 'Students'
    if lower in ('teachers', 'teacher', 'encadrants', 'encadrant'):
        return 'Teachers'
    if lower in ('admins', 'admin', 'administrator'):
        return 'Admins'
    return raw


def _is_admin_author(author: str) -> bool:
    author_norm = _norm_person_name(author)
    return author_norm in ('admin', 'administrator') or _is_admin_name(author)


def _get_student_team(user):
    name = _display_name(user)
    for team in Team.objects.all():
        if name in (team.members or []):
            return team
    return None


def _is_student_user(user) -> bool:
    if is_admin(user) or is_teacher(user) or is_encadrant(user):
        return False
    profile = getattr(user, 'profile', None)
    role = (profile.role if profile else '') or 'Student'
    return role == 'Student'


def _announcement_visible_to_user(user, announcement) -> bool:
    if is_admin(user):
        return True

    author = announcement.author or ''
    author_norm = _norm_person_name(author)
    me = _display_name(user)
    me_norm = _norm_person_name(me)
    aud = _norm_audience(getattr(announcement, 'audience', '') or 'All Users')

    if author_norm == me_norm:
        return True

    if _is_admin_author(author):
        return True

    if is_chef_departement(user):
        dept_filieres = _get_department_filieres(_get_user_department(user))
        scoped_teams = _teams_in_filieres(dept_filieres)
        if _announcement_in_team_scope(announcement, scoped_teams):
            return True

    if is_chef_filiere(user):
        user_filieres = _get_user_filieres(user)
        scoped_teams = _teams_in_filieres(user_filieres)
        if _announcement_in_team_scope(announcement, scoped_teams):
            return True

    if _is_student_user(user):
        team = _get_student_team(user)
        enc = _norm_person_name((team.encadrant or team.supervisor or '') if team else '')
        team_name = _norm_person_name(team.name if team else '')
        if aud == 'My Teams':
            return bool(enc) and author_norm == enc
        if team_name and _norm_person_name(aud) == team_name:
            return True
        if aud in ('All Users', 'Students'):
            return bool(enc) and author_norm == enc
        return False

    if is_encadrant(user) or is_teacher(user):
        if author_norm != me_norm and Team.objects.filter(encadrant__iexact=author).exists():
            return False
        if aud in ('All Users', 'Students', 'Teachers', 'My Teams'):
            return author_norm == me_norm
        supervised = Team.objects.filter(encadrant__iexact=me).values_list('name', flat=True)
        aud_norm = _norm_person_name(aud)
        return any(_norm_person_name(name) == aud_norm for name in supervised)

    return False


def _team_names_in_scope_for_user(user) -> list | None:
    """Team names visible to this user for submissions/defenses. None = all teams (admin)."""
    if is_admin(user):
        return None

    if is_chef_departement(user):
        entry = get_whitelist_entry(user)
        dept = entry.department if entry else ''
        if dept:
            filiere_names = list(Filiere.objects.filter(department__iexact=dept).values_list('name', flat=True))
            if not filiere_names:
                filiere_names = list(
                    WhitelistedUser.objects.filter(department__iexact=dept, is_active=True)
                    .exclude(filiere='').exclude(filiere__isnull=True)
                    .values_list('filiere', flat=True).distinct()
                )
            if filiere_names:
                names = []
                for team in Team.objects.all():
                    if any(_filieres_match(team.filiere or '', f) for f in filiere_names):
                        names.append(team.name)
                me = _display_name(user)
                names.extend(Team.objects.filter(encadrant__iexact=me).values_list('name', flat=True))
                return list(dict.fromkeys(names))

    if is_chef_filiere(user):
        user_filieres = _get_user_filieres(user)
        if user_filieres:
            names = []
            for team in Team.objects.all():
                if any(_filieres_match(team.filiere or '', f) for f in user_filieres):
                    names.append(team.name)
            me = _display_name(user)
            names.extend(Team.objects.filter(encadrant__iexact=me).values_list('name', flat=True))
            return list(dict.fromkeys(names))

    if is_encadrant(user) or is_teacher(user):
        me = _display_name(user)
        return list(Team.objects.filter(encadrant__iexact=me).values_list('name', flat=True))

    team = _get_student_team(user)
    return [team.name] if team else []


def _get_allowed_message_contacts(user) -> list:
    """
    Direct messaging:
    - Admin ↔ encadrant (teachers) only
    - Students: team groups only (no direct)
    - Encadrant: admins only (reply to admin)
    """
    me = _display_name(user)
    me_norm = _norm_person_name(me)
    contacts: dict[str, str] = {}

    def add(name: str):
        n = (name or '').strip()
        if not n or _norm_person_name(n) == me_norm:
            return
        if _is_student_name(n):
            return
        contacts[_norm_person_name(n)] = n

    if is_admin(user):
        for name in _iter_teacher_names():
            add(name)
        for partner in _get_message_thread_partners(user):
            if _is_teacher_name(partner):
                add(partner)
    elif is_teacher(user) or is_encadrant(user):
        _add_admin_contacts(contacts, me_norm)
        for partner in _get_message_thread_partners(user):
            if _is_admin_name(partner):
                add(partner)

    return sorted(contacts.values(), key=str.lower)


def _can_message_user(user, other_name: str) -> bool:
    if not other_name or _is_student_name(other_name):
        return False
    other_norm = _norm_person_name(other_name)
    return any(_norm_person_name(c) == other_norm for c in _get_allowed_message_contacts(user))


def _mark_team_messages_read(user, team_name: str):
    name = _display_name(user)
    for msg in Message.objects.filter(chat_type=Message.CHAT_TEAM, receiver__iexact=team_name):
        readers = list(msg.read_by or [])
        if name not in readers:
            readers.append(name)
            msg.read_by = readers
            msg.save(update_fields=['read_by'])


class IsAdminOrReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return is_admin(request.user) or is_chef_departement(request.user) or is_chef_filiere(request.user)

class FiliereViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated]
    queryset = Filiere.objects.all()
    serializer_class = FiliereSerializer

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return Filiere.objects.none()
        return _filiere_queryset_for_user(user)

    def create(self, request, *args, **kwargs):
        if is_admin(request.user):
            return super().create(request, *args, **kwargs)
        if is_chef_departement(request.user):
            dept = (request.data.get('department') or '').strip()
            if not _user_can_manage_department(request.user, dept):
                return Response({'error': 'You can only add filières in your department.'}, status=status.HTTP_403_FORBIDDEN)
            return super().create(request, *args, **kwargs)
        return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

    def update(self, request, *args, **kwargs):
        filiere = self.get_object()
        if not _user_can_manage_filiere(request.user, filiere.name):
            return Response({'error': 'You can only update filières in your scope.'}, status=status.HTTP_403_FORBIDDEN)
        if not (is_admin(request.user) or is_chef_filiere(request.user) or is_chef_departement(request.user)):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, **kwargs, partial=True)

    def destroy(self, request, *args, **kwargs):
        filiere = self.get_object()
        if is_admin(request.user):
            return super().destroy(request, *args, **kwargs)
        if is_chef_departement(request.user):
            if not _user_can_manage_filiere(request.user, filiere.name):
                return Response(
                    {'error': 'You can only delete filières in your department.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
            return super().destroy(request, *args, **kwargs)
        return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)


class IsOwnerOrAdminFilterMixin:
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return self.queryset.none()
        if is_admin(user) or is_chef_filiere(user) or is_encadrant(user) or is_chef_departement(user):
            return self.queryset.all()
        return self.queryset.filter(owner=user)

    def perform_create(self, serializer):
        serializer.save(owner=self.request.user)


class TeamViewSet(IsOwnerOrAdminFilterMixin, viewsets.ModelViewSet):
    queryset = Team.objects.all()
    serializer_class = TeamSerializer

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return self.queryset.none()

        # Admin sees everything
        if is_admin(user):
            return self.queryset.all()

        user_name = user.first_name or user.username

        # Chef Département: teams in department filières + own supervised teams
        if is_chef_departement(user):
            dept_filieres = _get_department_filieres(_get_user_department(user))
            q = models.Q(pk__in=[])
            for f in dept_filieres:
                q |= models.Q(filiere__iexact=f)
            enc_q = models.Q(encadrant__iexact=user_name)
            if dept_filieres:
                return self.queryset.filter(q | enc_q).distinct()
            return self.queryset.filter(enc_q)

        # Chef Filière: teams in their filière(s) + own supervised teams
        if is_chef_filiere(user):
            user_filieres = _get_user_filieres(user)
            q = models.Q(pk__in=[])
            for f in user_filieres:
                q |= models.Q(filiere__iexact=f)
            enc_q = models.Q(encadrant__iexact=user_name)
            if user_filieres:
                return self.queryset.filter(q | enc_q).distinct()
            return self.queryset.filter(enc_q)

        user_profile = getattr(user, 'profile', None)
        user_role = user_profile.role if user_profile else ""

        # Teachers (Encadrants) see ONLY their supervised teams (assigned by admin)
        if user_role == "Teacher" or is_encadrant(user):
            return self.queryset.filter(encadrant__iexact=user_name)

        # Students: actual team membership ALWAYS takes priority
        # Check if student is already in a team (admin may have assigned them)
        member_team = self.queryset.filter(members__contains=user_name).first()
        if member_team and member_team.filiere:
            return self.queryset.filter(filiere=member_team.filiere)

        # No team yet — fall back to whitelist / team filière so they can browse
        filieres = _student_viewer_filieres(user)
        if filieres:
            q = models.Q()
            for f in filieres:
                q |= models.Q(filiere__iexact=f)
            return self.queryset.filter(q)

        # Last fallback: only teams they are a member of
        return self.queryset.filter(members__contains=user_name)

    def destroy(self, request, *args, **kwargs):
        team = self.get_object()
        if not _user_can_manage_team(request.user, team):
            return Response(
                {'error': 'Permission denied. Only administrators or chefs in scope can delete teams.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().destroy(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        """Validate one-team-per-student before saving edits."""
        instance = self.get_object()
        if not is_admin(request.user) and not _user_can_manage_team(request.user, instance):
            user_name = request.user.first_name or request.user.username
            if user_name not in (instance.members or []):
                return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        
        new_name = request.data.get('name', instance.name)
        if new_name != instance.name and Team.objects.filter(name__iexact=new_name).exists():
            return Response(
                {'error': f'Team with name "{new_name}" already exists.'},
                status=status.HTTP_400_BAD_REQUEST
            )

        new_members = request.data.get('members', instance.members)
        if isinstance(new_members, list):
            conflicts = check_member_conflicts(new_members, exclude_team_id=instance.id)
            if conflicts:
                return Response(
                    {'error': f'{", ".join(conflicts)} is already in another team. A student can only be in one team.'},
                    status=status.HTTP_400_BAD_REQUEST
                )
        partial = kwargs.pop('partial', False)
        serializer = self.get_serializer(instance, data=request.data, partial=partial)
        serializer.is_valid(raise_exception=True)
        self.perform_update(serializer)
        return Response(serializer.data)

    @action(detail=True, methods=['post'], url_path='assign-encadrant')
    def assign_encadrant(self, request, pk=None):
        """Allows Admin or Chef in scope to assign an encadrant to a team."""
        team = self.get_object()
        if not _user_can_manage_team(request.user, team):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        encadrant_name = (request.data.get('encadrant') or '').strip()
        if encadrant_name:
            enc_user = _find_user_by_display_name(encadrant_name)
            if enc_user and not is_teacher(enc_user):
                return Response(
                    {'error': 'Selected user is not a teacher/encadrant.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if enc_user and team.filiere and not _user_in_team_filiere(enc_user, team.filiere):
                return Response(
                    {'error': f'Encadrant must belong to filière "{team.filiere}".'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        team.encadrant = encadrant_name
        team.save()
        return Response({'message': f'Encadrant "{encadrant_name}" assigned to team "{team.name}".', 'team': TeamSerializer(team).data})

    @action(detail=False, methods=['post'], url_path='create-with-invites')
    def create_with_invites(self, request):
        user_name = request.user.first_name or request.user.username
        if not is_admin(request.user) and Team.objects.filter(members__contains=user_name).exists():
            return Response({'error': 'You are already in a team. Please leave your current team before creating a new one.'}, status=status.HTTP_400_BAD_REQUEST)

        data = request.data
        name = data.get('name')
        
        if Team.objects.filter(name__iexact=name).exists():
            return Response({'error': f'Team with name "{name}" already exists.'}, status=status.HTTP_400_BAD_REQUEST)

        filiere = data.get('filiere')
        topic = data.get('topic', '')
        invited_emails = data.get('invited_emails', [])
        direct_members = data.get('direct_members', [])  # Admin-only: add without invitation

        leader_name = user_name

        if not is_admin(request.user) and filiere:
            if _user_has_chef_responsibility(request.user):
                if not _user_can_manage_team_filiere(request.user, filiere):
                    return Response(
                        {'error': 'You can only create teams in your filière scope.'},
                        status=status.HTTP_403_FORBIDDEN,
                    )
            else:
                creator_filieres = _get_user_filieres(request.user)
                if creator_filieres and not any(_filieres_match(f, filiere) for f in creator_filieres):
                    return Response(
                        {'error': 'You can only create teams in your own filière.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

        # Admin / Chef: direct member assignment (no invitations)
        if (is_admin(request.user) or _user_has_chef_responsibility(request.user)) and direct_members:
            members_list = [m.strip() for m in direct_members if m.strip()]
            # Enforce one-team-per-student
            conflicts = check_member_conflicts(members_list)
            if conflicts:
                return Response(
                    {'error': f'{', '.join(conflicts)} is already in another team. A student can only be in one team.'},
                    status=status.HTTP_400_BAD_REQUEST
                )
            if filiere:
                for member_name in members_list:
                    member_user = User.objects.filter(
                        models.Q(first_name=member_name) | models.Q(username=member_name)
                    ).first()
                    if member_user and not _user_in_team_filiere(member_user, filiere):
                        return Response(
                            {'error': f'{member_name} is not in filière "{filiere}".'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
            team = Team.objects.create(
                owner=request.user,
                name=name,
                filiere=filiere,
                topic=topic,
                members=members_list
            )
            return Response(TeamSerializer(team).data, status=status.HTTP_201_CREATED)

        team = Team.objects.create(
            owner=request.user,
            name=name,
            filiere=filiere,
            topic=topic,
            members=[leader_name]
        )

        for email in invited_emails:
            if email.lower() == request.user.email.lower():
                continue
            target_user = User.objects.filter(email__iexact=email).first()
            if target_user:
                target_name = target_user.first_name or target_user.username
                if Team.objects.filter(members__contains=target_name).exists():
                    continue  # Skip users already in a team
                if not _user_in_team_filiere(target_user, filiere):
                    continue  # Same filière only

            Notification.objects.create(
                user=target_user,
                email=email,
                sender=request.user,
                text=f"You have been invited to join team '{name}'.",
                type='team_invite',
                related_id=team.id
            )

        return Response(TeamSerializer(team).data, status=status.HTTP_201_CREATED)

    @action(detail=True, methods=['post'], url_path='leave')
    def leave_team(self, request, pk=None):
        team = self.get_object()
        user_name = request.user.first_name or request.user.username
        
        if user_name in team.members:
            team.members.remove(user_name)
            if len(team.members) == 0:
                team_name = team.name
                team.delete()
                return Response({'message': f'You left the team. Team "{team_name}" was deleted because it has no members left.'})
            else:
                team.save()
                return Response({'message': f'You left the team "{team.name}".', 'team': TeamSerializer(team).data})
        
        return Response({'error': 'You are not a member of this team.'}, status=status.HTTP_400_BAD_REQUEST)

    @action(detail=True, methods=['post'], url_path='invite-users')
    def invite_users(self, request, pk=None):
        team = self.get_object()
        invited_emails = request.data.get('invited_emails', [])
        
        count = 0
        for email in invited_emails:
            if email.lower() == request.user.email.lower():
                continue
            target_user = User.objects.filter(email__iexact=email).first()
            if target_user:
                target_name = target_user.first_name or target_user.username
                if Team.objects.filter(members__contains=target_name).exists():
                    continue  # Skip users already in a team
                if not _user_in_team_filiere(target_user, team.filiere):
                    continue  # Same filière only
            
            Notification.objects.create(
                user=target_user,
                email=email,
                sender=request.user,
                text=f"You have been invited to join team '{team.name}'.",
                type='team_invite',
                related_id=team.id
            )
            count += 1
            
        return Response({'message': f'Sent {count} invitations successfully.'})
class TopicViewSet(IsOwnerOrAdminFilterMixin, viewsets.ModelViewSet):
    queryset = Topic.objects.all()
    serializer_class = TopicSerializer

    def _get_whitelist_entry(self, user):
        """Find the whitelist entry for this user (email-based for teachers, code_apogee for students)."""
        from .models import WhitelistedUser
        if user.email:
            try:
                return WhitelistedUser.objects.get(email__iexact=user.email, is_active=True)
            except WhitelistedUser.DoesNotExist:
                pass
        try:
            return WhitelistedUser.objects.get(code_apogee=user.username, is_active=True)
        except WhitelistedUser.DoesNotExist:
            return None

    def _get_user_filieres(self, user):
        """Return list of filières this user has access to (normalized set)."""
        entry = self._get_whitelist_entry(user)
        if entry:
            return entry.get_filieres()
        # Fallback: check team membership
        user_name = user.first_name or user.username
        team = Team.objects.filter(members__contains=user_name).first()
        if team and team.filiere:
            return [team.filiere]
        return []

    def _normalize_filiere(self, name):
        """Normalize filière name for comparison (strip accents, lowercase)."""
        import unicodedata
        if not name:
            return ""
        nfkd = unicodedata.normalize('NFKD', name)
        return ''.join(c for c in nfkd if not unicodedata.combining(c)).lower().strip()

    def _filiere_qs_filter(self, filieres):
        """Build a Q filter that matches any of the given filières (accent-insensitive)."""
        if not filieres:
            return models.Q(pk__in=[])  # empty result
        q = models.Q()
        for f in filieres:
            q |= models.Q(filiere__iexact=f)
        return q

    def _get_dept_filieres(self, department):
        """Get all filières belonging to a department (from Filiere model or whitelist inference)."""
        from .models import Filiere, WhitelistedUser
        filiere_names = list(Filiere.objects.filter(
            department__iexact=department
        ).values_list('name', flat=True))
        if filiere_names:
            return filiere_names
        # Infer from whitelist: anyone with this department has a filière listed
        return list(WhitelistedUser.objects.filter(
            department__iexact=department, is_active=True
        ).exclude(filiere='').exclude(filiere__isnull=True
        ).values_list('filiere', flat=True).distinct())

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return self.queryset.none()

        # Admins and chefs can see hidden topics (so they can show them back).
        # Everyone else (students, encadrants) only sees visible topics.
        can_see_hidden = is_admin(user) or is_chef_departement(user) or is_chef_filiere(user)
        visible_qs = self.queryset.all() if can_see_hidden else self.queryset.filter(is_hidden=False)

        # Admin: see everything (including hidden)
        if is_admin(user):
            return visible_qs

        # Chef Département: see all topics in their department's filières
        if is_chef_departement(user):
            entry = self._get_whitelist_entry(user)
            dept = entry.department if entry else ''
            if dept:
                dept_filieres = self._get_dept_filieres(dept)
                if dept_filieres:
                    return visible_qs.filter(self._filiere_qs_filter(dept_filieres)).distinct()
            return visible_qs

        # Chef Filière / Encadrant: see topics in their filière(s) only
        if is_chef_filiere(user) or is_encadrant(user):
            user_filieres = self._get_user_filieres(user)
            if user_filieres:
                return visible_qs.filter(self._filiere_qs_filter(user_filieres)).distinct()
            return visible_qs

        # Student: see Approved topics in their filière + own proposals + team's selected topic
        user_name = user.first_name or user.username
        user_filieres = self._get_user_filieres(user)
        user_teams = Team.objects.filter(members__contains=user_name).values_list('name', flat=True)
        return visible_qs.filter(
            (models.Q(status='Approved') & self._filiere_qs_filter(user_filieres)) |
            models.Q(owner=user) |
            models.Q(assignedTeam__in=user_teams)
        ).distinct()

    def perform_create(self, serializer):
        user = self.request.user
        user_name = user.first_name or user.username

        # Resolve the authoritative filière from whitelist (fixes empty/mismatched filière from frontend)
        from .models import WhitelistedUser
        authoritative_filiere = serializer.validated_data.get('filiere', '')
        if not authoritative_filiere:
            entry = get_whitelist_entry(user)
            if entry:
                filieres = entry.get_filieres()
                authoritative_filiere = filieres[0] if filieres else (entry.filiere or '')
            if not authoritative_filiere:
                user_filieres = _get_user_filieres(user)
                authoritative_filiere = user_filieres[0] if user_filieres else ''

        # Admin can always create topics (auto-approved)
        if is_admin(user):
            serializer.save(owner=user, status='Approved', filiere=authoritative_filiere)
            return
        # Non-admin: only allowed during Step 2 (Topic Proposal)
        active_year = AcademicYear.objects.filter(active=True).first()
        if not active_year or active_year.step != 2:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied("Topic proposals are only allowed during Step 2 (Topic Proposal).")
        # Encadrant/Chef topics are auto-approved; student topics need review
        if is_encadrant(user) or is_chef_filiere(user) or is_chef_departement(user):
            serializer.save(owner=user, status='Approved', filiere=authoritative_filiere,
                            proposer=user_name, proposerType='Teacher')
        else:
            serializer.save(owner=user, status='Proposed', filiere=authoritative_filiere,
                            proposer=user_name, proposerType='Student')

    def update(self, request, *args, **kwargs):
        """Non-admin users can only edit topics during Step 2."""
        topic = self.get_object()
        if not is_admin(request.user) and not _user_can_manage_topic(request.user, topic):
            active_year = AcademicYear.objects.filter(active=True).first()
            if not active_year or active_year.step != 2:
                return Response(
                    {'error': 'Topic modifications are only allowed during Step 2 (Topic Proposal).'},
                    status=status.HTTP_403_FORBIDDEN
                )
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        """Non-admin users can only edit topics during Step 2. Chefs/admins may hide topics in scope."""
        topic = self.get_object()
        if 'is_hidden' in request.data and not (is_admin(request.user) or _user_can_manage_topic(request.user, topic)):
            return Response({'error': 'Only administrators or chefs in scope can hide topics.'}, status=status.HTTP_403_FORBIDDEN)
        new_status = request.data.get('status')
        if new_status in ('Approved', 'Rejected', 'Proposed'):
            topic = self.get_object()
            if not _user_can_validate_topic(request.user, topic):
                return Response(
                    {'error': 'You can only approve or reject topics in your filière scope.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
        if not is_admin(request.user) and not _user_can_manage_topic(request.user, topic):
            active_year = AcademicYear.objects.filter(active=True).first()
            if not active_year or active_year.step != 2:
                if new_status not in ('Approved', 'Rejected', 'Proposed'):
                    return Response(
                        {'error': 'Topic modifications are only allowed during Step 2 (Topic Proposal).'},
                        status=status.HTTP_403_FORBIDDEN
                    )
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        topic = self.get_object()
        if not is_admin(request.user) and not _user_can_manage_topic(request.user, topic) and topic.owner_id != request.user.id:
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=['post'], url_path='bulk-visibility')
    def bulk_visibility(self, request):
        """Admin or Chef in scope: hide or show approved topics (optional filière filter)."""
        if not (is_admin(request.user) or is_chef_filiere(request.user) or is_chef_departement(request.user)):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        hide = request.data.get('hide', True)
        status_filter = request.data.get('status', 'Approved')
        filiere = (request.data.get('filiere') or '').strip()

        qs = Topic.objects.filter(status=status_filter)
        if filiere and filiere.lower() != 'all':
            qs = qs.filter(filiere__iexact=filiere)

        if not is_admin(request.user):
            managed = _user_managed_filieres(request.user) or []
            if managed:
                qs = qs.filter(pk__in=[
                    t.pk for t in qs if _topic_in_filieres(t.filiere, managed)
                ])
            else:
                qs = qs.none()

        count = qs.update(is_hidden=bool(hide))
        verb = 'hidden from' if hide else 'visible to'
        return Response({
            'message': f'{count} topic(s) are now {verb} all users.',
            'count': count,
            'is_hidden': bool(hide),
        })

    @action(detail=True, methods=['post'], url_path='validate')
    def validate_topic(self, request, pk=None):
        """Allows Admin, Chef de Filière, or Chef de Département to approve/reject in scope."""
        topic = self.get_object()
        if not _user_can_validate_topic(request.user, topic):
            return Response({'error': 'Permission denied for this filière.'}, status=status.HTTP_403_FORBIDDEN)
        decision = request.data.get('decision')  # 'Approved' or 'Rejected'
        if decision not in ['Approved', 'Rejected']:
            return Response({'error': 'decision must be "Approved" or "Rejected".'}, status=status.HTTP_400_BAD_REQUEST)
        topic.status = decision if decision == 'Approved' else 'Proposed'
        topic.save()
        return Response({'message': f'Topic "{topic.title}" has been {decision}.'})

    @action(detail=True, methods=['post'], url_path='select')
    def select_topic(self, request, pk=None):
        """First Come First Served: A team selects an approved topic.
        Students: only during Step 3. Admin/Chef in scope: anytime."""
        topic = self.get_object()
        if not is_admin(request.user) and not _user_can_manage_topic(request.user, topic):
            active_year = AcademicYear.objects.filter(active=True).first()
            if not active_year or active_year.step != 3:
                return Response(
                    {'error': 'Topic selection is only available during Step 3 (Topic Selection).'},
                    status=status.HTTP_403_FORBIDDEN
                )
        if topic.status != 'Approved':
            return Response({'error': 'This topic is not available for selection.'}, status=status.HTTP_400_BAD_REQUEST)
        if topic.assignedTeam:
            return Response({'error': 'This topic has already been selected by another team.'}, status=status.HTTP_409_CONFLICT)
        team_name = request.data.get('team_name')
        if not team_name:
            return Response({'error': 'team_name is required.'}, status=status.HTTP_400_BAD_REQUEST)
        team = Team.objects.filter(name=team_name).first()
        if not is_admin(request.user) and _user_can_manage_topic(request.user, topic):
            if not team or not _user_can_manage_team(request.user, team):
                return Response({'error': 'You can only assign topics to teams in your scope.'}, status=status.HTTP_403_FORBIDDEN)
        # FIFO: assign topic to team
        topic.assignedTeam = team_name
        topic.status = 'Selected'
        topic.save()
        # Also update the team's topic field
        if team:
            team.topic = topic.title
            team.save()
        return Response({'message': f'Topic "{topic.title}" successfully selected by team "{team_name}".'})

    @action(detail=True, methods=['post'], url_path='deselect')
    def deselect_topic(self, request, pk=None):
        """Release a topic selection — returns it to Approved (available again).
        Allowed: admin, chef in scope, or the student whose team owns the topic."""
        topic = self.get_object()
        if topic.status not in ('Selected', 'Locked'):
            return Response({'error': 'This topic is not currently selected.'}, status=status.HTTP_400_BAD_REQUEST)

        user = request.user
        user_name = user.first_name or user.username

        if not is_admin(user) and not _user_can_manage_topic(user, topic):
            user_teams = list(Team.objects.filter(members__contains=user_name).values_list('name', flat=True))
            if topic.assignedTeam not in user_teams:
                return Response(
                    {'error': "You can only remove your own team's topic selection."},
                    status=status.HTTP_403_FORBIDDEN
                )

        # Clear the team's topic field
        prev_team_name = topic.assignedTeam
        team = Team.objects.filter(name=prev_team_name).first()
        if team:
            team.topic = ''
            team.save()

        # Reset topic to Approved so other teams can select it
        topic.assignedTeam = None
        topic.status = 'Approved'
        topic.save()

        return Response({'message': f'Topic "{topic.title}" has been released and is available again.'})


class TopicImportView(views.APIView):
    """
    POST /api/topics/import/
    Admin-only bulk import of topics from CSV (parsed on frontend).
    Expected JSON: [{ "filiere": "...", "title": "...", "description": "..." }, ...]
    All imported topics are created with status='Approved' (go directly to Available).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not is_admin(request.user):
            return Response({'error': 'Admin only.'}, status=status.HTTP_403_FORBIDDEN)

        items = request.data if isinstance(request.data, list) else request.data.get('topics', [])
        if not items:
            return Response({'error': 'No data provided.'}, status=status.HTTP_400_BAD_REQUEST)

        created, errors = 0, []
        for i, item in enumerate(items):
            filiere = str(item.get('filiere', '')).strip()
            title = str(item.get('title', '')).strip()
            description = str(item.get('description', '')).strip()

            if not filiere or not title:
                errors.append({'row': i + 1, 'reason': 'filiere and title are required.'})
                continue

            Topic.objects.create(
                owner=request.user,
                title=title,
                description=description or title,
                filiere=filiere,
                proposer='Admin Import',
                proposerType='Teacher',
                status='Approved',
            )
            created += 1

        return Response({
            'message': f'Import complete: {created} topics created, {len(errors)} errors.',
            'created': created,
            'errors': errors,
        }, status=status.HTTP_201_CREATED if created else status.HTTP_400_BAD_REQUEST)


class SubmissionViewSet(IsOwnerOrAdminFilterMixin, viewsets.ModelViewSet):
    queryset = Submission.objects.all()
    serializer_class = SubmissionSerializer

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return self.queryset.none()

        scoped_teams = _team_names_in_scope_for_user(user)
        if scoped_teams is None:
            return self.queryset.all()
        if not scoped_teams:
            return self.queryset.none()

        user_name = user.first_name or user.username
        if _is_student_user(user):
            return self.queryset.filter(
                models.Q(owner=user) | models.Q(team__in=scoped_teams)
            ).distinct()

        return self.queryset.filter(team__in=scoped_teams).distinct()

    def update(self, request, *args, **kwargs):
        submission = self.get_object()
        if not is_admin(request.user) and not _user_can_manage_submission(request.user, submission):
            if submission.owner_id != request.user.id:
                return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        submission = self.get_object()
        if not is_admin(request.user) and not _user_can_manage_submission(request.user, submission):
            if submission.owner_id != request.user.id:
                return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        submission = self.get_object()
        if not is_admin(request.user) and not _user_can_manage_submission(request.user, submission):
            if submission.owner_id != request.user.id:
                return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        return super().destroy(request, *args, **kwargs)

    @action(detail=True, methods=['post'], url_path='feedback')
    def add_feedback(self, request, pk=None):
        """Allows an Encadrant or Chef in scope to add feedback/comments to a submission."""
        submission = self.get_object()
        if not is_encadrant(request.user) and not _user_can_manage_submission(request.user, submission):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        feedback = request.data.get('feedback', '')
        submission.abstract = feedback
        submission.save()
        return Response({'message': 'Feedback added to submission.'})


class DefenseViewSet(IsOwnerOrAdminFilterMixin, viewsets.ModelViewSet):
    queryset = Defense.objects.all()
    serializer_class = DefenseSerializer

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return self.queryset.none()

        scoped_teams = _team_names_in_scope_for_user(user)
        if scoped_teams is None:
            return self.queryset.all()
        if not scoped_teams:
            return self.queryset.none()

        if _is_student_user(user):
            return self.queryset.filter(team__in=scoped_teams).distinct()

        return self.queryset.filter(team__in=scoped_teams).distinct()

    def create(self, request, *args, **kwargs):
        """Admin or Chef in scope can schedule defenses."""
        if not (is_admin(request.user) or is_chef_filiere(request.user) or is_chef_departement(request.user)):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        team_name = (request.data.get('team') or '').strip()
        if team_name and not is_admin(request.user):
            team = Team.objects.filter(name=team_name).first()
            if not team or not _user_can_manage_team(request.user, team):
                return Response({'error': 'You can only schedule defenses for teams in your scope.'}, status=status.HTTP_403_FORBIDDEN)
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        defense = self.get_object()
        if not _user_can_manage_defense(request.user, defense):
            return Response(
                {'error': 'Permission denied.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        defense = self.get_object()
        if not _user_can_manage_defense(request.user, defense):
            return Response(
                {'error': 'Permission denied.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        defense = self.get_object()
        if not _user_can_manage_defense(request.user, defense):
            return Response(
                {'error': 'Permission denied.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().destroy(request, *args, **kwargs)


class DepartmentViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated]
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return Department.objects.none()
        return _department_queryset_for_user(user)

    def create(self, request, *args, **kwargs):
        if not is_admin(request.user):
            return Response({'error': 'Only administrators can create departments.'}, status=status.HTTP_403_FORBIDDEN)
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        department = self.get_object()
        if not _user_can_manage_department(request.user, department.name):
            return Response({'error': 'You can only update your own department.'}, status=status.HTTP_403_FORBIDDEN)
        if not (is_admin(request.user) or is_chef_departement(request.user)):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        return self.update(request, *args, **kwargs, partial=True)

    def destroy(self, request, *args, **kwargs):
        if not is_admin(request.user):
            return Response({'error': 'Only administrators can delete departments.'}, status=status.HTTP_403_FORBIDDEN)
        return super().destroy(request, *args, **kwargs)


class AnnouncementViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated]
    queryset = Announcement.objects.all()
    serializer_class = AnnouncementSerializer

    def get_queryset(self):
        from django.utils import timezone
        user = self.request.user
        if not user.is_authenticated:
            return self.queryset.none()
        # Auto-purge any expired announcements from the database
        self.queryset.filter(expires_at__isnull=False, expires_at__lte=timezone.now()).delete()
        # Return only non-expired announcements
        active_qs = self.queryset.filter(models.Q(expires_at__isnull=True) | models.Q(expires_at__gt=timezone.now()))
        if is_admin(user):
            return active_qs
        visible_ids = [
            ann.pk for ann in active_qs
            if _announcement_visible_to_user(user, ann)
        ]
        return active_qs.filter(pk__in=visible_ids)

    def create(self, request, *args, **kwargs):
        """Admin, Chef de Département, Chef de Filière, and Encadrants can publish announcements."""
        if not (is_admin(request.user) or is_chef_departement(request.user) or is_chef_filiere(request.user) or is_encadrant(request.user)):
            return Response({'error': 'Permission denied. Only Admins, Chefs, and Encadrants can publish announcements.'}, status=status.HTTP_403_FORBIDDEN)
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        """Admin, Chef in scope, or the author can edit announcements."""
        announcement = self.get_object()
        if not _user_can_manage_announcement(request.user, announcement):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        return super().update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        """Admin, Chef in scope, or the author can delete announcements."""
        announcement = self.get_object()
        if not _user_can_manage_announcement(request.user, announcement):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        return super().destroy(request, *args, **kwargs)


class AcademicYearViewSet(viewsets.ModelViewSet):
    queryset = AcademicYear.objects.all().order_by('-active', '-label')
    serializer_class = AcademicYearSerializer
    permission_classes = [permissions.IsAuthenticated]

    def _admin_required(self, request):
        if not is_admin(request.user):
            return Response({'error': 'Permission denied. Admin role required.'}, status=status.HTTP_403_FORBIDDEN)
        return None

    def create(self, request, *args, **kwargs):
        denied = self._admin_required(request)
        if denied:
            return denied
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        denied = self._admin_required(request)
        if denied:
            return denied
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        denied = self._admin_required(request)
        if denied:
            return denied
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        denied = self._admin_required(request)
        if denied:
            return denied
        return super().destroy(request, *args, **kwargs)

    def _deactivate_others(self, keep_pk):
        AcademicYear.objects.exclude(pk=keep_pk).update(active=False)

    def perform_create(self, serializer):
        instance = serializer.save()
        if instance.active:
            self._deactivate_others(instance.pk)

    def perform_update(self, serializer):
        instance = serializer.save()
        if instance.active:
            self._deactivate_others(instance.pk)


class MessageViewSet(viewsets.ModelViewSet):
    """Direct and team group messaging."""
    serializer_class = MessageSerializer
    permission_classes = [permissions.IsAuthenticated]

    def _get_name(self):
        return _display_name(self.request.user)

    def get_queryset(self):
        name = self._get_name()
        if not name:
            return Message.objects.none()

        team_names = [t.name for t in _user_accessible_teams(self.request.user)]
        team_q = (
            models.Q(chat_type=Message.CHAT_TEAM, receiver__in=team_names)
            if team_names
            else models.Q(pk__in=[])
        )

        direct_q = models.Q(chat_type=Message.CHAT_DIRECT) & _participant_q(name)

        # Student: team groups only
        if not (is_admin(self.request.user) or is_teacher(self.request.user) or is_encadrant(self.request.user)):
            return Message.objects.filter(team_q).order_by('timestamp')

        # Admin & encadrant: team groups + direct (admin ↔ encadrant)
        return Message.objects.filter(team_q | direct_q).order_by('timestamp')

    @action(detail=False, methods=['get'], url_path='allowed-contacts')
    def allowed_contacts(self, request):
        profile = getattr(request.user, 'profile', None)
        role = profile.role if profile else 'Student'
        names = _get_allowed_message_contacts(request.user)
        teams = _get_allowed_team_groups(request.user)
        details = []
        seen = set()
        for name in names:
            payload = _contact_profile_payload(name)
            if not payload:
                continue
            key = _norm_person_name(payload.get('full_name') or name)
            if key in seen:
                continue
            seen.add(key)
            details.append(payload)
        return Response({
            'role': role,
            'contacts': names,
            'teams': teams,
            'contact_details': details,
        })

    @action(detail=False, methods=['post'], url_path='mark-team-read')
    def mark_team_read(self, request):
        team_name = (request.data.get('team') or '').strip()
        if not _can_access_team(request.user, team_name):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        _mark_team_messages_read(request.user, team_name)
        return Response({'message': f'Team chat "{team_name}" marked as read.'})

    def create(self, request, *args, **kwargs):
        receiver = (request.data.get('receiver') or '').strip()
        chat_type = (request.data.get('chat_type') or Message.CHAT_DIRECT).strip().lower()
        if chat_type not in (Message.CHAT_DIRECT, Message.CHAT_TEAM):
            chat_type = Message.CHAT_DIRECT

        if chat_type == Message.CHAT_TEAM:
            if not _can_message_team(request.user, receiver):
                return Response(
                    {'error': 'You are not allowed to message this team.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
        elif not _can_message_user(request.user, receiver):
            return Response(
                {'error': 'You are not allowed to message this user.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        data = request.data.copy()
        data['sender'] = self._get_name()
        data['chat_type'] = chat_type
        if chat_type == Message.CHAT_TEAM:
            data['is_read'] = False
            data['read_by'] = []
        serializer = self.get_serializer(data=data)
        serializer.is_valid(raise_exception=True)
        self.perform_create(serializer)
        headers = self.get_success_headers(serializer.data)
        return Response(serializer.data, status=status.HTTP_201_CREATED, headers=headers)

    def update(self, request, *args, **kwargs):
        return self.partial_update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        message = self.get_object()

        if request.data.get('mark_read'):
            if message.chat_type == Message.CHAT_TEAM:
                _mark_team_messages_read(self.request.user, message.receiver)
            serializer = self.get_serializer(message, context={'request': request})
            return Response(serializer.data)

        if 'content' in request.data:
            if not _is_message_sender(request.user, message):
                return Response(
                    {'error': 'You can only edit your own messages.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
            content = (request.data.get('content') or '').strip()
            if not content:
                return Response(
                    {'error': 'Message cannot be empty.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            message.content = content
            message.save(update_fields=['content'])
            serializer = self.get_serializer(message, context={'request': request})
            return Response(serializer.data)

        return Response({'error': 'Nothing to update.'}, status=status.HTTP_400_BAD_REQUEST)

    def destroy(self, request, *args, **kwargs):
        message = self.get_object()
        if not _is_message_sender(request.user, message):
            return Response(
                {'error': 'You can only delete your own messages.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        message.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)

    def perform_create(self, serializer):
        serializer.save()


def _users_for_notification_audience(audience: str):
    """Resolve active users for a broadcast audience."""
    qs = User.objects.filter(is_active=True).select_related('profile')

    if audience == 'Students':
        wl = WhitelistedUser.objects.filter(role='Student', is_active=True)
        return qs.filter(
            models.Q(profile__role='Student')
            | models.Q(email__in=wl.values_list('email', flat=True))
            | models.Q(username__in=wl.values_list('code_apogee', flat=True))
        ).distinct()

    if audience == 'Teachers':
        wl = WhitelistedUser.objects.filter(role='Teacher', is_active=True)
        return qs.filter(
            models.Q(profile__role__in=['Teacher', 'Encadrant'])
            | models.Q(email__in=wl.values_list('email', flat=True))
        ).distinct()

    if audience == 'Admins':
        return qs.filter(
            models.Q(is_staff=True) | models.Q(profile__role__in=['Admin', 'Administrator'])
        ).distinct()

    if audience == 'All Users':
        return qs.distinct()

    return None


class NotificationViewSet(viewsets.ModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        q_user = models.Q(user=self.request.user)
        q_email = models.Q(email__iexact=self.request.user.email) if self.request.user.email else models.Q()
        return Notification.objects.filter(q_user | q_email).order_by('-created_at')

    def create(self, request, *args, **kwargs):
        return Response(
            {'error': 'Use POST /notifications/broadcast/ to send notifications.'},
            status=status.HTTP_405_METHOD_NOT_ALLOWED,
        )

    def update(self, request, *args, **kwargs):
        if not is_admin(request.user) and set(request.data.keys()) - {'unread'}:
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        notification = self.get_object()
        allowed_keys = set(request.data.keys())

        if is_admin(request.user):
            if allowed_keys - {'unread', 'text'}:
                return Response({'error': 'Only unread and text can be updated.'}, status=status.HTTP_400_BAD_REQUEST)
            if 'text' in request.data and notification.type == 'team_invite':
                return Response({'error': 'Team invitations cannot be edited.'}, status=status.HTTP_400_BAD_REQUEST)
        else:
            if allowed_keys - {'unread'}:
                return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)

        if 'text' in request.data:
            text = (request.data.get('text') or '').strip()
            if not text:
                return Response({'error': 'Notification message is required.'}, status=status.HTTP_400_BAD_REQUEST)
            if len(text) > 255:
                return Response({'error': 'Message must be 255 characters or fewer.'}, status=status.HTTP_400_BAD_REQUEST)

        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        notification = self.get_object()
        if not is_admin(request.user):
            return Response({'error': 'Permission denied.'}, status=status.HTTP_403_FORBIDDEN)
        if notification.sender_id != request.user.id:
            return Response(
                {'error': 'You can only delete notifications you sent.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        return super().destroy(request, *args, **kwargs)

    @action(detail=False, methods=['post'], url_path='broadcast')
    def broadcast(self, request):
        if not is_admin(request.user):
            return Response({'error': 'Permission denied. Admin role required.'}, status=status.HTTP_403_FORBIDDEN)

        text = (request.data.get('text') or '').strip()
        audience = (request.data.get('audience') or 'All Users').strip()

        if not text:
            return Response({'error': 'Notification message is required.'}, status=status.HTTP_400_BAD_REQUEST)
        if len(text) > 255:
            return Response({'error': 'Message must be 255 characters or fewer.'}, status=status.HTTP_400_BAD_REQUEST)

        users_qs = _users_for_notification_audience(audience)
        if users_qs is None:
            return Response({'error': 'Invalid audience.'}, status=status.HTTP_400_BAD_REQUEST)

        recipients = list(users_qs)
        recipient_ids = {user.id for user in recipients}
        created_rows = []

        for user in recipients:
            row = Notification.objects.create(
                user=user,
                email=user.email or None,
                sender=request.user,
                text=text,
                type='general',
                unread=True,
            )
            created_rows.append(row)

        # Always show a copy in the sender's inbox (without duplicating if already a recipient).
        if request.user.id not in recipient_ids:
            sender_row = Notification.objects.create(
                user=request.user,
                email=request.user.email or None,
                sender=request.user,
                text=f'[Sent to {audience}] {text}',
                type='sent',
                unread=True,
            )
            created_rows.append(sender_row)

        sender_copy = next(
            (row for row in created_rows if row.user_id == request.user.id),
            None,
        )

        return Response({
            'message': f'Notification sent to {len(recipients)} user{"s" if len(recipients) != 1 else ""}.',
            'count': len(recipients),
            'notification': NotificationSerializer(sender_copy).data if sender_copy else None,
        })

    @action(detail=False, methods=['post'], url_path='mark-all-read')
    def mark_all_read(self, request):
        updated = self.get_queryset().filter(unread=True).update(unread=False)
        return Response({
            'message': f'{updated} notification{"s" if updated != 1 else ""} marked as read.',
            'count': updated,
        })

    @action(detail=True, methods=['post'])
    def respond(self, request, pk=None):
        notification = self.get_object()
        action_type = request.data.get('action') # 'accept' or 'cancel'
        
        if notification.type == 'team_invite':
            if action_type == 'accept':
                team_id = notification.related_id
                try:
                    team = Team.objects.get(id=team_id)
                    user_name = request.user.first_name or request.user.username
                    conflicts = check_member_conflicts([user_name])
                    if conflicts:
                        return Response(
                            {'error': f'{user_name} is already in another team.'},
                            status=status.HTTP_400_BAD_REQUEST,
                        )
                    if user_name not in team.members:
                        team.members.append(user_name)
                        team.save()
                    notification.unread = False
                    notification.save()
                    return Response({'message': 'Invitation accepted.', 'team': TeamSerializer(team).data})
                except Team.DoesNotExist:
                    return Response({'error': 'Team no longer exists.'}, status=status.HTTP_404_NOT_FOUND)
            elif action_type == 'cancel':
                notification.unread = False
                notification.save()
                return Response({'message': 'Invitation canceled.'})
        
        return Response({'error': 'Invalid action or type.'}, status=status.HTTP_400_BAD_REQUEST)

class MilestoneViewSet(viewsets.ModelViewSet):
    queryset = Milestone.objects.all()
    serializer_class = MilestoneSerializer
    permission_classes = [permissions.IsAuthenticated]

    def create(self, request, *args, **kwargs):
        if not is_admin(request.user):
            return Response({'error': 'Permission denied. Admin role required.'}, status=status.HTTP_403_FORBIDDEN)
        return super().create(request, *args, **kwargs)

    def update(self, request, *args, **kwargs):
        if not is_admin(request.user):
            return Response({'error': 'Permission denied. Admin role required.'}, status=status.HTTP_403_FORBIDDEN)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        if not is_admin(request.user):
            return Response({'error': 'Permission denied. Admin role required.'}, status=status.HTTP_403_FORBIDDEN)
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        if not is_admin(request.user):
            return Response({'error': 'Permission denied. Admin role required.'}, status=status.HTTP_403_FORBIDDEN)
        return super().destroy(request, *args, **kwargs)
