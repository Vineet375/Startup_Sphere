"""One-time import from a migrated local SQLite database into an empty private schema."""
import os
from pathlib import Path

from django.apps import apps
from django.conf import settings
from django.core.management.base import BaseCommand, CommandError, no_style
from django.db import connections, models, transaction

from core.models import User, StoredFile


class Command(BaseCommand):
    help = "Copy active application data and referenced files. Never overwrite an existing installation."

    def add_arguments(self, parser):
        parser.add_argument("--apply", action="store_true")
        parser.add_argument("--verify", action="store_true")

    def handle(self, *args, **options):
        dest = connections["default"]
        if dest.vendor != "postgresql":
            raise CommandError("Set DATABASE_URL to the empty PostgreSQL target.")
        local = Path(settings.BASE_DIR, "db.sqlite3")
        connections.databases["source"] = {
            **connections.databases["default"], "ENGINE": "django.db.backends.sqlite3",
            "NAME": f"file:{local.as_posix()}?mode=ro", "OPTIONS": {"uri": True},
            "HOST": "", "PORT": "", "USER": "", "PASSWORD": "",
        }
        tables = [User, *apps.get_app_config("incubator").get_models()]
        copies, uploads = {}, {}
        root = settings.MEDIA_ROOT.resolve()
        for model in tables:
            rows = list(model.objects.using("source").order_by("pk"))
            copies[model] = rows
            for obj in rows:
                for field in model._meta.fields:
                    if not isinstance(field, models.FileField):
                        continue
                    name = getattr(obj, field.name).name
                    if name:
                        path = (root / name).resolve()
                        if not path.is_relative_to(root) or not path.is_file():
                            raise CommandError("Missing or invalid upload. Import stopped.")
                        uploads[name] = path.read_bytes()
        total = sum(map(len, copies.values()))
        self.stdout.write(f"Source: {total} app rows and {len(uploads)} uploads")
        if not options["apply"] and not options["verify"]:
            return
        with transaction.atomic():
            if options["apply"]:
                if any(m.objects.exists() for m in [*tables, StoredFile]):
                    raise CommandError("Destination contains data. Import stopped.")
                if User.groups.through.objects.using('source').exists() or User.user_permissions.through.objects.using('source').exists():
                    raise CommandError('Resolve custom permissions before transferring.')
                for user in copies[User]:
                    if user.is_staff or user.is_superuser or user.role == "admin":
                        user.set_password(os.environ["INITIAL_STAFF_PASSWORD"])
                for model, rows in copies.items():
                    # Preserve original creation and update times and avoid replaying signals.
                    for row in rows:
                        row.save_base(raw=True, using="default", force_insert=True)
                for name, data in uploads.items():
                    StoredFile.objects.create(name=name, size=len(data), data=data)
                with dest.cursor() as cursor:
                    for sql in dest.ops.sequence_reset_sql(no_style(), tables):
                        cursor.execute(sql)
            dest.check_constraints()
            # Compare all application fields except authentication hashes.
            for model, rows in copies.items():
                fields = [f.attname for f in model._meta.fields]
                if model == User:
                    fields.remove("password")
                expected = list(model.objects.using("source").order_by("pk").values_list(*fields))
                actual = list(model.objects.order_by("pk").values_list(*fields))
                if expected != actual:
                    raise CommandError(f"Data mismatch in {model._meta.label}.")
            if {o.name: bytes(o.data) for o in StoredFile.objects.all()} != uploads:
                raise CommandError("Upload verification failed.")
        self.stdout.write(self.style.SUCCESS("All application records, relations and uploads verified."))
