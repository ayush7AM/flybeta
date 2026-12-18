import { useState } from 'react';
import { ActivityShell, Feedback } from './ActivityShell';
import { INK, splitList, useActivity } from './lessonContext';

/**
 * <pickword sentence="A model learns from ___." options="examples|magic|glue" answer="0" hint="..." explain="..."></pickword>
 *
 * Fill the blank by tapping a word — no typing, so spelling never gets in the way.
 */
export default function PickWord({ sentence = '', options, answer, hint, explain }) {
  const words = splitList(options);
  const correct = Number.parseInt(answer, 10) || 0;
  const complete = useActivity();

  const [picked, setPicked] = useState(null);
  const [status, setStatus] = useState('idle');
  const [attempts, setAttempts] = useState(0);
  const finished = status === 'correct' || status === 'revealed';

  const [before, ...rest] = String(sentence).split('___');
  const after = rest.join('___');
  const shown = finished ? words[correct] : picked !== null ? words[picked] : null;

  const choose = (index) => {
    if (finished || status === 'wrong') return;
    const tries = attempts + 1;
    setAttempts(tries);
    setPicked(index);
    if (index === correct) {
      setStatus('correct');
      complete(tries === 1);
    } else {
      setStatus('wrong');
    }
  };

  const blankBg = finished ? '#86EFAC' : status === 'wrong' ? '#FCA5A5' : '#FEF9C3';

  return (
    <ActivityShell kind="🧩 Fill the gap" color="#A5F3FC">
      <div className="m-0 mb-5" style={{ color: INK, fontSize: 20, lineHeight: 1.8, fontWeight: 600 }}>
        {before}
        <span
          className="inline-block mx-1 px-3 text-center align-baseline"
          style={{
            minWidth: 110,
            background: blankBg,
            border: `3px dashed ${INK}`,
            borderStyle: shown ? 'solid' : 'dashed',
            borderRadius: 8,
            lineHeight: 1.5,
          }}
          aria-live="polite"
        >
          {shown || ' ? '}
        </span>
        {after}
      </div>
      <div className="flex flex-wrap gap-3">
        {words.map((word, index) => {
          const used = finished ? index !== correct : status === 'wrong' && index === picked;
          return (
            <button
              key={word}
              type="button"
              data-activity-choice
              onClick={() => choose(index)}
              disabled={finished || status === 'wrong'}
              style={{
                background: used ? '#F3F4F6' : '#FFFFFF',
                color: INK,
                border: `3px solid ${INK}`,
                borderRadius: 999,
                boxShadow: used ? 'none' : `3px 3px 0 0 ${INK}`,
                padding: '8px 18px',
                fontWeight: 700,
                fontSize: 16,
                cursor: finished ? 'default' : 'pointer',
                opacity: used ? 0.55 : 1,
                minHeight: 44,
              }}
            >
              {word}
            </button>
          );
        })}
      </div>
      <Feedback
        status={status}
        attempts={attempts}
        hint={hint}
        explain={explain}
        onRetry={() => { setStatus('idle'); setPicked(null); }}
        onReveal={() => { setStatus('revealed'); complete(false); }}
      />
    </ActivityShell>
  );
}
