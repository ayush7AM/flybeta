"""
Close Supabase's automatic web API to FlyBeta's tables.

Supabase publishes every table in the `public` schema through its own API,
for the roles `anon` and `authenticated`. Django's tables have no row rules,
so anyone holding the project's public key could read or change them. FlyBeta
only talks to Postgres directly, as the tables' owner, so this command takes
all access away from those two roles. The owner isn't affected.

build.sh runs it after every migrate, which covers new tables as well.
On other databases (SQLite, Neon, plain Postgres) it does nothing.
"""
from django.core.management.base import BaseCommand
from django.db import connection, transaction

LOCK_SQL = """
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables
           WHERE schemaname = 'public' AND tableowner = current_user LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM anon, authenticated;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON TABLES FROM anon, authenticated;
ALTER DEFAULT PRIVILEGES IN SCHEMA public REVOKE ALL ON SEQUENCES FROM anon, authenticated;
"""

OPEN_TABLES_SQL = """
SELECT c.relname FROM pg_class c
WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
  AND (NOT c.relrowsecurity
       OR has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE')
       OR has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE'))
ORDER BY 1
"""


class Command(BaseCommand):
    help = "Remove the Supabase web API's access to every table (no effect on other databases)."

    def handle(self, *args, **options):
        if connection.vendor != 'postgresql':
            self.stdout.write('Not Postgres: nothing to lock.')
            return
        with transaction.atomic(), connection.cursor() as cursor:
            cursor.execute("SELECT count(*) FROM pg_roles WHERE rolname IN ('anon', 'authenticated')")
            if cursor.fetchone()[0] != 2:
                self.stdout.write('Not a Supabase database: nothing to lock.')
                return
            cursor.execute(LOCK_SQL)
            cursor.execute(OPEN_TABLES_SQL)
            still_open = [name for (name,) in cursor.fetchall()]
        if still_open:
            self.stderr.write(self.style.WARNING(f'Still open to the Supabase API: {", ".join(still_open)}'))
        else:
            self.stdout.write(self.style.SUCCESS('Supabase API access to all tables is closed.'))
