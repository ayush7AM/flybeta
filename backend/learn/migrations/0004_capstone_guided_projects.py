from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('learn', '0003_domainprogress_certificate_id_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='capstonesubmission',
            name='kind',
            field=models.CharField(choices=[('github', 'GitHub repository'), ('project', 'Guided project')], default='github', max_length=10),
        ),
        migrations.AlterField(
            model_name='capstonesubmission',
            name='github_url',
            field=models.URLField(blank=True, default='', help_text="URL to the user's GitHub repository (github kind)"),
        ),
        migrations.AddField(
            model_name='capstonesubmission',
            name='project_choice',
            field=models.CharField(blank=True, default='', max_length=30),
        ),
        migrations.AddField(
            model_name='capstonesubmission',
            name='project_title',
            field=models.CharField(blank=True, default='', max_length=80),
        ),
        migrations.AddField(
            model_name='capstonesubmission',
            name='answers',
            field=models.JSONField(blank=True, default=list, help_text='[{id, question, answer}, …]'),
        ),
        migrations.AddField(
            model_name='capstonesubmission',
            name='review',
            field=models.JSONField(blank=True, default=dict, help_text='{stars, wish, badge} or {needs_more}'),
        ),
    ]
