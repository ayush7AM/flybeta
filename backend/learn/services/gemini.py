"""
One place for how FlyBeta calls Google Gemini.

- Every request has a time limit, and Google's client doesn't quietly retry
  for minutes when the model is busy (its default), so a learner gets an
  answer or a "try again" message within seconds.
- If the main model (GEMINI_MODEL) is overloaded, slow or rate-limited, the
  request is tried once more on the fast model (GEMINI_FAST_MODEL).
- Chat-style features ask for the fast model straight away (`fast=True`).
- Google's content filters are on at their strictest for every request (they
  are off by default). A filtered request raises BlockedError.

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


STRICT = types.HarmBlockThreshold.BLOCK_LOW_AND_ABOVE

HARM_CATEGORIES = [
    types.HarmCategory.HARM_CATEGORY_HARASSMENT,
    types.HarmCategory.HARM_CATEGORY_HATE_SPEECH,
    types.HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
    types.HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
]


class BlockedError(Exception):
    """The content filters stopped the request or the answer. The message is shown to the learner."""

    def __init__(self):
        super().__init__(
            "I can't help with that one. Try asking about something you're learning! "
            'If something is worrying you, talk to a grown-up you trust.'
        )


def _safety_settings(code):
    """Strictest for everything; one step looser for "dangerous" in code, where security talk is normal."""
    return [
        types.SafetySetting(
            category=category,
            threshold=types.HarmBlockThreshold.BLOCK_MEDIUM_AND_ABOVE
            if code and category == types.HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT else STRICT,
        )
        for category in HARM_CATEGORIES
    ]


def _was_blocked(response):
    if getattr(getattr(response, 'prompt_feedback', None), 'block_reason', None):
        return True
    blocked = {
        types.FinishReason.SAFETY, types.FinishReason.PROHIBITED_CONTENT,
        types.FinishReason.BLOCKLIST, types.FinishReason.SPII,
    }
    return any(c.finish_reason in blocked for c in getattr(response, 'candidates', None) or [])


def _is_temporary(error):
    """Busy, rate-limited or timed out: worth trying the other model."""
    if isinstance(error, errors.ServerError):
        return True
    if isinstance(error, errors.ClientError):
        return getattr(error, 'code', None) == 429
    return 'timed out' in str(error).lower() or 'timeout' in type(error).__name__.lower()


def generate(client, *, contents, config, fast=False, code=False):
    """generate_content with the fallback described above; returns the response."""
    config = config.model_copy(update={'safety_settings': _safety_settings(code)})
    models = [settings.GEMINI_FAST_MODEL] if fast else [settings.GEMINI_MODEL, settings.GEMINI_FAST_MODEL]
    models = list(dict.fromkeys(models))  # no duplicates if both settings name the same model
    for index, model in enumerate(models):
        try:
            response = client.models.generate_content(model=model, contents=contents, config=config)
        except Exception as e:
            if index == len(models) - 1 or not _is_temporary(e):
                raise
            logger.warning('Gemini model %s unavailable (%s); falling back to %s', model, e, models[index + 1])
        else:
            if _was_blocked(response):
                raise BlockedError()
            return response
