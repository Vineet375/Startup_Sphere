# StartupSphere

A Django workspace for startup teams, mentors, investors, applicants and administrators. See the [workflow guide](PROJECT_OVERVIEW.md) and [data model](startup_sphere/docs/database_schema.md).

## Run locally

Use Python 3.13. Start in the repository root. On Windows PowerShell run

```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
Set-Location startup_sphere
python -m pip install -r requirements.txt
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver
```

On Linux or macOS use `source venv/bin/activate` and `cd startup_sphere`. Visit http://127.0.0.1:8000/. The database and media directory live beside manage.py. The development signing key is generated locally. Copy .env.example to .env to enable debug locally. Keep all keys, database files and uploads outside version control.

Use Django admin at /admin/ to give a trusted user the application Admin role. Django staff permissions and the application role are separate. Never reuse a password from an old setup script.

## Verification

From startup_sphere run

```sh
python manage.py check
python manage.py makemigrations --check --dry-run
python manage.py test
```

CI also tests on a disposable PostgreSQL service. Tests ignore DATABASE_URL. To opt into the local PostgreSQL tests, supply TEST_POSTGRES_PORT and TEST_POSTGRES_PASSWORD for a disposable loopback postgres instance. Django creates and tears down a test database.

## Render

- Use startup_sphere as the root, ./build.sh to build and gunicorn config.wsgi:application to start. Set the health check to /health/.
- Set ENVIRONMENT=production, DEBUG=False, a randomly generated SECRET_KEY, ALLOWED_HOSTS with comma-separated hostnames and DATABASE_URL for a TLS PostgreSQL connection. Use the Render secret settings. The platform supplies RENDER and its external hostname.
- Use a dedicated database role and private schema. Set that role’s search path to the schema and allow it to create and migrate application tables. Exclude that schema from public APIs. The session pooler works with this configuration.
- Build collects assets, runs deployment checks with warnings treated as failures, then applies migrations. Review migrations for compatibility with the running version before deploying. A code rollback alone cannot undo database changes.
- Monitor database size and configure periodic encrypted off-site PostgreSQL backups including the private schema and StoredFile rows. Use pg_dump in custom format and practice pg_restore into an isolated empty database. Check counts, relationships, access and sample file bytes before relying on a restore. Keep the original database until checks pass.
- Configure a reachable TLS mail relay and sender through the variables in .env.example to enable self-service recovery. With no production relay the recovery page directs users to an administrator. Owners can share invitation links privately.

## One-time data transfer

Back up the active SQLite database and its media tree together while writes are stopped. Apply local migrations with DATABASE_URL unset. In a separate process, configure an empty PostgreSQL target and migrate it. Supply a new INITIAL_STAFF_PASSWORD privately for the import and change individual staff passwords immediately after provisioning. Run `python manage.py import_local` to inspect the source, then `python manage.py import_local --apply` once. The command copies the migrated db.sqlite3 beside manage.py and referenced uploads, checks relationships, resets sequences and compares the results. Run `python manage.py import_local --verify` before opening the service to writes. Sessions, admin history and unrelated files are excluded. Future local and live writes are independent.
