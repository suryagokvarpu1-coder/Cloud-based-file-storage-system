// Runtime API base URL — resolved once on first use.
// On Firebase Hosting: fetched from /api-config.json (update that file + redeploy to change tunnel URL, no rebuild needed).
// Locally: always http://localhost:4000/api/v1
let _apiBase: string | null = null;
let _apiBasePromise: Promise<string> | null = null;

function isFirebaseHosting(): boolean {
  if (typeof window === 'undefined') return false;
  return window.location.hostname.includes('web.app') || window.location.hostname.includes('firebaseapp.com');
}

async function resolveApiBase(): Promise<string> {
  if (_apiBase) return _apiBase;
  if (_apiBasePromise) return _apiBasePromise;
  _apiBasePromise = (async () => {
    if (process.env.NEXT_PUBLIC_API_URL) {
      return (_apiBase = process.env.NEXT_PUBLIC_API_URL);
    }
    if (isFirebaseHosting()) {
      try {
        const cfg = await fetch('/api-config.json', { cache: 'no-store' }).then((r) => r.json());
        if (cfg?.apiBaseUrl) return (_apiBase = cfg.apiBaseUrl);
      } catch {
        // fall through to default
      }
    }
    return (_apiBase = 'http://localhost:4000/api/v1');
  })();
  return _apiBasePromise;
}

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

let accessTokenMemory: string | null = null;
let refreshTokenMemory: string | null = null;

export function setTokens(access: string | null, refresh?: string | null) {
  accessTokenMemory = access;
  if (typeof window !== 'undefined') {
    if (access) localStorage.setItem('cv_access_token', access);
    else localStorage.removeItem('cv_access_token');

    if (refresh !== undefined) {
      refreshTokenMemory = refresh;
      if (refresh) localStorage.setItem('cv_refresh_token', refresh);
      else localStorage.removeItem('cv_refresh_token');
    }
  }
}

export function getAccessToken(): string | null {
  if (accessTokenMemory) return accessTokenMemory;
  if (typeof window !== 'undefined') {
    accessTokenMemory = localStorage.getItem('cv_access_token');
    return accessTokenMemory;
  }
  return null;
}

export function getRefreshToken(): string | null {
  if (refreshTokenMemory) return refreshTokenMemory;
  if (typeof window !== 'undefined') {
    refreshTokenMemory = localStorage.getItem('cv_refresh_token');
    return refreshTokenMemory;
  }
  return null;
}

async function tryRefresh(): Promise<boolean> {
  const refresh = getRefreshToken();
  if (!refresh) return false;
  try {
    const base = await resolveApiBase();
    const res = await fetch(`${base}/auth/refresh`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'bypass-tunnel-reminder': 'true' },
      credentials: 'include',
      body: JSON.stringify({ refreshToken: refresh }),
    });
    if (!res.ok) {
      setTokens(null, null);
      return false;
    }
    const json = await res.json();
    if (json?.data?.accessToken) {
      setTokens(json.data.accessToken, json.data.refreshToken);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export async function apiFetch<T = any>(
  path: string,
  options: RequestInit = {},
  retry = true,
): Promise<T> {
  const base = await resolveApiBase();
  const token = getAccessToken();
  const headers = new Headers(options.headers || {});
  headers.set('bypass-tunnel-reminder', 'true');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  if (!(options.body instanceof FormData) && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  const res = await fetch(`${base}${path}`, {
    ...options,
    headers,
    credentials: 'include',
  });

  if (res.status === 401 && retry && !path.startsWith('/auth/')) {
    const refreshed = await tryRefresh();
    if (refreshed) {
      return apiFetch<T>(path, options, false);
    }
  }

  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const msg = Array.isArray(json?.message)
      ? json.message.join(', ')
      : json?.message || `Request failed (${res.status})`;
    throw new ApiError(msg, res.status);
  }

  return json?.data !== undefined ? json.data : json;
}

export async function uploadFilesWithProgress(
  files: File[],
  folderId: string | null,
  onProgress: (pct: number) => void,
): Promise<any[]> {
  // Use resumable multipart upload for large single files (> 5MB)
  if (files.length === 1 && files[0].size > 5 * 1024 * 1024) {
    const file = files[0];
    const chunkSize = 5 * 1024 * 1024;
    const session = await apiFetch('/files/uploads/init', {
      method: 'POST',
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        totalSizeBytes: file.size,
        folderId,
        chunkSizeBytes: chunkSize,
        idempotencyKey: `${file.name}-${file.size}-${file.lastModified}`,
      }),
    });

    const uploadedSet = new Set<number>(session.uploadedChunks || []);
    const totalChunks = session.totalChunks;

    for (let i = 1; i <= totalChunks; i++) {
      if (!uploadedSet.has(i)) {
        const start = (i - 1) * chunkSize;
        const end = Math.min(file.size, start + chunkSize);
        const blob = file.slice(start, end);
        const form = new FormData();
        form.append('chunk', blob, `part_${i}`);
        await apiFetch(`/files/uploads/${session.id}/chunk/${i}`, {
          method: 'PUT',
          body: form,
        });
      }
      onProgress(Math.round((i / totalChunks) * 95));
    }

    const completed = await apiFetch(`/files/uploads/${session.id}/complete`, {
      method: 'POST',
    });
    onProgress(100);
    return [completed];
  }

  // Standard XHR upload for real progress events on multi-file batches
  return new Promise(async (resolve, reject) => {
    const base = await resolveApiBase();
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base}/files/upload`);
    const token = getAccessToken();
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.withCredentials = true;

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) {
        onProgress(Math.round((e.loaded / e.total) * 100));
      }
    };

    xhr.onload = () => {
      try {
        const json = JSON.parse(xhr.responseText);
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(json.data);
        } else {
          reject(new ApiError(json?.message || 'Upload failed', xhr.status));
        }
      } catch {
        reject(new ApiError('Upload failed', xhr.status));
      }
    };
    xhr.onerror = () => reject(new ApiError('Network error during upload', 0));

    const form = new FormData();
    if (folderId) form.append('folderId', folderId);
    for (const f of files) {
      form.append('files', f);
    }
    xhr.send(form);
  });
}

export function formatBytes(bytesInput: string | number | bigint): string {
  const bytes = Number(bytesInput || 0);
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
}

export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
