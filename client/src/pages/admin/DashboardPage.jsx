import React, { useCallback, useEffect, useState } from 'react';
import {
  Building2,
  CheckCircle2,
  PauseCircle,
  QrCode,
  Sparkles,
  Copy,
  ExternalLink,
  Plus,
  Search,
  Edit3,
  BarChart2,
  Trash2,
  Activity,
} from 'lucide-react';
import AdminLayout from '../../admin/AdminLayout';
import BusinessFormModal from '../../admin/BusinessFormModal';
import QrModal from '../../admin/QrModal';
import BusinessAnalyticsModal from '../../admin/BusinessAnalyticsModal';
import TrendChart from '../../admin/TrendChart';
import ConfirmModal from '../../components/ConfirmModal';
import LogoAvatar from '../../components/LogoAvatar';
import { useToast } from '../../components/ToastContext';
import { analyticsService } from '../../services/analyticsService';
import { BUSINESS_CATEGORIES, businessService } from '../../services/businessService';
import { getApiErrorMessage } from '../../services/api';
import { copyToClipboard } from '../../utils/clipboard';
import { EVENT_LABELS, formatRelativeTime } from '../../utils/formatters';

export default function DashboardPage() {
  const [dashboard, setDashboard] = useState(null);
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('All');

  const [formOpen, setFormOpen] = useState(false);
  const [editingBusiness, setEditingBusiness] = useState(null);
  const [qrBusiness, setQrBusiness] = useState(null);
  const [analyticsBusiness, setAnalyticsBusiness] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const toast = useToast();

  const loadData = useCallback(async () => {
    try {
      const [dashRes, bizRes] = await Promise.all([
        analyticsService.getDashboard(),
        businessService.list({
          search: search.trim(),
          category: categoryFilter,
        }),
      ]);
      setDashboard(dashRes);
      setBusinesses(bizRes.businesses || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, categoryFilter, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadData();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadData]);

  const handleCopyLink = async (biz) => {
    try {
      await copyToClipboard(biz.publicUrl);
      toast.success(`Copied link for ${biz.businessName}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleStatus = async (biz) => {
    try {
      const res = await businessService.toggleStatus(biz._id, !biz.isActive);
      toast.success(res.message);
      loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await businessService.remove(deleteTarget._id);
      toast.success(`${deleteTarget.businessName} deleted.`);
      setDeleteTarget(null);
      loadData();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDeleting(false);
    }
  };

  const ov = dashboard?.overview || {};
  const kpiCards = [
    { label: 'Total Businesses', value: ov.totalBusinesses ?? 0, icon: Building2 },
    { label: 'Active Businesses', value: ov.activeBusinesses ?? 0, icon: CheckCircle2 },
    { label: 'Inactive Businesses', value: ov.inactiveBusinesses ?? 0, icon: PauseCircle },
    { label: 'Total QR Scans', value: ov.totalQrScans ?? 0, icon: QrCode },
    { label: 'Review Generations', value: ov.totalReviewGenerations ?? 0, icon: Sparkles },
    { label: 'Copy Button Clicks', value: ov.totalCopyClicks ?? 0, icon: Copy },
    { label: 'Google Redirect Clicks', value: ov.totalGoogleRedirects ?? 0, icon: ExternalLink },
  ];

  return (
    <AdminLayout
      title="Executive Overview"
      subtitle="Multi-business QR, AI review crafting, and live conversion intelligence"
      actions={
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => {
            setEditingBusiness(null);
            setFormOpen(true);
          }}
        >
          <Plus size={16} />
          <span>Add Business</span>
        </button>
      }
    >
      {loading && !dashboard ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: '80px 0' }}>
          <div className="spinner spinner-lg" />
        </div>
      ) : (
        <>
          <section className="kpi-grid">
            {kpiCards.map((card) => {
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

          <section className="vip-card panel-card" style={{ marginBottom: 20 }}>
            <div className="panel-header">
              <div>
                <h2 className="panel-title">14-Day Engagement Pulse</h2>
                <p style={{ margin: '2px 0 0', fontSize: 12.5, color: 'var(--warm-grey)' }}>
                  Daily QR scans, AI review generations, and Google review redirects
                </p>
              </div>
            </div>
            <TrendChart data={dashboard?.dailyTrend || []} />
          </section>

          <section className="dashboard-grid">
            <div className="vip-card panel-card">
              <div className="panel-header">
                <h2 className="panel-title">Client Portfolio</h2>
                <span style={{ fontSize: 12, color: 'var(--warm-grey)' }}>
                  {businesses.length} businesses
                </span>
              </div>

              <div className="toolbar">
                <div className="search-box">
                  <Search size={15} />
                  <input
                    type="text"
                    className="form-input"
                    aria-label="Search businesses by name, slug, or ID"
                    placeholder="Search businesses by name, slug, or ID..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>
                <select
                  className="form-select"
                  aria-label="Filter businesses by category"
                  style={{ width: 'auto', minWidth: 165 }}
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                >
                  <option value="All">All Categories</option>
                  {BUSINESS_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              {businesses.length === 0 ? (
                <div
                  style={{
                    textAlign: 'center',
                    padding: '42px 16px',
                    border: '1px dashed var(--border-dark)',
                    borderRadius: 12,
                  }}
                >
                  <p style={{ margin: '0 0 14px', color: 'var(--warm-grey)', fontSize: 14 }}>
                    No businesses match your current filter.
                  </p>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      setEditingBusiness(null);
                      setFormOpen(true);
                    }}
                  >
                    <Plus size={15} />
                    <span>Add Your First Business</span>
                  </button>
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Business</th>
                        <th>Category</th>
                        <th>Status</th>
                        <th>Scans / AI / Google</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {businesses.map((biz) => (
                        <tr key={biz._id}>
                          <td>
                            <div className="business-cell">
                              <LogoAvatar
                                logo={biz.logo}
                                name={biz.businessName}
                                color={biz.themeColor}
                                size={40}
                              />
                              <div style={{ minWidth: 0 }}>
                                <div style={{ fontWeight: 600, color: 'var(--ivory)' }}>
                                  {biz.businessName}
                                </div>
                                <div style={{ fontSize: 12, color: 'var(--warm-grey)' }}>
                                  /review/{biz.slug}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td>
                            <span className="badge badge-category">{biz.category}</span>
                          </td>
                          <td>
                            <button
                              type="button"
                              onClick={() => handleToggleStatus(biz)}
                              className={`badge ${biz.isActive ? 'badge-active' : 'badge-inactive'}`}
                              style={{ cursor: 'pointer' }}
                              title="Click to toggle status"
                            >
                              {biz.isActive ? 'Active' : 'Inactive'}
                            </button>
                          </td>
                          <td
                            style={{ fontSize: 13, color: 'var(--warm-grey)', whiteSpace: 'nowrap' }}
                          >
                            {biz.analytics?.qrScans || 0} / {biz.analytics?.reviewGenerations || 0} /{' '}
                            {biz.analytics?.googleRedirects || 0}
                          </td>
                          <td>
                            <div className="action-row">
                              <button
                                type="button"
                                className="icon-btn"
                                title="Copy public link"
                                onClick={() => handleCopyLink(biz)}
                              >
                                <Copy size={14} />
                              </button>
                              <a
                                href={`/review/${biz.slug}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="icon-btn"
                                title="Preview public page"
                              >
                                <ExternalLink size={14} />
                              </a>
                              <button
                                type="button"
                                className="icon-btn"
                                title="QR Code"
                                onClick={() => setQrBusiness(biz)}
                              >
                                <QrCode size={14} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                title="Business analytics"
                                onClick={() => setAnalyticsBusiness(biz)}
                              >
                                <BarChart2 size={14} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                title="Edit business"
                                onClick={() => {
                                  setEditingBusiness(biz);
                                  setFormOpen(true);
                                }}
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                className="icon-btn"
                                title="Delete business"
                                onClick={() => setDeleteTarget(biz)}
                              >
                                <Trash2 size={14} color="#f87171" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="vip-card panel-card">
              <div className="panel-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <Activity size={17} color="#C6A76A" />
                  <h2 className="panel-title">Recent Activity</h2>
                </div>
                <span style={{ fontSize: 12, color: 'var(--warm-grey)' }}>Live Feed</span>
              </div>

              {dashboard?.recentActivity?.length ? (
                <div className="activity-list">
                  {dashboard.recentActivity.map((act) => (
                    <div key={act.id} className="activity-item">
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--ivory)' }}>
                          {EVENT_LABELS[act.eventType] || act.eventType}
                        </div>
                        <div style={{ fontSize: 12, color: 'var(--warm-grey)' }}>
                          {act.businessName} · /review/{act.slug}
                        </div>
                      </div>
                      <span
                        style={{
                          fontSize: 11.5,
                          color: 'var(--muted-grey)',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {formatRelativeTime(act.createdAt)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p style={{ color: 'var(--muted-grey)', fontSize: 13.5, margin: 0 }}>
                  Activity appears here as customers scan QR codes, generate AI reviews, and open
                  Google, WhatsApp, or Instagram links.
                </p>
              )}
            </div>
          </section>
        </>
      )}

      <BusinessFormModal
        open={formOpen}
        business={editingBusiness}
        onClose={() => setFormOpen(false)}
        onSaved={() => loadData()}
      />

      <QrModal
        open={Boolean(qrBusiness)}
        business={qrBusiness}
        onClose={() => setQrBusiness(null)}
        onRegenerated={() => loadData()}
      />

      <BusinessAnalyticsModal
        open={Boolean(analyticsBusiness)}
        business={analyticsBusiness}
        onClose={() => setAnalyticsBusiness(null)}
      />

      <ConfirmModal
        open={Boolean(deleteTarget)}
        title="Delete Business"
        message={`Are you sure you want to permanently delete "${deleteTarget?.businessName}" and all of its analytics and review history?`}
        confirmLabel="Delete Business"
        loading={deleting}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </AdminLayout>
  );
}
