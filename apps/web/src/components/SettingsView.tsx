'use client';

import React, { useEffect, useState } from 'react';
import { User, Lock, Shield, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { apiFetch, formatBytes, formatDate } from '@/lib/api';

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  STANDARD_USER: 'Member',
};

export function SettingsView() {
  const { user, refreshProfile, logout } = useAuth();
  const { notify } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [sessions, setSessions] = useState<any[]>([]);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

  useEffect(() => {
    setName(user?.name || '');
  }, [user?.name]);

  useEffect(() => {
    apiFetch<any[]>('/users/me/sessions').then(setSessions).catch(() => undefined);
    if (user?.avatarKey) {
      apiFetch<{ url: string }>('/users/me/avatar')
        .then((r) => setAvatarUrl(r.url))
        .catch(() => undefined);
    }
  }, [user?.avatarKey]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      await apiFetch('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      });
      await refreshProfile();
      notify('Profile updated', 'success');
    } catch (err: any) {
      notify(err.message || 'Update failed', 'error');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('avatar', file);
    setUploadingAvatar(true);
    try {
      await apiFetch('/users/me/avatar', { method: 'POST', body: form });
      await refreshProfile();
      notify('Profile picture updated', 'success');
    } catch (err: any) {
      notify(err.message || 'Avatar upload failed', 'error');
    } finally {
      setUploadingAvatar(false);
      e.target.value = '';
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassword(true);
    try {
      await apiFetch('/users/me/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      notify('Password updated successfully', 'success');
    } catch (err: any) {
      notify(err.message || 'Password change failed', 'error');
    } finally {
      setSavingPassword(false);
    }
  };

  const handleDeleteAccount = async () => {
    if (!confirm('Are you sure you want to permanently delete your account and all stored files?')) return;
    try {
      await apiFetch('/users/me', { method: 'DELETE' });
      notify('Account and files deleted', 'info');
      await logout();
    } catch (err: any) {
      notify(err.message || 'Account deletion failed', 'error');
    }
  };

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Account Settings</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Manage your profile, password, and active login sessions
        </p>
      </div>

      {/* Profile */}
      <div className="rounded-2xl border p-6 space-y-5" style={{ backgroundColor: 'var(--bg-surface)' }}>
        <div className="flex items-center gap-2 font-semibold text-base">
          <User className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          Profile Information
        </div>

        <div className="flex items-center gap-4">
          <div
            className="h-16 w-16 rounded-2xl border flex items-center justify-center overflow-hidden text-lg font-bold shrink-0"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt={user?.name} className="h-full w-full object-cover" />
            ) : (
              user?.name?.charAt(0).toUpperCase()
            )}
          </div>
          <div>
            <label
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer cv-icon-btn ${
                uploadingAvatar ? 'opacity-60 pointer-events-none' : ''
              }`}
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            >
              <Upload className="h-3.5 w-3.5" />
              {uploadingAvatar ? 'Uploading...' : 'Upload Picture'}
              <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
            </label>
            <p className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
              PNG, JPG, or WebP recommended
            </p>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              Full Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border text-sm transition-shadow"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              Email Address
            </label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full px-3 py-2 rounded-xl border text-sm opacity-70"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            />
          </div>
          <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t">
            <span className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              Role: <strong>{user?.role ? ROLE_LABELS[user.role] || user.role : '—'}</strong> &bull; Storage:{' '}
              {user?.quota ? `${formatBytes(user.quota.usedBytes)} / ${formatBytes(user.quota.limitBytes)}` : '—'}
            </span>
            <button
              type="submit"
              disabled={savingProfile}
              className="px-4 py-2 rounded-xl text-white text-sm font-medium hover:opacity-95 disabled:opacity-60 transition-opacity"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              {savingProfile ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Password */}
      <div className="rounded-2xl border p-6 space-y-4" style={{ backgroundColor: 'var(--bg-surface)' }}>
        <div className="flex items-center gap-2 font-semibold text-base">
          <Lock className="h-4 w-4" style={{ color: 'var(--accent-warm)' }} />
          Change Password
        </div>
        <form onSubmit={handleChangePassword} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              Current Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter current password"
              className="w-full px-3 py-2 rounded-xl border text-sm transition-shadow"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--text-secondary)' }}>
              New Password
            </label>
            <input
              type="password"
              required
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Min. 8 characters"
              className="w-full px-3 py-2 rounded-xl border text-sm transition-shadow"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div className="sm:col-span-2 flex justify-end pt-1">
            <button
              type="submit"
              disabled={savingPassword}
              className="px-4 py-2 rounded-xl border text-sm font-medium cv-icon-btn disabled:opacity-60"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            >
              {savingPassword ? 'Updating...' : 'Update Password'}
            </button>
          </div>
        </form>
      </div>

      {/* Active Sessions */}
      <div className="rounded-2xl border p-6 space-y-4" style={{ backgroundColor: 'var(--bg-surface)' }}>
        <div className="flex items-center gap-2 font-semibold text-base">
          <Shield className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          Active Login Sessions
        </div>
        {sessions.length === 0 ? (
          <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
            No active sessions found.
          </p>
        ) : (
          <div className="space-y-2">
            {sessions.map((s) => (
              <div
                key={s.id}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border text-xs cv-row-hover"
                style={{ backgroundColor: 'var(--bg-canvas)' }}
              >
                <div className="min-w-0">
                  <div className="font-medium truncate">{s.userAgent || 'API / Browser Session'}</div>
                  <div className="mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    IP: {s.ipAddress || 'local'} &bull; Created {formatDate(s.createdAt)}
                  </div>
                </div>
                <button
                  onClick={async () => {
                    await apiFetch(`/users/me/sessions/${s.id}`, { method: 'DELETE' });
                    setSessions((prev) => prev.filter((x) => x.id !== s.id));
                    notify('Session revoked', 'info');
                  }}
                  className="px-2.5 py-1.5 rounded-lg border text-xs font-medium shrink-0 cv-icon-btn"
                  style={{ color: 'var(--accent-danger)' }}
                >
                  Revoke
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Danger Zone */}
      <div
        className="rounded-2xl border p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        style={{ backgroundColor: 'var(--accent-danger-soft)', borderColor: 'var(--accent-danger)' }}
      >
        <div>
          <h3 className="font-semibold text-sm" style={{ color: 'var(--accent-danger)' }}>
            Delete Account & Data Cleanup
          </h3>
          <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Permanently remove your profile, folders, files, and encrypted objects from storage.
          </p>
        </div>
        <button
          onClick={handleDeleteAccount}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-semibold shrink-0 hover:opacity-90 transition-opacity"
          style={{ backgroundColor: 'var(--accent-danger)' }}
        >
          <Trash2 className="h-4 w-4" />
          Delete Account
        </button>
      </div>
    </div>
  );
}
