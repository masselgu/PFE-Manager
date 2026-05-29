from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0012_add_file_to_submission'),
    ]

    operations = [
        migrations.AddField(
            model_name='topic',
            name='is_hidden',
            field=models.BooleanField(default=False),
        ),
    ]
