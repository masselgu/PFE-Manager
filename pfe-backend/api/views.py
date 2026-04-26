from rest_framework import viewsets, permissions, views, status
from rest_framework.response import Response
from rest_framework.decorators import action
from django.contrib.auth.models import User
from django.db import models
from .models import Filiere, Team, Topic, Submission, Defense, Department, Announcement, AcademicYear, Message, UserProfile, Notification
from .serializers import (
    FiliereSerializer, TeamSerializer, TopicSerializer, SubmissionSerializer,
    DefenseSerializer, DepartmentSerializer, AnnouncementSerializer, AcademicYearSerializer,
    MessageSerializer, UserProfileSerializer, NotificationSerializer
)

def get_user_responsibilities(user):
    """Helper: returns the list of responsibilities for a user."""
    profile = getattr(user, 'profile', None)
    if not profile:
        return []
    return profile.responsibilities or []

def is_admin(user):
    return user.is_staff or (getattr(user, 'profile', None) and user.profile.role == "Admin")

def is_chef_filiere(user):
    return is_admin(user) or "Chef_Filiere" in get_user_responsibilities(user)

def is_encadrant(user):
    return is_admin(user) or "Encadrant" in get_user_responsibilities(user)

def is_chef_departement(user):
    return is_admin(user) or "Chef_Departement" in get_user_responsibilities(user)


class IsAdminOrReadOnly(permissions.BasePermission):
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
        return is_admin(request.user) or is_chef_departement(request.user) or is_chef_filiere(request.user)

class FiliereViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrReadOnly]
    queryset = Filiere.objects.all()
    serializer_class = FiliereSerializer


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
        # All authenticated users can view all teams
        return self.queryset.all()

    @action(detail=True, methods=['post'], url_path='assign-encadrant')
    def assign_encadrant(self, request, pk=None):
        """Allows a Chef de Filière to assign an encadrant to a team."""
        if not is_chef_filiere(request.user):
            return Response({'error': 'Permission denied. Chef de Filière role required.'}, status=status.HTTP_403_FORBIDDEN)
        team = self.get_object()
        encadrant_name = request.data.get('encadrant')
        if not encadrant_name:
            return Response({'error': 'encadrant field is required.'}, status=status.HTTP_400_BAD_REQUEST)
        team.encadrant = encadrant_name
        team.save()
        return Response({'message': f'Encadrant "{encadrant_name}" assigned to team "{team.name}".'})

    @action(detail=False, methods=['post'], url_path='create-with-invites')
    def create_with_invites(self, request):
        user_name = request.user.first_name or request.user.username
        if not is_admin(request.user) and Team.objects.filter(members__contains=user_name).exists():
            return Response({'error': 'You are already in a team. Please leave your current team before creating a new one.'}, status=status.HTTP_400_BAD_REQUEST)

        data = request.data
        name = data.get('name')
        filiere = data.get('filiere')
        status_val = data.get('status', 'Forming')
        topic = data.get('topic', '')
        invited_emails = data.get('invited_emails', [])
        direct_members = data.get('direct_members', [])  # Admin-only: add without invitation

        leader_name = user_name

        # Admin: direct member assignment (no invitations)
        if is_admin(request.user) and direct_members:
            members_list = [m.strip() for m in direct_members if m.strip()]
            team = Team.objects.create(
                owner=request.user,
                name=name,
                filiere=filiere,
                status=status_val,
                topic=topic,
                members=members_list
            )
            return Response(TeamSerializer(team).data, status=status.HTTP_201_CREATED)

        team = Team.objects.create(
            owner=request.user,
            name=name,
            filiere=filiere,
            status=status_val,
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

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return self.queryset.none()
        if is_admin(user) or is_chef_filiere(user) or is_encadrant(user) or is_chef_departement(user):
            return self.queryset.all()
        user_name = user.first_name or user.username
        user_teams = Team.objects.filter(members__contains=user_name).values_list('name', flat=True)
        return self.queryset.filter(
            models.Q(owner=user) | 
            models.Q(status='Approved') | 
            models.Q(assignedTeam__in=user_teams)
        ).distinct()

    @action(detail=True, methods=['post'], url_path='validate')
    def validate_topic(self, request, pk=None):
        """Allows a Chef de Filière to approve or reject a topic."""
        if not is_chef_filiere(request.user):
            return Response({'error': 'Permission denied. Chef de Filière role required.'}, status=status.HTTP_403_FORBIDDEN)
        topic = self.get_object()
        decision = request.data.get('decision')  # 'Approved' or 'Rejected'
        if decision not in ['Approved', 'Rejected']:
            return Response({'error': 'decision must be "Approved" or "Rejected".'}, status=status.HTTP_400_BAD_REQUEST)
        topic.status = decision
        topic.save()
        return Response({'message': f'Topic "{topic.title}" has been {decision}.'})

    @action(detail=True, methods=['post'], url_path='select')
    def select_topic(self, request, pk=None):
        """First Come First Served: An Etudiant's team selects an approved topic."""
        topic = self.get_object()
        if topic.status != 'Approved':
            return Response({'error': 'This topic is not available for selection.'}, status=status.HTTP_400_BAD_REQUEST)
        if topic.assignedTeam:
            return Response({'error': 'This topic has already been selected by another team.'}, status=status.HTTP_409_CONFLICT)
        team_name = request.data.get('team_name')
        topic.assignedTeam = team_name
        topic.status = 'Selected'
        topic.save()
        return Response({'message': f'Topic "{topic.title}" successfully selected by team "{team_name}".'})


class SubmissionViewSet(IsOwnerOrAdminFilterMixin, viewsets.ModelViewSet):
    queryset = Submission.objects.all()
    serializer_class = SubmissionSerializer

    def get_queryset(self):
        user = self.request.user
        if not user.is_authenticated:
            return self.queryset.none()
        if is_admin(user) or is_chef_filiere(user) or is_encadrant(user) or is_chef_departement(user):
            return self.queryset.all()
        user_name = user.first_name or user.username
        user_teams = Team.objects.filter(members__contains=user_name).values_list('name', flat=True)
        return self.queryset.filter(
            models.Q(owner=user) | 
            models.Q(team__in=user_teams)
        ).distinct()

    @action(detail=True, methods=['post'], url_path='feedback')
    def add_feedback(self, request, pk=None):
        """Allows an Encadrant to add feedback/comments to a submission."""
        if not is_encadrant(request.user):
            return Response({'error': 'Permission denied. Encadrant role required.'}, status=status.HTTP_403_FORBIDDEN)
        # In a real system, we'd save to a Feedback model. For now we update abstract field.
        submission = self.get_object()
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
        if is_admin(user) or is_chef_filiere(user) or is_encadrant(user) or is_chef_departement(user):
            return self.queryset.all()
        user_name = user.first_name or user.username
        user_teams = Team.objects.filter(members__contains=user_name).values_list('name', flat=True)
        return self.queryset.filter(
            models.Q(owner=user) | 
            models.Q(team__in=user_teams)
        ).distinct()

    def create(self, request, *args, **kwargs):
        """Only Admin or Chef de Département can schedule defenses."""
        if not (is_admin(request.user) or is_chef_departement(request.user)):
            return Response({'error': 'Permission denied. Admin or Chef de Département role required.'}, status=status.HTTP_403_FORBIDDEN)
        return super().create(request, *args, **kwargs)


class DepartmentViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrReadOnly]
    queryset = Department.objects.all()
    serializer_class = DepartmentSerializer


class AnnouncementViewSet(viewsets.ModelViewSet):
    permission_classes = [permissions.IsAuthenticated, IsAdminOrReadOnly]
    queryset = Announcement.objects.all()
    serializer_class = AnnouncementSerializer

    def create(self, request, *args, **kwargs):
        """Only Admin, Chef de Département, or Chef de Filière can publish announcements."""
        if not (is_admin(request.user) or is_chef_departement(request.user) or is_chef_filiere(request.user)):
            return Response({'error': 'Permission denied. Only Admins and Chefs can publish announcements.'}, status=status.HTTP_403_FORBIDDEN)
        return super().create(request, *args, **kwargs)


class AcademicYearViewSet(viewsets.ModelViewSet):
    queryset = AcademicYear.objects.all()
    serializer_class = AcademicYearSerializer


class MessageViewSet(viewsets.ModelViewSet):
    """Direct messaging between users."""
    serializer_class = MessageSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        user = self.request.user
        name = user.first_name or user.username
        return Message.objects.filter(sender=name) | Message.objects.filter(receiver=name)

    def perform_create(self, serializer):
        user = self.request.user
        name = user.first_name or user.username
        serializer.save(sender=name)


class NotificationViewSet(viewsets.ModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        q_user = models.Q(user=self.request.user)
        q_email = models.Q(email__iexact=self.request.user.email) if self.request.user.email else models.Q()
        return Notification.objects.filter(q_user | q_email).order_by('-created_at')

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
