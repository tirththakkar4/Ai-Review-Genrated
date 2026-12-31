import React, { useCallback, useEffect, useState } from 'react';
import {
  Plus,
  Search,
  Copy,
  ExternalLink,
  QrCode,
  BarChart2,
  Edit3,
  Archive,
  MessageCircle,
  Instagram,
} from 'lucide-react';
import AdminLayout from '../../admin/AdminLayout';
import BusinessFormModal from '../../admin/BusinessFormModal';
import QrModal from '../../admin/QrModal';
import BusinessAnalyticsModal from '../../admin/BusinessAnalyticsModal';
import LogoAvatar from '../../components/LogoAvatar';
import { useToast } from '../../components/ToastContext';
import { BUSINESS_CATEGORIES, businessService } from '../../services/businessService';
import { getApiErrorMessage } from '../../services/api';
import { copyToClipboard } from '../../utils/clipboard';

export default function BusinessesPage() {
  const [businesses, setBusinesses] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('All');
  const [statusFilter, setStatusFilter] = useState('');

  const [formOpen, setFormOpen] = useState(false);
  const [editingBusiness, setEditingBusiness] = useState(null);
  const [qrBusiness, setQrBusiness] = useState(null);
  const [analyticsBusiness, setAnalyticsBusiness] = useState(null);
  const [showArchived, setShowArchived] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const toast = useToast();

  const loadBusinesses = useCallback(async () => {
    try {
      const data = await businessService.list({
        search: search.trim(),
        category,
        status: statusFilter,
        ...(showArchived ? { showArchived: 'true' } : {}),
      });
      setBusinesses(data.businesses || []);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, category, statusFilter, showArchived, toast]);

  useEffect(() => {
    const timer = setTimeout(() => {
      loadBusinesses();
    }, 180);
    return () => clearTimeout(timer);
  }, [loadBusinesses]);

  const handleCopy = async (biz) => {
    try {
      await copyToClipboard(biz.publicUrl);
      toast.success(`Public URL copied for ${biz.businessName}`);
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleToggleStatus = async (biz) => {
    try {
      const res = await businessService.toggleStatus(biz._id, !biz.isActive);
      toast.success(res.message);
      loadBusinesses();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const handleArchive = async (biz) => {
    setArchiving(true);
    try {
      const res = await businessService.toggleArchive(biz._id, !biz.archived);
      toast.success(res.message);
      loadBusinesses();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setArchiving(false);
    }
  };

  return (
    <AdminLayout
      title="Business Management"
      subtitle="Create, configure, and govern dedicated QR review portals for every brand"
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
      <div className="vip-card panel-card">
        <div className="toolbar">
          <div className="search-box">
            <Search size={15} />
            <input
              type="text"
              className="form-input"
              aria-label="Search businesses by name, slug, ID, or address"
              placeholder="Search by business name, slug, ID, or address..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          <select
            className="form-select"
            aria-label="Filter businesses by category"
            style={{ width: 'auto', minWidth: 165 }}
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            <option value="All">All Categories</option>
            {BUSINESS_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <select
            className="form-select"
            aria-label="Filter businesses by status"
            style={{ width: 'auto', minWidth: 140 }}
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
          >
            <option value="">All Status</option>
            <option value="active">Active Only</option>
            <option value="inactive">Inactive Only</option>
          </select>

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              fontSize: 12.5,
              color: 'var(--warm-grey)',
              cursor: 'pointer',
              userSelect: 'none',
            }}
            title="Archived businesses are hidden by default but never deleted — toggling this reveals them"
          >
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
              style={{ accentColor: 'var(--gold)' }}
            />
            Show archived
          </label>
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
            <div className="spinner spinner-lg" />
          </div>
        ) : businesses.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '50px 16px',
              border: '1px dashed var(--border-dark)',
              borderRadius: 12,
            }}
          >
            <p style={{ margin: '0 0 14px', color: 'var(--warm-grey)', fontSize: 14 }}>
              No businesses found. Create a business to generate its public review link and QR code.
            </p>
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
          </div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Business</th>
                  <th>Category &amp; Language</th>
                  <th>Social Channels</th>
                  <th>Status</th>
                  <th>Metrics</th>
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
                          size={42}
                        />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, color: 'var(--ivory)' }}>
                            {biz.businessName}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--warm-grey)' }}>
                            {biz.businessId} · /review/{biz.slug}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <div
                        style={{
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 5,
                          alignItems: 'flex-start',
                        }}
                      >
                        <span className="badge badge-category">{biz.category}</span>
                        <span style={{ fontSize: 12, color: 'var(--warm-grey)' }}>
                          {biz.preferredLanguage}
                        </span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                        <span
                          className="badge"
                          style={{
                            background:
                              biz.whatsappEnabled && biz.whatsappUrl
                                ? 'rgba(74, 222, 128, 0.1)'
                                : 'rgba(255, 255, 255, 0.03)',
                            border: '1px solid var(--border-dark)',
                            color:
                              biz.whatsappEnabled && biz.whatsappUrl ? '#86efac' : '#75726b',
                          }}
                        >
                          <MessageCircle size={12} />
                          <span>WA</span>
                        </span>
                        <span
                          className="badge"
                          style={{
                            background:
                              biz.instagramEnabled && biz.instagramUrl
                                ? 'rgba(198, 167, 106, 0.12)'
                                : 'rgba(255, 255, 255, 0.03)',
                            border: '1px solid var(--border-dark)',
                            color:
                              biz.instagramEnabled && biz.instagramUrl
                                ? 'var(--gold-soft)'
                                : '#75726b',
                          }}
                        >
                          <Instagram size={12} />
                          <span>IG</span>
                        </span>
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <label className="switch" title="Activate / Deactivate">
                          <input
                            type="checkbox"
                            aria-label={`Activate ${biz.businessName}`}
                            checked={biz.isActive}
                            onChange={() => handleToggleStatus(biz)}
                          />
                          <span className="switch-slider" />
                        </label>
                        {biz.archived && (
                          <span
                            className="badge"
                            style={{
                              background: 'rgba(167, 163, 154, 0.1)',
                              border: '1px solid var(--border-dark)',
                              color: 'var(--warm-grey)',
                              fontSize: 11,
                            }}
                          >
                            Archived
                          </span>
                        )}
                      </div>
                    </td>
                    <td style={{ fontSize: 12.5, color: 'var(--warm-grey)', whiteSpace: 'nowrap' }}>
                      <div>QR Scans: {biz.analytics?.qrScans || 0}</div>
                      <div>
                        AI: {biz.analytics?.reviewGenerations || 0} · Google:{' '}
                        {biz.analytics?.googleRedirects || 0}
                      </div>
                    </td>
                    <td>
                      <div className="action-row">
                        <button
                          type="button"
                          className="icon-btn"
                          title="Copy public review link"
                          onClick={() => handleCopy(biz)}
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
                          title="View & download QR code"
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
                          title={biz.archived ? 'Restore business (undo archive)' : 'Archive business (hide, never delete)'}
                          onClick={() => handleArchive(biz)}
                          disabled={archiving}
                        >
                          <Archive size={14} color={biz.archived ? '#86efac' : 'var(--warm-grey)'} />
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

      <BusinessFormModal
        open={formOpen}
        business={editingBusiness}
        onClose={() => setFormOpen(false)}
        onSaved={() => loadBusinesses()}
      />

      <QrModal
        open={Boolean(qrBusiness)}
        business={qrBusiness}
        onClose={() => setQrBusiness(null)}
        onRegenerated={() => loadBusinesses()}
      />

      <BusinessAnalyticsModal
        open={Boolean(analyticsBusiness)}
        business={analyticsBusiness}
        onClose={() => setAnalyticsBusiness(null)}
      />
    </AdminLayout>
  );
}
