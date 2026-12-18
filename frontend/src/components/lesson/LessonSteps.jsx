import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import MarkdownRenderer from '../ui/MarkdownRenderer';
import { ActivityRegistryContext, INK, StepIndexContext } from './lessonContext';

const STEP_MARKER = /\n?[ \t]*<!--\s*step\s*-->[ \t]*\n?/i;

/** Split lesson Markdown into bite-sized steps at `<!-- step -->` markers. */
export function splitSteps(content) {
  return String(content || '')
    .split(STEP_MARKER)
    .map((s) => s.trim())
    .filter(Boolean);
}

function stepTitle(markdown, index) {
  const match = markdown.match(/^#{1,3}\s+(.+)$/m);
  return match ? match[1].replace(/[*_`]/g, '').trim() : `Step ${index + 1}`;
}

/**
 * LessonSteps — shows a lesson one small step at a time.
 *
 * - A progress bar and step dots across the top.
 * - "Next" unlocks once every activity on the step is solved.
 * - On the last step, `finish` (the Complete button, or a pointer to the
 *   Boss Quiz) is shown instead of "Next", and `onReachEnd` fires once.
 *
 * Lessons without step markers render as a single step, exactly as before.
 */
export default function LessonSteps({ content, accent = '#E52E2E', finish, onReachEnd }) {
  const steps = useMemo(() => splitSteps(content), [content]);
  const [current, setCurrent] = useState(0);
  const [furthest, setFurthest] = useState(0);
  const [activities, setActivities] = useState({}); // id → { step, done, firstTry }
  const topRef = useRef(null);
  const total = steps.length;
  const isLast = current === total - 1;

  const registry = useMemo(() => ({
    register: (id, step) => setActivities((a) => (a[id] ? a : { ...a, [id]: { step, done: false, firstTry: false } })),
    unregister: (id) => setActivities((a) => {
      if (!a[id]) return a;
      const next = { ...a };
      delete next[id];
      return next;
    }),
    complete: (id, firstTry) => setActivities((a) => (
      a[id] && !a[id].done ? { ...a, [id]: { ...a[id], done: true, firstTry: !!firstTry } } : a
    )),
  }), []);

  const list = Object.values(activities);
  const pendingHere = list.filter((a) => a.step === current && !a.done).length;
  const solved = list.filter((a) => a.done).length;
  const stars = list.filter((a) => a.firstTry).length;

  useEffect(() => {
    if (isLast) onReachEnd?.();
  }, [isLast, onReachEnd]);

  const goTo = useCallback((index) => {
    setCurrent(index);
    setFurthest((f) => Math.max(f, index));
    const top = topRef.current;
    if (top && top.getBoundingClientRect().top < 0) {
      top.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  if (total === 0) return null;
  const pct = Math.round(((current + 1) / total) * 100);

  return (
    <ActivityRegistryContext.Provider value={registry}>
      <div ref={topRef} className="lesson-steps" style={{ scrollMarginTop: 96 }}>
        {total > 1 && (
          <div className="mb-6">
            <div className="flex items-center justify-between gap-3 mb-2 flex-wrap">
              <span className="label-mono text-muted">
                Step {current + 1} of {total}
              </span>
              {list.length > 0 && (
                <span
                  className="label-mono px-3 py-1"
                  style={{ background: '#FEF3C7', color: INK, border: `2px solid ${INK}`, borderRadius: 999 }}
                  title="Stars for activities solved on the first try"
                >
                  ⭐ {stars} · ✅ {solved}/{list.length}
                </span>
              )}
            </div>
            <div
              className="h-4 w-full overflow-hidden"
              style={{ border: '3px solid var(--color-ink)', borderRadius: 999, background: 'var(--color-canvas)' }}
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={pct}
              aria-label="Lesson progress"
            >
              <div style={{ width: `${pct}%`, height: '100%', background: accent, transition: 'width 0.35s ease' }} />
            </div>
            <ol className="list-none p-0 m-0 mt-3 flex flex-wrap gap-2" aria-label="Steps">
              {steps.map((step, i) => {
                const reachable = i <= furthest;
                const active = i === current;
                return (
                  <li key={i}>
                    <button
                      type="button"
                      onClick={() => reachable && goTo(i)}
                      disabled={!reachable}
                      title={stepTitle(step, i)}
                      aria-current={active ? 'step' : undefined}
                      className="w-8 h-8 flex items-center justify-center font-black"
                      style={{
                        borderRadius: '50%',
                        border: `2px solid ${INK}`,
                        background: active ? accent : reachable ? '#D1FAE5' : '#F3F4F6',
                        color: active ? '#FFFFFF' : INK,
                        fontSize: 13,
                        cursor: reachable ? 'pointer' : 'not-allowed',
                        opacity: reachable ? 1 : 0.5,
                      }}
                    >
                      {i < furthest && !active ? '✓' : i + 1}
                    </button>
                  </li>
                );
              })}
            </ol>
          </div>
        )}

        {steps.map((step, i) => (
          <div key={i} hidden={i !== current} className="lesson-step">
            <StepIndexContext.Provider value={i}>
              <MarkdownRenderer content={step} />
            </StepIndexContext.Provider>
          </div>
        ))}

        <div
          id="tour-step-nav"
          className="mt-8 pt-5 flex items-center justify-between gap-3 flex-wrap"
          style={{ borderTop: '3px dashed var(--color-border-light)' }}
        >
          {current > 0 ? (
            <button type="button" onClick={() => goTo(current - 1)} className="brutalist-btn bg-surface text-ink">
              ← Back
            </button>
          ) : <span />}

          {isLast && pendingHere === 0 ? finish : (
            <button
              type="button"
              onClick={() => !isLast && goTo(current + 1)}
              disabled={pendingHere > 0}
              className="brutalist-btn text-white"
              style={{
                background: pendingHere > 0 ? '#9CA3AF' : accent,
                cursor: pendingHere > 0 ? 'not-allowed' : 'pointer',
                fontSize: 16,
              }}
            >
              {pendingHere > 0 ? '⬆ Finish the activity first' : 'Next →'}
            </button>
          )}
        </div>
      </div>
    </ActivityRegistryContext.Provider>
  );
}
