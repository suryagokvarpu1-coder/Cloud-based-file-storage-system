'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, Users, HardDrive, Link2, CheckCircle, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { apiFetch, formatBytes, formatDate } from '@/lib/api';

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  STANDARD_USER: 'Member',
};

export function AdminView() {
  const { user } = useAuth();
  const { notify } = useToast();

  const [tab, setTab] = useState<'users' | 'moderation' | 'audit' | 'shares'>('users');
  const [overview, setOverview] = useState<any>(null);
  const [users, setUsers] = useState<any[]>([]);
  const [reported, setReported] = useState<any[]>([]);
  const [logs, setLogs] = useState<any[]>([]);
  const [shares, setShares] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ov, us, rep, lg, sh] = await Promise.all([
        apiFetch('/admin/overview'),
        apiFetch<{ items: any[] }>('/admin/users?limit=50'),
        apiFetch<any[]>('/admin/reported-files'),
        apiFetch<{ items: any[] }>('/admin/audit-logs?limit=50'),
        apiFetch<any[]>('/admin/shares'),
      ]);
      setOverview(ov);
      setUsers(us.items || []);
      setReported(rep || []);
      setLogs(lg.items || []);
      setShares(sh || []);
    } catch (err: any) {
      notify(err.message || 'Failed to load admin console', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  if (loading && !overview) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-12 w-72 rounded-xl" style={{ backgroundColor: 'var(--bg-subtle)' }} />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-24 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }} />
          ))}
        </div>
        <div className="h-64 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Administration & Governance</h1>
        <p className="text-xs mt-0.5 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
          System health:{' '}
          <strong style={{ color: 'var(--accent-primary)' }}>{overview?.health?.status || '—'}</strong> &bull;
          Storage driver: <strong>{overview?.storage?.driver || '—'}</strong> &bull;
          Uptime: {overview?.health?.uptimeSeconds ?? 0}s
        </p>
      </div>

      {/* System KPIs */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }}>
            <div className="flex items-center justify-between text-xs mb-2" style={{ color: 'var(--text-secondary)' }}>
              <span>Total Users</span>
              <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            </div>
            <div className="text-2xl font-bold tabular-nums">{overview.users.total}</div>
            <div className="text-[11px] mt-1 tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {overview.users.active} active &bull; {overview.users.suspended} suspended
            </div>
          </div>
          <div className="p-4 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }}>
            <div className="flex items-center justify-between text-xs mb-2" style={{ color: 'var(--text-secondary)' }}>
              <span>System Storage</span>
              <HardDrive className="h-4 w-4" style={{ color: 'var(--accent-warm)' }} />
            </div>
            <div className="text-2xl font-bold tabular-nums">{formatBytes(overview.storage.totalUsedBytes)}</div>
            <div className="text-[11px] mt-1 tabular-nums" style={{ color: 'var(--text-muted)' }}>
              of {formatBytes(overview.storage.totalAllocatedBytes)} allocated
            </div>
          </div>
          <div className="p-4 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }}>
            <div className="flex items-center justify-between text-xs mb-2" style={{ color: 'var(--text-secondary)' }}>
              <span>Flagged / Reported</span>
              <ShieldAlert className="h-4 w-4" style={{ color: 'var(--accent-danger)' }} />
            </div>
            <div className="text-2xl font-bold tabular-nums">{overview.files.reported}</div>
            <div className="text-[11px] mt-1 tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {overview.files.total} total files
            </div>
          </div>
          <div className="p-4 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }}>
            <div className="flex items-center justify-between text-xs mb-2" style={{ color: 'var(--text-secondary)' }}>
              <span>Active Share Links</span>
              <Link2 className="h-4 w-4" style={{ color: 'var(--accent-amber)' }} />
            </div>
            <div className="text-2xl font-bold tabular-nums">{overview.sharing.activeLinks}</div>
          </div>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex gap-2 border-b pb-3 overflow-x-auto">
        {[
          { id: 'users', label: 'Users & Quotas' },
          { id: 'moderation', label: `Moderation (${reported.length})` },
          { id: 'audit', label: 'Audit Logs' },
          { id: 'shares', label: 'Sharing Monitor' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className="px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors"
            style={{
              backgroundColor: tab === t.id ? 'var(--accent-primary)' : 'var(--bg-subtle)',
              color: tab === t.id ? '#fff' : 'var(--text-primary)',
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Users Tab */}
      {tab === 'users' && (
        <div className="rounded-2xl border overflow-x-auto" style={{ backgroundColor: 'var(--bg-surface)' }}>
          {users.length === 0 ? (
            <div className="p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              No users found.
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
                <tr>
                  <th className="p-3.5 text-left font-semibold">User</th>
                  <th className="p-3.5 text-left font-semibold">Role</th>
                  <th className="p-3.5 text-left font-semibold">Status</th>
                  <th className="p-3.5 text-left font-semibold">Storage Used</th>
                  <th className="p-3.5 text-right font-semibold">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {users.map((u) => (
                  <tr key={u.id} className="cv-row-hover">
                    <td className="p-3.5">
                      <div className="font-semibold">{u.name}</div>
                      <div className="mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {u.email}
                      </div>
                    </td>
                    <td className="p-3.5">
                      {user?.role === 'SUPER_ADMIN' && u.id !== user.id ? (
                        <select
                          value={u.role.name}
                          onChange={async (e) => {
                            await apiFetch(`/admin/users/${u.id}/role`, {
                              method: 'PATCH',
                              body: JSON.stringify({ role: e.target.value }),
                            });
                            notify('Role updated', 'success');
                            loadAll();
                          }}
                          className="px-2.5 py-1 rounded-lg border text-xs"
                          style={{ backgroundColor: 'var(--bg-canvas)' }}
                        >
                          <option value="STANDARD_USER">Member</option>
                          <option value="ADMIN">Admin</option>
                          <option value="SUPER_ADMIN">Super Admin</option>
                        </select>
                      ) : (
                        <span className="font-medium">{ROLE_LABELS[u.role.name] || u.role.name}</span>
                      )}
                    </td>
                    <td className="p-3.5">
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                        style={{
                          backgroundColor:
                            u.status === 'ACTIVE' ? 'var(--accent-primary-soft)' : 'var(--accent-danger-soft)',
                          color: u.status === 'ACTIVE' ? 'var(--accent-primary)' : 'var(--accent-danger)',
                        }}
                      >
                        {u.status}
                      </span>
                    </td>
                    <td className="p-3.5 font-mono tabular-nums whitespace-nowrap">
                      {u.quota ? `${formatBytes(u.quota.usedBytes)} / ${formatBytes(u.quota.limitBytes)}` : '—'}
                    </td>
                    <td className="p-3.5 text-right whitespace-nowrap space-x-2">
                      <button
                        onClick={async () => {
                          const gb = prompt('New quota limit in GB:', '10');
                          if (!gb || Number.isNaN(Number(gb))) return;
                          const bytes = BigInt(Math.round(Number(gb) * 1024 * 1024 * 1024)).toString();
                          await apiFetch(`/admin/users/${u.id}/quota`, {
                            method: 'PATCH',
                            body: JSON.stringify({ limitBytes: bytes }),
                          });
                          notify('Quota updated', 'success');
                          loadAll();
                        }}
                        className="px-2.5 py-1 rounded-lg border cv-icon-btn"
                      >
                        Set Quota
                      </button>
                      {u.id !== user?.id && u.role.name !== 'SUPER_ADMIN' && (
                        <button
                          onClick={async () => {
                            const next = u.status === 'ACTIVE' ? 'SUSPENDED' : 'ACTIVE';
                            await apiFetch(`/admin/users/${u.id}/status`, {
                              method: 'PATCH',
                              body: JSON.stringify({ status: next }),
                            });
                            notify(`User status set to ${next}`, 'info');
                            loadAll();
                          }}
                          className="px-2.5 py-1 rounded-lg border cv-icon-btn"
                          style={{ color: u.status === 'ACTIVE' ? 'var(--accent-danger)' : 'var(--accent-primary)' }}
                        >
                          {u.status === 'ACTIVE' ? 'Suspend' : 'Activate'}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Moderation Tab */}
      {tab === 'moderation' && (
        <div className="rounded-2xl border divide-y" style={{ backgroundColor: 'var(--bg-surface)' }}>
          {reported.length === 0 ? (
            <div className="p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              No reported or malware-flagged files pending review.
            </div>
          ) : (
            reported.map((f) => (
              <div key={f.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="min-w-0">
                  <div className="font-semibold text-sm truncate">{f.name}</div>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    Owner: {f.owner?.email} &bull; Reason: {f.reportReason || f.scanReport}
                  </div>
                </div>
                <div className="flex gap-2 shrink-0">
                  <button
                    onClick={async () => {
                      await apiFetch(`/admin/reported-files/${f.id}/resolve`, {
                        method: 'POST',
                        body: JSON.stringify({ action: 'dismiss' }),
                      });
                      notify('Report dismissed', 'success');
                      loadAll();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium cv-icon-btn"
                  >
                    <CheckCircle className="h-3.5 w-3.5" /> Dismiss
                  </button>
                  <button
                    onClick={async () => {
                      await apiFetch(`/admin/reported-files/${f.id}/resolve`, {
                        method: 'POST',
                        body: JSON.stringify({ action: 'delete' }),
                      });
                      notify('File permanently removed', 'info');
                      loadAll();
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-white text-xs font-medium hover:opacity-90"
                    style={{ backgroundColor: 'var(--accent-danger)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Remove File
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Audit Logs Tab */}
      {tab === 'audit' && (
        <div className="rounded-2xl border overflow-x-auto" style={{ backgroundColor: 'var(--bg-surface)' }}>
          {logs.length === 0 ? (
            <div className="p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              No audit log entries recorded yet.
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
                <tr>
                  <th className="p-3.5 text-left font-semibold">Action</th>
                  <th className="p-3.5 text-left font-semibold">Actor</th>
                  <th className="p-3.5 text-left font-semibold">Target</th>
                  <th className="p-3.5 text-left font-semibold">Timestamp</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {logs.map((l) => (
                  <tr key={l.id} className="cv-row-hover">
                    <td className="p-3.5 font-mono font-medium">{l.action}</td>
                    <td className="p-3.5">{l.user?.email || 'system'}</td>
                    <td className="p-3.5">{l.targetName || l.targetId || '—'}</td>
                    <td className="p-3.5 tabular-nums whitespace-nowrap">{formatDate(l.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Shares Monitor Tab */}
      {tab === 'shares' && (
        <div className="rounded-2xl border overflow-x-auto" style={{ backgroundColor: 'var(--bg-surface)' }}>
          {shares.length === 0 ? (
            <div className="p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              No share links created yet.
            </div>
          ) : (
            <table className="w-full text-xs">
              <thead className="border-b" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
                <tr>
                  <th className="p-3.5 text-left font-semibold">Resource</th>
                  <th className="p-3.5 text-left font-semibold">Creator</th>
                  <th className="p-3.5 text-left font-semibold">Permission</th>
                  <th className="p-3.5 text-left font-semibold">Views / Downloads</th>
                  <th className="p-3.5 text-left font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {shares.map((s) => (
                  <tr key={s.id} className="cv-row-hover">
                    <td className="p-3.5 font-medium">{s.file?.name || s.folder?.name || '—'}</td>
                    <td className="p-3.5">{s.createdBy?.email}</td>
                    <td className="p-3.5">{s.permission}</td>
                    <td className="p-3.5 tabular-nums">
                      {s.accessCount} / {s.downloadCount}
                    </td>
                    <td className="p-3.5">
                      <span
                        className="px-2 py-0.5 rounded-full text-[11px] font-semibold"
                        style={{
                          backgroundColor: s.isRevoked ? 'var(--accent-danger-soft)' : 'var(--accent-primary-soft)',
                          color: s.isRevoked ? 'var(--accent-danger)' : 'var(--accent-primary)',
                        }}
                      >
                        {s.isRevoked ? 'REVOKED' : 'ACTIVE'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
