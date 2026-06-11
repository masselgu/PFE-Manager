from rest_framework import status, views, permissions
from rest_framework.response import Response
from django.contrib.auth.models import User
from django.contrib.auth import authenticate
from django.contrib.auth.password_validation import validate_password
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.core.mail import send_mail
from django.conf import settings
from django.db.models import Q
from django.utils.encoding import force_bytes, force_str
from django.utils.http import urlsafe_base64_encode, urlsafe_base64_decode
from rest_framework.authtoken.models import Token
import re
import unicodedata
from .models import UserProfile, WhitelistedUser, Department, Filiere, Team

ADMIN_EMAIL = 'asselguiamin94@gmail.com'


def _require_admin_user(user) -> bool:
    if not user or not getattr(user, 'is_authenticated', False):
        return False
    if (user.email or '').lower() == ADMIN_EMAIL:
        return True
    profile = getattr(user, 'profile', None)
    role = (profile.role if profile else '') or ''
    return user.is_staff or role in ('Admin', 'Administrator')


def _normalize_teacher_responsibilities(role: str, responsibilities) -> list:
    """Every teacher is an encadrant; only Chef_* are stored as extras."""
    resp = list(responsibilities or [])
    if role in ('Teacher', 'Encadrant'):
        resp = [r for r in resp if r != 'Encadrant']
    return resp


def _norm_filiere(name: str) -> str:
    if not name:
        return ""
    import unicodedata
    return unicodedata.normalize('NFD', name).encode('ascii', 'ignore').decode('utf-8').lower().strip()


def _filieres_overlap(a_list, b_list) -> bool:
    if not a_list or not b_list:
        return False
    for a in a_list:
        for b in b_list:
            if _norm_filiere(a) == _norm_filiere(b):
                return True
    return False


def _viewer_is_student(user) -> bool:
    if not user or not getattr(user, 'is_authenticated', False):
        return False
    if user.is_staff or (user.email or '').lower() == ADMIN_EMAIL:
        return False
    profile = getattr(user, 'profile', None)
    role = profile.role if profile else 'Student'
    return role == 'Student'


def _dedupe_filieres(filieres: list) -> list:
    seen = set()
    out = []
    for f in filieres or []:
        if not f:
            continue
        key = _norm_filiere(f)
        if key and key not in seen:
            seen.add(key)
            out.append(f.strip())
    return out


def _team_filieres_for_user(user) -> list:
    """Filières from teams where this user is listed as a member (by display name)."""
    name = (user.first_name or user.username or "").strip()
    if not name:
        return []
    name_norm = _norm_filiere(name)
    filieres = []
    for team in Team.objects.all().only("filiere", "members"):
        members = team.members or []
        if not isinstance(members, list):
            continue
        if any(isinstance(m, str) and _norm_filiere(m) == name_norm for m in members):
            if team.filiere:
                filieres.append(team.filiere)
    return _dedupe_filieres(filieres)


def _student_viewer_filieres(user) -> list:
    """Whitelist filière(s) plus any filière from teams the student belongs to."""
    filieres = []
    entry = get_whitelist_entry(user)
    if entry:
        filieres.extend(entry.get_filieres())
    filieres.extend(_team_filieres_for_user(user))
    return _dedupe_filieres(filieres)


def _whitelist_visible_to_student_viewer(viewer, entry) -> bool:
    """Students may list only active classmates in the same filière."""
    if entry.role != 'Student' or not entry.is_active:
        return False
    return _filieres_overlap(_student_viewer_filieres(viewer), entry.get_filieres())


def get_whitelist_entry(user):
    """Find whitelist entry by email first, then by code_apogee (NumApogee username)."""
    if user.email:
        try:
            return WhitelistedUser.objects.get(email__iexact=user.email, is_active=True)
        except WhitelistedUser.DoesNotExist:
            pass
    # Student login: username == NumApogee == code_apogee
    try:
        return WhitelistedUser.objects.get(code_apogee=user.username, is_active=True)
    except WhitelistedUser.DoesNotExist:
        pass
    return None


def _whitelist_entry_for_account(user, whitelist_by_email, whitelist_by_apogee):
    """Resolve whitelist row for a Django user (email first, then Apogée username)."""
    if user.email:
        entry = whitelist_by_email.get(user.email.lower())
        if entry:
            return entry
    return whitelist_by_apogee.get(user.username)


# ── Filière → Department mapping ───────────────────────────────────────────
# Rule: Génie Informatique + IDS → shared dept "Informatique"
#       All other filières → their own dept (same name as filière)

def get_department_for_filiere(filiere_name: str) -> str:
    """Return the correct department name for a given filière.
    'Génie Informatique' and 'IDS' share department 'Informatique'.
    Every other filière gets a department named after itself."""
    norm = filiere_name.strip().lower()
    if 'informatique' in norm or norm == 'ids':
        return 'Informatique'
    return filiere_name.strip()


