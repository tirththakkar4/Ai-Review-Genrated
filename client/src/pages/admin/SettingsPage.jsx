import React, { useState, useEffect } from 'react';
import {
  KeyRound,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  Palette,
  Image,
  X,
  RotateCcw,
  Save,
  Upload,
  Eye,
  EyeOff,
} from 'lucide-react';
import AdminLayout from '../../admin/AdminLayout';
import { useAuth } from '../../components/AuthContext';
import { useToast } from '../../components/ToastContext';
import { authService } from '../../services/authService';
import { settingsService } from '../../services/settingsService';
import { getApiErrorMessage } from '../../services/api';

const DEFAULT_PRIMARY = '#C6A76A';
const DEFAULT_SECONDARY = '#E2CD9F';

export default function SettingsPage() {
  const { admin, aiStatus } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);

  // Theme customization state
  const [theme, setTheme] = useState({
    primaryColor: DEFAULT_PRIMARY,
    secondaryColor: DEFAULT_SECONDARY,
    siteImage: '',
    siteImageEnabled: true,
  });
  const [themeLoading, setThemeLoading] = useState(true);
  const [themeSaving, setThemeSaving] = useState(false);
  const [previewImage, setPreviewImage] = useState(null);
  const [imageError, setImageError] = useState('');
  const [showImagePreview, setShowImagePreview] = useState(false);

  const toast = useToast();

  // Load theme settings on mount
  useEffect(() => {
    loadThemeSettings();
  }, []);

  const loadThemeSettings = async () => {
    try {
      const data = await settingsService.get();
      if (data?.settings) {
        const s = data.settings;
        setTheme({
          primaryColor: s.primaryColor || DEFAULT_PRIMARY,
          secondaryColor: s.secondaryColor || DEFAULT_SECONDARY,
          siteImage: s.siteImage || '',
          siteImageEnabled: s.siteImageEnabled !== false,
        });
      }
    } catch (err) {
      console.error('Failed to load theme settings:', err);
    } finally {
      setThemeLoading(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error('New password and confirmation do not match.');
      return;
    }

    setSaving(true);
    try {
      await authService.changePassword({ currentPassword, newPassword });
      toast.success('Admin password updated successfully.');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleColorChange = (field, value) => {
    const newTheme = { ...theme, [field]: value };
    setTheme(newTheme);
    // Live preview: apply to CSS variables immediately
    if (field === 'primaryColor') {
      document.documentElement.style.setProperty('--gold', value);
      document.documentElement.style.setProperty('--border-gold', hexToRgba(value, 0.35));
    } else if (field === 'secondaryColor') {
      document.documentElement.style.setProperty('--gold-soft', value);
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate file type
    if (!file.type.startsWith('image/')) {
      setImageError('Please select an image file.');
      return;
    }

    // Validate file size (max 2MB)
    if (file.size > 2 * 1024 * 1024) {
      setImageError('Image must be less than 2MB.');
      return;
    }

    setImageError('');
    const reader = new FileReader();
    reader.onload = (event) => {
      const dataUrl = event.target.result;
      setPreviewImage(dataUrl);
      setTheme((prev) => ({ ...prev, siteImage: dataUrl }));
    };
    reader.readAsDataURL(file);
  };

  const handleRemoveImage = () => {
    setPreviewImage(null);
    setTheme((prev) => ({ ...prev, siteImage: '' }));
  };

  const handleToggleImage = () => {
    setTheme((prev) => ({ ...prev, siteImageEnabled: !prev.siteImageEnabled }));
  };

  const handleSaveTheme = async () => {
    setThemeSaving(true);
    try {
      const payload = {
        primaryColor: theme.primaryColor,
        secondaryColor: theme.secondaryColor,
        siteImage: theme.siteImage,
        siteImageEnabled: theme.siteImageEnabled,
      };
      await settingsService.update(payload);
      toast.success('Theme settings saved successfully.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setThemeSaving(false);
    }
  };

  const handleResetTheme = async () => {
    if (!window.confirm('Reset all theme settings to defaults? This cannot be undone.')) return;

    setThemeSaving(true);
    try {
      await settingsService.reset();
      setTheme({
        primaryColor: DEFAULT_PRIMARY,
        secondaryColor: DEFAULT_SECONDARY,
        siteImage: '',
        siteImageEnabled: true,
      });
      // Apply defaults to CSS variables
      document.documentElement.style.setProperty('--gold', DEFAULT_PRIMARY);
      document.documentElement.style.setProperty('--border-gold', hexToRgba(DEFAULT_PRIMARY, 0.35));
      document.documentElement.style.setProperty('--gold-soft', DEFAULT_SECONDARY);
      toast.success('Theme settings reset to defaults.');
    } catch (err) {
      toast.error(getApiErrorMessage(err));
    } finally {
      setThemeSaving(false);
    }
  };

  // Helper: convert hex to rgba
  function hexToRgba(hex, alpha) {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  }

  return (
    <AdminLayout
      title="Security, AI & Theme Configuration"
      subtitle="Manage admin credentials, verify AI engine, and customize platform appearance"
    >
      <div className="dashboard-grid" style={{ gridTemplateColumns: '1fr' }}>
        {/* Security Section */}
        <div className="vip-card panel-card animate-enter">
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <KeyRound size={17} color="var(--gold)" />
              <h2 className="panel-title">Change Admin Password</h2>
            </div>
          </div>

          <form
            onSubmit={handlePasswordChange}
            style={{ display: 'flex', flexDirection: 'column', gap: 16 }}
          >
            <div className="form-field">
              <label className="form-label" htmlFor="settings-admin-username">
                Admin Username
              </label>
              <input
                id="settings-admin-username"
                type="text"
                className="form-input"
                value={admin?.username || 'admin'}
                disabled
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="current-password">
                Current Password
              </label>
              <input
                id="current-password"
                type="password"
                className="form-input"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="new-password">
                New Password (min 6 characters)
              </label>
              <input
                id="new-password"
                type="password"
                className="form-input"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>

            <div className="form-field">
              <label className="form-label" htmlFor="confirm-password">
                Confirm New Password
              </label>
              <input
                id="confirm-password"
                type="password"
                className="form-input"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner" /> : 'Update Admin Password'}
            </button>
          </form>
        </div>

        {/* AI Engine Status Section */}
        <div className="vip-card panel-card animate-enter" style={{ animationDelay: '40ms' }}>
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Sparkles size={17} color="var(--gold)" />
              <h2 className="panel-title">Backend AI Engine Status</h2>
            </div>
          </div>

          <div
            style={{
              padding: 16,
              borderRadius: 12,
              background: 'var(--obsidian)',
              border: `1px solid ${
                aiStatus?.configured ? 'rgba(198, 167, 106, 0.35)' : 'var(--border-dark)'
              }`,
              display: 'flex',
              alignItems: 'flex-start',
              gap: 12,
              marginBottom: 16,
            }}
          >
            {aiStatus?.configured ? (
              <CheckCircle2 size={19} color="var(--gold)" style={{ flexShrink: 0, marginTop: 2 }} />
            ) : (
              <AlertTriangle size={19} color="#eab308" style={{ flexShrink: 0, marginTop: 2 }} />
            )}
            <div>
              <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--ivory)' }}>
                {aiStatus?.configured
                  ? 'AI Review Generation Ready'
                  : 'AI API Key Not Configured'}
              </div>
              <div style={{ fontSize: 13.5, color: 'var(--warm-grey)', lineHeight: 1.55 }}>
                Active Provider: <strong>{aiStatus?.provider || 'gemini'}</strong> · Model:{' '}
                <strong>{aiStatus?.model || 'gemini-3.5-flash-lite'}</strong>
              </div>
            </div>
          </div>

          <p style={{ margin: 0, fontSize: 13.5, color: 'var(--warm-grey)', lineHeight: 1.65 }}>
            AI keys are stored exclusively on the backend in <code>server/.env</code> and are never
            exposed to browsers. To enable or switch providers, configure{' '}
            <code>AI_PROVIDER=gemini</code> with <code>GEMINI_API_KEY</code> (or{' '}
            <code>AI_PROVIDER=openai</code> with <code>OPENAI_API_KEY</code>) in{' '}
            <code>server/.env</code> and restart the backend server.
          </p>
        </div>

        {/* Theme Customization Section */}
        <div className="vip-card panel-card animate-enter" style={{ animationDelay: '80ms' }}>
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Palette size={17} color="var(--gold)" />
              <h2 className="panel-title">Theme & Appearance</h2>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleResetTheme}
                disabled={themeSaving}
              >
                <RotateCcw size={14} />
                <span>Reset to Defaults</span>
              </button>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={handleSaveTheme}
                disabled={themeSaving}
              >
                <Save size={14} />
                <span>{themeSaving ? 'Saving...' : 'Save Changes'}</span>
              </button>
            </div>
          </div>

          {themeLoading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: '40px 0' }}>
              <div className="spinner spinner-lg" />
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
              {/* Color Pickers */}
              <div className="form-grid-2">
                <div className="form-field">
                  <label className="form-label" htmlFor="primary-color">
                    Primary Color (Gold Accent)
                    <span style={{ fontWeight: 400, fontSize: 11, color: 'var(--muted-grey)', marginLeft: 8 }}>
                      Used for buttons, links, highlights, borders
                    </span>
                  </label>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
                    <div style={{ flex: 1 }}>
                      <input
                        id="primary-color"
                        type="color"
                        className="form-input"
                        value={theme.primaryColor}
                        onChange={(e) => handleColorChange('primaryColor', e.target.value)}
                        style={{ height: 48, padding: 4, borderRadius: 'var(--radius-sm)' }}
                        aria-label="Primary color picker"
                      />
                    </div>
                    <input
                      type="text"
                      className="form-input"
                      value={theme.primaryColor}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
                          handleColorChange('primaryColor', val);
                        }
                      }}
                      placeholder="#RRGGBB"
                      style={{ width: 110, textTransform: 'uppercase' }}
                      aria-label="Primary color HEX"
                    />
                  </div>
                  <div
                    style={{
                      height: 6,
                      borderRadius: 4,
                      background: `linear-gradient(90deg, ${theme.primaryColor}, ${hexToRgba(theme.primaryColor, 0.3)})`,
                      marginTop: 8,
                    }}
                    title="Live preview"
                  />
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="secondary-color">
                    Secondary Color (Soft Gold)
                    <span style={{ fontWeight: 400, fontSize: 11, color: 'var(--muted-grey)', marginLeft: 8 }}>
                      Used for secondary accents, badges, hover states
                    </span>
                  </label>
                  <div style={{ display: 'flex', gap: 12, alignItems: 'flex-end' }}>
                    <div style={{ flex: 1 }}>
                      <input
                        id="secondary-color"
                        type="color"
                        className="form-input"
                        value={theme.secondaryColor}
                        onChange={(e) => handleColorChange('secondaryColor', e.target.value)}
                        style={{ height: 48, padding: 4, borderRadius: 'var(--radius-sm)' }}
                        aria-label="Secondary color picker"
                      />
                    </div>
                    <input
                      type="text"
                      className="form-input"
                      value={theme.secondaryColor}
                      onChange={(e) => {
                        const val = e.target.value.trim();
                        if (/^#[0-9A-Fa-f]{6}$/.test(val)) {
                          handleColorChange('secondaryColor', val);
                        }
                      }}
                      placeholder="#RRGGBB"
                      style={{ width: 110, textTransform: 'uppercase' }}
                      aria-label="Secondary color HEX"
                    />
                  </div>
                  <div
                    style={{
                      height: 6,
                      borderRadius: 4,
                      background: `linear-gradient(90deg, ${theme.secondaryColor}, ${hexToRgba(theme.secondaryColor, 0.3)})`,
                      marginTop: 8,
                    }}
                    title="Live preview"
                  />
                </div>
              </div>

              {/* Preview Cards */}
              <div className="form-grid-2" style={{ marginTop: 8 }}>
                <div
                  className="vip-card"
                  style={{
                    padding: 16,
                    border: `1px solid ${hexToRgba(theme.primaryColor, 0.35)}`,
                    borderTopColor: theme.primaryColor,
                  }}
                >
                  <div style={{ fontWeight: 600, color: 'var(--ivory)', marginBottom: 8 }}>
                    Primary Color Preview
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-primary btn-sm" disabled>
                      Primary Button
                    </button>
                    <button className="btn btn-secondary btn-sm" disabled style={{ borderColor: theme.primaryColor, color: theme.primaryColor }}>
                      Secondary Button
                    </button>
                    <span className="badge" style={{ background: hexToRgba(theme.primaryColor, 0.15), borderColor: hexToRgba(theme.primaryColor, 0.4), color: theme.primaryColor }}>
                      Badge
                    </span>
                  </div>
                </div>

                <div
                  className="vip-card"
                  style={{
                    padding: 16,
                    border: `1px solid ${hexToRgba(theme.secondaryColor, 0.35)}`,
                    borderTopColor: theme.secondaryColor,
                  }}
                >
                  <div style={{ fontWeight: 600, color: 'var(--ivory)', marginBottom: 8 }}>
                    Secondary Color Preview
                  </div>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                    <button className="btn btn-secondary btn-sm" disabled style={{ background: hexToRgba(theme.secondaryColor, 0.12), borderColor: theme.secondaryColor, color: theme.secondaryColor }}>
                      Soft Button
                    </button>
                    <span className="badge badge-category" style={{ background: hexToRgba(theme.secondaryColor, 0.15), borderColor: hexToRgba(theme.secondaryColor, 0.4), color: theme.secondaryColor }}>
                      Category Badge
                    </span>
                    <span className="badge" style={{ background: hexToRgba(theme.secondaryColor, 0.1), borderColor: hexToRgba(theme.secondaryColor, 0.3), color: theme.secondaryColor }}>
                      Hover State
                    </span>
                  </div>
                </div>
              </div>

              {/* Site Image Management */}
              <div style={{ paddingTop: 8, borderTop: '1px solid var(--border-dark)', marginTop: 16 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 16 }}>
                  <Image size={17} color="var(--gold)" />
                  <h3 style={{ margin: 0, fontSize: 15, fontWeight: 600, color: 'var(--ivory)' }}>
                    Site Image / Logo
                  </h3>
                  <span style={{ fontSize: 11.5, color: 'var(--muted-grey)' }}>
                    (Optional — displayed on public review pages)
                  </span>
                </div>

                <div className="form-grid-2">
                  <div className="form-field">
                    <label className="form-label">Current Image</label>
                    <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
                      <div
                        style={{
                          width: 120,
                          height: 80,
                          borderRadius: 8,
                          border: '1px solid var(--border-dark)',
                          background: 'var(--obsidian)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                          position: 'relative',
                        }}
                      >
                        {theme.siteImage && theme.siteImageEnabled ? (
                          <img
                            src={theme.siteImage}
                            alt="Site image preview"
                            style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                          />
                        ) : (
                          <span style={{ color: 'var(--muted-grey)', fontSize: 12 }}>
                            No image set
                          </span>
                        )}
                        {!theme.siteImageEnabled && theme.siteImage && (
                          <div
                            style={{
                              position: 'absolute',
                              inset: 0,
                              background: 'rgba(16, 17, 20, 0.85)',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              color: 'var(--warning)',
                              fontSize: 11,
                              fontWeight: 600,
                            }}
                          >
                            DISABLED
                          </div>
                        )}
                      </div>

                      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                        <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                          <Upload size={13} />
                          <span>Upload / Replace</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={handleImageUpload}
                            style={{ display: 'none' }}
                          />
                        </label>

                        {theme.siteImage && (
                          <div style={{ display: 'flex', gap: 8 }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={handleToggleImage}
                              title={theme.siteImageEnabled ? 'Disable image' : 'Enable image'}
                            >
                              {theme.siteImageEnabled ? (
                                <>
                                  <EyeOff size={13} />
                                  <span>Disable</span>
                                </>
                              ) : (
                                <>
                                  <Eye size={13} />
                                  <span>Enable</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              className="btn btn-danger btn-sm"
                              onClick={handleRemoveImage}
                              title="Remove image permanently"
                            >
                              <X size={13} />
                              <span>Remove</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                    {imageError && (
                      <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--danger)' }}>
                        {imageError}
                      </p>
                    )}
                  </div>

                  <div className="form-field">
                    <label className="form-label">Image Settings</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                      <label className="toggle-card">
                        <div>
                          <div style={{ fontWeight: 500, color: 'var(--ivory)' }}>Display Site Image</div>
                          <div style={{ fontSize: 12, color: 'var(--muted-grey)' }}>
                            Show the uploaded image on public review pages
                          </div>
                        </div>
                        <label className="switch">
                          <input
                            type="checkbox"
                            checked={theme.siteImageEnabled}
                            onChange={handleToggleImage}
                          />
                          <span className="switch-slider" />
                        </label>
                      </label>

                      <div
                        style={{
                          padding: 12,
                          background: 'var(--obsidian)',
                          border: '1px solid var(--border-dark)',
                          borderRadius: 8,
                          fontSize: 12.5,
                          color: 'var(--warm-grey)',
                          lineHeight: 1.6,
                        }}
                      >
                        <strong style={{ color: 'var(--ivory)' }}>Recommendations:</strong>
                        <ul style={{ margin: '8px 0 0', paddingLeft: 20 }}>
                          <li>Aspect ratio: 16:9 or 4:3 works best</li>
                          <li>Max file size: 2MB (auto-compressed if larger)</li>
                          <li>Formats: JPG, PNG, WebP, SVG</li>
                          <li>Transparent backgrounds recommended for logos</li>
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </AdminLayout>
  );
}
