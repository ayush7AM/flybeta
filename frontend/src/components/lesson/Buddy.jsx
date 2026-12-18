import { INK } from './lessonContext';

/**
 * Beta — FlyBeta's friendly robot guide, drawn in plain SVG.
 * Moods change the eyes and mouth.
 */
const MOODS = {
  happy: { bubble: '#FFFFFF', label: 'Beta says' },
  wow: { bubble: '#FEF3C7', label: 'Whoa!' },
  think: { bubble: '#E0E7FF', label: 'Think about it' },
  cheer: { bubble: '#D1FAE5', label: 'Woohoo!' },
  oops: { bubble: '#FFE4E6', label: 'Watch out' },
};

export function BetaBot({ mood = 'happy', size = 64 }) {
  const eyes = {
    happy: <><circle cx="24" cy="30" r="4" fill={INK} /><circle cx="40" cy="30" r="4" fill={INK} /></>,
    wow: <><circle cx="24" cy="30" r="5.5" fill="#fff" stroke={INK} strokeWidth="2.5" /><circle cx="24" cy="30" r="2.5" fill={INK} /><circle cx="40" cy="30" r="5.5" fill="#fff" stroke={INK} strokeWidth="2.5" /><circle cx="40" cy="30" r="2.5" fill={INK} /></>,
    think: <><circle cx="24" cy="29" r="4" fill={INK} /><path d="M35 30 h10" stroke={INK} strokeWidth="3" strokeLinecap="round" /></>,
    cheer: <><path d="M19 31 q5 -6 10 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" /><path d="M35 31 q5 -6 10 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" /></>,
    oops: <><path d="M20 26 l8 6 M28 26 l-8 6" stroke={INK} strokeWidth="3" strokeLinecap="round" /><path d="M36 26 l8 6 M44 26 l-8 6" stroke={INK} strokeWidth="3" strokeLinecap="round" /></>,
  }[mood] || null;

  const mouth = {
    happy: <path d="M24 41 q8 7 16 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />,
    wow: <ellipse cx="32" cy="43" rx="4" ry="5" fill={INK} />,
    think: <path d="M26 43 h12" stroke={INK} strokeWidth="3" strokeLinecap="round" />,
    cheer: <path d="M22 39 q10 12 20 0 z" fill={INK} />,
    oops: <path d="M24 45 q8 -6 16 0" fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" />,
  }[mood] || null;

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <line x1="32" y1="4" x2="32" y2="14" stroke={INK} strokeWidth="3" />
      <circle cx="32" cy="5" r="4" fill="#E52E2E" stroke={INK} strokeWidth="2" />
      <rect x="8" y="14" width="48" height="42" rx="10" fill="#7DD3FC" stroke={INK} strokeWidth="3" />
      <rect x="2" y="28" width="6" height="14" rx="2" fill="#FDE047" stroke={INK} strokeWidth="2" />
      <rect x="56" y="28" width="6" height="14" rx="2" fill="#FDE047" stroke={INK} strokeWidth="2" />
      {mood === 'cheer' && <><circle cx="16" cy="40" r="3" fill="#F9A8D4" /><circle cx="48" cy="40" r="3" fill="#F9A8D4" /></>}
      {eyes}
      {mouth}
    </svg>
  );
}

export default function Buddy({ mood = 'happy', children }) {
  const style = MOODS[mood] || MOODS.happy;
  return (
    <div className="lesson-buddy flex items-start gap-3 my-6" role="note">
      <BetaBot mood={MOODS[mood] ? mood : 'happy'} />
      <div
        className="relative flex-1 min-w-0 px-4 py-3"
        style={{
          background: style.bubble,
          color: INK,
          border: `3px solid ${INK}`,
          boxShadow: `4px 4px 0 0 ${INK}`,
          borderRadius: '14px',
        }}
      >
        <span
          className="absolute -left-[11px] top-5 w-0 h-0"
          style={{ borderTop: '9px solid transparent', borderBottom: '9px solid transparent', borderRight: `11px solid ${INK}` }}
          aria-hidden="true"
        />
        <div className="label-mono m-0 mb-1" style={{ color: INK, fontSize: 11, opacity: 0.7 }}>
          🤖 {style.label}
        </div>
        <div className="lesson-buddy-text" style={{ color: INK }}>{children}</div>
      </div>
    </div>
  );
}
