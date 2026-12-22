import io
import logging
import re
import uuid
from datetime import timedelta

# pyrefly: ignore [missing-import]
from django.conf import settings
# pyrefly: ignore [missing-import]
from django.contrib.auth import get_user_model
# pyrefly: ignore [missing-import]
from django.core.files.base import ContentFile
# pyrefly: ignore [missing-import]
from django.db import transaction
# pyrefly: ignore [missing-import]
from django.utils import timezone
# pyrefly: ignore [missing-import]
from django.db.models import Max
from PIL import Image, ImageOps, UnidentifiedImageError
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.viewsets import ReadOnlyModelViewSet
from rest_framework.decorators import action
from rest_framework.parsers import MultiPartParser, FormParser
from rest_framework import status

from learn.models import Domain, Level, Lesson, LevelProgress, DomainProgress, CapstoneSubmission, DailyActivity
from learn.services.activity import record_activity
from accounts.models import StudentProfile
from api.serializers import (
    DomainSerializer, DomainListSerializer, LevelSerializer, LessonSerializer, UserStatsSerializer,
    CapstoneSubmissionSerializer, UserProfileSerializer
)
from api.ai_services import generate_project_blueprint, generate_code_review, generate_video_quiz, ask_oracle
from learn.services import gemini, safety
from learn.services.github_service import parse_repo_url, RepoFetchError
from api import grading
from learn.capstone_projects import ProjectValidationError, clean_project_submission
from rest_framework import mixins, viewsets
from rest_framework.throttling import ScopedRateThrottle

logger = logging.getLogger(__name__)


QUIZ_PASS_PERCENT = 60
QUIZ_XP_REWARD = 50
MAX_ACTIVITY_DAYS = 366

# Limits on what users may send to Gemini (each request costs money)
MAX_PROMPT_CHARS = 2000
MAX_CODE_CHARS = 10000
MAX_ORACLE_HISTORY = 10

MAX_NAME_CHARS = 150
ALLOWED_AVATAR_FORMATS = {'JPEG', 'PNG', 'WEBP', 'GIF'}
AVATAR_PIXELS = 512  # longest side after resizing


def get_highest_unlocked_level(user, domain):
    """The highest level number the user may access in a domain (Level 1 is always open)."""
    progress = DomainProgress.objects.filter(user=user, domain=domain).first()
    return progress.highest_unlocked_level if progress else 1


def unlock_next_level(user, level):
    """
    Advance the user's frontier past `level` if it is their highest unlocked level.
    Returns True if a new level was unlocked. Call inside transaction.atomic() —
    the DomainProgress row lock stops double submits from unlocking/rewarding twice.
    """
    domain_progress, _ = DomainProgress.objects.select_for_update().get_or_create(
        user=user,
        domain=level.domain,
    )
    last_level = level.domain.levels.aggregate(Max('number'))['number__max']
    if domain_progress.highest_unlocked_level != level.number or level.number >= last_level:
        return False

    domain_progress.highest_unlocked_level += 1
    domain_progress.current_level = domain_progress.highest_unlocked_level
    domain_progress.save(update_fields=['highest_unlocked_level', 'current_level'])
    return True


def clean_avatar(upload):
    """
    Check an uploaded photo and return (file, None), or (None, error message).

    The bytes are checked with Pillow, so renaming page.html to page.png doesn't
    get through. The picture is then redrawn as a small WebP with a random name:
    that drops hidden data such as the GPS location phones save in photos.
    """
    if upload.size > settings.MAX_AVATAR_BYTES:
        return None, f'Avatar must be smaller than {settings.MAX_AVATAR_BYTES // (1024 * 1024)} MB.'
    try:
        with Image.open(upload) as img:
            if img.format not in ALLOWED_AVATAR_FORMATS:
                raise UnidentifiedImageError
            img = ImageOps.exif_transpose(img)  # keep phone photos the right way up
            img.thumbnail((AVATAR_PIXELS, AVATAR_PIXELS))
            img = img.convert('RGBA' if img.has_transparency_data else 'RGB')
            img.info.clear()
            out = io.BytesIO()
            img.save(out, 'WEBP', quality=85)
    except (OSError, SyntaxError, ValueError, Image.DecompressionBombError):
        return None, 'Avatar must be a JPEG, PNG, WebP or GIF image.'
    return ContentFile(out.getvalue(), name=f'{uuid.uuid4().hex}.webp'), None


