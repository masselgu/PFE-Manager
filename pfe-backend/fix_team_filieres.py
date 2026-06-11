#!/usr/bin/env python
"""Fix team filières: set each team's filière from its first member's whitelist entry."""
import os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')
import django; django.setup()
from api.models import Team, WhitelistedUser

print('Fixing team filières from whitelist...')
for team in Team.objects.all():
    fixed = False
    for member_name in (team.members or []):
        wl = WhitelistedUser.objects.filter(full_name__iexact=member_name, is_active=True).first()
        if wl and wl.filiere:
            old = team.filiere
            team.filiere = wl.filiere
            team.save()
            print(f'  Team "{team.name}": "{old}" -> "{wl.filiere}" (member: {member_name})')
            fixed = True
            break
    if not fixed:
        print(f'  Team "{team.name}": no match for members {team.members}')

print('\n=== Teams after fix ===')
for t in Team.objects.all():
    print(f'  {t.name} | filiere={t.filiere} | members={t.members}')
print('\nDone.')
