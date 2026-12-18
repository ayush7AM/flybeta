import { useState } from 'react';
import { ActivityShell, Feedback, miniBtn } from './ActivityShell';
import { INK, shuffled, splitList, useActivity } from './lessonContext';

/**
 * <sortit prompt="Put the steps in order" items="First|Second|Third" hint="..." explain="..."></sortit>
 *
 * `items` is written in the CORRECT order; learners see them shuffled and
 * tap them one by one to build the sequence. Tapping a placed step sends it back.
 */
export default function SortIt({ prompt, items, hint, explain }) {
  const answer = splitList(items);
  const complete = useActivity();

  const [pool, setPool] = useState(() => shuffled(answer));
  const [placed, setPlaced] = useState([]);
  const [status, setStatus] = useState('idle');
  const [attempts, setAttempts] = useState(0);
  const finished = status === 'correct' || status === 'revealed';

  const place = (item) => {
    if (finished || status === 'wrong') return;
    setPool((p) => p.filter((x) => x !== item));
    setPlaced((p) => [...p, item]);
  };

  const unplace = (item) => {
    if (finished || status === 'wrong') return;
    setPlaced((p) => p.filter((x) => x !== item));
    setPool((p) => [...p, item]);
  };

  const check = () => {
    const tries = attempts + 1;
    setAttempts(tries);
    if (placed.every((item, i) => item === answer[i])) {
      setStatus('correct');
      complete(tries === 1);
    } else {
      setStatus('wrong');
    }
  };

  // Keep the steps that are already in the right spot; send the rest back.
  const retry = () => {
    let keep = 0;
    while (keep < placed.length && placed[keep] === answer[keep]) keep += 1;
    setPool((p) => [...p, ...placed.slice(keep)]);
    setPlaced(placed.slice(0, keep));
    setStatus('idle');
  };

  const reveal = () => {
    setPlaced(answer);
    setPool([]);
    setStatus('revealed');
    complete(false);
  };

  const slotColor = (item, i) => {
    if (finished) return '#86EFAC';
    if (status === 'wrong') return item === answer[i] ? '#86EFAC' : '#FCA5A5';
    return '#E0E7FF';
  };

  return (
    <ActivityShell kind="🔢 Put it in order" color="#C4B5FD" prompt={prompt}>
      <div role="list" className="list-none p-0 m-0 mb-4 grid gap-2" aria-label="Your order">
        {answer.map((_, i) => {
          const item = placed[i];
          return (
            <div role="listitem" key={i} className="flex items-center gap-3">
              <span
                className="w-9 h-9 shrink-0 flex items-center justify-center font-black"
                style={{ background: INK, color: '#FFFFFF', borderRadius: '50%', fontSize: 16 }}
              >
                {i + 1}
              </span>
              {item ? (
                <button
                  type="button"
                  onClick={() => unplace(item)}
                  disabled={finished || status === 'wrong'}
                  className="flex-1 text-left px-4 py-2 font-semibold"
                  style={{
                    background: slotColor(item, i),
                    color: INK,
                    border: `3px solid ${INK}`,
                    borderRadius: 10,
                    fontSize: 16,
                    minHeight: 46,
                    cursor: finished ? 'default' : 'pointer',
                  }}
                  title={finished ? undefined : 'Tap to send back'}
                >
                  {item}
                </button>
              ) : (
                <span
                  className="flex-1 px-4 py-2"
                  style={{ border: `3px dashed ${INK}`, borderRadius: 10, minHeight: 46, opacity: 0.35 }}
                  aria-hidden="true"
                />
              )}
            </div>
          );
        })}
      </div>

      {pool.length > 0 && (
        <>
          <div className="label-mono m-0 mb-2" style={{ color: INK, opacity: 0.7 }}>Tap the next step ↓</div>
          <div className="flex flex-wrap gap-2">
            {pool.map((item) => (
              <button
                key={item}
                type="button"
                onClick={() => place(item)}
                style={{
                  background: '#FFFFFF',
                  color: INK,
                  border: `3px solid ${INK}`,
                  borderRadius: 10,
                  boxShadow: `3px 3px 0 0 ${INK}`,
                  padding: '8px 14px',
                  fontWeight: 600,
                  fontSize: 15,
                  cursor: 'pointer',
                  minHeight: 44,
                  textAlign: 'left',
                }}
              >
                {item}
              </button>
            ))}
          </div>
        </>
      )}

      {pool.length === 0 && status === 'idle' && (
        <button type="button" onClick={check} style={miniBtn('#FDE047')}>
          ✔ Check my order
        </button>
      )}

      <Feedback
        status={status}
        attempts={attempts}
        hint={hint}
        explain={explain}
        onRetry={retry}
        onReveal={reveal}
      />
    </ActivityShell>
  );
}
