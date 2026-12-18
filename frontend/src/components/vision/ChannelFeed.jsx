import { useState } from 'react';
import VideoCard from './VideoCard';
import VIDEOS, { TRACKS, getVideosByTrack, highestUnlocked } from '../../data/videos';
import { useAuth } from '../../context/AuthContext';
import { Monitor, BrainCircuit, BarChart3, LayoutGrid } from 'lucide-react';

// ── Track section icons ─────────────────────────────────────────────────
const TRACK_ICONS = {
  cloud: Monitor,
  ai:    BrainCircuit,
  data:  BarChart3,
};

// ── Filter badge definitions ────────────────────────────────────────────
const FILTER_BADGES = [
  { key: 'all',   label: 'All',          color: 'var(--color-primary)',  icon: LayoutGrid },
  { key: 'ai',    label: 'AI',           color: 'var(--color-violet)',   icon: BrainCircuit },
  { key: 'cloud', label: 'Cloud',        color: 'var(--color-cobalt)',   icon: Monitor },
  { key: 'data',  label: 'Data Science', color: 'var(--color-emerald)',  icon: BarChart3 },
];

/**
 * The Vision library: one approved video per level, grouped by track.
 * Videos unlock together with their level.
 */
export default function ChannelFeed() {
  const { user } = useAuth();
  const [activeFilter, setActiveFilter] = useState('all');

  const filteredTracks = activeFilter === 'all'
    ? TRACKS
    : TRACKS.filter((t) => t.slug === activeFilter);

  return (
    <div className="flex flex-col gap-10">
      {/* ── Track Filter Bar ───────────────────────────────────────── */}
      <div id="tour-vision-tabs" className="flex flex-wrap gap-2">
        {FILTER_BADGES.map(({ key, label, color, icon: Icon }) => {
          const isActive = activeFilter === key;
          return (
            <button
              key={key}
              onClick={() => setActiveFilter(key)}
              aria-pressed={isActive}
              className="brutalist-badge flex items-center gap-2 cursor-pointer transition-all"
              style={{
                background: isActive ? color : 'var(--color-surface)',
                color: isActive ? '#FFFFFF' : 'var(--color-ink)',
                borderColor: 'var(--color-ink)',
                boxShadow: isActive ? '3px 3px 0px 0px var(--color-ink)' : '2px 2px 0px 0px var(--color-ink)',
                transform: isActive ? 'translate(-1px, -1px)' : 'none',
                padding: '8px 16px',
              }}
            >
              <Icon size={14} />
              {label}
              {key === 'all' && <span style={{ opacity: 0.7 }}>{VIDEOS.length}</span>}
            </button>
          );
        })}
      </div>

      {/* ── Track Sections ─────────────────────────────────────────── */}
      {filteredTracks.map((track) => {
        const videos = getVideosByTrack(track.slug);
        const reached = highestUnlocked(user, track.slug);
        const open = videos.filter((v) => v.level <= reached).length;
        const Icon = TRACK_ICONS[track.slug] || Monitor;

        return (
          <section key={track.slug}>
            <div className="flex items-center gap-3 mb-6 pb-3 border-b-2" style={{ borderColor: 'var(--color-border)' }}>
              <div
                className="w-10 h-10 border-2 flex items-center justify-center"
                style={{ borderColor: 'var(--color-ink)', background: track.color, boxShadow: '3px 3px 0px 0px var(--color-ink)' }}
              >
                <Icon size={20} className="text-white" />
              </div>
              <div>
                <h2 className="heading-md tracking-tight" style={{ fontSize: '20px' }}>{track.name}</h2>
                <span className="label-mono" style={{ color: 'var(--color-muted)', fontSize: '10px' }}>
                  {open} of {videos.length} videos unlocked
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {videos.map((video) => (
                <VideoCard key={video.id} video={video} locked={video.level > reached} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
