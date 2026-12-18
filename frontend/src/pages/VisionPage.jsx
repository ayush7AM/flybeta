import ChannelFeed from '../components/vision/ChannelFeed';

export default function VisionPage() {
  return (
    <div>
      {/* ── Hero Header ──────────────────────────────────────────────── */}
      <header className="mb-10 border-b-2 border-ink pb-8">
        <h1 className="heading-xl mb-4 tracking-tighter">VISION</h1>
        <p
          className="text-lg max-w-2xl"
          style={{
            borderLeft: '4px solid var(--color-violet)',
            paddingLeft: '16px',
            color: 'var(--color-muted)',
            lineHeight: 1.6,
          }}
        >
          Short, hand-picked videos for every level. Watch one, then let Synapse
          quiz you on it. New videos unlock as you level up!
        </p>
      </header>

      <ChannelFeed />
    </div>
  );
}
