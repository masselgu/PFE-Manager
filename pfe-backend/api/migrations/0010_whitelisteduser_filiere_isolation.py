from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0009_notification_email_alter_notification_user'),
    ]

    operations = [
        # Add nom, prenom
        migrations.AddField(
            model_name='whitelisteduser',
            name='nom',
            field=models.CharField(blank=True, max_length=100),
        ),
        migrations.AddField(
            model_name='whitelisteduser',
            name='prenom',
            field=models.CharField(blank=True, max_length=100),
        ),
        # Add anneeUniversitaire
        migrations.AddField(
            model_name='whitelisteduser',
            name='anneeUniversitaire',
            field=models.CharField(blank=True, help_text='e.g. 2024-2025', max_length=20),
        ),
        # Add filieres (JSONField list for multi-filière teachers)
        migrations.AddField(
            model_name='whitelisteduser',
            name='filieres',
            field=models.JSONField(blank=True, default=list, help_text='List of filières this user can access'),
        ),
        # Make email optional (null/blank) for students who login with NumApogee
        migrations.AlterField(
            model_name='whitelisteduser',
            name='email',
            field=models.EmailField(blank=True, max_length=254, null=True, unique=True),
        ),
    ]
