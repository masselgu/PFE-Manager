from django.db import models
from django.contrib.auth.models import User
from django.core.serializers.json import DjangoJSONEncoder

def normalize_filiere_name(name: str) -> str:
    if not name:
        return ""
    import unicodedata
    norm = unicodedata.normalize('NFD', name).encode('ascii', 'ignore').decode('utf-8').lower().strip()
    if norm == 'genie informatique':
        return 'Génie Informatique'
    if norm == 'genie civil':
        return 'Génie Civil'
    if norm == 'intelligence artificielle':
        return 'Intelligence Artificielle'
    if norm == 'reseaux & systemes' or norm == 'reseaux et systemes':
        return 'Réseaux & Systèmes'
    if norm == 'mathematiques & modelisation' or norm == 'mathematiques et modelisation':
        return 'Mathématiques & Modélisation'
    if norm == 'statistiques & data' or norm == 'statistiques et data':
        return 'Statistiques & Data'
    if norm == 'systemes embarques' or norm == 'systemes embarques':
        return 'Systèmes Embarqués'
    if norm == 'telecommunications':
        return 'Télécommunications'
    return name.strip()

def normalize_department_name(name: str) -> str:
    if not name:
        return ""
    import unicodedata
    norm = unicodedata.normalize('NFD', name).encode('ascii', 'ignore').decode('utf-8').lower().strip()
    if norm == 'genie' or norm == 'genie civil':
        return 'Génie Civil'
    if norm == 'informatique':
        return 'Informatique'
    if norm == 'mathematiques appliquees':
        return 'Mathématiques Appliquées'
    if norm == 'electronique & systemes' or norm == 'electronique et systemes':
        return 'Électronique & Systèmes'
    return name.strip()

class UserProfile(models.Model):
    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name='profile')
    phone = models.CharField(max_length=20, blank=True)
    department = models.CharField(max_length=100, blank=True)
    role = models.CharField(max_length=50, default='Student') # e.g. "Student", "Teacher", "Admin"
    bio = models.TextField(blank=True)
    avatarColor = models.CharField(max_length=50, default='bg-chart-3')
    avatarImg = models.TextField(blank=True, null=True)
    code_apogee = models.CharField(max_length=50, blank=True, null=True)
    responsibilities = models.JSONField(default=list, blank=True)  # e.g. ["Chef_Filiere", "Chef_Departement"]
    
    def __str__(self):
        return f"{self.user.username}'s Profile"

    def save(self, *args, **kwargs):
        if self.department:
            self.department = normalize_department_name(self.department)
        super().save(*args, **kwargs)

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

    def save(self, *args, **kwargs):
        if self.name:
            self.name = normalize_filiere_name(self.name)
        if self.department:
            self.department = normalize_department_name(self.department)
        super().save(*args, **kwargs)

class Team(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True)
    name = models.CharField(max_length=100)
    filiere = models.CharField(max_length=100)
    members = models.JSONField(default=list) # List of member names
    topic = models.CharField(max_length=200, null=True, blank=True)
    encadrant = models.CharField(max_length=100, blank=True, null=True)
    repoUrl = models.CharField(max_length=255, blank=True, null=True)
    lastCommitDate = models.CharField(max_length=50, blank=True, null=True)

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        if self.filiere:
            self.filiere = normalize_filiere_name(self.filiere)
        super().save(*args, **kwargs)

class Topic(models.Model):
    owner = models.ForeignKey(User, on_delete=models.CASCADE, null=True, blank=True)
    title = models.CharField(max_length=200)
    description = models.TextField()
    proposer = models.CharField(max_length=100, blank=True)
    proposerType = models.CharField(max_length=50, blank=True) # "Teacher" or "Student"
    filiere = models.CharField(max_length=100, blank=True)
    status = models.CharField(max_length=50, default="Proposed", blank=True)
    assignedTeam = models.CharField(max_length=100, null=True, blank=True)
    is_hidden = models.BooleanField(default=False)

    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        if self.filiere:
            self.filiere = normalize_filiere_name(self.filiere)
        super().save(*args, **kwargs)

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
    file = models.FileField(upload_to='submissions/', null=True, blank=True)

    def __str__(self):
        return self.title

    def save(self, *args, **kwargs):
        if self.filiere:
            self.filiere = normalize_filiere_name(self.filiere)
        super().save(*args, **kwargs)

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

    def save(self, *args, **kwargs):
        if self.filiere:
            self.filiere = normalize_filiere_name(self.filiere)
        super().save(*args, **kwargs)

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

    def save(self, *args, **kwargs):
        if self.name:
            self.name = normalize_department_name(self.name)
        super().save(*args, **kwargs)

