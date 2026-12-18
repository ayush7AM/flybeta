import { useState } from 'react';
import { ActivityShell, Feedback, miniBtn } from './ActivityShell';
import { INK, shuffled, splitList, useActivity } from './lessonContext';

const BIN_COLORS = ['#BAE6FD', '#FBCFE8', '#BBF7D0', '#FDE68A'];

/**
 * <sortbins prompt="..." bins="Robot|Not a robot" items="Toaster::1|Chess app::0" hint="..." explain="..."></sortbins>
 *
 * Each item is "text::binIndex". Tap an item, then tap the bucket it belongs in.
 */
export default function SortBins({ prompt, bins, items, hint, explain }) {
  const binNames = splitList(bins);
  const cards = splitList(items).map((raw) => {
    const [text, bin] = raw.split('::');
    return { text: text.trim(), bin: Number.parseInt(bin, 10) || 0 };
  });
  const complete = useActivity();

  const [pool, setPool] = useState(() => shuffled(cards.map((c) => c.text)));
  const [placement, setPlacement] = useState({}); // text → bin index
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState('idle');
  const [attempts, setAttempts] = useState(0);
  const finished = status === 'correct' || status === 'revealed';
  const binOf = Object.fromEntries(cards.map((c) => [c.text, c.bin]));

  const drop = (binIndex) => {
    if (selected === null || finished || status === 'wrong') return;
    setPlacement((p) => ({ ...p, [selected]: binIndex }));
    setPool((p) => p.filter((x) => x !== selected));
    setSelected(null);
  };

  const takeBack = (text) => {
    if (finished || status === 'wrong') return;
    setPlacement((p) => {
      const next = { ...p };
      delete next[text];
      return next;
    });
    setPool((p) => [...p, text]);
  };

  const check = () => {
    const tries = attempts + 1;
    setAttempts(tries);
    if (cards.every((c) => placement[c.text] === c.bin)) {
      setStatus('correct');
      complete(tries === 1);
    } else {
      setStatus('wrong');
    }
  };

  const retry = () => {
    const wrong = cards.filter((c) => placement[c.text] !== c.bin).map((c) => c.text);
    setPlacement((p) => {
      const next = { ...p };
      wrong.forEach((t) => delete next[t]);
      return next;
    });
    setPool((p) => [...p, ...wrong]);
    setStatus('idle');
  };

  const reveal = () => {
    setPlacement(binOf);
    setPool([]);
    setSelected(null);
    setStatus('revealed');
    complete(false);
  };

  const chipColor = (text) => {
    if (finished) return '#86EFAC';
    if (status === 'wrong') return placement[text] === binOf[text] ? '#86EFAC' : '#FCA5A5';
    return '#FFFFFF';
  };

  return (
    <ActivityShell kind="🗂️ Sort into buckets" color="#FDBA74" prompt={prompt}>
      {pool.length > 0 && (
        <>
          <div className="label-mono m-0 mb-2" style={{ color: INK, opacity: 0.7 }}>
            {selected ? 'Now tap a bucket ↓' : 'Tap a card ↓'}
          </div>
          <div className="flex flex-wrap gap-2 mb-4">
            {pool.map((text) => (
              <button
                key={text}
                type="button"
                onClick={() => setSelected(selected === text ? null : text)}
                aria-pressed={selected === text}
                style={{
                  background: selected === text ? '#FDE047' : '#FFFFFF',
                  color: INK,
                  border: `3px solid ${INK}`,
                  borderRadius: 10,
                  boxShadow: selected === text ? 'none' : `3px 3px 0 0 ${INK}`,
                  transform: selected === text ? 'translate(2px, 2px)' : 'none',
                  padding: '8px 14px',
                  fontWeight: 600,
                  fontSize: 15,
                  cursor: 'pointer',
                  minHeight: 44,
                }}
              >
                {text}
              </button>
            ))}
          </div>
        </>
      )}

      <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${binNames.length > 2 ? 150 : 200}px, 1fr))` }}>
        {binNames.map((name, binIndex) => (
          <div
            key={name}
            role="button"
            tabIndex={0}
            onClick={() => drop(binIndex)}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); drop(binIndex); } }}
            className="p-3"
            style={{
              background: BIN_COLORS[binIndex % BIN_COLORS.length],
              color: INK,
              border: `3px ${selected ? 'dashed' : 'solid'} ${INK}`,
              borderRadius: 12,
              minHeight: 110,
              cursor: selected ? 'pointer' : 'default',
            }}
          >
            <div className="m-0 mb-2 font-black uppercase" style={{ fontSize: 14, letterSpacing: '0.05em' }}>{name}</div>
            <div className="flex flex-wrap gap-2">
              {cards.filter((c) => placement[c.text] === binIndex).map((c) => (
                <button
                  key={c.text}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    // With a card selected, tapping anywhere in the bucket drops it there
                    if (selected !== null) drop(binIndex);
                    else takeBack(c.text);
                  }}
                  style={{
                    background: chipColor(c.text),
                    color: INK,
                    border: `2px solid ${INK}`,
                    borderRadius: 8,
                    padding: '6px 10px',
                    fontWeight: 600,
                    fontSize: 14,
                    cursor: finished ? 'default' : 'pointer',
                  }}
                >
                  {c.text}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {pool.length === 0 && status === 'idle' && (
        <div className="mt-4">
          <button type="button" onClick={check} style={miniBtn('#FDE047')}>✔ Check my buckets</button>
        </div>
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
