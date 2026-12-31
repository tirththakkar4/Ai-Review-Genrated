import React, { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Building2,
  ScrollText,
  BarChart3,
  Settings,
  LogOut,
  Menu,
  X,
  Sparkles,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../components/AuthContext';
import { useToast } from '../components/ToastContext';

export default function AdminLayout({ title, subtitle, actions, children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const { admin, aiStatus, logout } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    try {
      await logout();
      toast.success('Signed out securely.');
      navigate('/admin/login', { replace: true });
    } catch {
      toast.error('Failed to sign out.');
    }
  };

  const navItems = [
    { to: '/admin', label: 'Overview', icon: LayoutDashboard, end: true },
    { to: '/admin/businesses', label: 'Businesses', icon: Building2 },
    { to: '/admin/reviews', label: 'Reviews', icon: ScrollText },
    { to: '/admin/analytics', label: 'Analytics', icon: BarChart3 },
    { to: '/admin/settings', label: 'Security & AI', icon: Settings },
  ];

  return (
    <div className="luxury-dark-bg admin-shell">
      <div
        className={`sidebar-overlay ${sidebarOpen ? 'open' : ''}`}
        onClick={() => setSidebarOpen(false)}
      />

      <aside className={`admin-sidebar ${sidebarOpen ? 'open' : ''}`}>
        <div className="brand-lockup">
          <div className="brand-mark">TT</div>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div className="brand-title">TT AI REVIEW</div>
            <div className="brand-subtitle font-serif-accent">Executive Suite</div>
          </div>
          <button
            type="button"
            className="icon-btn mobile-menu-btn"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="nav-list">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}
              >
                <Icon size={17} strokeWidth={1.8} />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          {aiStatus && (
            <div
              style={{
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--charcoal)',
                border: `1px solid ${
                  aiStatus.configured ? 'var(--border-gold)' : 'var(--border-dark)'
                }`,
                fontSize: 12,
                display: 'flex',
                alignItems: 'center',
                gap: 9,
                color: aiStatus.configured ? 'var(--gold-soft)' : 'var(--warm-grey)',
              }}
            >
              <Sparkles size={15} color={aiStatus.configured ? 'var(--gold)' : 'var(--warm-grey)'} />
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>AI: {aiStatus.provider?.toUpperCase()}</div>
                <div style={{ opacity: 0.8, fontSize: 11 }}>
                  {aiStatus.configured ? 'Connected & Ready' : 'API Key Required'}
                </div>
              </div>
            </div>
          )}

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '9px 11px',
              borderRadius: 10,
              background: 'rgba(255, 255, 255, 0.02)',
              border: '1px solid var(--border-dark)',
            }}
          >
            <ShieldCheck size={17} color="#C6A76A" />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--ivory)' }}>
                Super Admin
              </div>
              <div style={{ fontSize: 11, color: 'var(--warm-grey)' }}>@{admin?.username}</div>
            </div>
          </div>

          <button type="button" className="btn btn-secondary" onClick={handleLogout}>
            <LogOut size={15} />
            <span>Sign Out</span>
          </button>
        </div>
      </aside>

      <div className="admin-main">
        <header className="admin-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            <button
              type="button"
              className="icon-btn mobile-menu-btn"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open navigation"
            >
              <Menu size={19} />
            </button>
            <div style={{ minWidth: 0 }}>
              <h1 style={{ margin: 0, fontSize: 20, fontWeight: 700, color: 'var(--ivory)' }}>
                {title}
              </h1>
              {subtitle && (
                <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--warm-grey)' }}>
                  {subtitle}
                </p>
              )}
            </div>
          </div>

          {actions && <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>{actions}</div>}
        </header>

        <main className="admin-content animate-enter">{children}</main>
      </div>
    </div>
  );
}
