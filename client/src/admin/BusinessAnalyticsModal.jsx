import React, { useEffect, useState } from 'react';
import {
  X,
  QrCode,
  Eye,
  Sparkles,
  Copy,
  ExternalLink,
  MessageCircle,
  Instagram,
} from 'lucide-react';
import { analyticsService } from '../services/analyticsService';
import { getApiErrorMessage } from '../services/api';
import { EVENT_LABELS, formatDateTime, formatRelativeTime } from '../utils/formatters';
import { useToast } from '../components/ToastContext';

export default function BusinessAnalyticsModal({ open, business, onClose }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!open || !business?._id) return;
    let active = true;
    setLoading(true);
    analyticsService
      .getBusinessAnalytics(business._id)
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        toast.error(getApiErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [open, business?._id]);

  if (!open || !business) return null;

  const summary = data?.summary || {};
  const metrics = [
    { label: 'QR Scans', value: summary.qrScans ?? 0, icon: QrCode },
    { label: 'Page Visits', value: summary.pageVisits ?? 0, icon: Eye },
    { label: 'AI Reviews', value: summary.reviewGenerations ?? 0, icon: Sparkles },
    { label: 'Copy Clicks', value: summary.copyClicks ?? 0, icon: Copy },
    { label: 'Google Redirects', value: summary.googleRedirects ?? 0, icon: ExternalLink },
    { label: 'WhatsApp Clicks', value: summary.whatsappClicks ?? 0, icon: MessageCircle },
    { label: 'Instagram Clicks', value: summary.instagramClicks ?? 0, icon: Instagram },
  ];

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{business.businessName} — Analytics</h2>
            <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--warm-grey)' }}>
              {business.category} · /review/{business.slug} · Unique Sessions:{' '}
              <strong style={{ color: 'var(--gold-soft)' }}>{summary.uniqueSessions ?? 0}</strong>
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close analytics">
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '56px 0' }}>
            <div className="spinner spinner-lg" />
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
                gap: 12,
              }}
            >
              {metrics.map((m) => {
                const Icon = m.icon;
                return (
                  <div
                    key={m.label}
                    className="vip-card"
                    style={{
                      padding: 14,
                      background: 'var(--obsidian)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: 12,
                        color: 'var(--warm-grey)',
                      }}
                    >
                      <span>{m.label}</span>
                      <Icon size={15} color="#C6A76A" />
                    </div>
                    <div style={{ fontSize: 24, fontWeight: 700, color: 'var(--ivory)' }}>
                      {m.value}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="vip-card" style={{ padding: 16, background: 'var(--obsidian)' }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 14.5, color: 'var(--ivory)' }}>
                Recent AI Generated Drafts
              </h3>
              {data?.recentGenerations?.length ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {data.recentGenerations.map((gen) => (
                    <div
                      key={gen._id}
                      style={{
                        padding: 12,
                        borderRadius: 10,
                        background: 'var(--charcoal)',
                        border: '1px solid var(--border-dark)',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          flexWrap: 'wrap',
                          gap: 8,
                          marginBottom: 6,
                          fontSize: 11,
                          color: 'var(--warm-grey)',
                        }}
                      >
                        <span className="badge badge-category">{gen.language}</span>
                        <span className="badge badge-category">{gen.sentiment}</span>
                        <span className="badge badge-category">{gen.length}</span>
                        <span style={{ marginLeft: 'auto' }}>{formatDateTime(gen.createdAt)}</span>
                      </div>
                      <p style={{ margin: 0, fontSize: 13.5, lineHeight: 1.55, color: 'var(--ivory)' }}>
                        {gen.generatedText}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-grey)' }}>
                  No AI reviews generated yet for this business.
                </p>
              )}
            </div>

            <div className="vip-card" style={{ padding: 16, background: 'var(--obsidian)' }}>
              <h3 style={{ margin: '0 0 12px', fontSize: 14.5, color: 'var(--ivory)' }}>
                Recent Event Log
              </h3>
              {data?.recentEvents?.length ? (
                <div className="activity-list">
                  {data.recentEvents.map((ev) => (
                    <div key={ev._id} className="activity-item" style={{ background: 'var(--charcoal)' }}>
                      <span style={{ fontSize: 13, fontWeight: 600 }}>
                        {EVENT_LABELS[ev.eventType] || ev.eventType}
                      </span>
                      <span style={{ fontSize: 12, color: 'var(--warm-grey)' }}>
                        {formatRelativeTime(ev.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ margin: 0, fontSize: 13, color: 'var(--muted-grey)' }}>
                  No events recorded yet.
                </p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
