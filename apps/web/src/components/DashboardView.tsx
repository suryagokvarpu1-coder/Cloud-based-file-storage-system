'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  HardDrive,
  FileText,
  FolderOpen,
  Share2,
  Star,
  Trash2,
  Clock,
  Activity,
  AlertTriangle,
  RefreshCw,
} from 'lucide-react';
import { apiFetch, formatBytes, formatDate } from '@/lib/api';

const CATEGORY_COLORS: Record<string, string> = {
  DOCUMENT: '#1f6e4a',
  IMAGE: '#d96b27',
  VIDEO: '#9c4221',
  AUDIO: '#c88a1e',
  PDF: '#b83b2e',
  ARCHIVE: '#6d5d4b',
  SPREADSHEET: '#4a7c59',
  PRESENTATION: '#b5651d',
  OTHER: '#8c857b',
};

function formatCategory(cat: string): string {
  if (!cat) return 'Other';
  if (cat === 'PDF') return 'PDF';
  return cat.charAt(0) + cat.slice(1).toLowerCase();
}

export function DashboardView({ onNavigate }: { onNavigate: (tab: string) => void }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDashboard = useCallback(() => {
    setLoading(true);
    setError(null);
    apiFetch('/analytics/dashboard')
      .then(setData)
      .catch((err: any) => setError(err?.message || 'Unable to load dashboard analytics.'))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-28 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }} />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-28 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }} />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="h-72 rounded-2xl border lg:col-span-2" style={{ backgroundColor: 'var(--bg-surface)' }} />
          <div className="h-72 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }} />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div
        className="rounded-2xl border p-10 text-center space-y-3"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        <AlertTriangle className="h-8 w-8 mx-auto" style={{ color: 'var(--accent-warm)' }} />
        <p className="text-sm font-semibold">Couldn&apos;t load dashboard</p>
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          {error || 'Please try again in a moment.'}
        </p>
        <button
          onClick={loadDashboard}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-xs font-medium hover:opacity-95"
          style={{ backgroundColor: 'var(--accent-primary)' }}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Retry
        </button>
      </div>
    );
  }

  const { storage, counts, categoryBreakdown, recentUploads, recentlyAccessed, recentActivity } = data;
  const totalCategoryBytes = categoryBreakdown.reduce((acc: number, c: any) => acc + Number(c.bytes), 0);
  const isNearQuota = storage.usagePct >= storage.warningThresholdPct;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Dashboard</h1>
        <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          Overview of your encrypted storage, files, and recent activity
        </p>
      </div>

      {isNearQuota && (
        <div
          className="flex items-center gap-3 p-4 rounded-2xl border"
          style={{ backgroundColor: 'var(--accent-warm-soft)', borderColor: 'var(--accent-warm)' }}
        >
          <AlertTriangle className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-warm)' }} />
          <div className="text-sm">
            <strong>Storage Quota Warning:</strong> You have used {storage.usagePct.toFixed(1)}% of your
            allocated storage ({formatBytes(storage.usedBytes)} / {formatBytes(storage.limitBytes)}).
          </div>
        </div>
      )}

      {/* Storage Overview Banner */}
      <div className="rounded-2xl border p-6" style={{ backgroundColor: 'var(--bg-surface)' }}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div className="flex items-center gap-3">
            <div
              className="h-11 w-11 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
            >
              <HardDrive className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-semibold text-base">Cloud Storage Allocation</h2>
              <p className="text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                {formatBytes(storage.usedBytes)} used of {formatBytes(storage.limitBytes)} ({formatBytes(storage.availableBytes)} available)
              </p>
            </div>
          </div>
          <div className="sm:text-right">
            <span className="text-2xl font-bold tabular-nums">{storage.usagePct.toFixed(1)}%</span>
            <span className="block text-xs" style={{ color: 'var(--text-muted)' }}>
              Capacity Used
            </span>
          </div>
        </div>
        <div className="h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${Math.min(100, Math.max(storage.usagePct, storage.usedBytes > 0 ? 1 : 0))}%`,
              backgroundColor: isNearQuota ? 'var(--accent-warm)' : 'var(--accent-primary)',
            }}
          />
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          {
            label: 'Total Files',
            value: counts.totalFiles,
            icon: FileText,
            tab: 'drive',
            color: 'var(--accent-primary)',
            bg: 'var(--accent-primary-soft)',
          },
          {
            label: 'Folders',
            value: counts.totalFolders,
            icon: FolderOpen,
            tab: 'drive',
            color: 'var(--accent-amber)',
            bg: 'var(--bg-subtle)',
          },
          {
            label: 'Shared Items',
            value: counts.sharedFiles,
            icon: Share2,
            tab: 'shared-by-me',
            color: 'var(--accent-warm)',
            bg: 'var(--accent-warm-soft)',
          },
          {
            label: 'Starred',
            value: counts.starredFiles,
            icon: Star,
            tab: 'starred',
            color: 'var(--accent-amber)',
            bg: 'var(--bg-subtle)',
          },
          {
            label: 'In Trash',
            value: counts.trashedFiles,
            icon: Trash2,
            tab: 'trash',
            color: 'var(--accent-danger)',
            bg: 'var(--accent-danger-soft)',
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <button
              key={kpi.label}
              onClick={() => onNavigate(kpi.tab)}
              className="text-left p-5 rounded-2xl border transition-all duration-150 hover:shadow-sm hover:-translate-y-0.5"
              style={{ backgroundColor: 'var(--bg-surface)' }}
            >
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  {kpi.label}
                </span>
                <span
                  className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: kpi.bg, color: kpi.color }}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
              </div>
              <div className="text-2xl font-bold tabular-nums">{kpi.value}</div>
            </button>
          );
        })}
      </div>

      {/* Category Breakdown & Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 rounded-2xl border p-6" style={{ backgroundColor: 'var(--bg-surface)' }}>
          <h3 className="font-semibold text-base mb-1">Storage by File Category</h3>
          <p className="text-xs mb-5" style={{ color: 'var(--text-secondary)' }}>
            Distribution across documents, media, archives, and spreadsheets
          </p>

          {categoryBreakdown.length === 0 ? (
            <div className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              Upload files to see interactive storage analytics by category.
            </div>
          ) : (
            <div className="space-y-4">
              {categoryBreakdown.map((cat: any) => {
                const bytes = Number(cat.bytes);
                const pct = totalCategoryBytes > 0 ? (bytes / totalCategoryBytes) * 100 : 0;
                const color = CATEGORY_COLORS[cat.category] || '#8c857b';
                return (
                  <div key={cat.category} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs gap-2">
                      <div className="flex items-center gap-2 font-medium min-w-0">
                        <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
                        <span>{formatCategory(cat.category)}</span>
                        <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          ({cat.count} {cat.count === 1 ? 'file' : 'files'})
                        </span>
                      </div>
                      <span className="font-mono tabular-nums shrink-0">
                        {formatBytes(bytes)} ({pct.toFixed(1)}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Recent Activity */}
        <div className="rounded-2xl border p-6" style={{ backgroundColor: 'var(--bg-surface)' }}>
          <div className="flex items-center gap-2 mb-4">
            <Activity className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <h3 className="font-semibold text-base">Recent Activity</h3>
          </div>
          {recentActivity.length === 0 ? (
            <p className="text-sm py-8 text-center" style={{ color: 'var(--text-muted)' }}>
              No activity recorded yet.
            </p>
          ) : (
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {recentActivity.map((act: any) => (
                <div key={act.id} className="flex items-start justify-between gap-2 pb-3 border-b last:border-b-0 last:pb-0">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{act.action.replace(/_/g, ' ')}</div>
                    {act.targetName && (
                      <div className="text-xs truncate mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {act.targetName}
                      </div>
                    )}
                  </div>
                  <span className="text-[11px] shrink-0 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {formatDate(act.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Uploads & Recently Accessed */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl border p-6" style={{ backgroundColor: 'var(--bg-surface)' }}>
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4" style={{ color: 'var(--accent-warm)' }} />
              <h3 className="font-semibold text-base">Recent Uploads</h3>
            </div>
            <button
              onClick={() => onNavigate('recent')}
              className="text-xs font-medium hover:underline"
              style={{ color: 'var(--accent-primary)' }}
            >
              View all
            </button>
          </div>
          {recentUploads.length === 0 ? (
            <p className="text-sm py-6 text-center" style={{ color: 'var(--text-muted)' }}>
              No recent uploads.
            </p>
          ) : (
            <div className="space-y-2">
              {recentUploads.map((f: any) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl cv-row-hover"
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent-warm)' }}
                    >
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{f.name}</div>
                      <div className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {formatCategory(f.category)} &bull; {formatBytes(f.sizeBytes)}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs shrink-0 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {formatDate(f.createdAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border p-6" style={{ backgroundColor: 'var(--bg-surface)' }}>
          <div className="flex items-center gap-2 mb-4">
            <FileText className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <h3 className="font-semibold text-base">Recently Accessed</h3>
          </div>
          {recentlyAccessed.length === 0 ? (
            <p className="text-sm py-6 text-center" style={{ color: 'var(--text-muted)' }}>
              Files you preview or download will appear here.
            </p>
          ) : (
            <div className="space-y-2">
              {recentlyAccessed.map((f: any) => (
                <div
                  key={f.id}
                  className="flex items-center justify-between gap-3 p-3 rounded-xl cv-row-hover"
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="h-8 w-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)' }}
                    >
                      <FileText className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{f.name}</div>
                      <div className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {formatBytes(f.sizeBytes)}
                      </div>
                    </div>
                  </div>
                  <span className="text-xs shrink-0 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {formatDate(f.lastAccessedAt)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
