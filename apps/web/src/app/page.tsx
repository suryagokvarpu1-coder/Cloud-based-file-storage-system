'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  LayoutDashboard,
  FolderOpen,
  Users,
  Share2,
  Star,
  Clock,
  Trash2,
  Settings,
  Shield,
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
import { CedarVaultLogo, CedarVaultMark } from '@/components/CedarVaultLogo';
import { AuthScreen } from '@/components/AuthScreen';
import { DashboardView } from '@/components/DashboardView';
import { DriveView } from '@/components/DriveView';
import { SettingsView } from '@/components/SettingsView';
import { AdminView } from '@/components/AdminView';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/context/theme-context';
import { apiFetch, formatBytes } from '@/lib/api';

type NavTab =
  | 'dashboard'
  | 'drive'
  | 'shared-with-me'
  | 'shared-by-me'
  | 'starred'
  | 'recent'
  | 'trash'
  | 'settings'
  | 'admin';

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  STANDARD_USER: 'Member',
};

export default function HomePage() {
  const { user, loading, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [notifications, setNotifications] = useState<{ items: any[]; unreadCount: number }>({
    items: [],
    unreadCount: 0,
  });
  const [notifOpen, setNotifOpen] = useState(false);
  const notifRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ items: any[]; unreadCount: number }>('/analytics/notifications')
      .then(setNotifications)
      .catch(() => undefined);
  }, [user, activeTab]);

  // Close notifications dropdown on outside click or Escape
  useEffect(() => {
    if (!notifOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setNotifOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [notifOpen]);

  // Close mobile sidebar on Escape
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
  }, [mobileMenuOpen]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <CedarVaultMark size={44} animated className="shadow-sm rounded-xl" />
          <p className="text-sm font-medium" style={{ color: 'var(--text-secondary)' }}>
            Loading CedarVault...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthScreen />;
  }

  const isAdmin = user.role === 'ADMIN' || user.role === 'SUPER_ADMIN';

  const workspaceItems: Array<{ id: NavTab; label: string; icon: any }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'drive', label: 'My Drive', icon: FolderOpen },
    { id: 'shared-with-me', label: 'Shared with me', icon: Users },
    { id: 'shared-by-me', label: 'Shared by me', icon: Share2 },
    { id: 'starred', label: 'Starred', icon: Star },
    { id: 'recent', label: 'Recent', icon: Clock },
    { id: 'trash', label: 'Trash', icon: Trash2 },
  ];

  const accountItems: Array<{ id: NavTab; label: string; icon: any }> = [
    { id: 'settings', label: 'Settings', icon: Settings },
    ...(isAdmin ? [{ id: 'admin' as NavTab, label: 'Admin Panel', icon: Shield }] : []),
  ];

  const quotaUsed = Number(user.quota?.usedBytes || 0);
  const quotaLimit = Number(user.quota?.limitBytes || 1);
  const quotaPct = Math.min(100, Math.round((quotaUsed / quotaLimit) * 100));

  const renderNavItem = (item: { id: NavTab; label: string; icon: any }) => {
    const Icon = item.icon;
    const active = activeTab === item.id;
    return (
      <button
        key={item.id}
        onClick={() => {
          setActiveTab(item.id);
          setMobileMenuOpen(false);
        }}
        className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
          active ? '' : 'cv-icon-btn'
        }`}
        style={{
          backgroundColor: active ? 'var(--accent-primary-soft)' : 'transparent',
          color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
        }}
      >
        <Icon className="h-4 w-4 shrink-0" />
        <span className="truncate">{item.label}</span>
      </button>
    );
  };

  const SidebarContent = (
    <div className="flex flex-col h-full justify-between p-4 gap-4 overflow-y-auto">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2 pt-1">
          <CedarVaultLogo size="sm" subtitle="Cloud Storage" />
          <button
            onClick={() => setMobileMenuOpen(false)}
            className="lg:hidden p-1.5 rounded-lg cv-icon-btn"
            aria-label="Close navigation"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="space-y-5" aria-label="Main navigation">
          <div className="space-y-1">
            <div
              className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Workspace
            </div>
            {workspaceItems.map(renderNavItem)}
          </div>

          <div className="space-y-1 pt-3 border-t">
            <div
              className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider"
              style={{ color: 'var(--text-muted)' }}
            >
              Account
            </div>
            {accountItems.map(renderNavItem)}
          </div>
        </nav>
      </div>

      <div className="space-y-3">
        {/* Quota Mini Card */}
        <div
          className="p-3.5 rounded-2xl border space-y-2.5"
          style={{ backgroundColor: 'var(--bg-canvas)' }}
        >
          <div className="flex items-center justify-between text-xs font-medium">
            <span style={{ color: 'var(--text-secondary)' }}>Storage used</span>
            <span className="font-semibold tabular-nums">{quotaPct}%</span>
          </div>
          <div
            className="h-2 rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--bg-subtle)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{
                width: `${Math.max(quotaPct, quotaUsed > 0 ? 2 : 0)}%`,
                backgroundColor: quotaPct >= 85 ? 'var(--accent-warm)' : 'var(--accent-primary)',
              }}
            />
          </div>
          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {formatBytes(quotaUsed)} of {formatBytes(quotaLimit)}
          </div>
        </div>

        {/* Mobile Sign Out */}
        <button
          onClick={logout}
          className="lg:hidden w-full flex items-center justify-between px-3.5 py-2.5 rounded-xl border text-xs font-medium cv-icon-btn"
          style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
        >
          <span className="truncate pr-2">{user.name}</span>
          <span className="inline-flex items-center gap-1.5 shrink-0" style={{ color: 'var(--accent-danger)' }}>
            <LogOut className="h-3.5 w-3.5" />
            Sign out
          </span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex">
      {/* Desktop Sidebar */}
      <aside
        className="hidden lg:block w-64 shrink-0 border-r sticky top-0 h-screen"
        style={{ backgroundColor: 'var(--bg-surface)' }}
      >
        {SidebarContent}
      </aside>

      {/* Mobile Sidebar */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="w-72 max-w-[85vw] h-full border-r shadow-2xl"
            style={{ backgroundColor: 'var(--bg-surface)' }}
          >
            {SidebarContent}
          </div>
          <div
            className="flex-1 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header
          className="h-16 border-b px-4 lg:px-8 flex items-center justify-between gap-3 sticky top-0 z-30"
          style={{ backgroundColor: 'var(--bg-surface)' }}
        >
          <div className="flex items-center gap-2.5 flex-1 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl border cv-icon-btn shrink-0"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
              aria-label="Open navigation"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div className="relative flex-1 max-w-md">
              <Search
                className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => {
                  setGlobalSearch(e.target.value);
                  if (e.target.value && activeTab === 'dashboard') {
                    setActiveTab('drive');
                  }
                }}
                placeholder="Search across your files..."
                className="w-full pl-9 pr-8 py-2 rounded-xl border text-sm transition-shadow"
                style={{ backgroundColor: 'var(--bg-canvas)' }}
              />
              {globalSearch && (
                <button
                  onClick={() => setGlobalSearch('')}
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg cv-icon-btn"
                  style={{ color: 'var(--text-muted)' }}
                  aria-label="Clear search"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* Notifications */}
            <div className="relative" ref={notifRef}>
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="p-2 rounded-xl border relative cv-icon-btn"
                style={{
                  backgroundColor: notifOpen ? 'var(--bg-subtle)' : 'var(--bg-canvas)',
                }}
                aria-label="Notifications"
                aria-expanded={notifOpen}
              >
                <Bell className="h-4 w-4" />
                {notifications.unreadCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full text-[10px] text-white flex items-center justify-center font-bold tabular-nums"
                    style={{ backgroundColor: 'var(--accent-warm)' }}
                  >
                    {notifications.unreadCount > 9 ? '9+' : notifications.unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div
                  className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl border shadow-xl p-4 z-50 space-y-3"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Notifications</span>
                    {notifications.unreadCount > 0 && (
                      <button
                        onClick={async () => {
                          await apiFetch('/analytics/notifications/read-all', { method: 'POST' });
                          setNotifications((n) => ({
                            items: n.items.map((i) => ({ ...i, isRead: true })),
                            unreadCount: 0,
                          }));
                        }}
                        className="hover:underline"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        Mark all read
                      </button>
                    )}
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-2 pr-0.5">
                    {notifications.items.length === 0 ? (
                      <p className="text-xs py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                        You&apos;re all caught up.
                      </p>
                    ) : (
                      notifications.items.map((n) => (
                        <div
                          key={n.id}
                          className="p-3 rounded-xl text-xs border"
                          style={{
                            backgroundColor: n.isRead ? 'var(--bg-canvas)' : 'var(--accent-primary-soft)',
                            borderColor: n.isRead ? 'var(--border-subtle)' : 'transparent',
                          }}
                        >
                          <div className="font-semibold">{n.title}</div>
                          <div className="mt-0.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                            {n.message}
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <button
              onClick={toggleTheme}
              className="p-2 rounded-xl border cv-icon-btn"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
              aria-label="Toggle color theme"
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden sm:flex items-center gap-2.5 pl-2.5 ml-0.5 border-l">
              <div className="text-right">
                <div className="text-xs font-semibold leading-none">{user.name}</div>
                <div className="text-[10px] mt-1 leading-none" style={{ color: 'var(--text-muted)' }}>
                  {ROLE_LABELS[user.role] || user.role.replace('_', ' ')}
                </div>
              </div>
              <button
                onClick={logout}
                className="p-2 rounded-xl border cv-icon-btn"
                style={{ backgroundColor: 'var(--bg-canvas)' }}
                title="Sign out"
                aria-label="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto">
          {activeTab === 'dashboard' && <DashboardView onNavigate={(t) => setActiveTab(t as NavTab)} />}
          {(activeTab === 'drive' ||
            activeTab === 'starred' ||
            activeTab === 'recent' ||
            activeTab === 'trash' ||
            activeTab === 'shared-with-me' ||
            activeTab === 'shared-by-me') && (
            <DriveView mode={activeTab} globalSearch={globalSearch} />
          )}
          {activeTab === 'settings' && <SettingsView />}
          {activeTab === 'admin' && isAdmin && <AdminView />}
        </main>
      </div>
    </div>
  );
}
