from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('api', '0013_topic_is_hidden'),
    ]

    operations = [
        migrations.AddField(
            model_name='message',
            name='chat_type',
            field=models.CharField(choices=[('direct', 'Direct'), ('team', 'Team')], default='direct', max_length=10),
        ),
        migrations.AddField(
            model_name='message',
            name='read_by',
            field=models.JSONField(blank=True, default=list),
        ),
    ]
