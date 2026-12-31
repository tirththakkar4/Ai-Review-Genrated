import React, { useEffect, useState } from 'react';
import { X, Upload, Trash2 } from 'lucide-react';
import {
  BUSINESS_CATEGORIES,
  REVIEW_LANGUAGES,
  LANGUAGE_LABELS,
  businessService,
} from '../services/businessService';
import { getApiErrorMessage } from '../services/api';
import { useToast } from '../components/ToastContext';
import { resolveAssetUrl } from '../utils/url';

const DEFAULT_FORM = {
  businessName: '',
  category: 'Restaurant',
  description: '',
  address: '',
  googleReviewUrl: '',
  whatsappNumber: '',
  whatsappUrl: '',
  whatsappEnabled: true,
  instagramUsername: '',
  instagramUrl: '',
  instagramEnabled: true,
  preferredLanguage: 'English',
  welcomeMessage: 'We value your feedback! Share your honest experience with us.',
  themeColor: '#C6A76A',
  themeBorderColor: '#C6A76A',
  isActive: true,
  logoUrl: '',
  customSlug: '',
};

export default function BusinessFormModal({ open, business, onClose, onSaved }) {
  const isEditing = Boolean(business?._id);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [removeLogo, setRemoveLogo] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const toast = useToast();

  useEffect(() => {
    if (!open) return;
    if (business) {
      setForm({
        businessName: business.businessName || '',
        category: business.category || 'Restaurant',
        description: business.description || '',
        address: business.address || '',
        googleReviewUrl: business.googleReviewUrl || '',
        whatsappNumber: business.whatsappNumber || '',
        whatsappUrl: business.whatsappUrl || '',
        whatsappEnabled: business.whatsappEnabled ?? true,
        instagramUsername: business.instagramUsername || '',
        instagramUrl: business.instagramUrl || '',
        instagramEnabled: business.instagramEnabled ?? true,
        preferredLanguage: business.preferredLanguage || 'English',
        welcomeMessage:
          business.welcomeMessage ||
          'We value your feedback! Share your honest experience with us.',
        themeColor: business.themeColor || '#C6A76A',
        themeBorderColor: business.themeBorderColor || '#C6A76A',
        isActive: business.isActive ?? true,
        logoUrl: business.logo && business.logo.startsWith('http') ? business.logo : '',
        customSlug: business.slug || '',
      });
      setLogoPreview(business.logo ? resolveAssetUrl(business.logo) : '');
    } else {
      setForm(DEFAULT_FORM);
      setLogoPreview('');
    }
    setLogoFile(null);
    setRemoveLogo(false);
  }, [open, business]);

  if (!open) return null;

  const updateField = (key, value) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error('Logo image must be smaller than 2MB.');
      return;
    }
    setLogoFile(file);
    setRemoveLogo(false);
    setLogoPreview(URL.createObjectURL(file));
  };

  const handleClearLogo = () => {
    setLogoFile(null);
    setLogoPreview('');
    setRemoveLogo(true);
    updateField('logoUrl', '');
  };

  const handleRemoveWhatsapp = () => {
    setForm((prev) => ({
      ...prev,
      whatsappNumber: '',
      whatsappUrl: '',
      whatsappEnabled: false,
    }));
  };

  const handleRemoveInstagram = () => {
    setForm((prev) => ({
      ...prev,
      instagramUsername: '',
      instagramUrl: '',
      instagramEnabled: false,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.businessName.trim()) {
      toast.error('Business Name is required.');
      return;
    }
    if (!form.googleReviewUrl.trim()) {
      toast.error('Google Review URL is required.');
      return;
    }

    setSubmitting(true);
    try {
      const fd = new FormData();
      fd.append('businessName', form.businessName.trim());
      fd.append('category', form.category);
      fd.append('description', form.description.trim());
      fd.append('address', form.address.trim());
      fd.append('googleReviewUrl', form.googleReviewUrl.trim());
      fd.append('whatsappNumber', form.whatsappNumber.trim());
      fd.append('whatsappUrl', form.whatsappUrl.trim());
      fd.append('whatsappEnabled', String(form.whatsappEnabled));
      fd.append('instagramUsername', form.instagramUsername.trim());
      fd.append('instagramUrl', form.instagramUrl.trim());
      fd.append('instagramEnabled', String(form.instagramEnabled));
      fd.append('preferredLanguage', form.preferredLanguage);
      fd.append('welcomeMessage', form.welcomeMessage.trim());
      fd.append('themeColor', form.themeColor);
      fd.append('themeBorderColor', form.themeBorderColor);
      fd.append('isActive', String(form.isActive));

      if (isEditing && form.customSlug.trim()) {
        fd.append('customSlug', form.customSlug.trim());
      }

      if (logoFile) {
        fd.append('logo', logoFile);
      } else if (removeLogo) {
        fd.append('removeLogo', 'true');
      } else if (form.logoUrl.trim()) {
        fd.append('logoUrl', form.logoUrl.trim());
      }

      const data = isEditing
        ? await businessService.update(business._id, fd)
        : await businessService.create(fd);

      toast.success(
        isEditing
          ? `${data.business.businessName} updated successfully.`
          : `${data.business.businessName} created with unique QR & review link!`
      );
      onSaved(data.business, isEditing);
      onClose();
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true">
      <div className="modal-panel">
        <div className="modal-header">
          <div>
            <h2 className="modal-title">{isEditing ? 'Edit Business' : 'Add New Business'}</h2>
            <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--warm-grey)' }}>
              {isEditing
                ? 'Updates reflect immediately on the public review page.'
                : 'Automatically generates a unique Business ID, URL slug, public link, and QR code.'}
            </p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div className="form-grid-2">
            <div className="form-field">
              <label className="form-label" htmlFor="business-name">
                1. Business Name *
              </label>
              <input
                id="business-name"
                type="text"
                className="form-input"
                placeholder="e.g. GJ3 Kathiyawadi"
                value={form.businessName}
                onChange={(e) => updateField('businessName', e.target.value)}
                required
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="business-category">
                2. Business Category *
              </label>
              <select
                id="business-category"
                className="form-select"
                value={form.category}
                onChange={(e) => updateField('category', e.target.value)}
              >
                {BUSINESS_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field form-span-2">
              <label className="form-label" htmlFor="business-description">
                3. Business Description
              </label>
              <textarea
                id="business-description"
                className="form-textarea"
                style={{ minHeight: 74 }}
                placeholder="Short description of the business (helps organize in dashboard)"
                value={form.description}
                onChange={(e) => updateField('description', e.target.value)}
              />
            </div>

            <div className="form-field form-span-2">
              <label className="form-label" htmlFor="business-logo-file">
                4. Business Logo Upload
              </label>
              <div
                style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'center',
                  gap: 14,
                  padding: 12,
                  borderRadius: 12,
                  border: '1px dashed var(--border-dark)',
                  background: 'var(--obsidian)',
                }}
              >
                {logoPreview && (
                  <img
                    src={logoPreview}
                    alt="Logo preview"
                    style={{
                      width: 56,
                      height: 56,
                      borderRadius: 12,
                      objectFit: 'cover',
                      border: '1px solid rgba(255,255,255,0.16)',
                    }}
                  />
                )}
                <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                  <Upload size={15} />
                  <span>{logoPreview ? 'Change Logo' : 'Upload PNG/JPG/WEBP'}</span>
                  <input
                    id="business-logo-file"
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleFileChange}
                    hidden
                  />
                </label>
                {logoPreview && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={handleClearLogo}
                  >
                    <Trash2 size={14} />
                    <span>Remove Logo</span>
                  </button>
                )}
                <input
                  type="url"
                  className="form-input"
                  aria-label="Logo image URL"
                  style={{ flex: '1 1 200px' }}
                  placeholder="Or paste logo image URL (optional)"
                  value={form.logoUrl}
                  onChange={(e) => {
                    setLogoFile(null);
                    setRemoveLogo(false);
                    updateField('logoUrl', e.target.value);
                    setLogoPreview(e.target.value);
                  }}
                />
              </div>
            </div>

            <div className="form-field form-span-2">
              <label className="form-label" htmlFor="business-address">
                5. Business Address (optional)
              </label>
              <input
                id="business-address"
                type="text"
                className="form-input"
                placeholder="e.g. Ring Road, Rajkot, Gujarat"
                value={form.address}
                onChange={(e) => updateField('address', e.target.value)}
              />
            </div>

            <div className="form-field form-span-2">
              <label className="form-label" htmlFor="business-google-review-url">
                6. Google Review URL *
              </label>
              <input
                id="business-google-review-url"
                type="url"
                className="form-input"
                placeholder="https://g.page/r/..."
                value={form.googleReviewUrl}
                onChange={(e) => updateField('googleReviewUrl', e.target.value)}
                required
              />
            </div>

            {/* WhatsApp Management */}
            <div className="form-field">
              <label className="form-label" htmlFor="business-whatsapp-number">
                7. WhatsApp Number
              </label>
              <input
                id="business-whatsapp-number"
                type="text"
                className="form-input"
                placeholder="e.g. +91 98765 43210"
                value={form.whatsappNumber}
                onChange={(e) => updateField('whatsappNumber', e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="business-whatsapp-url">
                8. WhatsApp URL (auto-built from number if empty)
              </label>
              <input
                id="business-whatsapp-url"
                type="url"
                className="form-input"
                placeholder="https://wa.me/919876543210"
                value={form.whatsappUrl}
                onChange={(e) => updateField('whatsappUrl', e.target.value)}
              />
            </div>

            <div className="toggle-card form-span-2">
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>WhatsApp Button Visibility</div>
                <div style={{ fontSize: 12, color: 'var(--warm-grey)' }}>
                  Show WhatsApp button on this business&apos;s public page
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleRemoveWhatsapp}
                >
                  Clear WhatsApp
                </button>
                <label className="switch">
                  <input
                    type="checkbox"
                    aria-label="Show WhatsApp button"
                    checked={form.whatsappEnabled}
                    onChange={(e) => updateField('whatsappEnabled', e.target.checked)}
                  />
                  <span className="switch-slider" />
                </label>
              </div>
            </div>

            {/* Instagram Management */}
            <div className="form-field">
              <label className="form-label" htmlFor="business-instagram-username">
                9. Instagram Username
              </label>
              <input
                id="business-instagram-username"
                type="text"
                className="form-input"
                placeholder="e.g. gj3kathiyawadi"
                value={form.instagramUsername}
                onChange={(e) => updateField('instagramUsername', e.target.value)}
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="business-instagram-url">
                10. Instagram Profile URL (auto-built if empty)
              </label>
              <input
                id="business-instagram-url"
                type="url"
                className="form-input"
                placeholder="https://instagram.com/gj3kathiyawadi"
                value={form.instagramUrl}
                onChange={(e) => updateField('instagramUrl', e.target.value)}
              />
            </div>

            <div className="toggle-card form-span-2">
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>Instagram Button Visibility</div>
                <div style={{ fontSize: 12, color: 'var(--warm-grey)' }}>
                  Show Instagram button on this business&apos;s public page
                </div>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleRemoveInstagram}
                >
                  Clear Instagram
                </button>
                <label className="switch">
                  <input
                    type="checkbox"
                    aria-label="Show Instagram button"
                    checked={form.instagramEnabled}
                    onChange={(e) => updateField('instagramEnabled', e.target.checked)}
                  />
                  <span className="switch-slider" />
                </label>
              </div>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="business-preferred-language">
                11. Preferred Review Language
              </label>
              <select
                id="business-preferred-language"
                className="form-select"
                value={form.preferredLanguage}
                onChange={(e) => updateField('preferredLanguage', e.target.value)}
              >
                {REVIEW_LANGUAGES.map((lang) => (
                  <option key={lang} value={lang}>
                    {LANGUAGE_LABELS[lang] || lang}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="business-theme-color">
                13. Custom Theme Color (Primary)
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  id="business-theme-color"
                  type="color"
                  value={form.themeColor}
                  onChange={(e) => updateField('themeColor', e.target.value)}
                  style={{
                    width: 48,
                    height: 44,
                    padding: 3,
                    borderRadius: 10,
                    border: '1px solid var(--border-dark)',
                    background: 'var(--obsidian)',
                    cursor: 'pointer',
                  }}
                />
                <input
                  type="text"
                  className="form-input"
                  aria-label="Theme color hex value"
                  value={form.themeColor}
                  onChange={(e) => updateField('themeColor', e.target.value)}
                  placeholder="#C6A76A"
                />
              </div>
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="business-theme-border-color">
                14. Custom Border Color
              </label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <input
                  id="business-theme-border-color"
                  type="color"
                  value={form.themeBorderColor}
                  onChange={(e) => updateField('themeBorderColor', e.target.value)}
                  style={{
                    width: 48,
                    height: 44,
                    padding: 3,
                    borderRadius: 10,
                    border: '1px solid var(--border-dark)',
                    background: 'var(--obsidian)',
                    cursor: 'pointer',
                  }}
                />
                <input
                  type="text"
                  className="form-input"
                  aria-label="Border color hex value"
                  value={form.themeBorderColor}
                  onChange={(e) => updateField('themeBorderColor', e.target.value)}
                  placeholder="#C6A76A"
                />
              </div>
            </div>

            <div className="form-field form-span-2">
              <label className="form-label" htmlFor="business-welcome-message">
                12. Welcome Message
              </label>
              <input
                id="business-welcome-message"
                type="text"
                className="form-input"
                placeholder="We value your feedback! Share your honest experience with us."
                value={form.welcomeMessage}
                onChange={(e) => updateField('welcomeMessage', e.target.value)}
              />
            </div>

            {isEditing && (
              <div className="form-field form-span-2">
                <label className="form-label" htmlFor="business-custom-slug">
                  Public URL Slug (optional edit)
                </label>
                <input
                  id="business-custom-slug"
                  type="text"
                  className="form-input"
                  value={form.customSlug}
                  onChange={(e) => updateField('customSlug', e.target.value)}
                  placeholder="gj3-kathiyawadi"
                />
              </div>
            )}

            <div className="toggle-card form-span-2">
              <div>
                <div style={{ fontSize: 14, fontWeight: 700 }}>14. Business Status</div>
                <div style={{ fontSize: 12, color: 'var(--warm-grey)' }}>
                  {form.isActive
                    ? 'Active — Customers can access this review page.'
                    : 'Inactive — Customers see a polite inactive-page notice.'}
                </div>
              </div>
              <label className="switch">
                <input
                  type="checkbox"
                  aria-label="Business active"
                  checked={form.isActive}
                  onChange={(e) => updateField('isActive', e.target.checked)}
                />
                <span className="switch-slider" />
              </label>
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: 10,
              paddingTop: 12,
              borderTop: '1px solid var(--border-dark)',
            }}
          >
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? (
                <span className="spinner" />
              ) : isEditing ? (
                'SAVE CHANGES'
              ) : (
                'CREATE BUSINESS'
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
