from rest_framework import status, views, permissions
from rest_framework.response import Response
from django.contrib.auth.models import User
from django.contrib.auth import authenticate
from rest_framework.authtoken.models import Token
from .models import UserProfile, WhitelistedUser

ADMIN_EMAIL = 'asselguiamin94@gmail.com'


def sync_profile_from_whitelist(user, entry):
    """Sync a user's profile with their whitelist entry (role, responsibilities, etc.)."""
    profile, _ = UserProfile.objects.get_or_create(user=user)
    profile.role = entry.role
    profile.responsibilities = entry.responsibilities or []
    profile.code_apogee = entry.code_apogee or ''
    profile.department = entry.department or ''
    profile.save()
    # Also sync Django user fields
    if not user.first_name:
        user.first_name = entry.full_name
        user.save()


class RegisterView(views.APIView):
    """
    Registration is restricted to whitelisted users only.
    The email must exist in the WhitelistedUser table.
    The system automatically assigns the role and permissions from the whitelist.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        data = request.data
        username = data.get('username')
        email = data.get('email', '').lower().strip()
        password = data.get('password')
        name = data.get('name', username)

        if not username or not password or not email:
            return Response(
                {'error': 'Please provide username, email, and password'},
                status=status.HTTP_400_BAD_REQUEST
            )

        if User.objects.filter(username=username).exists():
            return Response({'error': 'Username already exists'}, status=status.HTTP_400_BAD_REQUEST)

        # ---- WHITELIST CHECK ----
        is_master_admin = (email == ADMIN_EMAIL)
        whitelist_entry = None

        if not is_master_admin:
            try:
                whitelist_entry = WhitelistedUser.objects.get(email=email, is_active=True)
            except WhitelistedUser.DoesNotExist:
                return Response(
                    {'error': 'Your email is not registered in this system. Please contact the administrator.'},
                    status=status.HTTP_403_FORBIDDEN
                )

        # Create the Django auth user
        user = User.objects.create_user(username=username, email=email, password=password)
        user.first_name = name if is_master_admin else whitelist_entry.full_name
        user.is_active = True  # Whitelist = already approved
        user.is_staff = is_master_admin
        user.save()

        if is_master_admin:
            UserProfile.objects.create(user=user, role='Admin')
            return Response(
                {'message': 'Admin account created and automatically verified!'},
                status=status.HTTP_201_CREATED
            )

        # Sync profile from whitelist
        sync_profile_from_whitelist(user, whitelist_entry)
        return Response(
            {'message': f'Account created successfully! Welcome, {whitelist_entry.full_name}. Your role is: {whitelist_entry.role}.'},
            status=status.HTTP_201_CREATED
        )


class LoginView(views.APIView):
    """
    Login checks the whitelist to auto-sync permissions on every login.
    If the user's email is no longer in the whitelist or is deactivated, access is revoked.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        username = request.data.get('username')
        password = request.data.get('password')

        user = authenticate(username=username, password=password)

        if user is None:
            if User.objects.filter(username=username).exists():
                return Response({'error': 'Invalid password.'}, status=status.HTTP_401_UNAUTHORIZED)
            return Response({'error': 'User not found.'}, status=status.HTTP_401_UNAUTHORIZED)

        if not user.is_active:
            return Response(
                {'error': 'Your account has been deactivated. Contact the administrator.'},
                status=status.HTTP_403_FORBIDDEN
            )

        is_master_admin = (user.email.lower() == ADMIN_EMAIL)

        # ---- SYNC FROM WHITELIST on every login ----
        if not is_master_admin:
            try:
                entry = WhitelistedUser.objects.get(email=user.email.lower(), is_active=True)
                sync_profile_from_whitelist(user, entry)
            except WhitelistedUser.DoesNotExist:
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
            }
        })


