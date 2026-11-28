'use client';

import React, { useEffect, useState } from 'react';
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
  Leaf,
  Search,
  Bell,
  Sun,
  Moon,
  LogOut,
  Menu,
  X,
} from 'lucide-react';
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

  useEffect(() => {
    if (!user) return;
    apiFetch<{ items: any[]; unreadCount: number }>('/analytics/notifications')
      .then(setNotifications)
      .catch(() => undefined);
  }, [user, activeTab]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="flex flex-col items-center gap-3">
          <div
            className="h-10 w-10 rounded-xl flex items-center justify-center text-white animate-pulse"
            style={{ backgroundColor: 'var(--accent-primary)' }}
          >
            <Leaf className="h-5 w-5" />
          </div>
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

  const navItems: Array<{ id: NavTab; label: string; icon: any; adminOnly?: boolean }> = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'drive', label: 'My Drive', icon: FolderOpen },
    { id: 'shared-with-me', label: 'Shared with me', icon: Users },
    { id: 'shared-by-me', label: 'Shared by me', icon: Share2 },
    { id: 'starred', label: 'Starred', icon: Star },
    { id: 'recent', label: 'Recent', icon: Clock },
    { id: 'trash', label: 'Trash', icon: Trash2 },
    { id: 'settings', label: 'Settings', icon: Settings },
    ...(isAdmin ? [{ id: 'admin' as NavTab, label: 'Admin Panel', icon: Shield, adminOnly: true }] : []),
  ];

  const quotaUsed = Number(user.quota?.usedBytes || 0);
  const quotaLimit = Number(user.quota?.limitBytes || 1);
  const quotaPct = Math.min(100, Math.round((quotaUsed / quotaLimit) * 100));

  const SidebarContent = (
    <div className="flex flex-col h-full justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <div
              className="h-9 w-9 rounded-xl flex items-center justify-center text-white shadow-xs"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <Leaf className="h-4 w-4" />
            </div>
            <div>
              <div className="font-bold text-base tracking-tight leading-none">CedarVault</div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Cloud Storage
              </div>
            </div>
          </div>
          <button onClick={() => setMobileMenuOpen(false)} className="lg:hidden p-1">
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-primary-soft)' : 'transparent',
                  color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Quota Mini Card */}
      <div className="p-3.5 rounded-2xl border space-y-2" style={{ backgroundColor: 'var(--bg-canvas)' }}>
        <div className="flex justify-between text-xs font-medium">
          <span>Storage</span>
          <span>{quotaPct}%</span>
        </div>
        <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
          <div
            className="h-full rounded-full"
            style={{
              width: `${Math.max(quotaPct, 2)}%`,
              backgroundColor: quotaPct >= 85 ? 'var(--accent-warm)' : 'var(--accent-primary)',
            }}
          />
        </div>
        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
          {formatBytes(quotaUsed)} of {formatBytes(quotaLimit)}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen flex">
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
          <div className="w-64 h-full border-r shadow-xl" style={{ backgroundColor: 'var(--bg-surface)' }}>
            {SidebarContent}
          </div>
          <div className="flex-1 bg-black/40" onClick={() => setMobileMenuOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header
          className="h-16 border-b px-4 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30"
          style={{ backgroundColor: 'var(--bg-surface)' }}
        >
          <div className="flex items-center gap-3 flex-1">
            <button onClick={() => setMobileMenuOpen(true)} className="lg:hidden p-2 rounded-lg border">
              <Menu className="h-4 w-4" />
            </button>
            <div className="relative flex-1 max-w-md">
              <Search className="h-4 w-4 absolute left-3 top-2.5 opacity-50" />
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
                className="w-full pl-9 pr-3 py-2 rounded-xl border text-sm focus:outline-none"
                style={{ backgroundColor: 'var(--bg-canvas)' }}
              />
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Notifications */}
            <div className="relative">
              <button
                onClick={() => setNotifOpen((o) => !o)}
                className="p-2 rounded-xl border relative hover:opacity-80 cursor-pointer"
                style={{ backgroundColor: 'var(--bg-canvas)' }}
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {notifications.unreadCount > 0 && (
                  <span
                    className="absolute -top-1 -right-1 h-4 w-4 rounded-full text-[10px] text-white flex items-center justify-center font-bold"
                    style={{ backgroundColor: 'var(--accent-warm)' }}
                  >
                    {notifications.unreadCount}
                  </span>
                )}
              </button>
              {notifOpen && (
                <div
                  className="absolute right-0 mt-2 w-80 rounded-2xl border shadow-xl p-4 z-50 space-y-3"
                  style={{ backgroundColor: 'var(--bg-surface)' }}
                >
                  <div className="flex items-center justify-between text-xs font-semibold">
                    <span>Notifications</span>
                    <button
                      onClick={async () => {
                        await apiFetch('/analytics/notifications/read-all', { method: 'POST' });
                        setNotifications((n) => ({
                          items: n.items.map((i) => ({ ...i, isRead: true })),
                          unreadCount: 0,
                        }));
                      }}
                      className="hover:underline cursor-pointer"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      Mark all read
                    </button>
                  </div>
                  <div className="max-h-64 overflow-y-auto space-y-2">
                    {notifications.items.length === 0 ? (
                      <p className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                        No notifications
                      </p>
                    ) : (
                      notifications.items.map((n) => (
                        <div
                          key={n.id}
                          className="p-2.5 rounded-xl text-xs"
                          style={{ backgroundColor: n.isRead ? 'var(--bg-canvas)' : 'var(--accent-primary-soft)' }}
                        >
                          <div className="font-semibold">{n.title}</div>
                          <div className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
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
              className="p-2 rounded-xl border hover:opacity-80 cursor-pointer"
              style={{ backgroundColor: 'var(--bg-canvas)' }}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </button>

            <div className="hidden sm:flex items-center gap-2 pl-2 border-l">
              <div className="text-right">
                <div className="text-xs font-semibold leading-none">{user.name}</div>
                <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {user.role.replace('_', ' ')}
                </div>
              </div>
              <button
                onClick={logout}
                className="p-2 rounded-xl border hover:opacity-80 cursor-pointer"
                title="Sign out"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-8 max-w-7xl w-full mx-auto">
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
