'use client';

import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch, getAccessToken, setTokens } from '@/lib/api';
import { initFirebaseAnalytics, signInWithGooglePopup, trackFirebaseEvent } from '@/lib/firebase';

export interface UserProfile {
  id: string;
  email: string;
  name: string;
  avatarKey?: string | null;
  emailVerified: boolean;
  status: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'STANDARD_USER';
  quota?: {
    limitBytes: string;
    usedBytes: string;
    warningThresholdPct: number;
  } | null;
  lastLoginAt?: string;
  createdAt: string;
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  register: (email: string, name: string, password: string) => Promise<any>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  loading: true,
  login: async () => {},
  loginWithGoogle: async () => {},
  register: async () => {},
  logout: async () => {},
  refreshProfile: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);

  const refreshProfile = useCallback(async () => {
    const token = getAccessToken();
    if (!token) {
      setUser(null);
      setLoading(false);
      return;
    }
    try {
      const profile = await apiFetch<UserProfile>('/users/me');
      setUser(profile);
    } catch {
      setTokens(null, null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshProfile();
    initFirebaseAnalytics();
  }, [refreshProfile]);

  const login = async (email: string, password: string) => {
    const data = await apiFetch<any>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    trackFirebaseEvent('login', { method: 'password' });
  };

  const loginWithGoogle = async () => {
    const idToken = await signInWithGooglePopup();
    const data = await apiFetch<any>('/auth/firebase', {
      method: 'POST',
      body: JSON.stringify({ idToken }),
    });
    setTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    trackFirebaseEvent('login', { method: 'google_firebase' });
  };

  const register = async (email: string, name: string, password: string) => {
    const data = await apiFetch<any>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, name, password }),
    });
    setTokens(data.accessToken, data.refreshToken);
    setUser(data.user);
    trackFirebaseEvent('sign_up', { method: 'password' });
    return data;
  };

  const logout = async () => {
    try {
      await apiFetch('/auth/logout', { method: 'POST' });
    } catch {
      // Ignore network errors on logout
    }
    setTokens(null, null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, loginWithGoogle, register, logout, refreshProfile }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
