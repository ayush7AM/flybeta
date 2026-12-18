import { INK } from './lessonContext';

/**
 * Common frame for every in-lesson activity: a coloured header strip,
 * a body, and a feedback panel once the learner has answered.
 */
export function ActivityShell({ kind, color = '#FDE047', prompt, children }) {
  return (
    <section
      className="lesson-activity my-8"
      style={{
        background: '#FFFFFF',
        color: INK,
        border: `3px solid ${INK}`,
        boxShadow: `6px 6px 0 0 ${INK}`,
        borderRadius: '12px',
        overflow: 'hidden',
      }}
    >
      <div
        className="flex items-center gap-2 px-4 py-2 label-mono"
        style={{ background: color, color: INK, borderBottom: `3px solid ${INK}`, fontSize: 12 }}
      >
        {kind}
      </div>
      <div className="p-4 sm:p-5">
        {prompt && (
          <div className="m-0 mb-4 font-bold" style={{ color: INK, fontSize: 18, lineHeight: 1.4 }}>
            {prompt}
          </div>
        )}
        {children}
      </div>
    </section>
  );
}

/** Big, tappable answer button used by the activities. */
export function ChoiceButton({ children, state = 'idle', onClick, disabled, ...rest }) {
  const palette = {
    idle: { bg: '#FFFFFF', shadow: `4px 4px 0 0 ${INK}` },
    picked: { bg: '#E0E7FF', shadow: `2px 2px 0 0 ${INK}` },
    correct: { bg: '#86EFAC', shadow: `2px 2px 0 0 ${INK}` },
    wrong: { bg: '#FCA5A5', shadow: `2px 2px 0 0 ${INK}` },
    faded: { bg: '#F3F4F6', shadow: 'none' },
  }[state];

  return (
    <button
      type="button"
      data-activity-choice
      onClick={onClick}
      disabled={disabled}
      className="lesson-choice w-full text-left px-4 py-3 font-semibold transition-transform"
      style={{
        background: palette.bg,
        color: INK,
        border: `3px solid ${INK}`,
        borderRadius: '10px',
        boxShadow: palette.shadow,
        fontSize: 16,
        lineHeight: 1.35,
        cursor: disabled ? 'default' : 'pointer',
        opacity: state === 'faded' ? 0.6 : 1,
        minHeight: 48,
      }}
      {...rest}
    >
      {children}
    </button>
  );
}

/** Feedback after an answer: cheer when right, a gentle nudge when wrong. */
export function Feedback({ status, explain, hint, onRetry, onReveal, attempts }) {
  if (status === 'correct' || status === 'revealed') {
    return (
      <div
        className="lesson-feedback mt-4 px-4 py-3"
        role="status"
        style={{ background: '#D1FAE5', color: INK, border: `3px solid ${INK}`, borderRadius: '10px' }}
      >
        <div className="m-0 font-bold" style={{ fontSize: 17 }}>
          {status === 'correct'
            ? (attempts <= 1 ? '🌟 Spot on, first try!' : '✅ You got it!')
            : '👀 Here is the answer.'}
        </div>
        {explain && <div className="m-0 mt-1" style={{ fontSize: 15, lineHeight: 1.5 }}>{explain}</div>}
      </div>
    );
  }

  if (status === 'wrong') {
    return (
      <div
        className="lesson-feedback mt-4 px-4 py-3"
        role="status"
        style={{ background: '#FFE4E6', color: INK, border: `3px solid ${INK}`, borderRadius: '10px' }}
      >
        <div className="m-0 font-bold" style={{ fontSize: 17 }}>🤔 Not quite. Have another go!</div>
        {hint && <div className="m-0 mt-1" style={{ fontSize: 15, lineHeight: 1.5 }}>💡 Hint: {hint}</div>}
        <div className="flex flex-wrap gap-3 mt-3">
          <button type="button" onClick={onRetry} className="lesson-mini-btn" style={miniBtn('#FFFFFF')}>
            ↺ Try again
          </button>
          {attempts >= 2 && onReveal && (
            <button type="button" onClick={onReveal} className="lesson-mini-btn" style={miniBtn('#FEF3C7')}>
              👀 Show me
            </button>
          )}
        </div>
      </div>
    );
  }

  return null;
}

export function miniBtn(bg) {
  return {
    background: bg,
    color: INK,
    border: `2px solid ${INK}`,
    borderRadius: '8px',
    boxShadow: `3px 3px 0 0 ${INK}`,
    padding: '8px 14px',
    fontWeight: 700,
    fontSize: 14,
    cursor: 'pointer',
    minHeight: 40,
  };
}
