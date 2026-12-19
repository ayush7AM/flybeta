"""
One place for how FlyBeta calls Google Gemini.

- Every request has a time limit, and Google's client doesn't quietly retry
  for minutes when the model is busy (its default), so a learner gets an
  answer or a "try again" message within seconds.
- If the main model (GEMINI_MODEL) is overloaded, slow or rate-limited, the
  request is tried once more on the fast model (GEMINI_FAST_MODEL).
- Chat-style features ask for the fast model straight away (`fast=True`).

The time limits keep a request with a fallback under gunicorn's 60 s timeout.
"""
import logging

from django.conf import settings
from google.genai import errors, types

logger = logging.getLogger(__name__)

TIMEOUT_MS = 25_000

# Passed to genai.Client(...): one attempt per model, with a time limit
HTTP_OPTIONS = types.HttpOptions(
    timeout=TIMEOUT_MS,
    retry_options=types.HttpRetryOptions(attempts=1),
)


def _is_temporary(error):
    """Busy, rate-limited or timed out: worth trying the other model."""
    if isinstance(error, errors.ServerError):
        return True
    if isinstance(error, errors.ClientError):
        return getattr(error, 'code', None) == 429
    return 'timed out' in str(error).lower() or 'timeout' in type(error).__name__.lower()


def generate(client, *, contents, config, fast=False):
    """generate_content with the fallback described above; returns the response."""
    models = [settings.GEMINI_FAST_MODEL] if fast else [settings.GEMINI_MODEL, settings.GEMINI_FAST_MODEL]
    models = list(dict.fromkeys(models))  # no duplicates if both settings name the same model
    for index, model in enumerate(models):
        try:
            return client.models.generate_content(model=model, contents=contents, config=config)
        except Exception as e:
            if index == len(models) - 1 or not _is_temporary(e):
                raise
            logger.warning('Gemini model %s unavailable (%s); falling back to %s', model, e, models[index + 1])
