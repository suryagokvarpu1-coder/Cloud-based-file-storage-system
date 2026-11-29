'use client';

import React from 'react';

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer
      className="border-t py-4 px-4 lg:px-8"
      style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted)' }}
    >
      <div className="max-w-7xl mx-auto text-center text-xs">
        &copy; {year} CedarVault&reg;. All rights reserved. Registered {year}.
      </div>
    </footer>
  );
}