class Announcement(models.Model):
    title = models.CharField(max_length=200)
    body = models.TextField()
    author = models.CharField(max_length=100)
    audience = models.CharField(max_length=50)
    time = models.CharField(max_length=50)
    pinned = models.BooleanField(default=False)
    expires_at = models.DateTimeField(null=True, blank=True, help_text="Auto-remove after this date/time. Leave blank for no expiry.")

    def __str__(self):
        return self.title

    @property
    def is_expired(self):
        if not self.expires_at:
            return False
        from django.utils import timezone
        return timezone.now() >= self.expires_at

class AcademicYear(models.Model):
    label = models.CharField(max_length=50, unique=True)
    step = models.IntegerField(default=1)
    active = models.BooleanField(default=False)

    def __str__(self):
        return self.label

class Milestone(models.Model):
    name = models.CharField(max_length=200)
    startDate = models.CharField(max_length=50)
    endDate = models.CharField(max_length=50)

    def __str__(self):
        return self.name

class Message(models.Model):
    CHAT_DIRECT = 'direct'
    CHAT_TEAM = 'team'
    CHAT_CHOICES = [
        (CHAT_DIRECT, 'Direct'),
        (CHAT_TEAM, 'Team'),
    ]

    chat_type = models.CharField(max_length=10, choices=CHAT_CHOICES, default=CHAT_DIRECT)
    sender = models.CharField(max_length=100)
    receiver = models.CharField(max_length=100)
    content = models.TextField()
    timestamp = models.DateTimeField(auto_now_add=True)
    is_read = models.BooleanField(default=False)
    read_by = models.JSONField(default=list, blank=True)

    def __str__(self):
        if self.chat_type == self.CHAT_TEAM:
            return f"Team {self.receiver}: {self.sender}"
        return f"From {self.sender} to {self.receiver}"

class WhitelistedUser(models.Model):
    """
    Pre-approved users list managed by the Admin.
    Students login with NumApogee (code_apogee) as username.
    Teachers login with email as username.
    """
    ROLE_CHOICES = [
        ('Admin', 'Admin'),
        ('Student', 'Student'),
        ('Teacher', 'Teacher'),
    ]
    full_name = models.CharField(max_length=150)
    nom = models.CharField(max_length=100, blank=True)    # Last name (from new CSV format)
    prenom = models.CharField(max_length=100, blank=True) # First name (from new CSV format)
    email = models.EmailField(unique=True, blank=True, null=True)  # Optional for students
    code_apogee = models.CharField(max_length=50, blank=True, null=True, help_text="NumApogee — used as username for students")
    role = models.CharField(max_length=50, choices=ROLE_CHOICES, default='Student')
    responsibilities = models.JSONField(
        default=list,
        blank=True,
        help_text='Extra duties for teachers: Chef_Filiere, Chef_Departement (encadrant is implicit for Teacher role)'
    )
    filiere = models.CharField(max_length=100, blank=True, null=True)  # Primary filière (backward compat)
    filieres = models.JSONField(
        default=list,
        blank=True,
        help_text='List of filières this user can access (for multi-filière teachers)'
    )
    department = models.CharField(max_length=100, blank=True, null=True)
    anneeUniversitaire = models.CharField(max_length=20, blank=True, help_text='e.g. 2024-2025')
    is_active = models.BooleanField(default=True, help_text="Uncheck to revoke access")
    created_at = models.DateTimeField(auto_now_add=True)

    def get_filieres(self):
        """Return the list of all filières this user has access to."""
        if self.filieres:
            return self.filieres
        if self.filiere:
            return [self.filiere]
        return []

    def __str__(self):
        identifier = self.email or self.code_apogee or self.full_name
        return f"{self.full_name} ({identifier}) - {self.role}"

    def save(self, *args, **kwargs):
        if self.filiere:
            self.filiere = normalize_filiere_name(self.filiere)
        if self.department:
            self.department = normalize_department_name(self.department)
        if self.filieres:
            self.filieres = [normalize_filiere_name(f) for f in self.filieres]
        super().save(*args, **kwargs)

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
