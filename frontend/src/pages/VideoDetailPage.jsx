import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Lock } from 'lucide-react';
import { embedUrl, getVideoById, highestUnlocked, TRACKS } from '../data/videos';
import { useAuth } from '../context/AuthContext';
import SynapseEngine from '../components/vision/SynapseEngine';

export default function VideoDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const video = getVideoById(id);

  if (!video) {
    return (
      <div className="text-center py-20">
        <h1 className="heading-lg mb-4">VIDEO NOT FOUND</h1>
        <p className="text-muted mb-6">This video isn't in the FlyBeta library.</p>
        <Link to="/vision" className="brutalist-btn brutalist-btn-primary no-underline">
          ← Back to Vision
        </Link>
      </div>
    );
  }

  const track = TRACKS.find((t) => t.slug === video.track);

  if (video.level > highestUnlocked(user, video.track)) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="brutalist-card p-6 md:p-12 text-center max-w-lg">
          <Lock className="w-16 h-16 mx-auto mb-4 text-muted" strokeWidth={2.5} />
          <h2 className="heading-lg m-0 mb-2">Video locked</h2>
          <p className="text-muted mb-6">
            This video unlocks when you reach Level {video.level} of {track?.name}.
          </p>
          <Link to="/vision" className="brutalist-btn brutalist-btn-primary no-underline inline-block">
            ← Back to Vision
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="lg:h-[calc(100vh-100px)] flex flex-col">
      {/* ── Back Navigation ──────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4 flex-shrink-0">
        <Link
          to="/vision"
          className="inline-flex items-center gap-2 label-mono no-underline text-muted hover:text-ink transition-colors"
        >
          <ArrowLeft size={16} />
          Back to Vision
        </Link>
        <Link to={`/track/${video.track}`} className="label-mono no-underline text-muted hover:text-ink">
          {track?.name} · Level {video.level} →
        </Link>
      </div>

      {/* ── 60/40 Split Layout ───────────────────────────────────────── */}
      <div className="flex flex-col lg:flex-row gap-6 flex-1 min-h-0">
        {/* Left: 60% — Video Player */}
        <div className="lg:w-[60%] flex flex-col">
          <div className="border-2 bg-ink overflow-hidden" style={{ borderColor: 'var(--color-border)', boxShadow: 'var(--shadow-brutal)' }}>
            <div className="aspect-video">
              <iframe
                src={embedUrl(video.id)}
                title={video.title}
                className="w-full h-full"
                allow="encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
              />
            </div>
          </div>

          <div className="mt-4 flex-shrink-0">
            <h1 className="heading-md mb-2" style={{ fontSize: '22px', textTransform: 'none' }}>
              {video.title}
            </h1>
            <p className="label-mono text-muted">{video.channel}</p>
          </div>
        </div>

        {/* Right: 40% — Synapse Engine */}
        <div className="lg:w-[40%] flex flex-col min-h-0">
          <SynapseEngine videoUrl={`https://www.youtube.com/watch?v=${video.id}`} />
        </div>
      </div>
    </div>
  );
}
