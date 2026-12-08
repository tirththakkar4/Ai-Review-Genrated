import React from 'react';
import { Link } from 'react-router-dom';
import { Compass } from 'lucide-react';

export default function NotFoundPage() {
  return (
    <div className="luxury-dark-bg login-shell">
      <div className="vip-card-elevated login-card animate-enter" style={{ textAlign: 'center' }}>
        <Compass size={38} color="#C6A76A" style={{ margin: '0 auto 14px' }} />
        <h1 style={{ margin: '0 0 8px', fontSize: 22 }}>Page Not Found</h1>
        <p style={{ margin: '0 0 22px', color: 'var(--warm-grey)', fontSize: 14 }}>
          The page you requested does not exist.
        </p>
        <Link to="/admin" className="btn btn-primary">
          Go to Admin Portal
        </Link>
      </div>
    </div>
  );
}
