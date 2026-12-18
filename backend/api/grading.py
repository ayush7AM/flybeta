"""
Capstone grading, run outside the request.

Grading calls GitHub and Gemini and takes 5–30 seconds, so the API saves the
submission as `pending`, hands its id to `enqueue()` and answers straight
away; the browser then polls GET /api/v1/capstone/<id>/ until the status is
`graded` or `failed`.

`enqueue()` runs jobs on a small thread pool inside the web process. That
needs no extra infrastructure (no Redis, no worker service), which suits a
single small server. To scale out, replace `enqueue()` with a real queue
(Celery, RQ, or Django's task framework) — `grade_submission()` is already
a plain function that takes an id, so it can be the task body unchanged.

Settings:
    CAPSTONE_GRADING = 'background' (default) | 'inline'
        'inline' grades during the request; the tests use it.
    CAPSTONE_GRADING_WORKERS = 2
"""
import logging
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta

from django.conf import settings
from django.db import close_old_connections, transaction
from django.utils import timezone

from learn.capstone_projects import PROJECTS as CAPSTONE_PROJECTS
from learn.models import CapstoneSubmission, DomainProgress
from learn.services.activity import record_activity
from learn.services.ai_evaluator import evaluate_code, review_project
from learn.services.github_service import RepoFetchError, fetch_github_repo_content

logger = logging.getLogger(__name__)

CAPSTONE_XP_REWARD = 500
CAPSTONE_COINS_REWARD = 100

# A job that hasn't finished after this long was lost (e.g. the server restarted)
STALE_AFTER = timedelta(minutes=5)

SERVICE_ERROR = {
    'github': 'The AI evaluator is unavailable right now. Please try again in a few minutes.',
    'project': 'Beta could not read your project just now. Please try again in a few minutes.',
}

_executor = None


def is_inline():
    return getattr(settings, 'CAPSTONE_GRADING', 'background') == 'inline'


def enqueue(submission_id):
    """Grade a submission in the background once the current transaction commits."""
    global _executor
    if _executor is None:
        _executor = ThreadPoolExecutor(
            max_workers=getattr(settings, 'CAPSTONE_GRADING_WORKERS', 2),
            thread_name_prefix='capstone-grader',
        )

    def run():
        close_old_connections()
        try:
            grade_submission(submission_id)
        finally:
            close_old_connections()

    transaction.on_commit(lambda: _executor.submit(run))


def grade_submission(submission_id):
    """
    Grade one pending submission and save the result on it.
    Returns the HTTP status that describes the outcome (201 graded, 400 the
    learner must fix something, 502 a service failed) — used in inline mode.
    """
    submission = CapstoneSubmission.objects.select_related('user__profile', 'domain').get(pk=submission_id)
    if submission.status != 'pending':
        return 201 if submission.status == 'graded' else 502
    try:
        if submission.kind == 'project':
            _grade_project(submission)
        else:
            _grade_github(submission)
    except RepoFetchError as e:
        # Something the learner can fix — tell them exactly what
        _fail(submission, str(e))
        return 400
    except Exception:
        # GitHub or Gemini trouble is not a failing grade
        logger.exception('Capstone evaluation failed for submission %s', submission.pk)
        _fail(submission, SERVICE_ERROR.get(submission.kind, SERVICE_ERROR['github']))
        return 502

    if submission.passed:
        submission.reward = complete_track(submission.user, submission.domain)
        submission.save(update_fields=['reward', 'updated_at'])
    return 201


def expire_if_stale(submission):
    """Mark a submission whose grading job was lost as failed, so the learner can retry."""
    if submission.status == 'pending' and timezone.now() - submission.created_at > STALE_AFTER:
        _fail(submission, SERVICE_ERROR.get(submission.kind, SERVICE_ERROR['github']))
    return submission


def _grade_github(submission):
    code_content = fetch_github_repo_content(submission.github_url)
    result = evaluate_code(submission.domain.title, code_content)
    submission.score = result['score']
    submission.passed = result['passed']
    submission.ai_feedback = result['feedback']
    submission.status = 'graded'
    submission.save()


def _grade_project(submission):
    config = CAPSTONE_PROJECTS[submission.domain.name]
    result = review_project(
        submission.domain.title, config['projects'][submission.project_choice],
        submission.project_title, submission.answers,
    )
    review = result['review']
    if result['passed']:
        review = {**review, 'badge': config['badge']}
    submission.review = review
    submission.passed = result['passed']
    submission.status = 'graded'
    submission.save(update_fields=['review', 'passed', 'status', 'updated_at'])


def _fail(submission, message):
    submission.status = 'failed'
    submission.ai_feedback = message
    submission.save(update_fields=['status', 'ai_feedback', 'updated_at'])


def complete_track(user, domain):
    """Mark the track complete on its first passing capstone. Returns the reward given."""
    with transaction.atomic():
        progress, _ = DomainProgress.objects.select_for_update().get_or_create(user=user, domain=domain)
        first_completion = progress.completed_at is None
        if first_completion:
            progress.completed_at = timezone.now()
            progress.certificate_id = uuid.uuid4()
            progress.save(update_fields=['completed_at', 'certificate_id'])

        profile = user.profile
        xp = CAPSTONE_XP_REWARD if first_completion else 0
        coins = CAPSTONE_COINS_REWARD if first_completion else 0
        profile.xp += xp
        profile.total_xp += xp
        profile.coins += coins
        profile.current_rank = profile.compute_rank()
        record_activity(profile, capstones=1, xp=xp)
        profile.save()

    return {
        'xp': xp,
        'coins': coins,
        'first_completion': first_completion,
        'certificate_id': str(progress.certificate_id),
    }
