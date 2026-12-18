import { useState } from 'react';
import { Link } from 'react-router-dom';
import Confetti from 'react-confetti';
import { useWindowSize } from 'react-use';
import { submitCapstone } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import AuthModal from '../auth/AuthModal';
import { BetaBot } from '../lesson/Buddy';
import { INK } from '../lesson/lessonContext';
import { miniBtn } from '../lesson/ActivityShell';
import { CAPSTONE_PROJECTS, MAX_ANSWER, MAX_TITLE, MIN_ANSWER } from './projects';

const field = {
  width: '100%',
  background: '#FFFFFF',
  color: INK,
  border: `3px solid ${INK}`,
  borderRadius: 10,
  padding: '10px 12px',
  fontSize: 16,
  lineHeight: 1.5,
  fontFamily: 'inherit',
};

/**
 * ProjectCapstone — the Level 10 project form for young learners.
 *
 * The learner picks a project, answers four guided questions in their own
 * words, and Beta (the AI) replies with "2 stars and a wish". A complete,
 * on-topic project earns the certificate; otherwise Beta asks for a bit more.
 */
export default function ProjectCapstone({ track, domainId }) {
  const config = CAPSTONE_PROJECTS[track];
  const { user, updateUser } = useAuth();
  const { width, height } = useWindowSize();

  const [choice, setChoice] = useState('');
  const [title, setTitle] = useState('');
  const [answers, setAnswers] = useState({});
  const [ownWork, setOwnWork] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [showAuth, setShowAuth] = useState(false);

  if (!config) return null;

  const progress = user?.domain_progress?.find((p) => p.domain_name === track);
  const alreadyDone = !!progress?.track_completed;

  const lengths = config.questions.map((q) => (answers[q.id] || '').trim().length);
  const answeredCount = lengths.filter((n) => n >= MIN_ANSWER).length;
  const ready = choice && title.trim().length >= 3 && answeredCount === config.questions.length && ownWork;

  const submit = async (e) => {
    e.preventDefault();
    if (!user) { setShowAuth(true); return; }
    if (!ready || submitting) return;
    setSubmitting(true);
    setError(null);
    setResult(null);
    try {
      const data = await submitCapstone({
        domain: domainId,
        project_choice: choice,
        project_title: title.trim(),
        answers: config.questions.map((q) => ({ id: q.id, question: q.label, answer: (answers[q.id] || '').trim() })),
      });
      setResult(data);
      if (data.user) updateUser(data.user);
    } catch (err) {
      setError(err.response?.data?.error || 'Beta could not read your project just now. Please try again in a few minutes.');
    } finally {
      setSubmitting(false);
    }
  };

  const review = result?.review || {};

  return (
    <section
      id="capstone-form"
      className="lesson-body brutalist-card p-4 md:p-8"
      style={{ scrollMarginTop: 96 }}
      aria-labelledby="capstone-heading"
    >
      {result?.passed && <Confetti width={width} height={height} recycle={false} numberOfPieces={400} gravity={0.25} />}

      <div className="flex items-center gap-3 mb-2">
        <BetaBot mood="cheer" size={56} />
        <div>
          <div className="label-mono text-muted">Level 10 · Final project</div>
          <h2 id="capstone-heading" className="heading-md m-0">🚀 Show Beta your project</h2>
        </div>
      </div>

      {alreadyDone && !result && (
        <div className="my-4 px-4 py-3" style={{ background: '#D1FAE5', color: INK, border: `3px solid ${INK}`, borderRadius: 10 }}>
          <strong>🏆 You've already finished this track!</strong> You can send another project for fresh feedback.
          {progress?.certificate_id && (
            <> <Link to={`/certificate/${progress.certificate_id}`} style={{ color: INK, fontWeight: 800 }}>View your certificate →</Link></>
          )}
        </div>
      )}

      {result ? (
        <ResultCard result={result} review={review} badge={config.badge} onEdit={() => setResult(null)} />
      ) : (
        <form onSubmit={submit} className="grid gap-6 mt-4" noValidate>
          {/* 1. Project choice */}
          <fieldset className="m-0 p-0 border-0">
            <legend className="font-black mb-3" style={{ fontSize: 18 }}>1. Which project did you do?</legend>
            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
              {config.projects.map((p) => {
                const on = choice === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setChoice(p.id)}
                    aria-pressed={on}
                    className="text-left font-bold px-4 py-3"
                    style={{
                      background: on ? '#FDE047' : '#FFFFFF',
                      color: INK,
                      border: `3px solid ${INK}`,
                      borderRadius: 10,
                      boxShadow: on ? 'none' : `4px 4px 0 0 ${INK}`,
                      transform: on ? 'translate(2px, 2px)' : 'none',
                      fontSize: 16,
                      minHeight: 52,
                      cursor: 'pointer',
                    }}
                  >
                    <span className="mr-2">{p.emoji}</span>{p.label}
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* 2. Title */}
          <div>
            <label htmlFor="capstone-title" className="block font-black mb-2" style={{ fontSize: 18 }}>
              2. Give your project a name
            </label>
            <input
              id="capstone-title"
              type="text"
              value={title}
              maxLength={MAX_TITLE}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. The Super Sorter 3000"
              style={field}
            />
          </div>

          {/* 3. Questions */}
          <div className="grid gap-5">
            <div className="font-black" style={{ fontSize: 18 }}>
              3. Tell Beta about it <span className="label-mono text-muted" style={{ fontSize: 12 }}>· {answeredCount}/{config.questions.length} done</span>
            </div>
            {config.questions.map((q, i) => {
              const len = lengths[i];
              const ok = len >= MIN_ANSWER;
              return (
                <div key={q.id}>
                  <label htmlFor={`capstone-${q.id}`} className="block font-bold mb-1" style={{ fontSize: 16 }}>
                    {ok ? '✅' : '✏️'} {q.label}
                  </label>
                  <p className="m-0 mb-2 text-muted" style={{ fontSize: 14 }}>
                    <em>Example: {q.example}</em>
                  </p>
                  <textarea
                    id={`capstone-${q.id}`}
                    rows={3}
                    maxLength={MAX_ANSWER}
                    value={answers[q.id] || ''}
                    onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                    style={{ ...field, resize: 'vertical' }}
                  />
                  <div className="label-mono mt-1" style={{ color: ok ? '#059669' : 'var(--color-muted)', fontSize: 11 }}>
                    {ok ? 'Great detail!' : `Write a little more (${Math.max(0, MIN_ANSWER - len)} more characters)`}
                  </div>
                </div>
              );
            })}
          </div>

          {/* 4. Honesty + privacy */}
          <div className="px-4 py-3" style={{ background: '#FFF7ED', color: INK, border: `3px dashed ${INK}`, borderRadius: 10 }}>
            <label className="flex items-start gap-3 font-bold cursor-pointer" style={{ fontSize: 15 }}>
              <input
                type="checkbox"
                checked={ownWork}
                onChange={(e) => setOwnWork(e.target.checked)}
                style={{ width: 22, height: 22, marginTop: 2, accentColor: '#059669', flexShrink: 0 }}
              />
              <span>I did this project myself and wrote these answers in my own words. (Getting help from a grown-up is fine!)</span>
            </label>
            <p className="m-0 mt-2" style={{ fontSize: 14 }}>
              🔒 Don't include your full name, school, address or anyone else's personal details.
            </p>
          </div>

          {error && (
            <div role="alert" className="px-4 py-3 font-bold" style={{ background: '#FFE4E6', color: INK, border: `3px solid ${INK}`, borderRadius: 10 }}>
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={user ? !ready || submitting : false}
            className="brutalist-btn brutalist-btn-primary justify-self-start"
            style={{ fontSize: 17, opacity: user && (!ready || submitting) ? 0.55 : 1, cursor: user && (!ready || submitting) ? 'not-allowed' : 'pointer' }}
          >
            {!user ? '🔐 Sign in to send your project' : submitting ? '🤖 Beta is reading your project…' : '🚀 Send to Beta'}
          </button>
          {user && !ready && !submitting && (
            <p className="label-mono text-muted m-0" style={{ fontSize: 11 }}>
              Pick a project, name it, answer all 4 questions and tick the box to send.
            </p>
          )}
        </form>
      )}

      <AuthModal
        isOpen={showAuth}
        onClose={() => setShowAuth(false)}
        initialView="register"
        customMessage="Sign in to send your project to Beta and earn your certificate!"
      />
    </section>
  );
}

function ResultCard({ result, review, badge, onEdit }) {
  if (!result.passed) {
    return (
      <div className="mt-4 grid gap-4">
        <div className="flex items-start gap-3 px-4 py-4" style={{ background: '#FEF3C7', color: INK, border: `3px solid ${INK}`, borderRadius: 12 }}>
          <BetaBot mood="think" size={48} />
          <div>
            <div className="font-black" style={{ fontSize: 18 }}>Almost there! Beta needs a bit more detail.</div>
            <p className="m-0 mt-1" style={{ fontSize: 16, lineHeight: 1.6 }}>{review.needs_more || 'Add more about what you did and what you found, then send it again.'}</p>
          </div>
        </div>
        <button type="button" onClick={onEdit} style={miniBtn('#FFFFFF')} className="justify-self-start">✏️ Edit my answers</button>
      </div>
    );
  }

  return (
    <div className="mt-4 grid gap-4">
      <div className="text-center px-4 py-5" style={{ background: '#86EFAC', color: INK, border: `3px solid ${INK}`, borderRadius: 12 }}>
        <div className="label-mono" style={{ color: INK }}>Project complete</div>
        <div className="heading-lg m-0 mt-1" style={{ color: INK }}>🏅 {review.badge || badge}</div>
      </div>

      {(review.stars || []).map((star, i) => (
        <div key={i} className="flex items-start gap-3 px-4 py-3" style={{ background: '#FFFFFF', color: INK, border: `3px solid ${INK}`, borderRadius: 10 }}>
          <span style={{ fontSize: 26, lineHeight: 1 }} aria-hidden="true">⭐</span>
          <div>
            <div className="label-mono" style={{ color: INK, opacity: 0.7, fontSize: 11 }}>Star {i + 1}</div>
            <div style={{ fontSize: 16, lineHeight: 1.6 }}>{star}</div>
          </div>
        </div>
      ))}

      {review.wish && (
        <div className="flex items-start gap-3 px-4 py-3" style={{ background: '#E0E7FF', color: INK, border: `3px solid ${INK}`, borderRadius: 10 }}>
          <span style={{ fontSize: 26, lineHeight: 1 }} aria-hidden="true">🌠</span>
          <div>
            <div className="label-mono" style={{ color: INK, opacity: 0.7, fontSize: 11 }}>A wish for next time</div>
            <div style={{ fontSize: 16, lineHeight: 1.6 }}>{review.wish}</div>
          </div>
        </div>
      )}

      {result.reward && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3" style={{ background: '#FEF3C7', color: INK, border: `3px solid ${INK}`, borderRadius: 10 }}>
          <strong>
            {result.reward.first_completion
              ? `🏆 Track complete! +${result.reward.xp} XP · +${result.reward.coins} coins`
              : '🏆 Track already completed. Nice extra project!'}
          </strong>
          <Link
            to={`/certificate/${result.reward.certificate_id}`}
            className="no-underline font-black px-4 py-2"
            style={{ background: INK, color: '#FFFFFF', border: `3px solid ${INK}`, borderRadius: 8 }}
          >
            🎓 View certificate
          </Link>
        </div>
      )}
    </div>
  );
}
