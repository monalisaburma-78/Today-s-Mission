import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from "react";
import * as authService from "@/services/auth";
import type { AuthUser, AuthTokens } from "@/services/auth";

interface AuthContextValue {
  user: AuthUser | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, displayName?: string) => Promise<void>;
  logout: () => Promise<void>;
  setTokensAndUser: (tokens: AuthTokens, user: AuthUser) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      const token = authService.getAccessToken();
      if (!token) { setIsLoading(false); return; }
      try {
        const me = await authService.getCurrentUser();
        setUser(me);
      } catch {
        // Access token expired — try refresh
        try {
          const tokens = await authService.refreshTokens();
          authService.setTokens(tokens);
          const me = await authService.getCurrentUser();
          setUser(me);
        } catch {
          authService.clearTokens();
        }
      }
      setIsLoading(false);
    };
    init();
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    const { tokens, user: u } = await authService.login(email, password);
    authService.setTokens(tokens);
    setUser(u);
  }, []);

  const register = useCallback(async (email: string, password: string, displayName?: string) => {
    const { tokens, user: u } = await authService.register(email, password, displayName);
    authService.setTokens(tokens);
    setUser(u);
  }, []);

  const logout = useCallback(async () => {
    await authService.logout();
    setUser(null);
  }, []);

  const setTokensAndUser = useCallback((tokens: AuthTokens, u: AuthUser) => {
    authService.setTokens(tokens);
    setUser(u);
  }, []);

  return (
    <AuthContext.Provider value={{ user, isLoading, isAuthenticated: !!user, login, register, logout, setTokensAndUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}
