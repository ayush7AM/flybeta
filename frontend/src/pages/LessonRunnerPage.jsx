import { useState, useEffect, useCallback, useRef } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { getDomain, getCachedDomain, completeLesson } from '../services/api';
import { useAuth } from '../context/AuthContext';
import LessonSteps, { splitSteps } from '../components/lesson/LessonSteps';
import LevelBossQuiz from '../components/interactive/LevelBossQuiz';
import CapstoneEvaluator from '../components/interactive/CapstoneEvaluator';
import ProjectCapstone from '../components/capstone/ProjectCapstone';
import { CAPSTONE_PROJECTS } from '../components/capstone/projects';
import AuthModal from '../components/auth/AuthModal';
import { Lock } from 'lucide-react';

const TRACK_META = {
  'data': { accent: '#059669' },
  'ai': { accent: '#6D28D9' },
  'cloud': { accent: '#2563EB' },
};

const ACTIVITY_TAG = /<(quickcheck|pickword|sortit|sortbins)\b/gi;

/** Rough reading time for a 10–13-year-old (~120 words/min) plus ~1 min per activity. */
function lessonStats(markdown = '') {
  const text = markdown.replace(/<[^>]+>/g, ' ');
  const words = text.split(/\s+/).filter(Boolean).length;
  const activities = (markdown.match(ACTIVITY_TAG) || []).length;
  return {
    minutes: Math.max(2, Math.round(words / 120 + activities)),
    steps: splitSteps(markdown).length,
    activities,
  };
}

const DEFAULT_META = { accent: '#E52E2E' };

