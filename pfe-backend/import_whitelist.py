"""
Script to import the whitelist_users.csv into the WhitelistedUser table.
Run it with:
    python3 import_whitelist.py
(Make sure your virtual environment is active and Django is configured)
"""
import os
import sys
import django
import csv
import json

# Setup Django
os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'backend.settings')
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
django.setup()

from api.models import WhitelistedUser

CSV_FILE = os.path.join(os.path.dirname(__file__), 'whitelist_users.csv')

def parse_bool(value):
    return str(value).strip().lower() in ('true', '1', 'yes')

def parse_responsibilities(value):
    value = value.strip()
    if not value or value == '[]':
        return []
    try:
        return json.loads(value)
    except json.JSONDecodeError:
        # Handle plain comma-separated string like: Encadrant, Chef_Filiere
        return [r.strip() for r in value.split(',') if r.strip()]

created = 0
updated = 0
skipped = 0

with open(CSV_FILE, newline='', encoding='utf-8') as f:
    reader = csv.DictReader(f)
    for row in reader:
        email = row['email'].strip().lower()
        if not email:
            skipped += 1
            continue

        responsibilities = parse_responsibilities(row.get('responsibilities', '[]'))
        is_active = parse_bool(row.get('is_active', 'true'))

        obj, created_flag = WhitelistedUser.objects.update_or_create(
            email=email,
            defaults={
                'full_name': row['full_name'].strip(),
                'code_apogee': row.get('code_apogee', '').strip() or None,
                'role': row['role'].strip(),
                'responsibilities': responsibilities,
                'filiere': row.get('filiere', '').strip() or None,
                'department': row.get('department', '').strip() or None,
                'is_active': is_active,
            }
        )
        if created_flag:
            created += 1
            print(f"  ✅ CREATED : {obj.full_name} ({email}) → {obj.role} | {obj.responsibilities}")
        else:
            updated += 1
            print(f"  🔄 UPDATED : {obj.full_name} ({email}) → {obj.role} | {obj.responsibilities}")

print(f"\n--- Done! {created} created, {updated} updated, {skipped} skipped. ---")
