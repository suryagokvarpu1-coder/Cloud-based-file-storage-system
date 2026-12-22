'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Upload,
  FolderPlus,
  Search,
  Grid,
  List,
  Folder as FolderIcon,
  FileText,
  Image as ImageIcon,
  Film,
  Music,
  Archive,
  Star,
  Download,
  Share2,
  Trash2,
  RotateCcw,
  Eye,
  Copy,
  Edit3,
  ChevronRight,
  Home,
  X,
  CheckSquare,
  Square,
  MessageSquare,
  History,
  Tag,
  Flag,
  Lock,
  Link2,
} from 'lucide-react';
import { apiFetch, formatBytes, formatDate, uploadFilesWithProgress } from '@/lib/api';
import { useToast } from '@/context/toast-context';

interface DriveViewProps {
  mode: 'drive' | 'starred' | 'recent' | 'trash' | 'shared-with-me' | 'shared-by-me';
  globalSearch?: string;
}

export function DriveView({ mode, globalSearch }: DriveViewProps) {
  const { notify } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [folderId, setFolderId] = useState<string | null>(null);
  const [breadcrumbs, setBreadcrumbs] = useState<Array<{ id: string; name: string }>>([]);
  const [folders, setFolders] = useState<any[]>([]);
  const [files, setFiles] = useState<any[]>([]);
  const [sharedData, setSharedData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [sortBy, setSortBy] = useState('createdAt');
  const [sortOrder, setSortOrder] = useState<'asc' | 'desc'>('desc');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [dragActive, setDragActive] = useState(false);
  const [uploadPct, setUploadPct] = useState<number | null>(null);

  // Modals & Drawers
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [previewFile, setPreviewFile] = useState<{ file: any; url: string; text?: string } | null>(null);
  const [detailFile, setDetailFile] = useState<any | null>(null);
  const [shareTarget, setShareTarget] = useState<{ type: 'file' | 'folder'; item: any } | null>(null);

  // Detail Drawer Inputs
  const [newComment, setNewComment] = useState('');
  const [newTag, setNewTag] = useState('');
  const versionInputRef = useRef<HTMLInputElement>(null);

  // Rename modal
  const [renameTarget, setRenameTarget] = useState<{ type: 'file' | 'folder'; item: any } | null>(null);
  const [renameName, setRenameName] = useState('');

  // Share Modal Inputs
  const [sharePermission, setSharePermission] = useState<'VIEW' | 'DOWNLOAD' | 'EDIT'>('DOWNLOAD');
  const [sharePassword, setSharePassword] = useState('');
  const [shareExpires, setShareExpires] = useState('');
  const [shareUserEmail, setShareUserEmail] = useState('');
  const [shareUserRole, setShareUserRole] = useState<'VIEWER' | 'EDITOR'>('VIEWER');
  const [createdLinkUrl, setCreatedLinkUrl] = useState<string | null>(null);

  const effectiveSearch = search || globalSearch || '';

  const loadData = useCallback(async () => {
    setLoading(true);
    setSelectedIds([]);
    try {
      if (mode === 'shared-with-me') {
        const res = await apiFetch('/shares/with-me');
        setSharedData(res);
        setLoading(false);
        return;
      }
      if (mode === 'shared-by-me') {
        const res = await apiFetch('/shares/by-me');
        setSharedData(res);
        setLoading(false);
        return;
      }

      const fileParams = new URLSearchParams();
      if (mode === 'drive') {
        fileParams.set('folderId', folderId || 'root');
      } else if (mode === 'starred') {
        fileParams.set('starred', 'true');
      } else if (mode === 'recent') {
        fileParams.set('recent', 'true');
      } else if (mode === 'trash') {
        fileParams.set('trashed', 'true');
      }

      if (effectiveSearch) fileParams.set('search', effectiveSearch);
      if (categoryFilter) fileParams.set('category', categoryFilter);
      fileParams.set('sortBy', sortBy);
      fileParams.set('sortOrder', sortOrder);

      const folderParams = new URLSearchParams();
      if (mode === 'drive') {
        folderParams.set('parentId', folderId || 'root');
      } else if (mode === 'starred') {
        folderParams.set('starred', 'true');
      } else if (mode === 'trash') {
        folderParams.set('trashed', 'true');
      }

      const [filesRes, foldersRes, crumbsRes] = await Promise.all([
        apiFetch<{ items: any[] }>(`/files?${fileParams.toString()}`),
        mode === 'recent' ? Promise.resolve([]) : apiFetch<any[]>(`/folders?${folderParams.toString()}`),
        mode === 'drive' && folderId
          ? apiFetch<any[]>(`/folders/${folderId}/breadcrumbs`)
          : Promise.resolve([]),
      ]);

      setFiles(filesRes.items || []);
      setFolders(foldersRes || []);
      setBreadcrumbs(crumbsRes || []);
    } catch (err: any) {
      notify(err.message || 'Failed to load files', 'error');
    } finally {
      setLoading(false);
    }
  }, [mode, folderId, effectiveSearch, categoryFilter, sortBy, sortOrder, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewFile(null);
        setDetailFile(null);
        setShareTarget(null);
        setNewFolderOpen(false);
        setRenameTarget(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const handleUpload = async (fileList: FileList | File[]) => {
    const arr = Array.from(fileList);
    if (arr.length === 0) return;
    setUploadPct(5);
    try {
      const uploaded = await uploadFilesWithProgress(arr, folderId, setUploadPct);
      const dupes = uploaded.filter((f) => f.duplicateOf);
      if (dupes.length > 0) {
        notify(`Uploaded ${uploaded.length} file(s). Duplicate detected for ${dupes[0].name}.`, 'info');
      } else {
        notify(`Uploaded ${uploaded.length} file(s) securely`, 'success');
      }
      await loadData();
    } catch (err: any) {
      notify(err.message || 'Upload failed', 'error');
    } finally {
      setUploadPct(null);
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newFolderName.trim()) return;
    try {
      await apiFetch('/folders', {
        method: 'POST',
        body: JSON.stringify({ name: newFolderName.trim(), parentId: folderId }),
      });
      setNewFolderName('');
      setNewFolderOpen(false);
      notify('Folder created', 'success');
      await loadData();
    } catch (err: any) {
      notify(err.message || 'Could not create folder', 'error');
    }
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget || !renameName.trim()) return;
    try {
      if (renameTarget.type === 'folder') {
        await apiFetch(`/folders/${renameTarget.item.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: renameName.trim() }),
        });
        notify('Folder renamed', 'success');
      } else {
        await apiFetch(`/files/${renameTarget.item.id}`, {
          method: 'PATCH',
          body: JSON.stringify({ name: renameName.trim() }),
        });
        notify('File renamed', 'success');
        // Refresh detail drawer if open
        if (detailFile?.id === renameTarget.item.id) {
          openDetails({ ...renameTarget.item, id: renameTarget.item.id });
        }
      }
      setRenameTarget(null);
      setRenameName('');
      await loadData();
    } catch (err: any) {
      notify(err.message || 'Rename failed', 'error');
    }
  };

  const handleDownload = async (file: any) => {
    try {
      const res = await apiFetch<{ url: string }>(`/files/${file.id}/download`);
      const a = document.createElement('a');
      a.href = res.url;
      a.download = file.name;
      document.body.appendChild(a);
      a.click();
      a.remove();
    } catch (err: any) {
      notify(err.message || 'Download failed', 'error');
    }
  };

  const handlePreview = async (file: any) => {
    try {
      const res = await apiFetch<{ url: string }>(`/files/${file.id}/preview`);
      let textContent: string | undefined;
      if (file.mimeType.startsWith('text/') || file.mimeType === 'application/json') {
        const textRes = await fetch(res.url);
        textContent = await textRes.text();
      }
      setPreviewFile({ file, url: res.url, text: textContent });
    } catch (err: any) {
      notify(err.message || 'Preview unavailable', 'error');
    }
  };

  const openDetails = async (file: any) => {
    try {
      const full = await apiFetch(`/files/${file.id}`);
      setDetailFile(full);
    } catch (err: any) {
      notify(err.message || 'Failed to load file details', 'error');
    }
  };

  const handleBulk = async (action: 'trash' | 'restore' | 'delete' | 'star' | 'unstar') => {
    if (selectedIds.length === 0) return;
    if (action === 'delete' && !confirm(`Permanently delete ${selectedIds.length} file(s)? This cannot be undone.`)) {
      return;
    }
    try {
      await apiFetch('/files/bulk', {
        method: 'POST',
        body: JSON.stringify({ action, fileIds: selectedIds }),
      });
      notify(`Bulk action "${action}" completed`, 'success');
      await loadData();
    } catch (err: any) {
      notify(err.message || 'Bulk action failed', 'error');
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const getFileIcon = (category: string) => {
    switch (category) {
      case 'IMAGE':
        return ImageIcon;
      case 'VIDEO':
        return Film;
      case 'AUDIO':
        return Music;
      case 'ARCHIVE':
        return Archive;
      default:
        return FileText;
    }
  };

  // Shared With Me / Shared By Me views
  if (mode === 'shared-with-me' && sharedData) {
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold tracking-tight">Shared with me</h2>
        {sharedData.files.length === 0 && sharedData.folders.length === 0 ? (
          <div className="rounded-2xl border p-12 text-center" style={{ backgroundColor: 'var(--bg-surface)' }}>
            <Share2 className="h-10 w-10 mx-auto mb-3 opacity-40" />
            <p className="font-medium">Nothing shared with you yet</p>
            <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
              Files and folders teammates share with your email will appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {sharedData.files.map((perm: any) => (
              <div
                key={perm.id}
                className="rounded-2xl border p-4 flex flex-col justify-between gap-3"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <div>
                  <div className="flex items-center justify-between">
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
                    >
                      {perm.role}
                    </span>
                    <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {formatBytes(perm.file.sizeBytes)}
                    </span>
                  </div>
                  <div className="font-semibold text-sm mt-2 truncate">{perm.file.name}</div>
                  <div className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                    From {perm.grantedBy?.name} ({perm.grantedBy?.email})
                  </div>
                </div>
                <div className="flex gap-2 pt-2 border-t">
                  <button
                    onClick={() => handlePreview(perm.file)}
                    className="flex-1 py-1.5 rounded-lg border text-xs font-medium hover:opacity-80 cursor-pointer"
                  >
                    Preview
                  </button>
                  <button
                    onClick={() => handleDownload(perm.file)}
                    className="flex-1 py-1.5 rounded-lg text-white text-xs font-medium hover:opacity-90 cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  >
                    Download
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (mode === 'shared-by-me' && sharedData) {
    return (
      <div className="space-y-6">
        <h2 className="text-xl font-bold tracking-tight">Shared by me</h2>
        <div className="rounded-2xl border overflow-hidden" style={{ backgroundColor: 'var(--bg-surface)' }}>
          <div className="p-4 border-b font-semibold text-sm">Active & Revoked Share Links</div>
          {sharedData.links.length === 0 ? (
            <div className="p-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              You haven&apos;t created any share links yet.
            </div>
          ) : (
            <div className="divide-y">
              {sharedData.links.map((link: any) => (
                <div key={link.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="font-medium text-sm flex items-center gap-2">
                      <span>{link.file?.name || link.folder?.name || 'Resource'}</span>
                      {link.hasPassword && <Lock className="h-3.5 w-3.5 opacity-60" />}
                      <span
                        className="text-[11px] px-2 py-0.5 rounded-full"
                        style={{
                          backgroundColor: link.isRevoked ? 'var(--accent-danger-soft)' : 'var(--accent-primary-soft)',
                          color: link.isRevoked ? 'var(--accent-danger)' : 'var(--accent-primary)',
                        }}
                      >
                        {link.isRevoked ? 'REVOKED' : link.permission}
                      </span>
                    </div>
                    <div className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      Views: {link.accessCount} &bull; Downloads: {link.downloadCount}
                      {link.expiresAt ? ` • Expires ${formatDate(link.expiresAt)}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {!link.isRevoked && (
                      <>
                        <button
                          onClick={() => {
                            const url = `${window.location.origin}/share/${link.token}`;
                            navigator.clipboard.writeText(url);
                            notify('Share link copied to clipboard', 'success');
                          }}
                          className="px-3 py-1.5 rounded-lg border text-xs font-medium hover:opacity-80 cursor-pointer"
                        >
                          Copy Link
                        </button>
                        <button
                          onClick={async () => {
                            await apiFetch(`/shares/links/${link.id}`, { method: 'DELETE' });
                            notify('Share link revoked', 'info');
                            loadData();
                          }}
                          className="px-3 py-1.5 rounded-lg text-xs font-medium text-white cursor-pointer"
                          style={{ backgroundColor: 'var(--accent-danger)' }}
                        >
                          Revoke
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div
      className="space-y-5 relative"
      onDragOver={(e) => {
        e.preventDefault();
        if (mode === 'drive') setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        if (mode === 'drive' && e.dataTransfer.files.length > 0) {
          handleUpload(e.dataTransfer.files);
        }
      }}
    >
      {/* Drag-and-drop overlay */}
      {dragActive && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center backdrop-blur-xs border-4 border-dashed m-4 rounded-3xl"
          style={{ backgroundColor: 'rgba(31, 110, 74, 0.12)', borderColor: 'var(--accent-primary)' }}
        >
          <div className="text-center p-8 rounded-2xl shadow-xl" style={{ backgroundColor: 'var(--bg-surface)' }}>
            <Upload className="h-12 w-12 mx-auto mb-3" style={{ color: 'var(--accent-primary)' }} />
            <p className="text-lg font-bold">Drop files to upload to CedarVault</p>
            <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
              Encrypted at rest with automatic security scanning
            </p>
          </div>
        </div>
      )}

      {/* Toolbar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap min-w-0">
          {mode === 'drive' && (
            <nav className="flex items-center flex-wrap gap-1 text-sm font-medium" aria-label="Breadcrumb">
              <button
                onClick={() => setFolderId(null)}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg cv-icon-btn"
                style={{ backgroundColor: !folderId ? 'var(--bg-subtle)' : 'transparent' }}
              >
                <Home className="h-4 w-4" />
                <span>My Drive</span>
              </button>
              {breadcrumbs.map((crumb) => (
                <React.Fragment key={crumb.id}>
                  <ChevronRight className="h-4 w-4 opacity-40 shrink-0" />
                  <button
                    onClick={() => setFolderId(crumb.id)}
                    className="px-2.5 py-1.5 rounded-lg cv-icon-btn max-w-[180px] truncate"
                    style={{ backgroundColor: folderId === crumb.id ? 'var(--bg-subtle)' : 'transparent' }}
                    title={crumb.name}
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              ))}
            </nav>
          )}
          {mode !== 'drive' && (
            <h1 className="text-xl font-bold capitalize tracking-tight">{mode} Files</h1>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {mode === 'drive' && (
            <>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={(e) => e.target.files && handleUpload(e.target.files)}
              />
              <button
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-white text-sm font-medium shadow-xs hover:opacity-95 cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <Upload className="h-4 w-4" />
                Upload Files
              </button>
              <button
                onClick={() => setNewFolderOpen(true)}
                className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border text-sm font-medium hover:opacity-80 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <FolderPlus className="h-4 w-4" />
                New Folder
              </button>
            </>
          )}
        </div>
      </div>

      {/* Upload progress bar */}
      {uploadPct !== null && (
        <div className="rounded-2xl border p-4" style={{ backgroundColor: 'var(--bg-surface)' }}>
          <div className="flex justify-between text-xs font-medium mb-1.5">
            <span>Uploading & encrypting files...</span>
            <span>{uploadPct}%</span>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
            <div
              className="h-full transition-all duration-200"
              style={{ width: `${uploadPct}%`, backgroundColor: 'var(--accent-primary)' }}
            />
          </div>
        </div>
      )}

      {/* Search, Filter, Sort, View Toggle */}
      <div
        className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-2xl border"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        <div className="flex items-center gap-2 flex-1 min-w-0">
          <div className="relative flex-1 max-w-xs">
            <Search
              className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Filter by file name..."
              className="w-full pl-9 pr-8 py-1.5 rounded-xl border text-sm transition-shadow"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            />
            {search && (
              <button
                onClick={() => setSearch('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded cv-icon-btn"
                style={{ color: 'var(--text-muted)' }}
                aria-label="Clear filter"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            className="px-3 py-1.5 rounded-xl border text-xs font-medium"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            <option value="">All Categories</option>
            {['DOCUMENT', 'IMAGE', 'VIDEO', 'AUDIO', 'PDF', 'ARCHIVE', 'SPREADSHEET', 'PRESENTATION', 'OTHER'].map(
              (c) => (
                <option key={c} value={c}>
                  {c === 'PDF' ? 'PDF' : c.charAt(0) + c.slice(1).toLowerCase()}
                </option>
              ),
            )}
          </select>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="px-2.5 py-1.5 rounded-xl border text-xs font-medium"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            <option value="createdAt">Date</option>
            <option value="name">Name</option>
            <option value="sizeBytes">Size</option>
            <option value="category">Type</option>
          </select>
          <button
            onClick={() => setSortOrder((o) => (o === 'asc' ? 'desc' : 'asc'))}
            className="px-2.5 py-1.5 rounded-xl border text-xs font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--bg-canvas)' }}
          >
            {sortOrder === 'asc' ? 'Asc' : 'Desc'}
          </button>
          <div className="flex rounded-xl border overflow-hidden">
            <button
              onClick={() => setViewMode('grid')}
              className="p-1.5 cursor-pointer"
              style={{ backgroundColor: viewMode === 'grid' ? 'var(--bg-subtle)' : 'transparent' }}
              aria-label="Grid view"
            >
              <Grid className="h-4 w-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              className="p-1.5 cursor-pointer"
              style={{ backgroundColor: viewMode === 'list' ? 'var(--bg-subtle)' : 'transparent' }}
              aria-label="List view"
            >
              <List className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Bulk Action Bar */}
      {selectedIds.length > 0 && (
        <div
          className="flex items-center justify-between px-4 py-2.5 rounded-xl border"
          style={{ backgroundColor: 'var(--accent-primary-soft)', borderColor: 'var(--accent-primary)' }}
        >
          <span className="text-xs font-semibold">{selectedIds.length} item(s) selected</span>
          <div className="flex items-center gap-2">
            {mode !== 'trash' ? (
              <>
                <button onClick={() => handleBulk('star')} className="px-2.5 py-1 rounded-lg border text-xs bg-white/80 dark:bg-black/30 cursor-pointer">
                  Star
                </button>
                <button onClick={() => handleBulk('trash')} className="px-2.5 py-1 rounded-lg text-xs text-white cursor-pointer" style={{ backgroundColor: 'var(--accent-danger)' }}>
                  Move to Trash
                </button>
              </>
            ) : (
              <>
                <button onClick={() => handleBulk('restore')} className="px-2.5 py-1 rounded-lg text-xs text-white cursor-pointer" style={{ backgroundColor: 'var(--accent-primary)' }}>
                  Restore Selected
                </button>
                <button onClick={() => handleBulk('delete')} className="px-2.5 py-1 rounded-lg text-xs text-white cursor-pointer" style={{ backgroundColor: 'var(--accent-danger)' }}>
                  Delete Forever
                </button>
              </>
            )}
            <button onClick={() => setSelectedIds([])} className="p-1 opacity-70 hover:opacity-100 cursor-pointer">
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Loading / Empty / Content */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 animate-pulse">
          {Array.from({ length: 8 }).map((_, i) => (
            <div key={i} className="h-32 rounded-2xl border" style={{ backgroundColor: 'var(--bg-surface)' }} />
          ))}
        </div>
      ) : folders.length === 0 && files.length === 0 ? (
        <div className="rounded-2xl border p-12 text-center" style={{ backgroundColor: 'var(--bg-surface)' }}>
          <FolderIcon className="h-12 w-12 mx-auto mb-3 opacity-30" />
          <p className="font-semibold">No files or folders here</p>
          <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
            {mode === 'drive'
              ? 'Drag and drop files anywhere or click "Upload Files" to get started.'
              : 'Items matching this view will appear here.'}
          </p>
        </div>
      ) : (
        <>
          {/* Folders */}
          {folders.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider mb-2.5" style={{ color: 'var(--text-muted)' }}>
                Folders
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                {folders.map((folder) => (
                  <div
                    key={folder.id}
                    className="group rounded-2xl border p-3.5 flex items-center justify-between gap-2 transition-all hover:shadow-xs"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <button
                      onClick={() => mode === 'drive' && setFolderId(folder.id)}
                      className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                    >
                      <FolderIcon className="h-8 w-8 shrink-0" style={{ color: 'var(--accent-warm)' }} />
                      <div className="min-w-0">
                        <div className="font-medium text-sm truncate">{folder.name}</div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {folder._count?.files ?? 0} files &bull; {folder._count?.children ?? 0} folders
                        </div>
                      </div>
                    </button>
                    <div className="flex items-center gap-1 opacity-80">
                      {mode !== 'trash' ? (
                        <>
                          <button
                            onClick={() => {
                              setRenameTarget({ type: 'folder', item: folder });
                              setRenameName(folder.name);
                            }}
                            className="p-1.5 rounded-lg cv-icon-btn"
                            title="Rename folder"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setShareTarget({ type: 'folder', item: folder })}
                            className="p-1.5 rounded-lg cv-icon-btn"
                            title="Share folder"
                          >
                            <Share2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={async () => {
                              await apiFetch(`/folders/${folder.id}`, { method: 'DELETE' });
                              notify('Folder moved to trash', 'info');
                              loadData();
                            }}
                            className="p-1.5 rounded-lg cv-icon-btn"
                            style={{ color: 'var(--accent-danger)' }}
                            title="Move to trash"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            onClick={async () => {
                              await apiFetch(`/folders/${folder.id}/restore`, { method: 'POST' });
                              notify('Folder restored', 'success');
                              loadData();
                            }}
                            className="p-1.5 rounded-lg cv-icon-btn"
                            style={{ color: 'var(--accent-primary)' }}
                            title="Restore"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={async () => {
                              if (!confirm('Permanently delete folder and all contents?')) return;
                              await apiFetch(`/folders/${folder.id}/permanent`, { method: 'DELETE' });
                              notify('Folder permanently deleted', 'info');
                              loadData();
                            }}
                            className="p-1.5 rounded-lg cv-icon-btn"
                            style={{ color: 'var(--accent-danger)' }}
                            title="Delete permanently"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Files */}
          {files.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider mb-2.5" style={{ color: 'var(--text-muted)' }}>
                Files ({files.length})
              </h3>
              {viewMode === 'grid' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {files.map((file) => {
                    const Icon = getFileIcon(file.category);
                    const isSelected = selectedIds.includes(file.id);
                    return (
                      <div
                        key={file.id}
                        className="rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-all hover:shadow-sm"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        }}
                      >
                        <div>
                          <div className="flex items-start justify-between gap-2">
                            <button onClick={() => toggleSelect(file.id)} className="p-0.5 cursor-pointer">
                              {isSelected ? (
                                <CheckSquare className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                              ) : (
                                <Square className="h-4 w-4 opacity-40" />
                              )}
                            </button>
                            <div className="flex items-center gap-1">
                              {file.scanStatus === 'FLAGGED' && (
                                <span
                                  className="text-[10px] px-1.5 py-0.5 rounded font-semibold"
                                  style={{ backgroundColor: 'var(--accent-danger-soft)', color: 'var(--accent-danger)' }}
                                >
                                  FLAGGED
                                </span>
                              )}
                              <button
                                onClick={async () => {
                                  await apiFetch(`/files/${file.id}`, {
                                    method: 'PATCH',
                                    body: JSON.stringify({ isStarred: !file.isStarred }),
                                  });
                                  loadData();
                                }}
                                className="p-1 cursor-pointer"
                                title={file.isStarred ? 'Unstar' : 'Star'}
                              >
                                <Star
                                  className="h-4 w-4"
                                  fill={file.isStarred ? '#c88a1e' : 'none'}
                                  style={{ color: file.isStarred ? '#c88a1e' : 'var(--text-muted)' }}
                                />
                              </button>
                            </div>
                          </div>

                          <div
                            onClick={() => openDetails(file)}
                            className="mt-3 flex items-center gap-3 cursor-pointer"
                          >
                            <div
                              className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
                              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--accent-primary)' }}
                            >
                              <Icon className="h-5 w-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="font-semibold text-sm truncate" title={file.name}>
                                {file.name}
                              </div>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {formatBytes(file.sizeBytes)} &bull; v{file.currentVersion}
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center justify-between pt-2.5 border-t text-xs">
                          {mode !== 'trash' ? (
                            <>
                              <div className="flex items-center gap-1">
                                <button onClick={() => handlePreview(file)} className="p-1.5 rounded-lg cv-icon-btn" title="Preview">
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                <button onClick={() => handleDownload(file)} className="p-1.5 rounded-lg cv-icon-btn" title="Download">
                                  <Download className="h-3.5 w-3.5" />
                                </button>
                                <button onClick={() => setShareTarget({ type: 'file', item: file })} className="p-1.5 rounded-lg cv-icon-btn" title="Share">
                                  <Share2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  onClick={() => {
                                    setRenameTarget({ type: 'file', item: file });
                                    setRenameName(file.name);
                                  }}
                                  className="p-1.5 rounded-lg cv-icon-btn"
                                  title="Rename"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                              <button
                                onClick={async () => {
                                  await apiFetch(`/files/${file.id}`, { method: 'DELETE' });
                                  notify('Moved to trash', 'info');
                                  loadData();
                                }}
                                className="p-1.5 rounded-lg cv-icon-btn"
                                style={{ color: 'var(--accent-danger)' }}
                                title="Move to trash"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          ) : (
                            <div className="flex items-center justify-between w-full">
                              <button
                                onClick={async () => {
                                  await apiFetch(`/files/${file.id}/restore`, { method: 'POST' });
                                  notify('File restored', 'success');
                                  loadData();
                                }}
                                className="inline-flex items-center gap-1 font-medium hover:underline"
                                style={{ color: 'var(--accent-primary)' }}
                              >
                                <RotateCcw className="h-3.5 w-3.5" /> Restore
                              </button>
                              <button
                                onClick={async () => {
                                  if (!confirm('Permanently delete this file?')) return;
                                  await apiFetch(`/files/${file.id}/permanent`, { method: 'DELETE' });
                                  notify('Permanently deleted', 'info');
                                  loadData();
                                }}
                                className="font-medium hover:underline"
                                style={{ color: 'var(--accent-danger)' }}
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-2xl border overflow-x-auto" style={{ backgroundColor: 'var(--bg-surface)' }}>
                  <table className="w-full text-sm">
                    <thead className="text-xs border-b" style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
                      <tr>
                        <th className="p-3 text-left w-10">
                          <button
                            onClick={() =>
                              setSelectedIds((prev) =>
                                prev.length === files.length ? [] : files.map((f) => f.id),
                              )
                            }
                            aria-label="Select all files"
                          >
                            {selectedIds.length === files.length && files.length > 0 ? (
                              <CheckSquare className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                            ) : (
                              <Square className="h-4 w-4 opacity-50" />
                            )}
                          </button>
                        </th>
                        <th className="p-3 text-left font-semibold">Name</th>
                        <th className="p-3 text-left font-semibold">Category</th>
                        <th className="p-3 text-left font-semibold">Size</th>
                        <th className="p-3 text-left font-semibold">Modified</th>
                        <th className="p-3 text-right font-semibold">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {files.map((file) => {
                        const Icon = getFileIcon(file.category);
                        const isSelected = selectedIds.includes(file.id);
                        return (
                          <tr key={file.id} className="cv-row-hover">
                            <td className="p-3">
                              <button onClick={() => toggleSelect(file.id)}>
                                {isSelected ? (
                                  <CheckSquare className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                                ) : (
                                  <Square className="h-4 w-4 opacity-40" />
                                )}
                              </button>
                            </td>
                            <td className="p-3">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <Icon className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                                <button
                                  onClick={() => openDetails(file)}
                                  className="font-medium truncate max-w-[260px] text-left hover:underline"
                                  title={file.name}
                                >
                                  {file.name}
                                </button>
                                {file.scanStatus === 'FLAGGED' && (
                                  <span
                                    className="text-[10px] px-1.5 py-0.5 rounded font-semibold shrink-0"
                                    style={{ backgroundColor: 'var(--accent-danger-soft)', color: 'var(--accent-danger)' }}
                                  >
                                    FLAGGED
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="p-3 text-xs whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                              {file.category === 'PDF'
                                ? 'PDF'
                                : file.category.charAt(0) + file.category.slice(1).toLowerCase()}
                            </td>
                            <td className="p-3 text-xs font-mono tabular-nums whitespace-nowrap">
                              {formatBytes(file.sizeBytes)}
                            </td>
                            <td className="p-3 text-xs tabular-nums whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                              {formatDate(file.updatedAt)}
                            </td>
                            <td className="p-3 text-right whitespace-nowrap space-x-1">
                              {mode !== 'trash' ? (
                                <>
                                  <button
                                    onClick={async () => {
                                      await apiFetch(`/files/${file.id}`, {
                                        method: 'PATCH',
                                        body: JSON.stringify({ isStarred: !file.isStarred }),
                                      });
                                      loadData();
                                    }}
                                    className="p-1.5 rounded-lg cv-icon-btn"
                                    title={file.isStarred ? 'Unstar' : 'Star'}
                                  >
                                    <Star
                                      className="h-3.5 w-3.5 inline"
                                      fill={file.isStarred ? '#c88a1e' : 'none'}
                                      style={{ color: file.isStarred ? '#c88a1e' : 'var(--text-muted)' }}
                                    />
                                  </button>
                                  <button onClick={() => handlePreview(file)} className="p-1.5 rounded-lg cv-icon-btn" title="Preview">
                                    <Eye className="h-3.5 w-3.5 inline" />
                                  </button>
                                  <button onClick={() => handleDownload(file)} className="p-1.5 rounded-lg cv-icon-btn" title="Download">
                                    <Download className="h-3.5 w-3.5 inline" />
                                  </button>
                                  <button onClick={() => setShareTarget({ type: 'file', item: file })} className="p-1.5 rounded-lg cv-icon-btn" title="Share">
                                    <Share2 className="h-3.5 w-3.5 inline" />
                                  </button>
                                  <button
                                    onClick={() => {
                                      setRenameTarget({ type: 'file', item: file });
                                      setRenameName(file.name);
                                    }}
                                    className="p-1.5 rounded-lg cv-icon-btn"
                                    title="Rename"
                                  >
                                    <Edit3 className="h-3.5 w-3.5 inline" />
                                  </button>
                                  <button
                                    onClick={async () => {
                                      await apiFetch(`/files/${file.id}`, { method: 'DELETE' });
                                      notify('Moved to trash', 'info');
                                      loadData();
                                    }}
                                    className="p-1.5 rounded-lg cv-icon-btn"
                                    style={{ color: 'var(--accent-danger)' }}
                                    title="Move to trash"
                                  >
                                    <Trash2 className="h-3.5 w-3.5 inline" />
                                  </button>
                                </>
                              ) : (
                                <>
                                  <button
                                    onClick={async () => {
                                      await apiFetch(`/files/${file.id}/restore`, { method: 'POST' });
                                      notify('File restored', 'success');
                                      loadData();
                                    }}
                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs font-medium cv-icon-btn"
                                    style={{ color: 'var(--accent-primary)' }}
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                                  </button>
                                  <button
                                    onClick={async () => {
                                      if (!confirm('Permanently delete this file?')) return;
                                      await apiFetch(`/files/${file.id}/permanent`, { method: 'DELETE' });
                                      notify('Permanently deleted', 'info');
                                      loadData();
                                    }}
                                    className="px-2 py-1 rounded-lg text-xs font-medium cv-icon-btn"
                                    style={{ color: 'var(--accent-danger)' }}
                                  >
                                    Delete
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* New Folder Modal */}
      {newFolderOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
          onClick={() => setNewFolderOpen(false)}
        >
          <form
            onSubmit={handleCreateFolder}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border p-6 space-y-4 shadow-xl"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            <h3 className="font-bold text-base">Create New Folder</h3>
            <input
              type="text"
              autoFocus
              required
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="e.g. Q4 Contracts"
              className="w-full px-3 py-2 rounded-xl border text-sm"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setNewFolderOpen(false)} className="px-4 py-2 rounded-xl border text-sm cursor-pointer">
                Cancel
              </button>
              <button type="submit" className="px-4 py-2 rounded-xl text-white text-sm font-medium cursor-pointer" style={{ backgroundColor: 'var(--accent-primary)' }}>
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* File Preview Modal */}
      {previewFile && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-[1px] p-4"
          onClick={() => setPreviewFile(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl rounded-2xl border overflow-hidden shadow-2xl flex flex-col max-h-[90vh]"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            <div className="flex items-center justify-between p-4 border-b">
              <div>
                <div className="font-semibold text-sm">{previewFile.file.name}</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {previewFile.file.mimeType} &bull; {formatBytes(previewFile.file.sizeBytes)}
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleDownload(previewFile.file)}
                  className="px-3 py-1.5 rounded-lg text-white text-xs font-medium cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  Download
                </button>
                <button onClick={() => setPreviewFile(null)} className="p-1.5 rounded-lg border cursor-pointer">
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto p-4 flex items-center justify-center min-h-[300px]" style={{ backgroundColor: 'var(--bg-canvas)' }}>
              {previewFile.file.mimeType.startsWith('image/') ? (
                <img src={previewFile.url} alt={previewFile.file.name} className="max-h-[70vh] rounded-lg object-contain" />
              ) : previewFile.file.mimeType === 'application/pdf' ? (
                <iframe src={previewFile.url} className="w-full h-[70vh] rounded-lg border" title={previewFile.file.name} />
              ) : previewFile.file.mimeType.startsWith('video/') ? (
                <video src={previewFile.url} controls className="max-h-[70vh] rounded-lg" />
              ) : previewFile.file.mimeType.startsWith('audio/') ? (
                <audio src={previewFile.url} controls className="w-full max-w-md" />
              ) : previewFile.text !== undefined ? (
                <pre className="w-full p-4 rounded-xl border text-xs font-mono overflow-auto max-h-[65vh]" style={{ backgroundColor: 'var(--bg-surface)' }}>
                  {previewFile.text}
                </pre>
              ) : (
                <div className="text-center py-12">
                  <p className="font-medium">Inline preview not supported for this format.</p>
                  <button
                    onClick={() => handleDownload(previewFile.file)}
                    className="mt-3 px-4 py-2 rounded-xl text-white text-sm cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  >
                    Download File
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* File Details, Versions, Tags & Comments Drawer */}
      {detailFile && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
          onClick={() => setDetailFile(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md h-full overflow-y-auto border-l p-6 space-y-6 shadow-2xl"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="font-bold text-base truncate">{detailFile.name}</h3>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {detailFile.category} &bull; {formatBytes(detailFile.sizeBytes)} &bull; Scan: {detailFile.scanStatus}
                </p>
              </div>
              <button onClick={() => setDetailFile(null)} className="p-1.5 rounded-lg border cursor-pointer">
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Quick Actions */}
            <div className="grid grid-cols-3 gap-2">
              <button
                onClick={async () => {
                  setRenameTarget({ type: 'file', item: detailFile });
                  setRenameName(detailFile.name);
                }}
                className="p-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Edit3 className="h-3.5 w-3.5" /> Rename
              </button>
              <button
                onClick={async () => {
                  await apiFetch(`/files/${detailFile.id}/copy`, { method: 'POST', body: JSON.stringify({}) });
                  notify('File copied', 'success');
                  loadData();
                }}
                className="p-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" /> Copy
              </button>
              <button
                onClick={async () => {
                  const reason = prompt('Reason for reporting this file:');
                  if (!reason) return;
                  await apiFetch(`/files/${detailFile.id}/report`, {
                    method: 'POST',
                    body: JSON.stringify({ reason }),
                  });
                  notify('File reported for review', 'info');
                }}
                className="p-2 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                style={{ color: 'var(--accent-danger)' }}
              >
                <Flag className="h-3.5 w-3.5" /> Report
              </button>
            </div>

            {/* Tags */}
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-semibold">
                <Tag className="h-3.5 w-3.5" /> Tags
              </div>
              <div className="flex flex-wrap gap-1.5">
                {(detailFile.tags || []).map((t: string) => (
                  <span key={t} className="px-2 py-0.5 rounded-full text-xs border" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    {t}
                  </span>
                ))}
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newTag.trim()) return;
                  const next = Array.from(new Set([...(detailFile.tags || []), newTag.trim()]));
                  await apiFetch(`/files/${detailFile.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ tags: next }),
                  });
                  setNewTag('');
                  openDetails(detailFile);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newTag}
                  onChange={(e) => setNewTag(e.target.value)}
                  placeholder="Add tag..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg border text-xs"
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                />
                <button type="submit" className="px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer">
                  Add
                </button>
              </form>
            </div>

            {/* Version History */}
            <div className="space-y-2.5 pt-2 border-t">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5" /> Version History
                </span>
                <input
                  ref={versionInputRef}
                  type="file"
                  className="hidden"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    const form = new FormData();
                    form.append('file', f);
                    form.append('comment', 'Updated version');
                    await apiFetch(`/files/${detailFile.id}/versions`, { method: 'POST', body: form });
                    notify('New version uploaded', 'success');
                    openDetails(detailFile);
                    loadData();
                  }}
                />
                <button
                  onClick={() => versionInputRef.current?.click()}
                  className="text-xs font-medium hover:underline cursor-pointer"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  + Upload Version
                </button>
              </div>
              <div className="space-y-2">
                {(detailFile.versions || []).map((v: any) => (
                  <div key={v.id} className="p-2.5 rounded-xl border flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold">v{v.versionNumber} &bull; {formatBytes(v.sizeBytes)}</div>
                      <div style={{ color: 'var(--text-muted)' }}>{v.comment || formatDate(v.createdAt)}</div>
                    </div>
                    {v.versionNumber !== detailFile.currentVersion && (
                      <button
                        onClick={async () => {
                          await apiFetch(`/files/${detailFile.id}/versions/${v.versionNumber}/restore`, {
                            method: 'POST',
                          });
                          notify(`Restored v${v.versionNumber}`, 'success');
                          openDetails(detailFile);
                          loadData();
                        }}
                        className="px-2 py-1 rounded border hover:opacity-80 cursor-pointer"
                      >
                        Restore
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* Comments */}
            <div className="space-y-2.5 pt-2 border-t">
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <MessageSquare className="h-3.5 w-3.5" /> Comments
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!newComment.trim()) return;
                  await apiFetch(`/files/${detailFile.id}/comments`, {
                    method: 'POST',
                    body: JSON.stringify({ content: newComment }),
                  });
                  setNewComment('');
                  openDetails(detailFile);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={newComment}
                  onChange={(e) => setNewComment(e.target.value)}
                  placeholder="Write a comment..."
                  className="flex-1 px-2.5 py-1.5 rounded-lg border text-xs"
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 rounded-lg text-white text-xs font-medium cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  Post
                </button>
              </form>
              <div className="space-y-2">
                {(detailFile.comments || []).map((c: any) => (
                  <div key={c.id} className="p-2.5 rounded-xl text-xs" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                    <div className="font-semibold">{c.user?.name}</div>
                    <p className="mt-0.5">{c.content}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {shareTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
          onClick={() => {
            setShareTarget(null);
            setCreatedLinkUrl(null);
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border p-6 space-y-5 shadow-xl"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-base truncate">Share &ldquo;{shareTarget.item.name}&rdquo;</h3>
              <button
                onClick={() => {
                  setShareTarget(null);
                  setCreatedLinkUrl(null);
                }}
                className="p-1 rounded-lg border cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Public Link Generator */}
            <div className="space-y-3 p-4 rounded-xl border" style={{ backgroundColor: 'var(--bg-canvas)' }}>
              <div className="text-xs font-semibold flex items-center gap-1.5">
                <Link2 className="h-3.5 w-3.5" /> Create Shareable Link
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Permission
                  </label>
                  <select
                    value={sharePermission}
                    onChange={(e) => setSharePermission(e.target.value as any)}
                    className="w-full px-2.5 py-1.5 rounded-lg border text-xs"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    <option value="VIEW">View Only</option>
                    <option value="DOWNLOAD">View & Download</option>
                    <option value="EDIT">Can Edit</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                    Password (optional)
                  </label>
                  <input
                    type="password"
                    value={sharePassword}
                    onChange={(e) => setSharePassword(e.target.value)}
                    placeholder="No password"
                    className="w-full px-2.5 py-1.5 rounded-lg border text-xs"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  />
                </div>
              </div>
              <div>
                <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                  Expiration date (optional)
                </label>
                <input
                  type="datetime-local"
                  value={shareExpires}
                  onChange={(e) => setShareExpires(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                />
              </div>
              <button
                onClick={async () => {
                  try {
                    const res = await apiFetch<any>('/shares/links', {
                      method: 'POST',
                      body: JSON.stringify({
                        ...(shareTarget.type === 'file'
                          ? { fileId: shareTarget.item.id }
                          : { folderId: shareTarget.item.id }),
                        permission: sharePermission,
                        ...(sharePassword ? { password: sharePassword } : {}),
                        ...(shareExpires ? { expiresAt: new Date(shareExpires).toISOString() } : {}),
                      }),
                    });
                    const url = `${window.location.origin}/share/${res.token}`;
                    setCreatedLinkUrl(url);
                    navigator.clipboard?.writeText(url).catch(() => undefined);
                    notify('Share link created & copied!', 'success');
                  } catch (err: any) {
                    notify(err.message || 'Could not create link', 'error');
                  }
                }}
                className="w-full py-2 rounded-xl text-white text-xs font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                Generate Share Link
              </button>
              {createdLinkUrl && (
                <div className="flex items-center gap-2 p-2 rounded-lg border" style={{ backgroundColor: 'var(--bg-surface)' }}>
                  <span className="text-xs font-mono break-all flex-1">{createdLinkUrl}</span>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(createdLinkUrl).catch(() => undefined);
                      notify('Copied link to clipboard', 'success');
                    }}
                    className="p-1.5 rounded-md border cv-icon-btn shrink-0"
                    title="Copy link"
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Private User Share */}
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                try {
                  await apiFetch('/shares/users', {
                    method: 'POST',
                    body: JSON.stringify({
                      ...(shareTarget.type === 'file'
                        ? { fileId: shareTarget.item.id }
                        : { folderId: shareTarget.item.id }),
                      email: shareUserEmail,
                      role: shareUserRole,
                    }),
                  });
                  setShareUserEmail('');
                  notify('Shared privately with user', 'success');
                } catch (err: any) {
                  notify(err.message || 'Failed to share with user', 'error');
                }
              }}
              className="space-y-2.5"
            >
              <div className="text-xs font-semibold">Share Privately with Registered User</div>
              <div className="flex gap-2">
                <input
                  type="email"
                  required
                  value={shareUserEmail}
                  onChange={(e) => setShareUserEmail(e.target.value)}
                  placeholder="teammate@cedarvault.io"
                  className="flex-1 px-2.5 py-1.5 rounded-lg border text-xs"
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                />
                <select
                  value={shareUserRole}
                  onChange={(e) => setShareUserRole(e.target.value as any)}
                  className="px-2 py-1.5 rounded-lg border text-xs"
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                >
                  <option value="VIEWER">Viewer</option>
                  <option value="EDITOR">Editor</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl border text-xs font-medium hover:opacity-80 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                Grant User Access
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Rename Modal */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
          onClick={() => { setRenameTarget(null); setRenameName(''); }}
        >
          <form
            onSubmit={handleRename}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border p-6 space-y-4 shadow-xl"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            <h3 className="font-bold text-base">
              Rename {renameTarget.type === 'folder' ? 'Folder' : 'File'}
            </h3>
            <input
              type="text"
              autoFocus
              required
              value={renameName}
              onChange={(e) => setRenameName(e.target.value)}
              placeholder="Enter new name..."
              className="w-full px-3 py-2 rounded-xl border text-sm focus:outline-none"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => { setRenameTarget(null); setRenameName(''); }}
                className="px-4 py-2 rounded-xl border text-sm cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl text-white text-sm font-medium cursor-pointer"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
