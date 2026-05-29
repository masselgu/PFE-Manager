from django.db import migrations


def strip_encadrant_responsibility(apps, schema_editor):
    WhitelistedUser = apps.get_model('api', 'WhitelistedUser')
    UserProfile = apps.get_model('api', 'UserProfile')

    for entry in WhitelistedUser.objects.filter(role__in=['Teacher', 'Encadrant']):
        resp = [r for r in (entry.responsibilities or []) if r != 'Encadrant']
        if resp != (entry.responsibilities or []):
            entry.responsibilities = resp
            entry.save(update_fields=['responsibilities'])

    for prof in UserProfile.objects.filter(role__in=['Teacher', 'Encadrant']):
        resp = [r for r in (prof.responsibilities or []) if r != 'Encadrant']
        if resp != (prof.responsibilities or []):
            prof.responsibilities = resp
            prof.save(update_fields=['responsibilities'])


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0014_message_team_chat'),
    ]

    operations = [
        migrations.RunPython(strip_encadrant_responsibility, migrations.RunPython.noop),
    ]