export default function LessonRunnerPage() {
  const { name, num, order } = useParams();
  const navigate = useNavigate();
  const { user, updateUser } = useAuth();
  const cached = getCachedDomain(name);
  const [domain, setDomain] = useState(cached);
  const [loading, setLoading] = useState(!cached);
  const [error, setError] = useState(null);
  const [completing, setCompleting] = useState(false);
  const [reward, setReward] = useState(null); // { xp, coins } flash
  const [showLessonList, setShowLessonList] = useState(false); // phones only — always shown on lg
  // Which lesson the learner has reached the last step of (keyed, so it resets per lesson)
  const lessonKey = `${name}/${num}/${order}`;
  const [reachedEndFor, setReachedEndFor] = useState(null);
  const reachedEnd = reachedEndFor === lessonKey;
  const handleReachEnd = useCallback(() => setReachedEndFor(lessonKey), [lessonKey]);
  const bossRef = useRef(null);

  // Auth gate state
  const [showAuthModal, setShowAuthModal] = useState(false);

  const meta = TRACK_META[name] || DEFAULT_META;
  const levelNum = parseInt(num);
  const lessonOrder = parseInt(order);

  // Freemium gate: unauthenticated users on Level 2+
  const isGatedByAuth = !user && levelNum > 1;

  // Progress gate: logged-in users can't skip ahead to levels they haven't unlocked
  const domainProgress = user?.domain_progress?.find(p => p.domain_name === name);
  const highestUnlockedLevel = domainProgress?.highest_unlocked_level || 1;
  const isLockedByProgress = !!user && levelNum > highestUnlockedLevel;

  useEffect(() => {
    // SWR pattern: fetch silently to revalidate
    getDomain(name)
      .then((data) => setDomain(data))
      .catch((err) => {
        if (!cached) setError(err.message);
      })
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `cached` is a new object after every fetch; depending on it re-fetched in a loop
  }, [name]);

  // Clear reward flash on lesson change
  useEffect(() => {
    setReward(null);
    setCompleting(false);
    setShowLessonList(false);
  }, [order, num, name]);

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="brutalist-card p-8 text-center">
          <p className="heading-md">Loading Lesson...</p>
        </div>
      </div>
    );
  }

  if (error || !domain) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="brutalist-card p-8 text-center">
          <p className="heading-md text-primary mb-2">Lesson not found</p>
          <Link to={`/track/${name}`} className="brutalist-btn brutalist-btn-primary no-underline mt-4 inline-block">
            ← Back to Roadmap
          </Link>
        </div>
      </div>
    );
  }

  // Find current level and lesson
  const currentLevel = domain.levels?.find(l => l.number === levelNum);
  const currentLesson = currentLevel?.lessons?.find(l => l.order === lessonOrder);
  const allLessons = currentLevel?.lessons?.sort((a, b) => a.order - b.order) || [];

  if (!currentLevel || !currentLesson) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="brutalist-card p-8 text-center">
          <p className="heading-md text-primary mb-2">Lesson not found</p>
          <Link to={`/track/${name}`} className="brutalist-btn brutalist-btn-primary no-underline mt-4 inline-block">
            ← Back to Roadmap
          </Link>
        </div>
      </div>
    );
  }

  // ── Auth Gate: Show locked state for Level 2+ when unauthenticated ──
  if (isGatedByAuth) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="brutalist-card p-6 md:p-12 text-center max-w-lg">
          <Lock className="w-16 h-16 mx-auto mb-4 text-muted" strokeWidth={2.5} />
          <h2 className="heading-lg m-0 mb-2">Level {levelNum} is Locked</h2>
          <p className="text-muted mb-6">
            Create a free FlyBeta account to unlock Level 2+ lessons and save your progress!
          </p>
          <button
            onClick={() => setShowAuthModal(true)}
            className="brutalist-btn brutalist-btn-primary text-lg"
          >
            Sign up to unlock →
          </button>
          <div className="mt-4">
            <Link to={`/track/${name}`} className="text-sm text-muted hover:text-ink no-underline">
              ← Back to Roadmap
            </Link>
          </div>

          <AuthModal
            isOpen={showAuthModal}
            onClose={() => setShowAuthModal(false)}
            initialView="register"
            customMessage={`Sign up to unlock Level ${levelNum}: "${currentLevel.title}" and save your XP!`}
          />
        </div>
      </div>
    );
  }

  // ── Progress Gate: Show locked state for levels beyond the user's frontier ──
  if (isLockedByProgress) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="brutalist-card p-6 md:p-12 text-center max-w-lg">
          <Lock className="w-16 h-16 mx-auto mb-4 text-muted" strokeWidth={2.5} />
          <h2 className="heading-lg m-0 mb-2">Level {levelNum} is Locked</h2>
          <p className="text-muted mb-6">
            Finish Level {highestUnlockedLevel} to unlock this level.
          </p>
          <Link to={`/track/${name}`} className="brutalist-btn brutalist-btn-primary no-underline inline-block">
            ← Back to Roadmap
          </Link>
        </div>
      </div>
    );
  }

  const completedIds = new Set(user?.completed_lesson_ids || []);
  const stats = lessonStats(currentLesson.content_md);

  // Navigation helpers
  const currentIndex = allLessons.findIndex(l => l.order === lessonOrder);
  const prevLesson = currentIndex > 0 ? allLessons[currentIndex - 1] : null;
  const nextLesson = currentIndex < allLessons.length - 1 ? allLessons[currentIndex + 1] : null;

  // Finishing this level's last lesson returns to the roadmap, focused on the next level
  const nextLevel = domain.levels?.find(l => l.number === levelNum + 1);

  // The level's last lesson ends in the capstone (Level 10) or the Boss Quiz instead of a Complete button
  const hasBossOrCapstone = !nextLesson && (levelNum === 10 || (currentLevel.quiz_data?.length > 0));

  // Handle lesson completion
  const handleComplete = async () => {
    if (!user) {
      setShowAuthModal(true);
      return;
    }
    setCompleting(true);
    try {
      const result = await completeLesson(currentLesson.id);

      // Update AuthContext with new stats (instant Navbar update)
      updateUser(result.user);

      const highestUnlocked = result.user.domain_progress
        ?.find(p => p.domain_name === name)?.highest_unlocked_level || 1;
      const unlockedNext = !nextLesson && !!nextLevel && highestUnlocked >= nextLevel.number;

      // Always show the success overlay
      setReward({
        xp: currentLesson.xp_reward,
        coins: currentLesson.coins_reward,
        levelCompleted: result.level_completed,
        alreadyDone: result.status === 'already_completed',
        nextLevelNumber: unlockedNext ? nextLevel.number : null,
      });

      // Navigate after 1.5s so the user actually sees the celebration
      setTimeout(() => {
        if (nextLesson) {
          navigate(`/track/${name}/level/${levelNum}/lesson/${nextLesson.order}`);
        } else {
          // Level finished: back to the roadmap, scrolled to the level that just opened up
          navigate(`/track/${name}`, { state: { focusLevel: unlockedNext ? nextLevel.number : levelNum } });
        }
      }, 1500);
    } catch (err) {
      console.error('Failed to complete lesson:', err);
      setCompleting(false);
    }
  };



  return (
    <div>
      {/* ── Success Overlay ──────────────────────────────────────────── */}
      {reward && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center"
          style={{ background: 'rgba(0, 0, 0, 0.55)', animation: 'overlayFadeIn 0.2s ease-out' }}
        >
          <div
            className="text-center px-10 py-8 mx-4 bg-surface"
            style={{
              border: '4px solid var(--color-ink)',
              boxShadow: '12px 12px 0px 0px var(--color-ink)',
              animation: 'overlayPunchIn 0.3s cubic-bezier(0.34, 1.56, 0.64, 1)',
              maxWidth: '480px',
              width: '100%',
            }}
          >
            {/* Title */}
            <p
              className="heading-xl m-0 mb-1"
              style={{
                color: meta.accent,
                fontSize: '2.25rem',
                lineHeight: 1.1,
                letterSpacing: '-0.02em',
              }}
            >
              {reward.levelCompleted
                ? '🏆 LEVEL COMPLETE!'
                : reward.alreadyDone
                  ? '✓ ALREADY DONE!'
                  : '⚡ MISSION ACCOMPLISHED!'}
            </p>

            {/* Subtitle */}
            <p className="label-mono text-muted m-0 mb-4" style={{ fontSize: '0.8rem' }}>
              {reward.alreadyDone ? 'No double rewards — keep going!' : 'Rewards earned'}
            </p>

            {/* Reward Badges */}
            {!reward.alreadyDone && (
              <div className="flex items-center justify-center gap-4 flex-wrap">
                <span
                  className="label-mono flex items-center gap-2 px-5 py-2"
                  style={{
                    border: '3px solid var(--color-ink)',
                    boxShadow: '4px 4px 0px 0px var(--color-ink)',
                    background: '#DBEAFE',
                    color: '#2563EB',
                    fontSize: '1.15rem',
                    fontWeight: 700,
                  }}
                >
                  ⚡ +{reward.xp} XP
                </span>
                <span
                  className="label-mono flex items-center gap-2 px-5 py-2"
                  style={{
                    border: '3px solid var(--color-ink)',
                    boxShadow: '4px 4px 0px 0px var(--color-ink)',
                    background: '#FEF3C7',
                    color: '#B45309',
                    fontSize: '1.15rem',
                    fontWeight: 700,
                  }}
                >
                  💰 +{reward.coins} COINS
                </span>
              </div>
            )}

            {reward.nextLevelNumber && (
              <p className="label-mono m-0 mt-5" style={{ fontSize: '0.85rem' }}>
                🔓 Level {reward.nextLevelNumber} unlocked — back to your roadmap…
              </p>
            )}
          </div>
        </div>
      )}

      {/* Keyframe animations (scoped inline) */}
      <style>{`
        @keyframes overlayFadeIn {
          from { opacity: 0; }
          to   { opacity: 1; }
        }
        @keyframes overlayPunchIn {
          from { opacity: 0; transform: scale(0.7); }
          to   { opacity: 1; transform: scale(1); }
        }
      `}</style>

      {/* Breadcrumb */}
      <div className="mb-6 flex items-center gap-2 label-mono text-muted flex-wrap">
        <Link to="/tracks" className="no-underline text-muted hover:text-ink">Tracks</Link>
        <span>/</span>
        <Link to={`/track/${name}`} className="no-underline text-muted hover:text-ink">
          {domain.title}
        </Link>
        <span>/</span>
        <span>Level {levelNum}</span>
        <span>/</span>
        <span style={{ color: meta.accent }}>Lesson {lessonOrder}</span>
      </div>

      {/* Layout: Sidebar + Content */}
      <div className="flex flex-col lg:flex-row gap-6">
        {/* Sidebar — Lesson List */}
        <aside className="lg:w-72 shrink-0">
          <div id="tour-lesson-list" className="brutalist-card p-4 lg:sticky lg:top-24">
            <div className={`flex items-center justify-between gap-3 border-ink ${
              showLessonList ? 'mb-3 pb-2 border-b-2' : 'lg:mb-3 lg:pb-2 lg:border-b-2'
            }`}>
              <h3 className="heading-md text-sm m-0">
                Level {levelNum}: {currentLevel.title}
              </h3>
              {/* Phones: lesson list collapses so the lesson itself comes first */}
              <button
                onClick={() => setShowLessonList(!showLessonList)}
                className="lg:hidden label-mono shrink-0 whitespace-nowrap px-3 py-2 border-2 border-ink bg-canvas text-ink cursor-pointer"
                aria-expanded={showLessonList}
              >
                {currentIndex + 1} / {allLessons.length} {showLessonList ? '▴' : '▾'}
              </button>
            </div>
            <ul className={`list-none p-0 m-0 ${showLessonList ? '' : 'hidden lg:block'}`}>
              {allLessons.map((lesson) => {
                const isActive = lesson.order === lessonOrder;
                const isDone = completedIds.has(lesson.id);
                return (
                  <li key={lesson.id}>
                    <Link
                      to={`/track/${name}/level/${levelNum}/lesson/${lesson.order}`}
                      className={`flex items-center gap-2 py-2 px-2 no-underline text-sm border-b border-border-light transition-all ${
                        isActive
                          ? 'font-bold'
                          : 'text-ink hover:bg-canvas'
                      }`}
                      style={isActive ? { backgroundColor: '#111111', color: '#FFFFFF' } : undefined}
                    >
                      <span
                        className="w-5 h-5 flex items-center justify-center border text-xs shrink-0"
                        style={{
                          borderColor: isActive ? '#fff' : 'var(--color-ink)',
                          background: isActive ? meta.accent : isDone ? '#059669' : 'transparent',
                          color: isActive || isDone ? '#fff' : 'var(--color-ink)',
                        }}
                        aria-label={isDone ? 'Completed' : undefined}
                      >
                        {isDone && !isActive ? '✓' : lesson.order}
                      </span>
                      <span className="truncate">{lesson.title}</span>
                      {!lesson.is_mandatory && <span className="ml-auto shrink-0" title="Bonus lesson">⭐</span>}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        </aside>

        {/* Main Content */}
        <div className="flex-1 min-w-0">
          {/* Lesson Header */}
          <div className="brutalist-card p-4 md:p-6 mb-6">
            <div className="flex items-center gap-3 mb-3 flex-wrap">
              {!currentLesson.is_mandatory && (
                <span className="brutalist-badge bg-gold-light text-gold">Bonus</span>
              )}
              <span className="brutalist-badge" style={{ background: meta.accent + '20', color: meta.accent }}>
                ⚡ {currentLesson.xp_reward} XP
              </span>
              <span className="brutalist-badge bg-gold-light text-gold">
                💰 {currentLesson.coins_reward} Coins
              </span>
            </div>
            <h1 className="heading-lg m-0">{currentLesson.title}</h1>
            <p className="label-mono text-muted m-0 mt-3">
              ⏱ ~{stats.minutes} min
              {stats.steps > 1 && <> · 👣 {stats.steps} steps</>}
              {stats.activities > 0 && <> · 🎮 {stats.activities} activities</>}
            </p>
          </div>

          {/* Lesson content, one step at a time */}
          <div id="tour-lesson-content" className="brutalist-card lesson-body p-4 md:p-8">
            <LessonSteps
              key={currentLesson.id}
              content={currentLesson.content_md}
              accent={meta.accent}
              onReachEnd={handleReachEnd}
              finish={hasBossOrCapstone ? (
                <button
                  id="tour-complete-btn"
                  type="button"
                  onClick={() => bossRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  className="brutalist-btn brutalist-btn-primary"
                  style={{ fontSize: 16 }}
                >
                  {levelNum === 10 ? '🚀 To the project form ↓' : '👾 Face the Boss Quiz ↓'}
                </button>
              ) : (
                <button
                  id="tour-complete-btn"
                  type="button"
                  onClick={handleComplete}
                  disabled={completing}
                  className={`brutalist-btn brutalist-btn-primary ${completing ? 'opacity-60 cursor-not-allowed' : ''}`}
                  style={{ fontSize: 16 }}
                >
                  {completing ? 'Saving...' : nextLesson ? '🎉 Finish lesson →' : '🏁 Finish level →'}
                </button>
              )}
            />
          </div>

          {/* Boss Quiz or Capstone — appears once the last lesson has been worked through */}
          {hasBossOrCapstone && reachedEnd && (
            <div ref={bossRef} className="mt-16 overflow-visible pb-12" style={{ scrollMarginTop: 96 }}>
              {levelNum === 10 ? (
                CAPSTONE_PROJECTS[name]
                  ? <ProjectCapstone track={name} domainId={domain?.id} />
                  : <CapstoneEvaluator preselectedDomain={domain?.id} />
              ) : (
                <LevelBossQuiz
                  quizData={currentLevel.quiz_data || []}
                  levelId={currentLevel.id}
                  onUnlock={handleComplete}
                />
              )}
            </div>
          )}

          {/* Lesson-to-lesson navigation */}
          <div className="flex items-center justify-between mt-6 gap-4 flex-wrap">
            {prevLesson ? (
              <button
                onClick={() => navigate(`/track/${name}/level/${levelNum}/lesson/${prevLesson.order}`)}
                className="brutalist-btn bg-surface text-ink"
              >
                ← Previous lesson
              </button>
            ) : (
              <Link to={`/track/${name}`} className="brutalist-btn bg-surface text-ink no-underline">
                ← Roadmap
              </Link>
            )}
            {nextLesson && completedIds.has(currentLesson.id) && (
              <button
                onClick={() => navigate(`/track/${name}/level/${levelNum}/lesson/${nextLesson.order}`)}
                className="brutalist-btn bg-surface text-ink"
              >
                Next lesson →
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Auth modal for completion gating on Level 1 (guest clicking complete) */}
      <AuthModal
        isOpen={showAuthModal}
        onClose={() => setShowAuthModal(false)}
        initialView="register"
        customMessage="Create a free account to save your progress and earn XP!"
      />
    </div>
  );
}