def ensure_filiere_and_department(filiere_name: str):
    """Auto-create Department + Filière DB records if they don't exist.
    Returns the Filière instance."""
    if not filiere_name:
        return None
    dept_name = get_department_for_filiere(filiere_name)

    # Auto-create Department (head defaults to empty string — editable later)
    dept, _ = Department.objects.get_or_create(
        name=dept_name,
        defaults={'head': '', 'filieres': 0, 'teams': 0, 'teachers': 0}
    )

    # Generate a simple code from the filière name (first letters of each word)
    words = filiere_name.split()
    auto_code = ''.join(w[0].upper() for w in words if w)[:10]

    filiere_obj, created = Filiere.objects.get_or_create(
        name=filiere_name,
        defaults={
            'code': auto_code,
            'department': dept_name,
            'teachers': 0, 'teams': 0, 'topics': 0, 'topicsApproved': 0,
        }
    )
    # If already exists but linked to wrong dept, update it
    if not created and filiere_obj.department != dept_name:
        filiere_obj.department = dept_name
        filiere_obj.save()
    return filiere_obj


def sync_profile_from_whitelist(user, entry):
    """Sync a user's profile with their whitelist entry (role, responsibilities, etc.).
    Also auto-creates the Department and Filière DB records for the student's filière."""
    profile, _ = UserProfile.objects.get_or_create(user=user)
    profile.role = entry.role
    profile.responsibilities = _normalize_teacher_responsibilities(
        entry.role, entry.responsibilities or []
    )
    profile.code_apogee = entry.code_apogee or ''

    # Auto-create Department + Filière for this student's filière
    filiere_name = entry.filiere or ''
    if filiere_name:
        dept_name = get_department_for_filiere(filiere_name)
        profile.department = dept_name
        ensure_filiere_and_department(filiere_name)
    else:
        profile.department = entry.department or ''

    profile.save()
    # Also sync Django user fields
    if not user.first_name:
        user.first_name = entry.full_name
        user.save()


