import React, { useCallback, useEffect, useState } from 'react';
import {
  Search,
  Copy,
  Eye,
  Archive,
  ArchiveRestore,
  Sparkles,
  X,
  ChevronLeft,
  ChevronRight,
  FileText,
} from 'lucide-react';
import AdminLayout from '../../admin/AdminLayout';
import LogoAvatar from '../../components/LogoAvatar';
import { useToast } from '../../components/ToastContext';
import { reviewService } from '../../services/reviewService';
import { getApiErrorMessage } from '../../services/api';
import { copyToClipboard } from '../../utils/clipboard';
import { formatDateTime } from '../../utils/formatters';

// Additive: the new review-generation engine labels. Older records without a
// stored style simply don't match any of these and stay visible under "All".
const WRITING_STYLE_OPTIONS = [
  'Short & Simple',
  'Detailed Experience',
  'Casual Conversational',
  'Professional',
  'Friendly & Natural',
  'Service-Focused',
  'Product-Focused',
  'Balanced & Descriptive',
];

const SENTIMENT_OPTIONS = ['Positive', 'Neutral', 'Constructive Feedback'];
const LANGUAGE_OPTIONS = ['English', 'Hindi', 'Gujarati'];
const PAGE_SIZE = 25;

export default function ReviewsPage() {
  const [reviews, setReviews] = useState([]);
  const [businessOptions, setBusinessOptions] = useState([]);
  const [total, setTotal] = useState(0);
  const [pages, setPages] = useState(1);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [search, setSearch] = useState('');
  const [businessFilter, setBusinessFilter] = useState('');
  const [sentimentFilter, setSentimentFilter] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [styleFilter, setStyleFilter] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [showArchived, setShowArchived] = useState(false);

  const [detail, setDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [copying, setCopying] = useState(null);

  const toast = useToast();

  const loadReviews = useCallback(
    async (pageNum = page) => {
      try {
        const params = {
          page: pageNum,
          limit: PAGE_SIZE,
          showArchived: showArchived ? 'true' : '',
        };
        if (search.trim()) params.search = search.trim();
        if (businessFilter) params.businessId = businessFilter;
        if (sentimentFilter) params.sentiment = sentimentFilter;
        if (languageFilter) params.language = languageFilter;
        if (styleFilter) params.style = styleFilter;
        if (fromDate) params.from = fromDate;
        if (toDate) params.to = toDate;

        setLoading(true);
        const res = await reviewService.list(params);
        setReviews(res.reviews || []);
        setBusinessOptions(res.businessOptions || []);
        setTotal(res.total || 0);
        setPages(res.pages || 1);
      } catch (err) {
        toast.error(getApiErrorMessage(err));
      } finally {
        setLoading(false);
      }
    },
    [page, search, businessFilter, sentimentFilter, languageFilter, styleFilter, fromDate, toDate, showArchived, toast]
  );

  // Debounce reload on filter change (values only, so the timer isn't reset every render).
  useEffect(() => {
    const timer = setTimeout(() => {
      setPage(1);
      loadReviews(1);
    }, 220);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, businessFilter, sentimentFilter, languageFilter, styleFilter, fromDate, toDate, showArchived]);

  const openDetail = async (id) => {
    setDetailLoading(true);
    setDetail(null);
    try {
      const res = await reviewService.getById(id);
      setDetail(res.review);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setDetailLoading(false);
    }
  };

  const handleCopy = async (review) => {
    setCopying(review._id);
    try {
      await copyToClipboard(review.generatedText);
      toast.success('Review text copied to clipboard.');
    } catch (err) {
      toast.error(err.message);
    } finally {
      setCopying(null);
    }
  };

  const handleToggleArchive = async (review) => {
    try {
      const res = await reviewService.toggleArchive(review._id, !review.archived);
      toast.success(res.message);
      const updated = res.review || review;
      setReviews((prev) => prev.map((r) => (r._id === updated._id ? { ...r, archived: updated.archived } : r)));
      if (detail && detail._id === updated._id) {
        setDetail((prev) => ({ ...prev, archived: updated.archived }));
      }
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    }
  };

  const clearFilters = () => {
    setSearch('');
    setBusinessFilter('');
    setSentimentFilter('');
    setLanguageFilter('');
    setStyleFilter('');
    setFromDate('');
    setToDate('');
  };

  const sentimentBadge = (sentiment) => {
    if (sentiment === 'Positive') return 'badge-active';
    if (sentiment === 'Neutral') return 'badge-category';
    return 'badge-inactive';
  };

  return (
    <AdminLayout
      title="Review Library"
      subtitle="Every AI-crafted review your customers have generated — searchable, filterable, archivable. Nothing is ever permanently deleted."
    >
      <section className="vip-card panel-card" style={{ marginBottom: 20 }}>
        <div className="panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <FileText size={17} color="#C6A76A" />
            <h2 className="panel-title">Filters & Search</h2>
          </div>
          {(search || businessFilter || sentimentFilter || languageFilter || styleFilter || fromDate || toDate) && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={clearFilters}>
              <X size={14} />
              <span>Clear</span>
            </button>
          )}
        </div>

        <div className="toolbar">
          <div className="search-box">
            <Search size={15} />
            <input
              type="text"
              className="form-input"
              placeholder="Search review text or customer input..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              aria-label="Search reviews"
            />
          </div>

          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 160 }}
            value={businessFilter}
            onChange={(e) => setBusinessFilter(e.target.value)}
            aria-label="Filter by business"
          >
            <option value="">All Businesses</option>
            {businessOptions.map((biz) => (
              <option key={biz._id} value={biz._id}>
                {biz.businessName}
              </option>
            ))}
          </select>

          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 150 }}
            value={sentimentFilter}
            onChange={(e) => setSentimentFilter(e.target.value)}
            aria-label="Filter by sentiment"
          >
            <option value="">All Sentiments</option>
            {SENTIMENT_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 130 }}
            value={languageFilter}
            onChange={(e) => setLanguageFilter(e.target.value)}
            aria-label="Filter by language"
          >
            <option value="">All Languages</option>
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l} value={l}>
                {l}
              </option>
            ))}
          </select>

          <select
            className="form-select"
            style={{ width: 'auto', minWidth: 170 }}
            value={styleFilter}
            onChange={(e) => setStyleFilter(e.target.value)}
            aria-label="Filter by writing style"
          >
            <option value="">All Styles</option>
            {WRITING_STYLE_OPTIONS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>

          <input
            type="date"
            className="form-input"
            style={{ width: 'auto' }}
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
          />
          <span style={{ color: 'var(--muted-grey)', fontSize: 12 }}>to</span>
          <input
            type="date"
            className="form-input"
            style={{ width: 'auto' }}
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
          />

          <label
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontSize: 12.5,
              color: 'var(--warm-grey)',
              cursor: 'pointer',
              userSelect: 'none',
            }}
          >
            <input
              type="checkbox"
              checked={showArchived}
              onChange={(e) => setShowArchived(e.target.checked)}
            />
            Include archived
          </label>
        </div>
      </section>

      <section className="vip-card panel-card">
        <div className="panel-header">
          <h2 className="panel-title">Review History</h2>
          <span style={{ fontSize: 12, color: 'var(--warm-grey)' }}>
            {total} {total === 1 ? 'record' : 'records'}
          </span>
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
            <div className="spinner spinner-lg" />
          </div>
        ) : reviews.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '48px 16px',
              border: '1px dashed var(--border-dark)',
              borderRadius: 12,
            }}
          >
            <Sparkles size={22} color="var(--gold)" style={{ marginBottom: 10 }} />
            <p style={{ margin: '0 0 6px', color: 'var(--warm-grey)', fontSize: 14 }}>
              No reviews match your current filters.
            </p>
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--muted-grey)' }}>
              Reviews appear here as soon as your customers generate them on their public pages.
            </p>
          </div>
        ) : (
          <>
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Business</th>
                    <th>Review</th>
                    <th>Meta</th>
                    <th>Provider</th>
                    <th>Status</th>
                    <th>Date</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reviews.map((review) => {
                    const biz = review.businessObjectId || {};
                    return (
                      <tr key={review._id}>
                        <td>
                          <div className="business-cell" style={{ minWidth: 150 }}>
                            <LogoAvatar logo={biz.logo} name={biz.businessName || 'Unknown'} color={biz.themeColor} size={34} />
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 600, color: 'var(--ivory)', fontSize: 13 }}>
                                {biz.businessName || 'Unknown'}
                              </div>
                              <div style={{ fontSize: 11.5, color: 'var(--warm-grey)' }}>
                                {biz.category || ''}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td style={{ maxWidth: 320 }}>
                          <div style={{ fontSize: 12.8, color: 'var(--ivory)', lineHeight: 1.5, margin: 0 }}>
                            {review.generatedText.length > 140
                              ? `${review.generatedText.slice(0, 140)}…`
                              : review.generatedText}
                          </div>
                        </td>
                        <td style={{ whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                            <span className={`badge ${sentimentBadge(review.sentiment)}`}>{review.sentiment}</span>
                            <span style={{ fontSize: 11.5, color: 'var(--muted-grey)' }}>
                              {review.language}
                              {review.length ? ` · ${review.length}` : ''}
                              {review.writingStyle ? ` · ${review.writingStyle}` : ''}
                            </span>
                          </div>
                        </td>
                        <td style={{ fontSize: 12, color: 'var(--muted-grey)', whiteSpace: 'nowrap' }}>
                          {review.aiProvider || '—'}
                        </td>
                        <td>
                          {review.archived ? (
                            <span className="badge badge-archived">Archived</span>
                          ) : (
                            <span className="badge badge-active">Live</span>
                          )}
                        </td>
                        <td style={{ fontSize: 12, color: 'var(--warm-grey)', whiteSpace: 'nowrap' }}>
                          {formatDateTime(review.createdAt)}
                        </td>
                        <td>
                          <div className="action-row">
                            <button
                              type="button"
                              className="icon-btn"
                              title="View details"
                              onClick={() => openDetail(review._id)}
                            >
                              <Eye size={14} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              title="Copy review text"
                              disabled={copying === review._id}
                              onClick={() => handleCopy(review)}
                            >
                              <Copy size={14} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn"
                              title={review.archived ? 'Restore from archive' : 'Archive (hide)'}
                              onClick={() => handleToggleArchive(review)}
                            >
                              {review.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pages > 1 && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginTop: 16,
                }}
              >
                <span style={{ fontSize: 12, color: 'var(--muted-grey)' }}>
                  Page {page} of {pages}
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={page <= 1}
                    onClick={() => {
                      const p = page - 1;
                      setPage(p);
                      loadReviews(p);
                    }}
                  >
                    <ChevronLeft size={14} />
                    <span>Previous</span>
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    disabled={page >= pages}
                    onClick={() => {
                      const p = page + 1;
                      setPage(p);
                      loadReviews(p);
                    }}
                  >
                    <span>Next</span>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* Detail view */}
      {(detail || detailLoading) && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 80,
            background: 'rgba(10, 11, 13, 0.72)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
          }}
          onClick={() => setDetail(null)}
        >
          <div
            className="vip-card panel-card"
            style={{ width: '100%', maxWidth: 560, maxHeight: '86vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-label="Review detail"
          >
            {detailLoading || !detail ? (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '60px 0' }}>
                <div className="spinner spinner-lg" />
              </div>
            ) : (
              <>
                <div className="panel-header">
                  <h2 className="panel-title">Review Detail</h2>
                  <button
                    type="button"
                    className="icon-btn"
                    title="Close"
                    onClick={() => setDetail(null)}
                  >
                    <X size={15} />
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {detail.businessObjectId && (
                      <LogoAvatar
                        logo={detail.businessObjectId.logo}
                        name={detail.businessObjectId.businessName || 'Unknown'}
                        color={detail.businessObjectId.themeColor}
                        size={36}
                      />
                    )}
                    <div>
                      <div style={{ fontWeight: 600, fontSize: 14, color: 'var(--ivory)' }}>
                        {detail.businessObjectId?.businessName || 'Unknown business'}
                      </div>
                      <div style={{ fontSize: 12, color: 'var(--muted-grey)' }}>
                        {formatDateTime(detail.createdAt)}
                      </div>
                    </div>
                  </div>

                  <div>
                    <div
                      style={{
                        fontSize: 11,
                        fontWeight: 700,
                        letterSpacing: '0.07em',
                        color: 'var(--warm-grey)',
                        textTransform: 'uppercase',
                        marginBottom: 6,
                      }}
                    >
                      Generated Review
                    </div>
                    <p
                      style={{
                        margin: 0,
                        fontSize: 14,
                        lineHeight: 1.65,
                        color: 'var(--ivory)',
                        background: 'var(--obsidian)',
                        border: '1px solid var(--border-dark)',
                        borderRadius: 10,
                        padding: '12px 14px',
                        whiteSpace: 'pre-wrap',
                      }}
                    >
                      {detail.generatedText}
                    </p>
                  </div>

                  <div className="form-grid-2" style={{ gap: 10 }}>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--muted-grey)', marginBottom: 3 }}>Sentiment</div>
                      <span className={`badge ${sentimentBadge(detail.sentiment)}`}>{detail.sentiment}</span>
                    </div>
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--muted-grey)', marginBottom: 3 }}>Language / Length</div>
                      <span style={{ fontSize: 13, color: 'var(--ivory)' }}>
                        {detail.language}
                        {detail.length ? ` · ${detail.length}` : ''}
                      </span>
                    </div>
                    {detail.writingStyle && (
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--muted-grey)', marginBottom: 3 }}>
                          Writing Style
                        </div>
                        <span className="badge badge-category">{detail.writingStyle}</span>
                      </div>
                    )}
                    <div>
                      <div style={{ fontSize: 11, color: 'var(--muted-grey)', marginBottom: 3 }}>AI Provider</div>
                      <span style={{ fontSize: 13, color: 'var(--ivory)' }}>
                        {detail.aiProvider || '—'}
                        {detail.modelUsed ? ` · ${detail.modelUsed}` : ''}
                      </span>
                    </div>
                  </div>

                  {detail.experienceInput && (
                    <div>
                      <div
                        style={{
                          fontSize: 11,
                          color: 'var(--muted-grey)',
                          marginBottom: 3,
                        }}
                      >
                        Customer Input
                      </div>
                      <p
                        style={{
                          margin: 0,
                          fontSize: 13,
                          lineHeight: 1.6,
                          color: 'var(--warm-grey)',
                          whiteSpace: 'pre-wrap',
                        }}
                      >
                        {detail.experienceInput}
                      </p>
                    </div>
                  )}

                  <div
                    style={{
                      display: 'flex',
                      gap: 8,
                      marginTop: 4,
                    }}
                  >
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => handleCopy(detail)}
                      disabled={copying === detail._id}
                    >
                      <Copy size={14} />
                      <span>Copy Text</span>
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => handleToggleArchive(detail)}
                    >
                      {detail.archived ? <ArchiveRestore size={14} /> : <Archive size={14} />}
                      <span>{detail.archived ? 'Restore' : 'Archive'}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
