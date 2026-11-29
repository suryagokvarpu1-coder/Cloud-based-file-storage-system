'use client';

import React from 'react';
import Link from 'next/link';
import { ShieldCheck, Lock, Globe } from 'lucide-react';
import { CedarVaultLogo } from '@/components/CedarVaultLogo';

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer
      className="border-t py-6 px-4 lg:px-8"
      style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
    >
      <div className="max-w-7xl mx-auto flex flex-col gap-5">
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <CedarVaultLogo size="sm" subtitle="Encrypted Cloud Storage & Collaboration" />
            <p className="text-xs max-w-md" style={{ color: 'var(--text-muted)' }}>
              Zero-trust object storage with AES-256-GCM encryption, resumable uploads, and signed link sharing.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <Lock className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} />
              AES-256-GCM
            </span>
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <ShieldCheck className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} />
              Signed URLs
            </span>
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border"
              style={{ backgroundColor: 'var(--bg-subtle)' }}
            >
              <Globe className="h-3 w-3" style={{ color: 'var(--accent-warm)' }} />
              RBAC Governance
            </span>
          </div>
        </div>

        <div
          className="pt-4 border-t flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs"
          style={{ color: 'var(--text-muted)' }}
        >
          <div>
            &copy; {year} CedarVault&reg;. All rights reserved. Registered {year}.
          </div>
          <div className="flex items-center gap-4">
            <Link href="/" className="hover:underline" style={{ color: 'var(--text-secondary)' }}>
              Home
            </Link>
            <a
              href="https://github.com/suryagokvarpu1-coder/Cloud-based-file-storage-system"
              target="_blank"
              rel="noopener noreferrer"
              className="hover:underline"
              style={{ color: 'var(--text-secondary)' }}
            >
              GitHub
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
