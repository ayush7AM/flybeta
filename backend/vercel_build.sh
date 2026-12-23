#!/usr/bin/env bash
# Vercel build for the Django API. Vercel installs requirements.txt before this
# and runs collectstatic itself. Render uses build.sh instead.
set -o errexit

# Preview deployments must never change the live database
if [ "$VERCEL_ENV" != "production" ]; then
  echo "Not a production build: leaving the database alone."
  exit 0
fi

python manage.py migrate --no-input
python manage.py createcachetable
python manage.py lock_supabase_api
python manage.py load_level_content
