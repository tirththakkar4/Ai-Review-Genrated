import React, { useEffect, useState } from 'react';
import { X, Download, Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { businessService } from '../services/businessService';
import { getApiErrorMessage } from '../services/api';
import { copyToClipboard } from '../utils/clipboard';
import { useToast } from '../components/ToastContext';

export default function QrModal({ open, business, onClose, onRegenerated }) {
  const [qrData, setQrData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [regenerating, setRegenerating] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!open || !business?._id) return;
    let active = true;
    setLoading(true);
    businessService
      .getQr(business._id)
      .then((res) => {
        if (active) setQrData(res);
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

  const handleCopyUrl = async () => {
    const url = qrData?.publicUrl || business.publicUrl;
    try {
      await copyToClipboard(url);
      toast.success('Public review URL copied!');
    } catch (err) {
      toast.error(err.message);
    }
  };

  const handleRegenerate = async () => {
    setRegenerating(true);
    try {
      const res = await businessService.regenerateQr(business._id);
      setQrData(res);
      toast.success('QR code regenerated successfully.');
      if (onRegenerated) onRegenerated(res);
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setRegenerating(false);
    }
  };

  const handleDownloadPng = () => {
    window.open(businessService.getQrDownloadUrl(business._id), '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-panel modal-panel-sm">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">QR Code Concierge</h2>
            <p style={{ margin: '3px 0 0', fontSize: 13, color: 'var(--warm-grey)' }}>
              {business.businessName} · {business.businessId}
            </p>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close QR modal">
            <X size={18} />
          </button>
        </div>

        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: '48px 0' }}>
            <div className="spinner spinner-lg" />
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 18 }}>
            <div
              style={{
                background: '#F7F5F0',
                padding: '22px 22px 18px',
                borderRadius: 18,
                border: '1px solid #C6A76A',
                boxShadow: '0 20px 44px rgba(0, 0, 0, 0.45)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 10,
              }}
            >
              {qrData?.qrCodeDataUrl && (
                <div
                  style={{
                    background: '#ffffff',
                    padding: 10,
                    borderRadius: 12,
                    border: '1px solid #e4dfd4',
                  }}
                >
                  <img
                    src={qrData.qrCodeDataUrl}
                    alt={`QR Code for ${business.businessName}`}
                    style={{ width: 204, height: 204, display: 'block' }}
                  />
                </div>
              )}
              <div
                style={{
                  color: '#101114',
                  fontFamily: "'Manrope', sans-serif",
                  fontWeight: 800,
                  fontSize: 15,
                  textAlign: 'center',
                }}
              >
                {business.businessName}
              </div>
              <div
                style={{
                  color: '#6b675e',
                  fontSize: 11,
                  fontWeight: 600,
                  letterSpacing: '0.04em',
                  textTransform: 'uppercase',
                }}
              >
                Scan to Share Your Experience · v{qrData?.qrVersion || business.qrVersion || 1}
              </div>
            </div>

            <div
              style={{
                width: '100%',
                padding: '10px 12px',
                borderRadius: 10,
                background: 'var(--obsidian)',
                border: '1px solid var(--border-dark)',
                fontSize: 12,
                color: 'var(--warm-grey)',
                wordBreak: 'break-all',
                textAlign: 'center',
              }}
            >
              {qrData?.publicUrl || business.publicUrl}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, width: '100%' }}>
              <button type="button" className="btn btn-primary" onClick={handleDownloadPng}>
                <Download size={15} />
                <span>Download PNG</span>
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleCopyUrl}>
                <Copy size={15} />
                <span>Copy URL</span>
              </button>
              <a
                href={qrData?.qrTargetUrl || `/review/${business.slug}?source=qr`}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary"
              >
                <ExternalLink size={15} />
                <span>Preview QR Link</span>
              </a>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={handleRegenerate}
                disabled={regenerating}
              >
                <RefreshCw size={15} />
                <span>{regenerating ? 'Refreshing...' : 'Regenerate'}</span>
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
