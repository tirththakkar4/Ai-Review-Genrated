import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { authService } from '../services/authService';

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [admin, setAdmin] = useState(null);
  const [aiStatus, setAiStatus] = useState(null);
  const [loading, setLoading] = useState(true);

  const refreshSession = useCallback(async () => {
    try {
      const data = await authService.getMe();
      setAdmin(data.admin);
      setAiStatus(data.aiStatus || null);
    } catch {
      setAdmin(null);
      setAiStatus(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshSession();
  }, [refreshSession]);

  const login = async (credentials) => {
    const data = await authService.login(credentials);
    setAdmin(data.admin);
    setAiStatus(data.aiStatus || null);
    return data;
  };

  const logout = async () => {
    await authService.logout();
    setAdmin(null);
    setAiStatus(null);
  };

  return (
    <AuthContext.Provider value={{ admin, aiStatus, loading, login, logout, refreshSession }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
