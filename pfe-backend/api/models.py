from django.db import models
from django.contrib.auth.models import User
from django.core.serializers.json import DjangoJSONEncoder

class UserProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    phone = models.CharField(max_length=20, blank=True)
    department = models.CharField(max_length=100, blank=True)
    role = models.CharField(max_length=50, default='Student') # e.g. "Student", "Teacher", "Admin"
    bio = models.TextField(blank=True)
    avatarColor = models.CharField(max_length=50, default='bg-chart-3')
    avatarImg = models.TextField(blank=True, null=True)
    code_apogee = models.CharField(max_length=50, blank=True, null=True)
    responsibilities = models.JSONField(default=list, blank=True) # e.g. ["Encadrant", "Chef_Filiere"]
    
    def __str__(self):
        return f"{self.user.username}'s Profile"

class Filiere(models.Model):
    name = models.CharField(max_length=100)
    code = models.CharField(max_length=20)
    department = models.CharField(max_length=100)
    teachers = models.IntegerField(default=0)
    teams = models.IntegerField(default=0)
    topics = models.IntegerField(default=0)
    topicsApproved = models.IntegerField(default=0)

    def __str__(self):
        return self.name

class Team(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True)
    name = models.CharField(max_length=100)
    filiere = models.CharField(max_length=100)
    members = models.JSONField(default=list) # List of member names
    topic = models.CharField(max_length=200, null=True, blank=True)
    status = models.CharField(max_length=50, default="Forming")
    encadrant = models.CharField(max_length=100, blank=True, null=True)
    repoUrl = models.CharField(max_length=255, blank=True, null=True)
    lastCommitDate = models.CharField(max_length=50, blank=True, null=True)

    def __str__(self):
        return self.name

class Topic(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True)
    title = models.CharField(max_length=200)
    description = models.TextField()
    proposer = models.CharField(max_length=100)
    proposerType = models.CharField(max_length=50) # "Teacher" or "Student"
    filiere = models.CharField(max_length=100)
    status = models.CharField(max_length=50, default="Proposed")
    assignedTeam = models.CharField(max_length=100, null=True, blank=True)

    def __str__(self):
        return self.title

class Submission(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True)
    title = models.CharField(max_length=200)
    team = models.CharField(max_length=100)
    topic = models.CharField(max_length=200)
    size = models.CharField(max_length=20)
    date = models.CharField(max_length=50)
    status = models.CharField(max_length=50, default="Waiting")
    hasRepo = models.BooleanField(default=False)
    repoUrl = models.CharField(max_length=255, blank=True)
    reportType = models.CharField(max_length=50)
    abstract = models.TextField(blank=True)
    keywords = models.CharField(max_length=200, blank=True)
    pageCount = models.CharField(max_length=20, blank=True)
    filiere = models.CharField(max_length=100)

    def __str__(self):
        return self.title

class Defense(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True)
    team = models.CharField(max_length=100)
    topic = models.CharField(max_length=200)
    room = models.CharField(max_length=50)
    date = models.CharField(max_length=50)
    time = models.CharField(max_length=20)
    jury = models.JSONField(default=list)
    status = models.CharField(max_length=50, default="Not Scheduled")
    grade = models.FloatField(null=True, blank=True)
    filiere = models.CharField(max_length=100)

    def __str__(self):
        return f"{self.team} - {self.room}"

class Department(models.Model):
    name = models.CharField(max_length=100)
    head = models.CharField(max_length=100)
    filieres = models.IntegerField(default=0)
    teams = models.IntegerField(default=0)
    teachers = models.IntegerField(default=0)
    accentBorder = models.CharField(max_length=50, blank=True)
    accentBg = models.CharField(max_length=50, blank=True)
    iconColor = models.CharField(max_length=50, blank=True)
    iconBg = models.CharField(max_length=50, blank=True)

    def __str__(self):
        return self.name

class Announcement(models.Model):
    title = models.CharField(max_length=200)
    body = models.TextField()
    author = models.CharField(max_length=100)
    audience = models.CharField(max_length=50)
    time = models.CharField(max_length=50)
    pinned = models.BooleanField(default=False)

    def __str__(self):
        return self.title

class AcademicYear(models.Model):
    label = models.CharField(max_length=50, unique=True)
    step = models.IntegerField(default=1)
    active = models.BooleanField(default=False)

    def __str__(self):
        return self.label

class Message(models.Model):
    sender = models.CharField(max_length=100)
    receiver = models.CharField(max_length=100)
    content = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)
    is_read = models.BooleanField(default=False)

    def __str__(self):
        return f"From {self.sender} to {self.receiver}"

class WhitelistedUser(models.Model):
    """
    Pre-approved users list managed by the Admin.
    When a user logs in, their email is checked against this list.
    If found, their role and responsibilities are automatically assigned from here.
    """
    ROLE_CHOICES = [
        ('Admin', 'Admin'),
        ('Student', 'Student'),
        ('Teacher', 'Teacher'),
    ]
    full_name = models.CharField(max_length=150)
    email = models.EmailField(unique=True)
    code_apogee = models.CharField(max_length=50, blank=True, null=True, help_text="Required for students")
    role = models.CharField(max_length=50, choices=ROLE_CHOICES, default='Student')
    responsibilities = models.JSONField(
        default=list,
        blank=True,
        help_text='e.g. ["Encadrant", "Chef_Filiere", "Chef_Departement"]'
    )
    filiere = models.CharField(max_length=100, blank=True, null=True)
    department = models.CharField(max_length=100, blank=True, null=True)
    is_active = models.BooleanField(default=True, help_text="Uncheck to revoke access")
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.full_name} ({self.email}) - {self.role}"

    class Meta:
        verbose_name = "Whitelisted User"
        verbose_name_plural = "Whitelisted Users"

class Notification(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications', null=True, blank=True)
    email = models.EmailField(null=True, blank=True)
    sender = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='sent_notifications')
    text = models.CharField(max_length=255)
    type = models.CharField(max_length=50, default='general')
    related_id = models.IntegerField(null=True, blank=True)
    unread = models.BooleanField(default=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"To {self.user.username if self.user else self.email}: {self.text}"
