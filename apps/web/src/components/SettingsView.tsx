'use client';

import React, { useEffect, useState } from 'react';
import { User, Lock, Shield, Trash2, Upload } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { apiFetch, formatBytes, formatDate } from '@/lib/api';

export function SettingsView() {
  const { user, refreshProfile, logout } = useAuth();
  const { notify } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [sessions, setSessions] = useState<any[]>([]);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);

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
    try {
      await apiFetch('/users/me', {
        method: 'PATCH',
        body: JSON.stringify({ name }),
      });
      await refreshProfile();
      notify('Profile updated', 'success');
    } catch (err: any) {
      notify(err.message || 'Update failed', 'error');
    }
  };

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('avatar', file);
    try {
      await apiFetch('/users/me/avatar', { method: 'POST', body: form });
      await refreshProfile();
      notify('Profile picture updated', 'success');
    } catch (err: any) {
      notify(err.message || 'Avatar upload failed', 'error');
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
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
      <h2 className="text-xl font-bold tracking-tight">Account Settings</h2>

      {/* Profile */}
      <div className="rounded-2xl border p-6 space-y-5" style={{ backgroundColor: 'var(--bg-surface)' }}>
        <div className="flex items-center gap-2 font-semibold text-base">
          <User className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          Profile Information
        </div>

        <div className="flex items-center gap-4">
          <div
            className="h-16 w-16 rounded-2xl border flex items-center justify-center overflow-hidden text-lg font-bold"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            {avatarUrl ? (
              <img src={avatarUrl} alt={user?.name} className="h-full w-full object-cover" />
            ) : (
              user?.name?.charAt(0).toUpperCase()
            )}
          </div>
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-xs font-medium cursor-pointer hover:opacity-80">
            <Upload className="h-3.5 w-3.5" />
            Upload Picture
            <input type="file" accept="image/*" className="hidden" onChange={handleAvatarUpload} />
          </label>
        </div>

        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Full Name</label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Email Address</label>
            <input
              type="email"
              disabled
              value={user?.email || ''}
              className="w-full px-3 py-2 rounded-xl border text-sm opacity-70"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between pt-2">
            <span className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Role: <strong>{user?.role}</strong> &bull; Storage:{' '}
              {user?.quota ? `${formatBytes(user.quota.usedBytes)} / ${formatBytes(user.quota.limitBytes)}` : '—'}
            </span>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl text-white text-sm font-medium cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              Save Changes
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
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Current password"
            className="px-3 py-2 rounded-xl border text-sm"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          />
          <input
            type="password"
            required
            minLength={8}
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="New password (min 8 chars)"
            className="px-3 py-2 rounded-xl border text-sm"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          />
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              className="px-4 py-2 rounded-xl border text-sm font-medium cursor-pointer"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              Update Password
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
        <div className="space-y-2">
          {sessions.map((s) => (
            <div key={s.id} className="flex items-center justify-between p-3 rounded-xl border text-xs">
              <div>
                <div className="font-medium truncate max-w-md">{s.userAgent || 'API / Browser Session'}</div>
                <div style={{ color: 'var(--text-muted)' }}>
                  IP: {s.ipAddress || 'local'} &bull; Created {formatDate(s.createdAt)}
                </div>
              </div>
              <button
                onClick={async () => {
                  await apiFetch(`/users/me/sessions/${s.id}`, { method: 'DELETE' });
                  setSessions((prev) => prev.filter((x) => x.id !== s.id));
                  notify('Session revoked', 'info');
                }}
                className="px-2.5 py-1 rounded-lg border text-xs cursor-pointer"
                style={{ color: 'var(--accent-danger)' }}
              >
                Revoke
              </button>
            </div>
          ))}
        </div>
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
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            Permanently remove your profile, folders, files, and encrypted objects from storage.
          </p>
        </div>
        <button
          onClick={handleDeleteAccount}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-semibold shrink-0 cursor-pointer"
          style={{ backgroundColor: 'var(--accent-danger)' }}
        >
          <Trash2 className="h-4 w-4" />
          Delete Account
        </button>
      </div>
    </div>
  );
}
