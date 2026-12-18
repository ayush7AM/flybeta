import { useState } from 'react';
import { INK } from './lessonContext';

/**
 * <tryit title="Mission: ...">What to do, away from the screen or in a new tab.</tryit>
 *
 * An optional real-world mini mission. Ticking "I did it" is just for fun —
 * it never blocks the lesson.
 */
export default function TryIt({ title = 'Your mission', children }) {
  const [done, setDone] = useState(false);
  return (
    <aside
      className="lesson-tryit my-8 p-4 sm:p-5"
      style={{
        background: done ? '#D1FAE5' : '#FFF7ED',
        color: INK,
        border: `3px dashed ${INK}`,
        borderRadius: 12,
      }}
    >
      <div className="m-0 mb-2 font-black uppercase" style={{ fontSize: 16, letterSpacing: '0.04em' }}>
        🛠️ {title}
      </div>
      <div className="lesson-tryit-text" style={{ fontSize: 16, lineHeight: 1.6 }}>{children}</div>
      <label className="mt-3 inline-flex items-center gap-2 font-bold cursor-pointer select-none" style={{ fontSize: 15 }}>
        <input
          type="checkbox"
          checked={done}
          onChange={(e) => setDone(e.target.checked)}
          style={{ width: 22, height: 22, accentColor: '#059669' }}
        />
        {done ? 'Mission complete! 🎉' : 'I did it!'}
      </label>
    </aside>
  );
}
