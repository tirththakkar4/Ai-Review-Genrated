import React, { useEffect, useState } from 'react';
import {
  Eye,
  QrCode,
  Sparkles,
  Copy,
  ExternalLink,
  MessageCircle,
  Instagram,
  TrendingUp,
} from 'lucide-react';
import AdminLayout from '../../admin/AdminLayout';
import TrendChart from '../../admin/TrendChart';
import { analyticsService } from '../../services/analyticsService';
import { getApiErrorMessage } from '../../services/api';
import { useToast } from '../../components/ToastContext';
import { EVENT_LABELS, formatRelativeTime } from '../../utils/formatters';

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const toast = useToast();

  useEffect(() => {
    analyticsService
      .getDashboard()
      .then((res) => setData(res))
      .catch((err) => toast.error(getApiErrorMessage(err)))
      .finally(() => setLoading(false));
  }, [toast]);

  const ov = data?.overview || {};
  const cards = [
    { label: 'Public Page Visits', value: ov.totalPageVisits ?? 0, icon: Eye },
    { label: 'QR Code Visits', value: ov.totalQrScans ?? 0, icon: QrCode },
    { label: 'AI Reviews Generated', value: ov.totalReviewGenerations ?? 0, icon: Sparkles },
    { label: 'Copy Clicks', value: ov.totalCopyClicks ?? 0, icon: Copy },
    { label: 'Google Redirects', value: ov.totalGoogleRedirects ?? 0, icon: ExternalLink },
    { label: 'WhatsApp Clicks', value: ov.totalWhatsappClicks ?? 0, icon: MessageCircle },
    { label: 'Instagram Clicks', value: ov.totalInstagramClicks ?? 0, icon: Instagram },
  ];

  return (
    <AdminLayout
      title="Platform Analytics"
      subtitle="Real-time event telemetry across every public business portal"
    >
      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '72px 0' }}>
          <div className="spinner spinner-lg" />
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
          <section className="kpi-grid">
            {cards.map((card) => {
              const Icon = card.icon;
              return (
                <div key={card.label} className="vip-card kpi-card">
                  <div className="kpi-head">
                    <span>{card.label}</span>
                    <div className="kpi-icon">
                      <Icon size={16} strokeWidth={1.8} />
                    </div>
                  </div>
                  <div className="kpi-value">{card.value}</div>
                </div>
              );
            })}
          </section>

          <section className="vip-card panel-card">
            <div className="panel-header">
              <div>
                <h2 className="panel-title">14-Day Conversion Activity</h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--warm-grey)' }}>
                  QR scans, AI review generations, and Google review redirects over time
                </p>
              </div>
            </div>
            <TrendChart data={data?.dailyTrend || []} />
          </section>

          <section className="dashboard-grid">
            <div className="vip-card panel-card">
              <div className="panel-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <TrendingUp size={17} color="#C6A76A" />
                  <h2 className="panel-title">Business Performance Leaderboard</h2>
                </div>
              </div>

              {data?.topBusinesses?.length ? (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Business</th>
                        <th>QR Scans</th>
                        <th>Page Visits</th>
                        <th>AI Reviews</th>
                        <th>Google Clicks</th>
                        <th>WA / IG</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topBusinesses.map((biz) => (
                        <tr key={biz._id}>
                          <td>
                            <div style={{ fontWeight: 600, color: 'var(--ivory)' }}>
                              {biz.businessName}
                            </div>
                            <div style={{ fontSize: 12, color: 'var(--warm-grey)' }}>
                              {biz.category} · /review/{biz.slug}
                            </div>
                          </td>
                          <td>{biz.qrScans}</td>
                          <td>{biz.pageVisits}</td>
                          <td>{biz.reviewGenerations}</td>
                          <td>{biz.googleRedirects}</td>
                          <td>
                            {biz.whatsappClicks} / {biz.instagramClicks}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p style={{ color: 'var(--muted-grey)', margin: 0, fontSize: 14 }}>
                  No business event data recorded yet.
                </p>
              )}
            </div>

            <div className="vip-card panel-card">
              <div className="panel-header">
                <h2 className="panel-title">Recent Event Stream</h2>
              </div>
              {data?.recentActivity?.length ? (
                <div className="activity-list">
                  {data.recentActivity.map((act) => (
                    <div key={act.id} className="activity-item">
                      <div>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ivory)' }}>
                          {EVENT_LABELS[act.eventType] || act.eventType}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--warm-grey)' }}>
                          {act.businessName}
                        </div>
                      </div>
                      <span style={{ fontSize: 12, color: 'var(--muted-grey)' }}>
                        {formatRelativeTime(act.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: 'var(--muted-grey)', margin: 0, fontSize: 14 }}>
                  No tracked events yet.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </AdminLayout>
  );
}
