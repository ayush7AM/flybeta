import { useState } from 'react';
import { Link } from 'react-router-dom';
import { embedUrl, formatLength, getVideoById, thumbnailUrl } from '../../data/videos';
import { INK } from './lessonContext';

/**
 * <watch id="VIDEO_ID"></watch> — an optional short video inside a lesson.
 *
 * Only videos from data/videos.js can appear. The YouTube player (privacy-
 * enhanced youtube-nocookie.com) loads only when the learner taps play.
 * Never blocks the lesson.
 */
export default function Watch({ id }) {
  const video = getVideoById(id);
  const [playing, setPlaying] = useState(false);
  if (!video) return null;

  return (
    <figure
      className="lesson-watch my-8 m-0"
      style={{ background: '#FFFFFF', color: INK, border: `3px solid ${INK}`, borderRadius: 12, boxShadow: `6px 6px 0 0 ${INK}`, overflow: 'hidden' }}
    >
      <div className="label-mono px-4 py-2" style={{ background: '#FECACA', color: INK, borderBottom: `3px solid ${INK}`, fontSize: 12 }}>
        🎬 Watch &amp; learn · optional
      </div>

      <div className="relative aspect-video" style={{ background: '#111111' }}>
        {playing ? (
          <iframe
            src={`${embedUrl(video.id)}&autoplay=1`}
            title={video.title}
            className="absolute inset-0 w-full h-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
          />
        ) : (
          <button
            type="button"
            onClick={() => setPlaying(true)}
            className="absolute inset-0 w-full h-full p-0 border-0 cursor-pointer group"
            aria-label={`Play video: ${video.title}`}
          >
            <img src={thumbnailUrl(video.id)} alt="" loading="lazy" className="w-full h-full object-cover" />
            <span className="absolute inset-0 flex items-center justify-center" style={{ background: 'rgba(0,0,0,0.25)' }}>
              <span
                className="flex items-center justify-center font-black transition-transform group-hover:scale-110"
                style={{ width: 72, height: 72, borderRadius: '50%', background: '#E52E2E', color: '#FFFFFF', border: `4px solid ${INK}`, fontSize: 28 }}
              >
                ▶
              </span>
            </span>
            <span
              className="absolute bottom-2 right-2 label-mono px-2 py-1"
              style={{ background: INK, color: '#FFFFFF', fontSize: 11 }}
            >
              {formatLength(video.seconds)}
            </span>
          </button>
        )}
      </div>

      <figcaption className="px-4 py-3 flex flex-wrap items-center justify-between gap-2" style={{ borderTop: `3px solid ${INK}` }}>
        <div>
          <div className="font-bold" style={{ fontSize: 16, lineHeight: 1.35 }}>{video.title}</div>
          <div style={{ fontSize: 13, opacity: 0.7 }}>{video.channel}</div>
        </div>
        <Link
          to={`/vision/video/${video.id}`}
          className="no-underline font-bold px-3 py-2"
          style={{ background: '#FDE047', color: INK, border: `2px solid ${INK}`, borderRadius: 8, fontSize: 13 }}
        >
          ⚡ Quiz me on it
        </Link>
      </figcaption>
    </figure>
  );
}
