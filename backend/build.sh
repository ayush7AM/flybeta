#!/usr/bin/env bash
# Render build script for the Django backend
set -o errexit

pip install -r requirements.txt

python manage.py collectstatic --no-input
python manage.py migrate --no-input
# Supabase only: keep its public web API away from our tables
python manage.py lock_supabase_api
# Sync lessons from content/*.json into the database (keeps user progress)
python manage.py load_level_content