class RegisterView(views.APIView):
    """
    Registration is restricted to whitelisted users only.
    Students register with NumApogée (code_apogee); teachers with email.
    The system automatically assigns the role and permissions from the whitelist.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        data = request.data
        password = data.get('password')
        name = (data.get('name') or '').strip()
        email = (data.get('email') or '').lower().strip()
        code_apogee = str(data.get('code_apogee') or '').strip()
        username = (data.get('username') or '').strip()

        if not password:
            return Response({'error': 'Password is required.'}, status=status.HTTP_400_BAD_REQUEST)

        is_master_admin = email == ADMIN_EMAIL
        whitelist_entry = None

        if code_apogee:
            try:
                whitelist_entry = WhitelistedUser.objects.get(
                    code_apogee=code_apogee, is_active=True, role='Student'
                )
            except WhitelistedUser.DoesNotExist:
                return Response(
                    {'error': 'Your NumApogée is not registered in this system. Please contact the administrator.'},
                    status=status.HTTP_403_FORBIDDEN,
                )
            username = code_apogee
            if not email and whitelist_entry.email:
                email = whitelist_entry.email.lower()
            if not name:
                name = whitelist_entry.full_name
        elif email:
            if not is_master_admin:
                try:
                    whitelist_entry = WhitelistedUser.objects.get(email__iexact=email, is_active=True)
                except WhitelistedUser.DoesNotExist:
                    return Response(
                        {'error': 'Your email is not registered in this system. Please contact the administrator.'},
                        status=status.HTTP_403_FORBIDDEN,
                    )
            username = email
            if not name and whitelist_entry:
                name = whitelist_entry.full_name
        else:
            return Response(
                {'error': 'Please provide your email (teachers) or NumApogée (students).'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not username:
            return Response({'error': 'Could not determine username.'}, status=status.HTTP_400_BAD_REQUEST)

        if User.objects.filter(username=username).exists():
            return Response({'error': 'An account already exists. Please sign in instead.'}, status=status.HTTP_400_BAD_REQUEST)

        temp_user = User(username=username, email=email or '', first_name=name or username)
        policy_errors = _validate_password_policy(password, temp_user)
        if policy_errors:
            return Response({'error': ' '.join(policy_errors)}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_password(password, temp_user)
        except ValidationError as exc:
            return Response({'error': ' '.join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

        user = User.objects.create_user(username=username, email=email or '', password=password)
        user.first_name = name if is_master_admin else (whitelist_entry.full_name if whitelist_entry else name)
        user.is_active = True
        user.is_staff = is_master_admin
        user.save()

        if is_master_admin:
            UserProfile.objects.create(user=user, role='Admin')
            return Response(
                {'message': 'Admin account created and automatically verified!'},
                status=status.HTTP_201_CREATED,
            )

        sync_profile_from_whitelist(user, whitelist_entry)
        return Response(
            {
                'message': (
                    f'Account created successfully! Welcome, {whitelist_entry.full_name}. '
                    f'Your role is: {whitelist_entry.role}.'
                ),
            },
            status=status.HTTP_201_CREATED,
        )


def _authenticate_login(identifier: str, password: str):
    """
    Authenticate with academic email or legacy username (email / NumApogée).
    """
    ident = (identifier or '').strip()
    if not ident or not password:
        return None

    user = authenticate(username=ident, password=password)
    if user:
        return user

    email_lower = ident.lower()
    if '@' in ident:
        for candidate in User.objects.filter(email__iexact=email_lower):
            user = authenticate(username=candidate.username, password=password)
            if user:
                return user

    for candidate in User.objects.filter(Q(username__iexact=ident) | Q(username__iexact=email_lower)):
        user = authenticate(username=candidate.username, password=password)
        if user:
            return user

    # Student whitelist: login email maps to NumApogée username
    try:
        entry = WhitelistedUser.objects.get(email__iexact=email_lower, is_active=True)
        if entry.code_apogee:
            user = authenticate(username=entry.code_apogee, password=password)
            if user:
                return user
    except WhitelistedUser.DoesNotExist:
        pass

    return None


class LoginView(views.APIView):
    """
    Login with academic email + passcode.
    Also supports legacy username (full email or NumApogée) for existing accounts.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        identifier = (
            request.data.get('email')
            or request.data.get('username')
            or ''
        ).strip()
        password = request.data.get('password')

        if not identifier or not password:
            return Response(
                {'error': 'Email and passcode are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = _authenticate_login(identifier, password)

        if user is None:
            lookup = identifier.lower()
            exists = User.objects.filter(
                Q(email__iexact=lookup) | Q(username__iexact=lookup) | Q(username__iexact=identifier)
            ).exists() or WhitelistedUser.objects.filter(email__iexact=lookup, is_active=True).exists()
            if exists:
                return Response({'error': 'Invalid passcode.'}, status=status.HTTP_401_UNAUTHORIZED)
            return Response(
                {'error': 'Account not found. Contact your administrator.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )

        if not user.is_active:
            return Response(
                {'error': 'Your account has been deactivated. Contact the administrator.'},
                status=status.HTTP_403_FORBIDDEN
            )

        is_master_admin = (user.email.lower() == ADMIN_EMAIL)

        # ---- SYNC FROM WHITELIST on every login ----
        entry = None
        if not is_master_admin:
            entry = get_whitelist_entry(user)
            if entry:
                sync_profile_from_whitelist(user, entry)
            else:
                # Revoke access if removed from whitelist
                user.is_active = False
                user.save()
                return Response(
                    {'error': 'Your access has been revoked. Please contact the administrator.'},
                    status=status.HTTP_403_FORBIDDEN
                )
        else:
            # Ensure master admin always has admin role
            profile, _ = UserProfile.objects.get_or_create(user=user)
            if profile.role != 'Admin':
                profile.role = 'Admin'
                profile.save()
            if not user.is_staff:
                user.is_staff = True
                user.save()

        token, _ = Token.objects.get_or_create(user=user)
        profile = getattr(user, 'profile', None)
        role = profile.role if profile else 'Student'
        responsibilities = profile.responsibilities if profile else []
        name = user.first_name or user.username
        if _viewer_is_student(user):
            filieres = _student_viewer_filieres(user)
        else:
            filieres = entry.get_filieres() if entry else []
        filiere = filieres[0] if filieres else ''

        return Response({
            'token': token.key,
            'user': {
                'id': user.id,
                'username': user.username,
                'name': name,
                'email': user.email,
                'role': role,
                'responsibilities': responsibilities,
                'code_apogee': profile.code_apogee if profile else '',
                'avatarImg': profile.avatarImg if profile else None,
                'avatarColor': profile.avatarColor if profile else 'bg-chart-3',
                'bio': profile.bio if profile else '',
                'phone': profile.phone if profile else '',
                'dept': profile.department if profile else '',
                'filiere': filiere,
                'filieres': filieres,
                'anneeUniversitaire': entry.anneeUniversitaire if entry else '',
            }
        })


def build_me_payload(user) -> dict:
    """Shared profile payload for /auth/me/ and profile updates."""
    profile = getattr(user, 'profile', None)

    is_master_admin = (user.email.lower() == ADMIN_EMAIL)
    if is_master_admin and profile and profile.role != 'Admin':
        profile.role = 'Admin'
        profile.save()

    name = user.first_name or user.username
    parts = name.split()
    initials = (parts[0][0] + (parts[-1][0] if len(parts) > 1 else '')).upper()

    entry = None if is_master_admin else get_whitelist_entry(user)
    if _viewer_is_student(user):
        filieres = _student_viewer_filieres(user)
    else:
        filieres = entry.get_filieres() if entry else []
    filiere = filieres[0] if filieres else ''
    annee = entry.anneeUniversitaire if entry else ''

    return {
        'id': user.id,
        'name': name,
        'email': user.email,
        'phone': profile.phone if profile else '',
        'dept': profile.department if profile else '',
        'filiere': filiere,
        'filieres': filieres,
        'anneeUniversitaire': annee,
        'role': profile.role if profile else 'Student',
        'bio': profile.bio if profile else '',
        'avatarColor': profile.avatarColor if profile else 'bg-chart-3',
        'avatarImg': profile.avatarImg if profile else None,
        'initials': initials,
        'code_apogee': profile.code_apogee if profile else '',
        'responsibilities': profile.responsibilities if profile else [],
    }


class MeView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        return Response(build_me_payload(request.user))


class UserListView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        users = User.objects.all().select_related('profile')
        whitelist = {w.email.lower() if w.email else '': w for w in WhitelistedUser.objects.all()}
        whitelist_apogee = {w.code_apogee: w for w in WhitelistedUser.objects.all() if w.code_apogee}
        student_viewer = _viewer_is_student(request.user)
        viewer_filieres = _student_viewer_filieres(request.user) if student_viewer else []
        
        data = []
        for u in users:
            prof = getattr(u, 'profile', None)
            role = prof.role if prof else 'Unknown'
            
            w_entry = None
            if role == 'Student':
                w_entry = _whitelist_entry_for_account(u, whitelist, whitelist_apogee)
            else:
                w_entry = whitelist.get(u.email.lower() if u.email else '')
                
            filiere_val = w_entry.filiere if w_entry else ''
            filieres_val = w_entry.get_filieres() if w_entry else []

            if student_viewer:
                if role != 'Student' or not u.is_active:
                    continue
                if not _filieres_overlap(viewer_filieres, filieres_val):
                    continue
            
            data.append({
                'id': u.id,
                'username': u.username,
                'name': u.first_name or u.username,
                'email': u.email,
                'is_active': u.is_active,
                'role': role,
                'department': prof.department if prof else '',
                'code_apogee': prof.code_apogee if prof else '',
                'responsibilities': prof.responsibilities if prof else [],
                'avatarImg': prof.avatarImg if prof else None,
                'avatarColor': prof.avatarColor if prof else 'bg-chart-3',
                'bio': prof.bio if prof else '',
                'phone': prof.phone if prof else '',
                'filiere': filiere_val,
                'filieres': filieres_val,
            })
        return Response(data)

    def put(self, request, pk):
        if not _require_admin_user(request.user):
            return Response({'error': 'Permission denied. Admin role required.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            user = User.objects.get(pk=pk)
            is_active = request.data.get('is_active', user.is_active)
            user.is_active = is_active
            user.save()
            prof = getattr(user, 'profile', None)
            if prof:
                if 'role' in request.data:
                    prof.role = request.data.get('role')
                if 'responsibilities' in request.data:
                    prof.responsibilities = request.data.get('responsibilities')
                prof.save()
            return Response({'message': 'User updated', 'is_active': user.is_active})
        except User.DoesNotExist:
            return Response({'error': 'User not found'}, status=status.HTTP_404_NOT_FOUND)


class ProfileUpdateView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]
    MAX_AVATAR_LEN = 600_000

    def put(self, request):
        user = request.user
        profile = getattr(user, 'profile', None)
        if not profile:
            profile = UserProfile.objects.create(user=user)

        data = request.data

        # Admin-only: allow updating name and email
        if _require_admin_user(user):
            if 'name' in data:
                new_name = (data.get('name') or '').strip()
                if new_name:
                    user.first_name = new_name
                    user.last_name = ''
                    user.save(update_fields=['first_name', 'last_name'])
            if 'email' in data:
                new_email = (data.get('email') or '').strip().lower()
                if new_email:
                    user.email = new_email
                    user.save(update_fields=['email'])

        if 'phone' in data:
            profile.phone = (data.get('phone') or '')[:20]
        if 'bio' in data:
            profile.bio = data.get('bio') or ''
        if 'avatarColor' in data:
            profile.avatarColor = data.get('avatarColor') or 'bg-chart-3'
        if 'avatarImg' in data:
            img = data.get('avatarImg')
            if img and len(str(img)) > self.MAX_AVATAR_LEN:
                return Response(
                    {'error': 'Profile photo is too large. Please use an image under 500 KB.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            profile.avatarImg = img

        profile.save()
        return Response({**build_me_payload(user), 'message': 'Profile updated successfully'})

    def patch(self, request):
        return self.put(request)


# ── Password policy (profile change-password) ─────────────────────────────────

_PASSWORD_SYMBOL_RE = re.compile(r'[!@#$%^&*()_+\-=\[\]{};\':"\\|,.<>/?`~]')
_COMMON_PASSWORDS = {
    'password', 'password1', '12345678', '123456789', 'qwerty12', 'qwerty123',
    'admin123', 'welcome1', 'letmein1', 'pfe12345', 'etudiant',
}
_WEAK_WORDS = [
    'password', 'welcome', 'admin', 'student', 'teacher', 'login', 'qwerty',
    'azerty', 'abcdef', 'iloveyou', 'monkey', 'dragon', 'master', 'sunshine',
]
_KEYBOARD_SEQUENCES = [
    'qwerty', 'qwertz', 'azerty', 'asdfgh', 'zxcvbn', '1234567890', '0987654321',
]


def _norm_password_hint(s: str) -> str:
    if not s:
        return ''
    s = unicodedata.normalize('NFD', s)
    s = ''.join(c for c in s if unicodedata.category(c) != 'Mn')
    return s.lower().strip()


def _has_sequential_run(value: str, min_len: int = 4) -> bool:
    s = (value or '').lower()
    for i in range(len(s) - min_len + 1):
        chunk = s[i:i + min_len]
        if chunk.isdigit():
            nums = [int(c) for c in chunk]
            asc = all(nums[j + 1] - nums[j] == 1 for j in range(len(nums) - 1))
            desc = all(nums[j] - nums[j + 1] == 1 for j in range(len(nums) - 1))
            if asc or desc:
                return True
        elif chunk.isalpha():
            ords = [ord(c) for c in chunk]
            asc = all(ords[j + 1] - ords[j] == 1 for j in range(len(ords) - 1))
            desc = all(ords[j] - ords[j + 1] == 1 for j in range(len(ords) - 1))
            if asc or desc:
                return True
    return False


def _validate_password_policy(password: str, user=None) -> list:
    """Return list of error messages; empty list means valid."""
    pwd = password or ''
    pwd_lower = _norm_password_hint(pwd)
    errors = []

    if len(pwd) < 8:
        errors.append('At least 8 characters.')
    if not any(c.isupper() for c in pwd):
        errors.append('One uppercase letter (A–Z).')
    if not any(c.islower() for c in pwd):
        errors.append('One lowercase letter (a–z).')
    if not any(c.isdigit() for c in pwd):
        errors.append('One number (0–9).')
    if not _PASSWORD_SYMBOL_RE.search(pwd):
        errors.append('One special character (! @ # $ & …).')

    predictable = False
    if pwd_lower in _COMMON_PASSWORDS:
        predictable = True
    elif any(len(w) >= 4 and w in pwd_lower for w in _WEAK_WORDS):
        predictable = True
    elif any(seq in pwd_lower for seq in _KEYBOARD_SEQUENCES):
        predictable = True
    elif _has_sequential_run(pwd):
        predictable = True
    elif re.search(
        r'(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])|(0[1-9]|[12]\d|3[01])(0[1-9]|1[0-2])(19|20)\d{2}|^(19|20)\d{2}$',
        pwd,
    ):
        predictable = True
    elif user:
        name = _norm_password_hint(user.first_name or user.username or '')
        compact = name.replace(' ', '')
        if len(compact) >= 3 and compact in pwd_lower:
            predictable = True
        else:
            for part in name.split():
                if len(part) >= 3 and part in pwd_lower:
                    predictable = True
                    break
        email_local = _norm_password_hint((user.email or '').split('@')[0])
        if len(email_local) >= 3 and email_local in pwd_lower:
            predictable = True

    if predictable:
        errors.append('Not a common word, name, birthday, or sequence (1234, qwerty…).')

    return errors


class ChangePasswordView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        current = request.data.get('current_password') or request.data.get('currentPassword')
        new_pwd = request.data.get('new_password') or request.data.get('newPassword')

        if not current or not new_pwd:
            return Response(
                {'error': 'Current password and new password are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = request.user
        if not user.check_password(current):
            return Response({'error': 'Current password is incorrect.'}, status=status.HTTP_400_BAD_REQUEST)

        policy_errors = _validate_password_policy(new_pwd, user)
        if policy_errors:
            return Response({'error': ' '.join(policy_errors)}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_password(new_pwd, user)
        except ValidationError as exc:
            return Response({'error': ' '.join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(new_pwd)
        user.save()
        return Response({'message': 'Password changed successfully.'})


def _resolve_user_for_password_reset(email: str = '', code_apogee: str = ''):
    """Find a registered user by email or NumApogée username."""
    user = None
    if email:
        user = User.objects.filter(email__iexact=email).first()
    if not user and code_apogee:
        user = User.objects.filter(username=code_apogee).first()
    return user


def _recovery_email_for_user(user) -> str:
    target = (user.email or '').strip()
    if target:
        return target
    entry = get_whitelist_entry(user)
    if entry and entry.email:
        return entry.email.strip()
    return ''


def _mask_email(email: str) -> str:
    if '@' not in email:
        return email
    local, domain = email.split('@', 1)
    if len(local) <= 2:
        masked_local = local[0] + '***'
    else:
        masked_local = local[0] + '***' + local[-1]
    return f'{masked_local}@{domain}'


class ForgotPasswordView(views.APIView):
    """
    POST /api/auth/forgot-password/
    Body: { "email": "..." } OR { "code_apogee": "..." }
    Sends a reset link valid for 30 minutes when the account has a registered email.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        email = (request.data.get('email') or '').lower().strip()
        code_apogee = str(request.data.get('code_apogee') or request.data.get('identifier') or '').strip()
        generic_msg = 'If an account exists with a registered email, we sent a password reset link.'

        if not email and not code_apogee:
            return Response(
                {'error': 'Enter your email or NumApogée.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = _resolve_user_for_password_reset(email=email, code_apogee=code_apogee)
        if not user:
            return Response({'message': generic_msg})

        target_email = _recovery_email_for_user(user)
        if not target_email:
            return Response(
                {
                    'error': (
                        'No email is linked to this account. '
                        'Please contact your administrator to reset your password.'
                    ),
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        uid = urlsafe_base64_encode(force_bytes(user.pk))
        token = default_token_generator.make_token(user)
        frontend_url = getattr(settings, 'FRONTEND_URL', 'http://localhost:5173').rstrip('/')
        reset_link = f'{frontend_url}/reset-password?uid={uid}&token={token}'

        subject = 'PFE Manager — Reset your password'
        body = (
            f'Hello {user.first_name or user.username},\n\n'
            f'We received a request to reset your PFE Manager password.\n\n'
            f'Click the link below to choose a new password (valid for 30 minutes):\n'
            f'{reset_link}\n\n'
            f'If you did not request this, you can ignore this email.\n\n'
            f'— PFE Manager'
        )
        send_mail(
            subject,
            body,
            getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@pfemanager.local'),
            [target_email],
            fail_silently=False,
        )

        return Response({
            'message': generic_msg,
            'email': _mask_email(target_email),
        })


class ResetPasswordView(views.APIView):
    """
    POST /api/auth/reset-password/
    Body: { "uid": "...", "token": "...", "password": "..." }
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        uid = request.data.get('uid') or ''
        token = request.data.get('token') or ''
        password = request.data.get('password') or ''

        if not uid or not token or not password:
            return Response(
                {'error': 'Reset link, token, and new password are required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            user_id = force_str(urlsafe_base64_decode(uid))
            user = User.objects.get(pk=user_id)
        except (TypeError, ValueError, OverflowError, User.DoesNotExist):
            return Response({'error': 'Invalid or expired reset link.'}, status=status.HTTP_400_BAD_REQUEST)

        if not default_token_generator.check_token(user, token):
            return Response(
                {'error': 'Invalid or expired reset link. Please request a new one.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        policy_errors = _validate_password_policy(password, user)
        if policy_errors:
            return Response({'error': ' '.join(policy_errors)}, status=status.HTTP_400_BAD_REQUEST)

        try:
            validate_password(password, user)
        except ValidationError as exc:
            return Response({'error': ' '.join(exc.messages)}, status=status.HTTP_400_BAD_REQUEST)

        user.set_password(password)
        user.save()
        Token.objects.filter(user=user).delete()

        return Response({'message': 'Password reset successfully. You can now sign in.'})


def _resolve_whitelist_location(d, entry=None):
    """Normalize filière, filières list, and department for whitelist entries."""
    if entry is not None and 'filiere' not in d:
        filiere = (entry.filiere or '').strip()
    else:
        filiere = str(d.get('filiere') or '').strip()

    if 'filieres' in d:
        raw_filieres = d.get('filieres') or []
        filieres = raw_filieres if isinstance(raw_filieres, list) else [raw_filieres]
    elif filiere:
        filieres = [filiere]
    elif entry is not None:
        filieres = list(entry.filieres or [])
    else:
        filieres = []

    filieres = [str(f).strip() for f in filieres if str(f).strip()]
    if not filiere and filieres:
        filiere = filieres[0]

    if entry is not None and 'department' not in d:
        department = (entry.department or '').strip()
    else:
        department = str(d.get('department') or '').strip()

    if not department and filiere:
        department = get_department_for_filiere(filiere)
        ensure_filiere_and_department(filiere)

    return filiere, filieres, department


class WhitelistView(views.APIView):
    """
    Admin-only endpoint to manage the whitelist of authorized users.
    GET  /api/auth/whitelist/       -> list all whitelisted users
    POST /api/auth/whitelist/       -> add a user to the whitelist
    PUT  /api/auth/whitelist/<pk>/  -> update a whitelisted user
    DELETE /api/auth/whitelist/<pk>/-> remove a user from the whitelist
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        entries = WhitelistedUser.objects.all().order_by('role', 'full_name')
        if _viewer_is_student(request.user):
            entries = [e for e in entries if _whitelist_visible_to_student_viewer(request.user, e)]
        data = [
            {
                'id': e.id,
                'full_name': e.full_name,
                'nom': e.nom,
                'prenom': e.prenom,
                'email': e.email or '',
                'code_apogee': e.code_apogee or '',
                'role': e.role,
                'responsibilities': e.responsibilities,
                'filiere': e.filiere or '',
                'filieres': e.get_filieres(),
                'department': e.department or '',
                'anneeUniversitaire': e.anneeUniversitaire or '',
                'is_active': e.is_active,
            }
            for e in entries
        ]
        return Response(data)

    def post(self, request):
        if not _require_admin_user(request.user):
            return Response({'error': 'Permission denied. Admin role required.'}, status=status.HTTP_403_FORBIDDEN)
        d = request.data
        email = d.get('email', '').lower().strip()
        if not email or not d.get('full_name') or not d.get('role'):
            return Response({'error': 'full_name, email, and role are required.'}, status=status.HTTP_400_BAD_REQUEST)
        if WhitelistedUser.objects.filter(email=email).exists():
            return Response({'error': 'This email is already in the whitelist.'}, status=status.HTTP_400_BAD_REQUEST)
        role = d.get('role', 'Student')
        filiere, filieres, department = _resolve_whitelist_location(d)
        entry = WhitelistedUser.objects.create(
            full_name=d.get('full_name'),
            email=email,
            code_apogee=d.get('code_apogee', ''),
            role=role,
            responsibilities=_normalize_teacher_responsibilities(
                role, d.get('responsibilities', [])
            ),
            filiere=filiere,
            filieres=filieres,
            department=department,
            is_active=d.get('is_active', True),
        )
        return Response({'message': f'{entry.full_name} added to whitelist.', 'id': entry.id}, status=status.HTTP_201_CREATED)

    def put(self, request, pk):
        if not _require_admin_user(request.user):
            return Response({'error': 'Permission denied. Admin role required.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            entry = WhitelistedUser.objects.get(pk=pk)
        except WhitelistedUser.DoesNotExist:
            return Response({'error': 'Entry not found.'}, status=status.HTTP_404_NOT_FOUND)
        d = request.data
        entry.full_name = d.get('full_name', entry.full_name)
        entry.nom = d.get('nom', entry.nom)
        entry.prenom = d.get('prenom', entry.prenom)
        entry.code_apogee = d.get('code_apogee', entry.code_apogee)
        entry.role = d.get('role', entry.role)
        entry.responsibilities = _normalize_teacher_responsibilities(
            entry.role,
            d.get('responsibilities', entry.responsibilities),
        )
        filiere, filieres, department = _resolve_whitelist_location(d, entry)
        entry.filiere = filiere
        entry.filieres = filieres
        entry.department = department
        entry.anneeUniversitaire = d.get('anneeUniversitaire', entry.anneeUniversitaire)
        entry.is_active = d.get('is_active', entry.is_active)
        entry.save()
        # Sync existing registered user (by email or code_apogee)
        synced_user = None
        if entry.email:
            try:
                synced_user = User.objects.get(email=entry.email)
            except User.DoesNotExist:
                pass
        if not synced_user and entry.code_apogee:
            try:
                synced_user = User.objects.get(username=entry.code_apogee)
            except User.DoesNotExist:
                pass
        if synced_user:
            sync_profile_from_whitelist(synced_user, entry)
        return Response({'message': f'{entry.full_name} updated successfully.'})

    def delete(self, request, pk):
        if not _require_admin_user(request.user):
            return Response({'error': 'Permission denied. Admin role required.'}, status=status.HTTP_403_FORBIDDEN)
        try:
            entry = WhitelistedUser.objects.get(pk=pk)
            name = entry.full_name
            entry.delete()
            return Response({'message': f'{name} removed from whitelist.'})
        except WhitelistedUser.DoesNotExist:
            return Response({'error': 'Entry not found.'}, status=status.HTTP_404_NOT_FOUND)


class WhitelistImportView(views.APIView):
    """
    POST /api/auth/whitelist/import/
    Accepts a JSON array of students in the new academic format.
    New format: { NumApogee, nom, prenom, filiere, anneeUniversitaire }
    Legacy format also supported: { full_name, email, code_apogee, filiere, department }
    Role is always 'Student', responsibilities always [].
    Returns: { created, updated, errors }
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if not _require_admin_user(request.user):
            return Response({'error': 'Admin access required.'}, status=status.HTTP_403_FORBIDDEN)

        items = request.data if isinstance(request.data, list) else request.data.get('students', [])
        if not items:
            return Response({'error': 'No data provided. Send a JSON array of students.'}, status=status.HTTP_400_BAD_REQUEST)

        created, updated, errors = 0, 0, []

        for i, item in enumerate(items):
            # --- Detect format: new academic format vs legacy ---
            num_apogee = str(item.get('NumApogee', '')).strip()
            nom = str(item.get('nom', '')).strip()
            prenom = str(item.get('prenom', '')).strip()
            annee = str(item.get('anneeUniversitaire', '')).strip()

            # Legacy fields
            email = str(item.get('email', '')).lower().strip() or None
            legacy_full_name = str(item.get('full_name', '')).strip()
            legacy_apogee = str(item.get('code_apogee', '')).strip() or None

            # Resolve values
            code_apogee = num_apogee or legacy_apogee or None
            filiere = str(item.get('filiere', '')).strip() or None
            department = str(item.get('department', '')).strip() or None

            # Build full_name
            if nom and prenom:
                full_name = f'{prenom} {nom}'
            elif legacy_full_name:
                full_name = legacy_full_name
            else:
                errors.append({'row': i + 1, 'reason': 'nom+prenom or full_name is required.'})
                continue

            # Require NumApogee (new) or email (legacy) as identifier
            if not code_apogee and not email:
                errors.append({'row': i + 1, 'reason': 'NumApogee (or email) is required.'})
                continue

            # Upsert: use code_apogee as primary key for new format, email for legacy
            if code_apogee:
                obj, was_created = WhitelistedUser.objects.update_or_create(
                    code_apogee=code_apogee,
                    defaults={
                        'full_name': full_name,
                        'nom': nom,
                        'prenom': prenom,
                        'email': email,  # may be None
                        'role': 'Student',
                        'responsibilities': [],
                        'filiere': filiere,
                        'filieres': [filiere] if filiere else [],
                        'department': department,
                        'anneeUniversitaire': annee,
                        'is_active': True,
                    }
                )
            else:
                obj, was_created = WhitelistedUser.objects.update_or_create(
                    email=email,
                    defaults={
                        'full_name': full_name,
                        'role': 'Student',
                        'responsibilities': [],
                        'filiere': filiere,
                        'filieres': [filiere] if filiere else [],
                        'department': department,
                        'anneeUniversitaire': annee,
                        'is_active': True,
                    }
                )

            if was_created:
                created += 1
            else:
                updated += 1

            # Auto-create Dept + Filière for this filière (runs for all rows)
            if filiere:
                ensure_filiere_and_department(filiere)

            # Sync existing registered user (profile, dept, filière)
            synced_user = None
            if code_apogee:
                try:
                    synced_user = User.objects.get(username=code_apogee)
                except User.DoesNotExist:
                    pass
            if not synced_user and email:
                try:
                    synced_user = User.objects.get(email=email)
                except User.DoesNotExist:
                    pass
            if synced_user:
                sync_profile_from_whitelist(synced_user, obj)

        return Response({
            'message': f'Import complete: {created} created, {updated} updated, {len(errors)} errors.',
            'created': created,
            'updated': updated,
            'errors': errors,
        }, status=status.HTTP_200_OK)


def _norm_person_name(name: str) -> str:
    if not name:
        return ""
    return unicodedata.normalize('NFD', name).encode('ascii', 'ignore').decode('utf-8').lower().strip()


def _resolve_encadrant_display_name(user, override: str | None = None) -> str:
    if override:
        return override.strip()
    entry = get_whitelist_entry(user)
    if entry and entry.full_name:
        return entry.full_name.strip()
    return (user.first_name or user.username or "").strip()


def _teams_supervised_by_encadrant(encadrant_name: str):
    """Teams where this teacher is assigned as encadrant (not filière-wide chef scope)."""
    from .models import Team

    name = (encadrant_name or "").strip()
    if not name:
        return Team.objects.none()

    direct = Team.objects.filter(encadrant__iexact=name)
    if direct.exists():
        return direct

    target = _norm_person_name(name)
    if not target:
        return Team.objects.none()

    matched_ids = [
        t.id for t in Team.objects.exclude(encadrant__isnull=True).exclude(encadrant='')
        if _norm_person_name(t.encadrant) == target
    ]
    return Team.objects.filter(id__in=matched_ids) if matched_ids else Team.objects.none()


class EncadrantStudentsView(views.APIView):
    """
    GET /api/auth/encadrant-students/
    Returns teams + their members assigned to the currently logged-in encadrant.
    Also used by Admin to get teams by encadrant name: ?encadrant=<name>
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        encadrant_param = (request.query_params.get('encadrant') or '').strip()
        if encadrant_param and not _require_admin_user(request.user):
            return Response({'error': 'Admin access required to query another encadrant.'}, status=status.HTTP_403_FORBIDDEN)

        encadrant_name = _resolve_encadrant_display_name(
            request.user,
            encadrant_param or None,
        )
        teams_qs = _teams_supervised_by_encadrant(encadrant_name)

        data = []
        for t in teams_qs:
            data.append({
                'id': t.id,
                'name': t.name,
                'filiere': t.filiere,
                'members': t.members,
                'topic': t.topic,
                'encadrant': t.encadrant,
                'repoUrl': t.repoUrl,
            })
        return Response({'encadrant': encadrant_name, 'teams': data, 'total': len(data)})
