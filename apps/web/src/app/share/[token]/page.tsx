'use client';

import React, { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Leaf, Lock, Download, Eye, FileText, Folder as FolderIcon } from 'lucide-react';
import { apiFetch, formatBytes } from '@/lib/api';

export default function PublicSharePage() {
  const params = useParams<{ token: string }>();
  const token = params.token;

  const [info, setInfo] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [password, setPassword] = useState('');
  const [accessData, setAccessData] = useState<any>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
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
        body: JSON.stringify({ password: password || undefined, disposition }),
      });
      setAccessData(res);
      if (disposition === 'attachment' && res.signedUrl) {
        window.open(res.signedUrl, '_blank');
      }
    } catch (err: any) {
      setError(err.message || 'Access denied');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-6">
      <div
        className="w-full max-w-lg rounded-2xl border p-8 space-y-6 shadow-sm"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        <div className="flex items-center gap-2.5">
          <div
            className="h-9 w-9 rounded-xl flex items-center justify-center text-white"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Leaf className="h-4 w-4" />
          </div>
          <div>
            <div className="font-bold text-base">CedarVault Shared Resource</div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Secure End-to-End Signed Access
            </div>
          </div>
        </div>

        {error && (
          <div
            className="p-4 rounded-xl border text-sm"
            style={{ backgroundColor: 'var(--accent-danger-soft)', borderColor: 'var(--accent-danger)', color: 'var(--accent-danger)' }}
          >
            {error}
          </div>
        )}

        {info && (
          <div className="space-y-5">
            <div className="p-4 rounded-xl border flex items-center gap-3" style={{ backgroundColor: 'var(--bg-subtle)' }}>
              {info.file ? (
                <FileText className="h-8 w-8 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              ) : (
                <FolderIcon className="h-8 w-8 shrink-0" style={{ color: 'var(--accent-warm)' }} />
              )}
              <div className="min-w-0">
                <div className="font-semibold text-sm truncate">
                  {info.file?.name || info.folder?.name}
                </div>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Shared by {info.createdBy?.name} &bull; Permission: {info.permission}
                  {info.file ? ` • ${formatBytes(info.file.sizeBytes)}` : ''}
                </div>
              </div>
            </div>

            {info.requiresPassword && (
              <div>
                <label className="block text-xs font-medium mb-1.5 flex items-center gap-1">
                  <Lock className="h-3.5 w-3.5" /> Password Required
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter link password"
                  className="w-full px-3 py-2 rounded-xl border text-sm"
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                />
              </div>
            )}

            <div className="flex gap-3">
              <button
                onClick={() => handleAccess('inline')}
                disabled={busy}
                className="flex-1 py-2.5 rounded-xl border text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <Eye className="h-4 w-4" />
                {info.folder ? 'Open Folder' : 'Preview'}
              </button>
              {info.file && info.permission !== 'VIEW' && (
                <button
                  onClick={() => handleAccess('attachment')}
                  disabled={busy}
                  className="flex-1 py-2.5 rounded-xl text-white text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  <Download className="h-4 w-4" />
                  Download
                </button>
              )}
            </div>

            {accessData?.type === 'FILE' && accessData.signedUrl && (
              <div className="pt-2">
                {accessData.file.mimeType.startsWith('image/') ? (
                  <img src={accessData.signedUrl} alt={accessData.file.name} className="rounded-xl max-h-80 mx-auto" />
                ) : (
                  <a
                    href={accessData.signedUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="block text-center text-xs underline"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    Open signed preview in new tab
                  </a>
                )}
              </div>
            )}

            {accessData?.type === 'FOLDER' && (
              <div className="space-y-2 pt-2 border-t">
                <div className="text-xs font-semibold">Folder Contents</div>
                {accessData.files.length === 0 ? (
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>Folder is empty.</p>
                ) : (
                  accessData.files.map((f: any) => (
                    <div key={f.id} className="p-2.5 rounded-lg border text-xs flex justify-between">
                      <span>{f.name}</span>
                      <span className="font-mono">{formatBytes(f.sizeBytes)}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