class MeView(views.APIView):
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        user = request.user
        profile = getattr(user, 'profile', None)

        is_master_admin = (user.email.lower() == ADMIN_EMAIL)
        if is_master_admin and profile and profile.role != 'Admin':
            profile.role = 'Admin'
            profile.save()

        name = user.first_name or user.username
        parts = name.split()
        initials = (parts[0][0] + (parts[-1][0] if len(parts) > 1 else '')).upper()

        return Response({
            'name': name,
            'email': user.email,
            'phone': profile.phone if profile else '',
            'dept': profile.department if profile else '',
            'role': profile.role if profile else 'Student',
            'bio': profile.bio if profile else '',
            'avatarColor': profile.avatarColor if profile else 'bg-chart-3',
            'avatarImg': profile.avatarImg if profile else None,
            'initials': initials,
            'code_apogee': profile.code_apogee if profile else '',
            'responsibilities': profile.responsibilities if profile else [],
        })


class UserListView(views.APIView):
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        users = User.objects.all().select_related('profile')
        data = []
        for u in users:
            prof = getattr(u, 'profile', None)
            data.append({
                'id': u.id,
                'username': u.username,
                'name': u.first_name or u.username,
                'email': u.email,
                'is_active': u.is_active,
                'role': prof.role if prof else 'Unknown',
                'department': prof.department if prof else '',
                'code_apogee': prof.code_apogee if prof else '',
                'responsibilities': prof.responsibilities if prof else [],
                'avatarImg': prof.avatarImg if prof else None,
                'avatarColor': prof.avatarColor if prof else 'bg-chart-3',
                'bio': prof.bio if prof else '',
                'phone': prof.phone if prof else '',
            })
        return Response(data)

    def put(self, request, pk):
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

    def put(self, request):
        user = request.user
        profile = getattr(user, 'profile', None)
        if not profile:
            profile = UserProfile.objects.create(user=user)

        data = request.data
        if 'name' in data:
            user.first_name = data.get('name')
            user.save()

        if 'phone' in data:
            profile.phone = data.get('phone')
        if 'bio' in data:
            profile.bio = data.get('bio')
        if 'avatarColor' in data:
            profile.avatarColor = data.get('avatarColor')
        if 'avatarImg' in data:
            profile.avatarImg = data.get('avatarImg')
        
        profile.save()

        return Response({'message': 'Profile updated successfully'})


