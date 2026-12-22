import { Link } from 'react-router-dom';

export default function NotFoundPage() {
  return (
    <div className="flex items-center justify-center py-10">
      <div className="brutalist-card p-6 md:p-10 max-w-md text-center">
        <p className="text-5xl m-0 mb-4" aria-hidden="true">🧭</p>
        <h1 className="heading-lg m-0 mb-3">Page not found</h1>
        <p className="text-muted mb-6">
          This page flew away, or the address has a typo. Let’s get you back to learning!
        </p>
        <div className="flex flex-wrap justify-center gap-3">
          <Link to="/tracks" className="brutalist-btn brutalist-btn-primary no-underline">
            Go to Tracks
          </Link>
          <Link to="/" className="brutalist-btn bg-surface text-ink no-underline">
            Home
          </Link>
        </div>
      </div>
    </div>
  );
}
