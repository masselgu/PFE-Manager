from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0015_strip_legacy_encadrant_flag'),
    ]

    operations = [
        migrations.RemoveField(
            model_name='team',
            name='status',
        ),
    ]