class HealthView(APIView):
    """GET /api/v1/health/ — for the host's health check: the app is up and the database answers."""
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request):
        from django.db import connection
        with connection.cursor() as cursor:
            cursor.execute('SELECT 1')
        return Response({'status': 'ok'})


class UserMeView(APIView):
    """
    GET /api/v1/users/me/
    Returns the current user's gamification stats.
    """
    from rest_framework.permissions import IsAuthenticated
    permission_classes = [IsAuthenticated]

    def get(self, request):
        serializer = UserStatsSerializer(request.user.profile)
        return Response(serializer.data)


class UserProfileView(APIView):
    """
    GET  /api/v1/users/profile/  — full dashboard payload (rank, XP, theme, progress)
    PATCH /api/v1/users/profile/ — update name, bio, avatar, theme_preference
    """
    from rest_framework.permissions import IsAuthenticated
    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser]

    def get(self, request):
        profile = request.user.profile
        # Auto-sync rank from XP on every read
        computed = profile.compute_rank()
        if profile.current_rank != computed:
            profile.current_rank = computed
            profile.save(update_fields=['current_rank'])
        serializer = UserProfileSerializer(profile)
        return Response(serializer.data)

    def patch(self, request):
        profile = request.user.profile
        user = request.user
        updated_fields = []
        updated_user_fields = []

        # ── Name (on CustomUser) ─────────────────────────────────────
        name = request.data.get('name')
        if name is not None:
            name = name.strip()
            if len(name) > MAX_NAME_CHARS:
                return Response(
                    {'error': f'Name must be {MAX_NAME_CHARS} characters or fewer.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            user.name = name
            updated_user_fields.append('name')

        # ── Bio (on StudentProfile) ──────────────────────────────────
        bio = request.data.get('bio')
        if bio is not None:
            if len(bio) > 160:
                return Response(
                    {'error': 'Bio must be 160 characters or fewer.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            profile.bio = bio.strip()
            updated_fields.append('bio')

        # ── Avatar (file upload) ─────────────────────────────────────
        avatar = request.FILES.get('avatar')
        old_avatar = None
        if avatar is not None:
            if not settings.AVATAR_UPLOADS_ENABLED:
                return Response(
                    {'error': 'Photo uploads are switched off right now. You can still change your name and bio.'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
            avatar, error = clean_avatar(avatar)
            if error:
                return Response({'error': error}, status=status.HTTP_400_BAD_REQUEST)
            old_avatar = profile.avatar.name
            profile.avatar = avatar
            updated_fields.append('avatar')

        # ── Theme preference ─────────────────────────────────────────
        theme = request.data.get('theme_preference')
        if theme is not None:
            if theme not in StudentProfile.VALID_THEMES:
                return Response(
                    {'error': f'Invalid theme. Choose from: {sorted(StudentProfile.VALID_THEMES)}'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            profile.theme_preference = theme
            updated_fields.append('theme_preference')

        # ── Persist ──────────────────────────────────────────────────
        if updated_fields:
            try:
                profile.save(update_fields=updated_fields)  # also uploads the photo
            except Exception:
                if avatar is None:
                    raise
                logger.exception('Avatar upload failed')
                return Response(
                    {'error': 'Your photo could not be saved. Please try again later.'},
                    status=status.HTTP_503_SERVICE_UNAVAILABLE,
                )
        if updated_user_fields:
            user.save(update_fields=updated_user_fields)
        if old_avatar:
            try:
                profile.avatar.storage.delete(old_avatar)  # don't keep photos nobody uses
            except Exception:
                logger.exception('Could not delete an old avatar')

        serializer = UserProfileSerializer(profile)
        return Response(serializer.data)


class DomainViewSet(ReadOnlyModelViewSet):
    """
    Read-only API for learning domains (tracks).
    Lists all domains with nested levels and lessons.
    """
    queryset = Domain.objects.filter(is_published=True).prefetch_related('levels__lessons').all()
    serializer_class = DomainSerializer
    lookup_field = 'name'  # Allow lookup by slug: /api/v1/domains/cloud/

    def get_serializer_class(self):
        # The track list only needs titles and counts — not every lesson's Markdown
        return DomainListSerializer if self.action == 'list' else DomainSerializer


class LevelViewSet(ReadOnlyModelViewSet):
    """
    Read-only API for levels.
    Supports filtering by domain: /api/v1/levels/?domain=cloud
    """
    queryset = Level.objects.select_related('domain').prefetch_related('lessons').all()
    serializer_class = LevelSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        domain_name = self.request.query_params.get('domain')
        if domain_name:
            qs = qs.filter(domain__name=domain_name)
        return qs

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def pass_quiz(self, request, pk=None):
        """
        POST /api/v1/levels/{id}/pass_quiz/
        Body: {"answers": [option_index, ...]} — one entry per quiz question.

        Grades the answers server-side. A passing score unlocks the next level
        and awards XP the first time the level is cleared.
        """
        level = self.get_object()
        user = request.user
        quiz = level.quiz_data or []

        if not quiz:
            return Response(
                {'error': 'This level has no quiz.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if level.number > get_highest_unlocked_level(user, level.domain):
            return Response(
                {'error': 'This level is locked.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        answers = request.data.get('answers')
        if not isinstance(answers, list) or len(answers) != len(quiz):
            return Response(
                {'error': f'"answers" must be a list of {len(quiz)} option indexes.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        score = sum(1 for question, answer in zip(quiz, answers) if answer == question.get('correct_index'))
        passed = score * 100 >= QUIZ_PASS_PERCENT * len(quiz)
        level_unlocked = False

        if passed:
            with transaction.atomic():
                level_unlocked = unlock_next_level(user, level)
                profile = user.profile
                xp_awarded = QUIZ_XP_REWARD if level_unlocked else 0
                if level_unlocked:
                    profile.xp += xp_awarded
                    profile.total_xp += xp_awarded
                    profile.current_rank = profile.compute_rank()
                record_activity(profile, quizzes=1, xp=xp_awarded)
                profile.save()

        return Response({
            'passed': passed,
            'score': score,
            'total': len(quiz),
            'level_unlocked': level_unlocked,
            'user': UserProfileSerializer(user.profile).data
        }, status=status.HTTP_200_OK)


class LessonViewSet(ReadOnlyModelViewSet):
    """
    Read-only API for individual lessons.
    Supports filtering by level: /api/v1/lessons/?level=<id>
    Also provides POST /api/v1/lessons/{id}/complete/ to mark lesson done.
    """
    queryset = Lesson.objects.select_related('level__domain').all()
    serializer_class = LessonSerializer

    def get_queryset(self):
        qs = super().get_queryset()
        level_id = self.request.query_params.get('level')
        if level_id:
            qs = qs.filter(level_id=level_id)
        return qs

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    def complete(self, request, pk=None):
        """
        POST /api/v1/lessons/{id}/complete/

        Marks a lesson as completed for the current user:
        1. Get-or-create LevelProgress for this user + lesson's level
        2. Add lesson to lessons_completed (idempotent)
        3. Award XP and coins to UserProfile
        4. Update streak based on last_active_date
        5. Check if all mandatory lessons are done → mark level complete
           (and unlock the next level if this level has no boss quiz)
        6. Return updated user stats
        """
        lesson = self.get_object()
        user = request.user
        profile = user.profile
        next_level_unlocked = False

        if lesson.level.number > get_highest_unlocked_level(user, lesson.level.domain):
            return Response(
                {'error': 'This level is locked.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        with transaction.atomic():
            # 1. Get or create LevelProgress
            level_progress, _ = LevelProgress.objects.get_or_create(
                user=user,
                level=lesson.level,
            )

            # 2. Check if already completed (idempotent)
            already_completed = level_progress.lessons_completed.filter(pk=lesson.pk).exists()

            if not already_completed:
                # Add lesson to completed set
                level_progress.lessons_completed.add(lesson)

                # 3. Award XP and coins
                profile.xp += lesson.xp_reward
                profile.total_xp += lesson.xp_reward
                profile.coins += lesson.coins_reward

                # 4. Streak + activity heatmap
                record_activity(profile, lessons=1, xp=lesson.xp_reward)

                profile.current_rank = profile.compute_rank()
                profile.save()

            # 5. Check level completion (all mandatory lessons done?)
            mandatory_lessons = set(
                lesson.level.lessons.filter(is_mandatory=True).values_list('pk', flat=True)
            )
            completed_lessons = set(
                level_progress.lessons_completed.values_list('pk', flat=True)
            )
            level_completed = mandatory_lessons.issubset(completed_lessons)

            if level_completed and not level_progress.is_completed:
                level_progress.is_completed = True
                level_progress.save()

            # Levels with a boss quiz unlock via pass_quiz instead
            if level_completed and not lesson.level.quiz_data:
                next_level_unlocked = unlock_next_level(user, lesson.level)

        # 6. Return updated stats (full profile payload)
        return Response({
            'status': 'already_completed' if already_completed else 'completed',
            'lesson': {
                'id': lesson.id,
                'title': lesson.title,
                'xp_reward': lesson.xp_reward,
                'coins_reward': lesson.coins_reward,
            },
            'user': UserProfileSerializer(profile).data,
            'level_completed': level_completed,
            'next_level_unlocked': next_level_unlocked,
        }, status=status.HTTP_200_OK)


class BlueprintView(APIView):
    """
    POST /api/v1/ai/architect/

    Accepts a project prompt and returns a step-by-step blueprint.
    """
    permission_classes = [IsAuthenticated]  # Gemini costs money: members only
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'ai'

    def post(self, request):
        prompt = str(request.data.get('prompt', '')).strip()

        if not prompt:
            return Response(
                {'error': 'A "prompt" field is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(prompt) > MAX_PROMPT_CHARS:
            return Response(
                {'error': f'Please keep your idea under {MAX_PROMPT_CHARS} characters.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        error = safety.personal_info_error(prompt)
        if error:
            return Response({'error': error}, status=status.HTTP_400_BAD_REQUEST)

        try:
            steps = generate_project_blueprint(prompt)
            return Response({
                'prompt': prompt,
                'steps': steps,
            }, status=status.HTTP_200_OK)
        except gemini.BlockedError as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            logger.exception('AI request failed')
            return Response(
                {'error': 'The Architect is meditating. Please try again.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class CodeReviewView(APIView):
    """
    POST /api/v1/ai/reviewer/

    Accepts a code snippet and returns structured review findings.
    """
    permission_classes = [IsAuthenticated]  # Gemini costs money: members only
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'ai'

    def post(self, request):
        code = str(request.data.get('code', '')).strip()

        if not code:
            return Response(
                {'error': 'A "code" field is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(code) > MAX_CODE_CHARS:
            return Response(
                {'error': f'Please paste less than {MAX_CODE_CHARS} characters of code.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        language = request.data.get('language', 'python').strip()
        try:
            findings = generate_code_review(code, language)
            return Response({
                'code': code,
                'language': language,
                'findings': findings,
            }, status=status.HTTP_200_OK)
        except gemini.BlockedError as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            logger.exception('AI request failed')
            return Response(
                {'error': 'The Reviewer is meditating. Please try again.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )

class SynapseExtractView(APIView):
    """
    POST /api/v1/ai/synapse/
    Accepts video_url, extracts video_id, calls Gemini for quiz generation.
    Only videos used in a published lesson (<watch id="…">) are accepted.
    """
    permission_classes = [IsAuthenticated]  # Gemini costs money: members only
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'ai'

    def post(self, request):
        video_url = request.data.get('video_url', '').strip()
        
        if not video_url:
            return Response(
                {'error': 'A "video_url" field is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
            
        # Extract ID using regex
        video_id = None
        patterns = [
            r'(?:youtube\.com\/watch\?v=)([a-zA-Z0-9_-]{11})',
            r'(?:youtu\.be\/)([a-zA-Z0-9_-]{11})',
            r'(?:youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})',
            r'^([a-zA-Z0-9_-]{11})$' # allow raw ID
        ]
        
        for pattern in patterns:
            match = re.search(pattern, video_url)
            if match:
                video_id = match.group(1)
                break
                
        if not video_id:
            return Response(
                {'error': 'Invalid YouTube URL or ID.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Only hand-picked videos: one that a published lesson shows with <watch id="…">
        approved = Lesson.objects.filter(
            level__domain__is_published=True, content_md__contains=f'<watch id="{video_id}"',
        ).exists()
        if not approved:
            return Response(
                {'error': 'Synapse only makes quizzes for videos in the FlyBeta library.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            quiz = generate_video_quiz(video_id)
            return Response(quiz, status=status.HTTP_200_OK)
        except ValueError as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except gemini.BlockedError as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            logger.exception('AI request failed')
            return Response({'error': 'An unexpected error occurred.'}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class OracleChatView(APIView):
    """
    POST /api/v1/ai/oracle/
    Accepts message and history, calls ask_oracle, returns reply.
    """
    permission_classes = [IsAuthenticated]  # Gemini costs money: members only
    throttle_classes = [ScopedRateThrottle]
    throttle_scope = 'ai'

    def post(self, request):
        message = str(request.data.get('message', '')).strip()
        history = request.data.get('history', [])
        if not isinstance(history, list):
            history = []
        # only recent, well-formed turns go to Gemini
        history = [turn for turn in history if isinstance(turn, dict)][-MAX_ORACLE_HISTORY:]

        if not message:
            return Response(
                {'error': 'A "message" field is required.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if len(message) > MAX_PROMPT_CHARS:
            return Response(
                {'error': f'Please keep your question under {MAX_PROMPT_CHARS} characters.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        error = safety.personal_info_error(message)
        if error:
            return Response({'error': error}, status=status.HTTP_400_BAD_REQUEST)

        try:
            reply = ask_oracle(message, history)
            return Response({'reply': reply}, status=status.HTTP_200_OK)
        except gemini.BlockedError as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            logger.exception('AI request failed')
            return Response(
                {'error': 'The Oracle is meditating. Please try again.'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR
            )


class CapstoneSubmissionViewSet(
    mixins.CreateModelMixin,
    mixins.ListModelMixin,
    mixins.RetrieveModelMixin,
    viewsets.GenericViewSet,
):
    """
    POST /api/v1/capstone/  — submit a capstone for AI review (final level only):
                              either a guided project ({domain, project_choice, project_title, answers})
                              or a GitHub repo ({domain, github_url})
    GET  /api/v1/capstone/  — the current user's own submissions
    GET  /api/v1/capstone/{id}/

    Submissions are immutable once created and visible only to their owner.
    """
    serializer_class = CapstoneSubmissionSerializer
    permission_classes = [IsAuthenticated]
    throttle_scope = 'capstone'

    def get_queryset(self):
        return CapstoneSubmission.objects.filter(user=self.request.user).select_related('domain', 'user')

    def get_throttles(self):
        # Each submission costs GitHub + Gemini calls; reads are free
        return [ScopedRateThrottle()] if self.action == 'create' else []

    def create(self, request, *args, **kwargs):
        if 'answers' in request.data:
            return self._create_project(request)

        user = request.user
        domain_id = request.data.get('domain')
        github_url = (request.data.get('github_url') or '').strip()

        if not domain_id or not github_url:
            return Response({'error': 'domain and github_url are required'}, status=status.HTTP_400_BAD_REQUEST)

        try:
            owner, repo = parse_repo_url(github_url)
        except RepoFetchError as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        try:
            domain = Domain.objects.get(pk=domain_id, is_published=True)
        except (Domain.DoesNotExist, ValueError, TypeError):
            return Response({'error': 'Domain not found'}, status=status.HTTP_404_NOT_FOUND)

        final_level = domain.levels.aggregate(Max('number'))['number__max']
        if final_level is None or get_highest_unlocked_level(user, domain) < final_level:
            return Response(
                {'error': f'Reach Level {final_level} of {domain.title} to submit its capstone.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        submission = CapstoneSubmission.objects.create(
            user=user,
            domain=domain,
            github_url=f'https://github.com/{owner}/{repo}',
            status='pending'
        )
        return self._grade(submission)

    def _create_project(self, request):
        """Kids' guided project: validate the answers, ask Beta for 2 stars and a wish."""
        user = request.user
        try:
            domain = Domain.objects.get(pk=request.data.get('domain'), is_published=True)
        except (Domain.DoesNotExist, ValueError, TypeError):
            return Response({'error': 'Domain not found'}, status=status.HTTP_404_NOT_FOUND)

        final_level = domain.levels.aggregate(Max('number'))['number__max']
        if final_level is None or get_highest_unlocked_level(user, domain) < final_level:
            return Response(
                {'error': f'Reach Level {final_level} of {domain.title} to send your project.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        try:
            choice, title, answers = clean_project_submission(domain.name, request.data)
        except ProjectValidationError as e:
            return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)

        submission = CapstoneSubmission.objects.create(
            user=user, domain=domain, kind='project', status='pending',
            project_choice=choice, project_title=title, answers=answers,
        )
        return self._grade(submission)

    def retrieve(self, request, *args, **kwargs):
        submission = grading.expire_if_stale(self.get_object())
        return Response(self._payload(submission))

    def _grade(self, submission):
        """
        Grade now (inline mode, used by the tests) or hand off to the background
        worker and answer 202 at once; the client polls GET /capstone/<id>/.
        """
        if not grading.is_inline():
            grading.enqueue(submission.pk)
            return Response(self._payload(submission), status=status.HTTP_202_ACCEPTED)

        http_status = grading.grade_submission(submission.pk)
        submission.refresh_from_db()
        if http_status != 201:
            return Response({'error': submission.ai_feedback}, status=http_status)
        return Response(self._payload(submission), status=status.HTTP_201_CREATED)

    def _payload(self, submission):
        data = dict(self.get_serializer(submission).data)
        # Fresh profile so the navbar's XP and coins update once grading is done
        if submission.status != 'pending':
            submission.user.profile.refresh_from_db()
            data['user'] = UserProfileSerializer(submission.user.profile).data
        return data


class StreakRestoreView(APIView):
    """
    POST /api/v1/users/streak/restore/
    Spend coins to repair a recently broken streak (see StudentProfile.streak_restore_offer).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        with transaction.atomic():
            profile = StudentProfile.objects.select_for_update().get(user=request.user)
            try:
                offer = profile.restore_streak()
            except ValueError as e:
                return Response({'error': str(e)}, status=status.HTTP_400_BAD_REQUEST)
            profile.save()

        return Response({
            'restored_streak': profile.streak,
            'coins_spent': offer['cost'],
            'user': UserProfileSerializer(profile).data,
        })


class UserActivityView(APIView):
    """
    GET /api/v1/users/activity/?days=182
    The user's active days (for the heatmap) plus streak stats.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        try:
            days = min(max(int(request.query_params.get('days', 182)), 1), MAX_ACTIVITY_DAYS)
        except ValueError:
            days = 182
        today = timezone.localdate()
        rows = DailyActivity.objects.filter(user=request.user, date__gte=today - timedelta(days=days - 1))
        profile = request.user.profile
        return Response({
            'today': today,
            'days': [
                {
                    'date': row.date,
                    'count': row.activity_count,
                    'lessons': row.lessons_completed,
                    'quizzes': row.quizzes_passed,
                    'capstones': row.capstones_passed,
                    'xp': row.xp_earned,
                }
                for row in rows
            ],
            'current_streak': profile.current_streak,
            'best_streak': profile.best_streak,
            'total_active_days': DailyActivity.objects.filter(user=request.user).count(),
        })


class CertificateView(APIView):
    """
    GET /api/v1/certificates/<uuid>/
    Public, so a certificate link can be shared and verified by anyone.
    """
    authentication_classes = []
    permission_classes = [AllowAny]

    def get(self, request, certificate_id):
        progress = DomainProgress.objects.select_related('user', 'domain').filter(
            certificate_id=certificate_id, completed_at__isnull=False,
        ).first()
        if not progress:
            return Response({'error': 'Certificate not found.'}, status=status.HTTP_404_NOT_FOUND)

        best = CapstoneSubmission.objects.filter(
            user=progress.user, domain=progress.domain, passed=True,
        ).aggregate(Max('score'))['score__max']
        return Response({
            'certificate_id': progress.certificate_id,
            'name': progress.user.name or progress.user.username,
            'username': progress.user.username,
            'track_title': progress.domain.title,
            'track_name': progress.domain.name,
            'completed_at': progress.completed_at,
            'score': best,
        })
