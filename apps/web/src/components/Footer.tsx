'use client';

import React from 'react';
import Link from 'next/link';

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer
      className="border-t py-4 px-4 lg:px-8"
      style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted)' }}
    >
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs">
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
    </footer>
  );
}
