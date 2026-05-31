from rest_framework import serializers
from django.contrib.auth.models import User
from .models import Filiere, Team, Topic, Submission, Defense, Department, Announcement, AcademicYear, Message, UserProfile, Notification, Milestone, WhitelistedUser
from .academic_stats import filiere_stats, department_stats


def _norm_author_name(name: str) -> str:
    import unicodedata
    return unicodedata.normalize('NFD', (name or '')).encode('ascii', 'ignore').decode('utf-8').lower().strip()


def _lookup_author_role(name: str) -> str:
    n = (name or '').strip()
    if not n:
        return ''
    n_norm = _norm_author_name(n)
    for entry in WhitelistedUser.objects.filter(is_active=True):
        if _norm_author_name(entry.full_name) == n_norm:
            return entry.role or ''
    for u in User.objects.filter(is_active=True).select_related('profile'):
        display = u.first_name or u.username
        if _norm_author_name(display) == n_norm:
            prof = getattr(u, 'profile', None)
            role = (prof.role if prof else '') or ''
            if role in ('Admin', 'Administrator') or u.is_staff:
                return 'Admin'
            return role
    if Team.objects.filter(encadrant__iexact=n).exists():
        return 'Teacher'
    return ''


class FiliereSerializer(serializers.ModelSerializer):
    teacherCount = serializers.SerializerMethodField()
    teamCount = serializers.SerializerMethodField()
    topicCount = serializers.SerializerMethodField()
    topicsApproved = serializers.SerializerMethodField()

    class Meta:
        model = Filiere
        fields = '__all__'

    def get_teacherCount(self, obj):
        return filiere_stats(obj.name)['teacherCount']

    def get_teamCount(self, obj):
        return filiere_stats(obj.name)['teamCount']

    def get_topicCount(self, obj):
        return filiere_stats(obj.name)['topicCount']

    def get_topicsApproved(self, obj):
        return filiere_stats(obj.name)['topicsApproved']

class TeamSerializer(serializers.ModelSerializer):
    class Meta:
        model = Team
        fields = '__all__'

class TopicSerializer(serializers.ModelSerializer):
    class Meta:
        model = Topic
        fields = '__all__'

class SubmissionSerializer(serializers.ModelSerializer):
    fileUrl = serializers.SerializerMethodField()

    class Meta:
        model = Submission
        fields = '__all__'

    def get_fileUrl(self, obj):
        if obj.file:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.file.url)
            return f'http://127.0.0.1:8000{obj.file.url}'
        return None

class DefenseSerializer(serializers.ModelSerializer):
    class Meta:
        model = Defense
        fields = '__all__'

class DepartmentSerializer(serializers.ModelSerializer):
    filiereCount = serializers.SerializerMethodField()
    teamCount = serializers.SerializerMethodField()
    encadrantCount = serializers.SerializerMethodField()

    class Meta:
        model = Department
        fields = '__all__'

    def get_filiereCount(self, obj):
        return department_stats(obj.name)['filiereCount']

    def get_teamCount(self, obj):
        return department_stats(obj.name)['teamCount']

    def get_encadrantCount(self, obj):
        return department_stats(obj.name)['encadrantCount']

class AnnouncementSerializer(serializers.ModelSerializer):
    author_role = serializers.SerializerMethodField()

    class Meta:
        model = Announcement
        fields = '__all__'

    def get_author_role(self, obj):
        return _lookup_author_role(obj.author or '')

class AcademicYearSerializer(serializers.ModelSerializer):
    class Meta:
        model = AcademicYear
        fields = '__all__'

    def validate_step(self, value):
        if value < 1 or value > 5:
            raise serializers.ValidationError('Step must be between 1 and 5.')
        return value

class MessageSerializer(serializers.ModelSerializer):
    is_read = serializers.SerializerMethodField()

    class Meta:
        model = Message
        fields = ['id', 'chat_type', 'sender', 'receiver', 'content', 'timestamp', 'is_read']

    def get_is_read(self, obj):
        request = self.context.get('request')
        if not request or not getattr(request, 'user', None) or not request.user.is_authenticated:
            return obj.is_read
        name = (request.user.first_name or request.user.username or '').strip()
        if obj.chat_type == Message.CHAT_TEAM:
            return name in (obj.read_by or [])
        return obj.is_read

class UserProfileSerializer(serializers.ModelSerializer):
    class Meta:
        model = UserProfile
        fields = ['code_apogee', 'responsibilities', 'role', 'department', 'phone', 'bio', 'avatarColor']

class NotificationSerializer(serializers.ModelSerializer):
    sender_name = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = '__all__'
        read_only_fields = ['created_at', 'sender', 'sender_name']

    def get_sender_name(self, obj):
        if not obj.sender:
            return ''
        return obj.sender.first_name or obj.sender.username or obj.sender.email or ''

class MilestoneSerializer(serializers.ModelSerializer):
    class Meta:
        model = Milestone
        fields = '__all__'
