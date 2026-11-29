'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Lock, Download, Eye, FileText, Folder as FolderIcon } from 'lucide-react';
import { CedarVaultLogo } from '@/components/CedarVaultLogo';
import { apiFetch, formatBytes } from '@/lib/api';

export function SharePageContent() {
  const params = useParams<{ token: string }>();
  const token = params?.token;

  const [info, setInfo] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [accessData, setAccessData] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!token) return;
    apiFetch(`/shares/public/${token}`)
      .then(setInfo)
      .catch((err) => setError(err.message || 'Shared link is unavailable'));
  }, [token]);

  const handleAccess = async (disposition: 'inline' | 'attachment') => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<any>(`/shares/public/${token}/access`, {
        method: 'POST',
        body: JSON.stringify({ password: password || undefined }),
      });
      setAccessData(res);
      const url = disposition === 'attachment' ? res.downloadUrl : res.previewUrl;
      if (url) {
        window.open(url, '_blank');
      }
    } catch (err: any) {
      setError(err.message || 'Failed to access resource');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <div
        className="w-full max-w-lg rounded-2xl border p-8 space-y-6 shadow-sm"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        <CedarVaultLogo
          size="sm"
          title="CedarVault Shared Resource"
          subtitle="Secure End-to-End Signed Access"
        />

        {error && (
          <div
            className="p-4 rounded-xl border text-sm"
            style={{ backgroundColor: 'var(--accent-danger-soft)', borderColor: 'var(--accent-danger)', color: 'var(--accent-danger)' }}
          >
            {error}
          </div>
        )}

        {!info && !error && (
          <div className="py-8 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
            Loading shared resource details...
          </div>
        )}

        {info && (
          <div className="space-y-5">
            <div
              className="p-4 rounded-xl border flex items-center gap-3"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <div
                className="h-10 w-10 rounded-lg flex items-center justify-center"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                {info.targetType === 'FOLDER' ? (
                  <FolderIcon className="h-5 w-5" style={{ color: 'var(--accent-warm)' }} />
                ) : (
                  <FileText className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm truncate">{info.name}</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {info.targetType === 'FOLDER'
                    ? 'Shared Folder'
                    : `${formatBytes(info.sizeBytes || 0)} • ${info.mimeType || 'File'}`}
                </div>
              </div>
            </div>

            {info.hasPassword && !accessData && (
              <div className="space-y-1.5">
                <label className="block text-xs font-medium">Password Protected</label>
                <div className="relative">
                  <Lock className="h-4 w-4 absolute left-3 top-3 opacity-50" />
                  <input
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter passphrase"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm focus:outline-none"
                    style={{ backgroundColor: 'var(--bg-canvas)' }}
                  />
                </div>
              </div>
            )}

            {info.expiresAt && (
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Link expires: {new Date(info.expiresAt).toLocaleString()}
              </div>
            )}

            <div className="flex gap-2.5 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAccess('inline')}
                className="flex-1 py-2.5 rounded-xl border font-medium text-sm flex items-center justify-center gap-2 hover:opacity-85 disabled:opacity-60 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                <Eye className="h-4 w-4" />
                View
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleAccess('attachment')}
                className="flex-1 py-2.5 rounded-xl text-white font-medium text-sm flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60 cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <Download className="h-4 w-4" />
                Download
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
