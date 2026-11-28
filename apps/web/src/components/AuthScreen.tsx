'use client';

import React, { useState } from 'react';
import { ShieldCheck, Leaf, ArrowRight, Lock, Mail, User as UserIcon, Sun, Moon } from 'lucide-react';
import { useAuth } from '@/context/auth-context';
import { useTheme } from '@/context/theme-context';
import { useToast } from '@/context/toast-context';
import { apiFetch } from '@/lib/api';

type Mode = 'login' | 'register' | 'forgot' | 'reset';

export function AuthScreen() {
  const { login, register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { notify } = useToast();

  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === 'login') {
        await login(email, password);
        notify('Welcome back to CedarVault', 'success');
      } else if (mode === 'register') {
        const res = await register(email, name, password);
        if (res?.emailVerifyToken) {
          await apiFetch('/auth/verify-email', {
            method: 'POST',
            body: JSON.stringify({ token: res.emailVerifyToken }),
          }).catch(() => undefined);
        }
        notify('Account created and workspace initialized!', 'success');
      } else if (mode === 'forgot') {
        const res = await apiFetch<any>('/auth/forgot-password', {
          method: 'POST',
          body: JSON.stringify({ email }),
        });
        if (res?.resetToken) {
          setResetToken(res.resetToken);
          notify('Reset token generated (pre-filled for dev testing)', 'info');
        } else {
          notify(res.message || 'Check your email for reset instructions', 'info');
        }
        setMode('reset');
      } else if (mode === 'reset') {
        await apiFetch('/auth/reset-password', {
          method: 'POST',
          body: JSON.stringify({ token: resetToken, newPassword: password }),
        });
        notify('Password updated! You can now sign in.', 'success');
        setMode('login');
      }
    } catch (err: any) {
      notify(err.message || 'Authentication failed', 'error');
    } finally {
      setBusy(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPass: string) => {
    setMode('login');
    setEmail(demoEmail);
    setPassword(demoPass);
  };

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left Brand Panel */}
      <div
        className="lg:w-5/12 p-8 lg:p-14 flex flex-col justify-between border-b lg:border-b-0 lg:border-r"
        style={{ backgroundColor: 'var(--bg-subtle)' }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className="h-10 w-10 rounded-xl flex items-center justify-center text-white shadow-sm"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <Leaf className="h-5 w-5" />
            </div>
            <div>
              <span className="font-bold text-lg tracking-tight">CedarVault</span>
              <span className="block text-xs" style={{ color: 'var(--text-secondary)' }}>
                Encrypted Cloud Workspace
              </span>
            </div>
          </div>
          <button
            onClick={toggleTheme}
            className="p-2 rounded-lg border hover:opacity-80 transition-opacity"
            style={{ backgroundColor: 'var(--bg-surface)' }}
            aria-label="Toggle color theme"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>
        </div>

        <div className="my-12 lg:my-0 space-y-6">
          <div
            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium"
            style={{ backgroundColor: 'var(--accent-primary-soft)', color: 'var(--accent-primary)' }}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Zero-Trust Object Storage & Signed URLs
          </div>
          <h1 className="text-3xl lg:text-4xl font-bold tracking-tight leading-tight">
            Your files, organized with quiet precision.
          </h1>
          <p className="text-base leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Upload large files with resumable multipart streaming, collaborate with granular permissions,
            track version history, and govern your organization from a single console.
          </p>

          <div className="grid grid-cols-2 gap-3 pt-2">
            {[
              { label: 'Encryption', value: 'AES-256-GCM' },
              { label: 'Chunked Uploads', value: 'Resumable' },
              { label: 'Access Control', value: 'RBAC + IDOR' },
              { label: 'Share Links', value: 'Expiring & Pass' },
            ].map((item) => (
              <div
                key={item.label}
                className="p-3.5 rounded-xl border"
                style={{ backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  {item.label}
                </div>
                <div className="text-sm font-semibold mt-0.5">{item.value}</div>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
          CedarVault Cloud Storage Platform &bull; Production Architecture
        </div>
      </div>

      {/* Right Auth Form */}
      <div className="flex-1 flex items-center justify-center p-6 lg:p-14">
        <div
          className="w-full max-w-md rounded-2xl border p-8 shadow-sm"
          style={{ backgroundColor: 'var(--bg-surface)' }}
        >
          <div className="mb-6">
            <h2 className="text-2xl font-bold tracking-tight">
              {mode === 'login' && 'Sign in to your vault'}
              {mode === 'register' && 'Create your account'}
              {mode === 'forgot' && 'Reset your password'}
              {mode === 'reset' && 'Set a new password'}
            </h2>
            <p className="text-sm mt-1" style={{ color: 'var(--text-secondary)' }}>
              {mode === 'login' && 'Enter your credentials or use a demo account below.'}
              {mode === 'register' && 'Start with 5 GB of encrypted cloud storage.'}
              {mode === 'forgot' && 'Enter your email to receive a password reset token.'}
              {mode === 'reset' && 'Enter your reset token and choose a new password.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label className="block text-xs font-medium mb-1.5">Full Name</label>
                <div className="relative">
                  <UserIcon className="h-4 w-4 absolute left-3 top-3 opacity-50" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Aria Chen"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2"
                    style={{ backgroundColor: 'var(--bg-canvas)' }}
                  />
                </div>
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'forgot') && (
              <div>
                <label className="block text-xs font-medium mb-1.5">Email Address</label>
                <div className="relative">
                  <Mail className="h-4 w-4 absolute left-3 top-3 opacity-50" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2"
                    style={{ backgroundColor: 'var(--bg-canvas)' }}
                  />
                </div>
              </div>
            )}

            {mode === 'reset' && (
              <div>
                <label className="block text-xs font-medium mb-1.5">Reset Token</label>
                <input
                  type="text"
                  required
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  placeholder="Paste reset token"
                  className="w-full px-3 py-2.5 rounded-xl border text-sm font-mono focus:outline-none"
                  style={{ backgroundColor: 'var(--bg-canvas)' }}
                />
              </div>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'reset') && (
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-medium">
                    {mode === 'reset' ? 'New Password' : 'Password'}
                  </label>
                  {mode === 'login' && (
                    <button
                      type="button"
                      onClick={() => setMode('forgot')}
                      className="text-xs font-medium hover:underline"
                      style={{ color: 'var(--accent-warm)' }}
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="h-4 w-4 absolute left-3 top-3 opacity-50" />
                  <input
                    type="password"
                    required
                    minLength={mode === 'login' ? 1 : 8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border text-sm focus:outline-none focus:ring-2"
                    style={{ backgroundColor: 'var(--bg-canvas)' }}
                  />
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="w-full py-2.5 px-4 rounded-xl text-white font-medium text-sm flex items-center justify-center gap-2 transition-all hover:opacity-95 disabled:opacity-60 cursor-pointer"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              {busy ? 'Please wait...' : mode === 'login' ? 'Sign In' : mode === 'register' ? 'Create Account' : mode === 'forgot' ? 'Send Reset Token' : 'Update Password'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>

          <div className="mt-5 text-center text-sm" style={{ color: 'var(--text-secondary)' }}>
            {mode === 'login' ? (
              <>
                New to CedarVault?{' '}
                <button
                  onClick={() => setMode('register')}
                  className="font-semibold hover:underline cursor-pointer"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Create an account
                </button>
              </>
            ) : (
              <button
                onClick={() => setMode('login')}
                className="font-semibold hover:underline cursor-pointer"
                style={{ color: 'var(--accent-primary)' }}
              >
                Back to sign in
              </button>
            )}
          </div>

          {/* Quick Demo Accounts */}
          <div className="mt-6 pt-5 border-t">
            <div className="text-xs font-medium mb-2.5" style={{ color: 'var(--text-muted)' }}>
              Quick Demo Credentials
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => fillDemo('demo@cedarvault.io', 'CedarUser!2026')}
                className="px-2.5 py-2 rounded-lg border text-xs font-medium hover:opacity-80 transition-opacity cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                Standard User
              </button>
              <button
                type="button"
                onClick={() => fillDemo('admin@cedarvault.io', 'CedarAdmin!2026')}
                className="px-2.5 py-2 rounded-lg border text-xs font-medium hover:opacity-80 transition-opacity cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                Admin
              </button>
              <button
                type="button"
                onClick={() => fillDemo('superadmin@cedarvault.io', 'CedarSuper!2026')}
                className="px-2.5 py-2 rounded-lg border text-xs font-medium hover:opacity-80 transition-opacity cursor-pointer"
                style={{ backgroundColor: 'var(--bg-subtle)' }}
              >
                Super Admin
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
