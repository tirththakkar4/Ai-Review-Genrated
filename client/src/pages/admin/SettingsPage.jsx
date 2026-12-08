import React, { useState } from 'react';
import { KeyRound, Sparkles, CheckCircle2, AlertTriangle } from 'lucide-react';
import AdminLayout from '../../admin/AdminLayout';
import { useAuth } from '../../components/AuthContext';
import { useToast } from '../../components/ToastContext';
import { authService } from '../../services/authService';
import { getApiErrorMessage } from '../../services/api';

export default function SettingsPage() {
  const { admin, aiStatus } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [saving, setSaving] = useState(false);
  const toast = useToast();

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

  return (
    <AdminLayout
      title="Security & AI Configuration"
      subtitle="Manage super administrator credentials and verify backend AI engine status"
    >
      <div className="dashboard-grid">
        <div className="vip-card panel-card">
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <KeyRound size={17} color="#C6A76A" />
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
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <span className="spinner" /> : 'Update Admin Password'}
            </button>
          </form>
        </div>

        <div className="vip-card panel-card">
          <div className="panel-header">
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <Sparkles size={17} color="#C6A76A" />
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
              <CheckCircle2 size={19} color="#C6A76A" style={{ flexShrink: 0, marginTop: 2 }} />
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
      </div>
    </AdminLayout>
  );
}
