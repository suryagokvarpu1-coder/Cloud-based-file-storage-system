'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { ShieldAlert, Users, Activity, HardDrive, Link2, CheckCircle, Trash2 } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useToast } from '@/context/toast-context';
import { apiFetch, formatBytes, formatDate } from '@/lib/api';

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
    return <div className="p-8 text-sm">Loading administrative telemetry...</div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Administration & Governance</h2>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            System health: <strong style={{ color: 'var(--accent-primary)' }}>{overview?.health?.status}</strong> &bull;
            Storage driver: <strong>{overview?.storage?.driver}</strong> &bull;
            Uptime: {overview?.health?.uptimeSeconds}s
          </p>
        </div>
      </div>

      {/* System KPIs */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }}>
            <div className="flex items-center justify-between text-xs mb-2" style={{ color: 'var(--text-secondary)' }}>
              <span>Total Users</span>
              <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            </div>
            <div className="text-2xl font-bold">{overview.users.total}</div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              {overview.users.active} active &bull; {overview.users.suspended} suspended
            </div>
          </div>
          <div className="p-4 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }}>
            <div className="flex items-center justify-between text-xs mb-2" style={{ color: 'var(--text-secondary)' }}>
              <span>System Storage</span>
              <HardDrive className="h-4 w-4" style={{ color: 'var(--accent-warm)' }} />
            </div>
            <div className="text-2xl font-bold">{formatBytes(overview.storage.totalUsedBytes)}</div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              of {formatBytes(overview.storage.totalAllocatedBytes)} allocated
            </div>
          </div>
          <div className="p-4 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }}>
            <div className="flex items-center justify-between text-xs mb-2" style={{ color: 'var(--text-secondary)' }}>
              <span>Flagged / Reported</span>
              <ShieldAlert className="h-4 w-4" style={{ color: 'var(--accent-danger)' }} />
            </div>
            <div className="text-2xl font-bold">{overview.files.reported}</div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
              {overview.files.total} total files
            </div>
          </div>
          <div className="p-4 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }}>
            <div className="flex items-center justify-between text-xs mb-2" style={{ color: 'var(--text-secondary)' }}>
              <span>Active Share Links</span>
              <Link2 className="h-4 w-4" style={{ color: 'var(--accent-amber)' }} />
            </div>
            <div className="text-2xl font-bold">{overview.sharing.activeLinks}</div>
          </div>
        </div>
      )}

      {/* Sub-tabs */}
      <div className="flex gap-2 border-b pb-2 overflow-x-auto">
        {[
          { id: 'users', label: 'Users & Quotas' },
          { id: 'moderation', label: `Moderation (${reported.length})` },
          { id: 'audit', label: 'Audit Logs' },
          { id: 'shares', label: 'Sharing Monitor' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id as any)}
            className="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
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
          <table className="w-full text-xs">
            <thead className="border-b" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
              <tr>
                <th className="p-3 text-left">User</th>
                <th className="p-3 text-left">Role</th>
                <th className="p-3 text-left">Status</th>
                <th className="p-3 text-left">Storage Used</th>
                <th className="p-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3">
                    <div className="font-semibold">{u.name}</div>
                    <div style={{ color: 'var(--text-muted)' }}>{u.email}</div>
                  </td>
                  <td className="p-3">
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
                        className="px-2 py-1 rounded-lg border"
                        style={{ backgroundColor: 'var(--bg-canvas)' }}
                      >
                        <option value="STANDARD_USER">STANDARD_USER</option>
                        <option value="ADMIN">ADMIN</option>
                        <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                      </select>
                    ) : (
                      <span className="font-medium">{u.role.name}</span>
                    )}
                  </td>
                  <td className="p-3">
                    <span
                      className="px-2 py-0.5 rounded-full font-semibold"
                      style={{
                        backgroundColor:
                          u.status === 'ACTIVE' ? 'var(--accent-primary-soft)' : 'var(--accent-danger-soft)',
                        color: u.status === 'ACTIVE' ? 'var(--accent-primary)' : 'var(--accent-danger)',
                      }}
                    >
                      {u.status}
                    </span>
                  </td>
                  <td className="p-3 font-mono">
                    {u.quota ? `${formatBytes(u.quota.usedBytes)} / ${formatBytes(u.quota.limitBytes)}` : '—'}
                  </td>
                  <td className="p-3 text-right space-x-2">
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
                      className="px-2.5 py-1 rounded-lg border cursor-pointer"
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
                        className="px-2.5 py-1 rounded-lg border cursor-pointer"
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
              <div key={f.id} className="p-4 flex items-center justify-between gap-4">
                <div>
                  <div className="font-semibold text-sm">{f.name}</div>
                  <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    Owner: {f.owner?.email} &bull; Reason: {f.reportReason || f.scanReport}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      await apiFetch(`/admin/reported-files/${f.id}/resolve`, {
                        method: 'POST',
                        body: JSON.stringify({ action: 'dismiss' }),
                      });
                      notify('Report dismissed', 'success');
                      loadAll();
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border text-xs cursor-pointer"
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
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-white text-xs cursor-pointer"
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
          <table className="w-full text-xs">
            <thead className="border-b" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              <tr>
                <th className="p-3 text-left">Action</th>
                <th className="p-3 text-left">Actor</th>
                <th className="p-3 text-left">Target</th>
                <th className="p-3 text-left">Timestamp</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {logs.map((l) => (
                <tr key={l.id}>
                  <td className="p-3 font-mono font-medium">{l.action}</td>
                  <td className="p-3">{l.user?.email || 'system'}</td>
                  <td className="p-3">{l.targetName || l.targetId || '—'}</td>
                  <td className="p-3">{formatDate(l.createdAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Shares Monitor Tab */}
      {tab === 'shares' && (
        <div className="rounded-2xl border overflow-x-auto" style={{ backgroundColor: 'var(--bg-surface)' }}>
          <table className="w-full text-xs">
            <thead className="border-b" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              <tr>
                <th className="p-3 text-left">Resource</th>
                <th className="p-3 text-left">Creator</th>
                <th className="p-3 text-left">Permission</th>
                <th className="p-3 text-left">Views / Downloads</th>
                <th className="p-3 text-left">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {shares.map((s) => (
                <tr key={s.id}>
                  <td className="p-3 font-medium">{s.file?.name || s.folder?.name || '—'}</td>
                  <td className="p-3">{s.createdBy?.email}</td>
                  <td className="p-3">{s.permission}</td>
                  <td className="p-3">{s.accessCount} / {s.downloadCount}</td>
                  <td className="p-3">{s.isRevoked ? 'REVOKED' : 'ACTIVE'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
