import os, sys
os.environ['DJANGO_SETTINGS_MODULE'] = 'backend.settings'
sys.path.insert(0, '.')
import django
django.setup()

from api.serializers import TopicSerializer
from api.models import AcademicYear
from django.contrib.auth.models import User

print("=== Academic Year ===")
for y in AcademicYear.objects.all():
    print(f"  {y.label} step={y.step} active={y.active}")

print("\n=== Fatima User ===")
user = User.objects.get(first_name='Fatima Zahra')
print(f"  id={user.id} email={user.email}")
p = getattr(user, 'profile', None)
if p:
    print(f"  profile: role={p.role} dept={p.department}")

print("\n=== Serializer Validation ===")
data = {
    'title': 'test propose',
    'description': 'test desc',
    'proposer': 'Fatima Zahra',
    'proposerType': 'Student',
    'filiere': 'Genie Informatique',
    'status': 'Proposed',
    'assignedTeam': None,
}
s = TopicSerializer(data=data)
print(f"  valid: {s.is_valid()}")
print(f"  errors: {s.errors}")

print("\n=== With accent ===")
data2 = dict(data)
data2['filiere'] = 'G\u00e9nie Informatique'
s2 = TopicSerializer(data=data2)
print(f"  valid: {s2.is_valid()}")
print(f"  errors: {s2.errors}")

print("\n=== Checking is_admin / step ===")
from api.views import is_admin, is_encadrant, is_chef_filiere
print(f"  is_admin: {is_admin(user)}")
print(f"  is_encadrant: {is_encadrant(user)}")
active = AcademicYear.objects.filter(active=True).first()
print(f"  active step: {active.step if active else 'None'}")
print(f"  step == 2: {active.step == 2 if active else False}")
