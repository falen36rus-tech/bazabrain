from django.db import migrations, models
import django.db.models.deletion


class Migration(migrations.Migration):
    dependencies = [("kb", "0018_optional_section_for_service_help")]

    operations = [
        migrations.AddField(
            model_name="article",
            name="is_course",
            field=models.BooleanField(default=False, help_text="Показывать статью как последовательность видеоэтапов в дисциплине.", verbose_name="Видеокурс"),
        ),
        migrations.AddField(
            model_name="article",
            name="course_button_label",
            field=models.CharField(blank=True, default="Пройти курс", max_length=80, verbose_name="Текст кнопки курса"),
        ),
        migrations.CreateModel(
            name="CourseStep",
            fields=[
                ("id", models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name="ID")),
                ("title", models.CharField(max_length=200, verbose_name="Название этапа")),
                ("video_path", models.CharField(max_length=500, verbose_name="Видео с сетевого диска")),
                ("explanation", models.TextField(blank=True, verbose_name="Пояснение под видео")),
                ("position", models.PositiveIntegerField(default=0, verbose_name="Порядок")),
                ("article", models.ForeignKey(on_delete=django.db.models.deletion.CASCADE, related_name="course_steps", to="kb.article")),
            ],
            options={"verbose_name": "Видеоэтап", "verbose_name_plural": "Видеоэтапы курса", "ordering": ["position", "pk"]},
        ),
        migrations.AddConstraint(
            model_name="article",
            constraint=models.UniqueConstraint(fields=("section",), condition=models.Q(is_course=True), name="kb_one_course_per_section"),
        ),
    ]