class WhitelistView(views.APIView):
    """
    Admin-only endpoint to manage the whitelist of authorized users.
    GET  /api/auth/whitelist/       -> list all whitelisted users
    POST /api/auth/whitelist/       -> add a user to the whitelist
    PUT  /api/auth/whitelist/<pk>/  -> update a whitelisted user
    DELETE /api/auth/whitelist/<pk>/-> remove a user from the whitelist
    """
    permission_classes = [permissions.AllowAny]  # Protect in production with IsAdminUser

    def get(self, request):
        entries = WhitelistedUser.objects.all().order_by('role', 'full_name')
        data = [
            {
                'id': e.id,
                'full_name': e.full_name,
                'email': e.email,
                'code_apogee': e.code_apogee,
                'role': e.role,
                'responsibilities': e.responsibilities,
                'filiere': e.filiere,
                'department': e.department,
                'is_active': e.is_active,
            }
            for e in entries
        ]
        return Response(data)

    def post(self, request):
        d = request.data
        email = d.get('email', '').lower().strip()
        if not email or not d.get('full_name') or not d.get('role'):
            return Response({'error': 'full_name, email, and role are required.'}, status=status.HTTP_400_BAD_REQUEST)
        if WhitelistedUser.objects.filter(email=email).exists():
            return Response({'error': 'This email is already in the whitelist.'}, status=status.HTTP_400_BAD_REQUEST)
        entry = WhitelistedUser.objects.create(
            full_name=d.get('full_name'),
            email=email,
            code_apogee=d.get('code_apogee', ''),
            role=d.get('role', 'Student'),
            responsibilities=d.get('responsibilities', []),
            filiere=d.get('filiere', ''),
            department=d.get('department', ''),
            is_active=d.get('is_active', True),
        )
        return Response({'message': f'{entry.full_name} added to whitelist.', 'id': entry.id}, status=status.HTTP_201_CREATED)

    def put(self, request, pk):
        try:
            entry = WhitelistedUser.objects.get(pk=pk)
        except WhitelistedUser.DoesNotExist:
            return Response({'error': 'Entry not found.'}, status=status.HTTP_404_NOT_FOUND)
        d = request.data
        entry.full_name = d.get('full_name', entry.full_name)
        entry.code_apogee = d.get('code_apogee', entry.code_apogee)
        entry.role = d.get('role', entry.role)
        entry.responsibilities = d.get('responsibilities', entry.responsibilities)
        entry.filiere = d.get('filiere', entry.filiere)
        entry.department = d.get('department', entry.department)
        entry.is_active = d.get('is_active', entry.is_active)
        entry.save()
        # If the user already has an account, sync immediately
        try:
            user = User.objects.get(email=entry.email)
            sync_profile_from_whitelist(user, entry)
        except User.DoesNotExist:
            pass
        return Response({'message': f'{entry.full_name} updated successfully.'})

    def delete(self, request, pk):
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
    Accepts a JSON array of students to bulk-import into the whitelist.
    Each item: { full_name, email, code_apogee, filiere, department }
    Role is always 'Student', responsibilities always [].
    Returns a summary: { created, updated, errors }
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request):
        items = request.data if isinstance(request.data, list) else request.data.get('students', [])
        if not items:
            return Response({'error': 'No data provided. Send a JSON array of students.'}, status=status.HTTP_400_BAD_REQUEST)

        created, updated, errors = 0, 0, []

        for i, item in enumerate(items):
            email = str(item.get('email', '')).lower().strip()
            full_name = str(item.get('full_name', '')).strip()
            code_apogee = str(item.get('code_apogee', '')).strip() or None
            filiere = str(item.get('filiere', '')).strip() or None
            department = str(item.get('department', '')).strip() or None

            if not email or not full_name:
                errors.append({'row': i + 1, 'reason': 'full_name and email are required.'})
                continue

            obj, was_created = WhitelistedUser.objects.update_or_create(
                email=email,
                defaults={
                    'full_name': full_name,
                    'code_apogee': code_apogee,
                    'role': 'Student',
                    'responsibilities': [],
                    'filiere': filiere,
                    'department': department,
                    'is_active': True,
                }
            )
            if was_created:
                created += 1
            else:
                updated += 1
                # Sync existing user if already registered
                try:
                    user = User.objects.get(email=email)
                    sync_profile_from_whitelist(user, obj)
                except User.DoesNotExist:
                    pass

        return Response({
            'message': f'Import complete: {created} created, {updated} updated, {len(errors)} errors.',
            'created': created,
            'updated': updated,
            'errors': errors,
        }, status=status.HTTP_200_OK)


class EncadrantStudentsView(views.APIView):
    """
    GET /api/auth/encadrant-students/
    Returns teams + their members assigned to the currently logged-in encadrant.
    Also used by Admin to get teams by encadrant name: ?encadrant=<name>
    """
    permission_classes = [permissions.IsAuthenticated]

    def get(self, request):
        from .models import Team
        encadrant_name = request.query_params.get('encadrant')
        if not encadrant_name:
            # Use the logged-in user's name
            encadrant_name = request.user.first_name or request.user.username

        teams = Team.objects.filter(encadrant__iexact=encadrant_name)
        data = []
        for t in teams:
            data.append({
                'id': t.id,
                'name': t.name,
                'filiere': t.filiere,
                'members': t.members,
                'topic': t.topic,
                'status': t.status,
                'encadrant': t.encadrant,
                'repoUrl': t.repoUrl,
            })
        return Response({'encadrant': encadrant_name, 'teams': data, 'total': len(data)})
