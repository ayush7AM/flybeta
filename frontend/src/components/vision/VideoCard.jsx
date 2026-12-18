import { Link } from 'react-router-dom';
import { Play, Clock, Lock } from 'lucide-react';
import { formatLength, thumbnailUrl } from '../../data/videos';

// ── Track accent color mapping ──────────────────────────────────────────
const TRACK_COLORS = {
  cloud: 'var(--color-cobalt)',
  ai:    'var(--color-violet)',
  data:  'var(--color-emerald)',
};

/**
 * One video in the Vision library. Videos for levels the learner hasn't
 * reached yet are shown, but locked.
 */
export default function VideoCard({ video, locked = false }) {
  const accentColor = TRACK_COLORS[video.track] || 'var(--color-primary)';

  const card = (
    <article
      className={`border-2 bg-surface overflow-hidden transition-all duration-200 ${locked ? '' : 'group-hover:-translate-y-1'}`}
      style={{
        borderColor: 'var(--color-border)',
        boxShadow: 'var(--shadow-brutal-sm)',
        opacity: locked ? 0.75 : 1,
      }}
    >
      {/* ── Thumbnail ──────────────────────────────────────────────── */}
      <div className="relative aspect-video overflow-hidden bg-canvas">
        <img
          src={thumbnailUrl(video.id)}
          alt=""
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
          style={locked ? { filter: 'grayscale(1) blur(2px)' } : undefined}
          loading="lazy"
        />

        {locked ? (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2" style={{ background: 'rgba(0,0,0,0.45)' }}>
            <Lock size={28} className="text-white" strokeWidth={2.5} />
            <span className="label-mono" style={{ color: '#FFFFFF', fontSize: 11 }}>Unlocks at Level {video.level}</span>
          </div>
        ) : (
          <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors duration-200 flex items-center justify-center">
            <div
              className="w-12 h-12 border-2 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity duration-200"
              style={{ borderColor: 'var(--color-ink)', background: 'var(--color-primary)', boxShadow: '3px 3px 0px 0px var(--color-ink)' }}
            >
              <Play size={20} className="text-white" fill="white" />
            </div>
          </div>
        )}

        {/* Length */}
        <div
          className="absolute bottom-2 right-2 px-2 py-1 label-mono flex items-center gap-1"
          style={{ background: '#111111', color: '#FFFFFF', fontSize: '10px', letterSpacing: '0.05em' }}
        >
          <Clock size={10} />
          {formatLength(video.seconds)}
        </div>

        {/* Level tag */}
        <div
          className="absolute top-2 left-2 px-2 py-1 label-mono border"
          style={{ background: accentColor, color: '#FFFFFF', borderColor: '#111111', fontSize: '10px' }}
        >
          Level {video.level}
        </div>
      </div>

      {/* ── Card Body ──────────────────────────────────────────────── */}
      <div className="p-4 border-t-2" style={{ borderColor: 'var(--color-border)' }}>
        <h3 className="font-bold text-sm leading-snug mb-2 line-clamp-2" style={{ fontFamily: 'var(--font-body)' }}>
          {video.title}
        </h3>
        <p className="text-xs" style={{ color: 'var(--color-muted)', fontFamily: 'var(--font-body)' }}>
          {video.channel}
        </p>
      </div>
    </article>
  );

  if (locked) {
    return <div className="block text-ink cursor-not-allowed" aria-disabled="true" title={`Reach Level ${video.level} to watch`}>{card}</div>;
  }

  return (
    <Link to={`/vision/video/${video.id}`} className="block no-underline text-ink group">
      {card}
    </Link>
  );
}
