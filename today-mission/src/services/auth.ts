export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  avatarUrl?: string | null;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

const API_BASE = import.meta.env.VITE_API_URL ?? "";

const ACCESS_KEY = "tm_access_token";
const REFRESH_KEY = "tm_refresh_token";

export function getAccessToken(): string | null {
  return localStorage.getItem(ACCESS_KEY);
}

export function getRefreshToken(): string | null {
  return localStorage.getItem(REFRESH_KEY);
}

export function setTokens(tokens: AuthTokens): void {
  localStorage.setItem(ACCESS_KEY, tokens.accessToken);
  localStorage.setItem(REFRESH_KEY, tokens.refreshToken);
}

export function clearTokens(): void {
  localStorage.removeItem(ACCESS_KEY);
  localStorage.removeItem(REFRESH_KEY);
}

// ─── API helpers ──────────────────────────────────────────────────────────────

async function post<T>(path: string, body: unknown, token?: string): Promise<T> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (token) headers["Authorization"] = `Bearer ${token}`;
  const res = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

async function get<T>(path: string, token: string): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? `Request failed (${res.status})`);
  return data as T;
}

// ─── Auth operations ──────────────────────────────────────────────────────────

export async function register(
  email: string,
  password: string,
  displayName?: string
): Promise<{ tokens: AuthTokens; user: AuthUser }> {
  const data = await post<{ accessToken: string; refreshToken: string; user: AuthUser }>(
    "/auth/register",
    { email, password, displayName }
  );
  return {
    tokens: { accessToken: data.accessToken, refreshToken: data.refreshToken },
    user: data.user,
  };
}

export async function login(
  email: string,
  password: string
): Promise<{ tokens: AuthTokens; user: AuthUser }> {
  const data = await post<{ accessToken: string; refreshToken: string; user: AuthUser }>(
    "/auth/login",
    { email, password }
  );
  return {
    tokens: { accessToken: data.accessToken, refreshToken: data.refreshToken },
    user: data.user,
  };
}

export async function refreshTokens(): Promise<AuthTokens> {
  const refreshToken = getRefreshToken();
  if (!refreshToken) throw new Error("No refresh token stored");
  const data = await post<{ accessToken: string; refreshToken: string }>(
    "/auth/refresh",
    { refreshToken }
  );
  return { accessToken: data.accessToken, refreshToken: data.refreshToken };
}

export async function logout(): Promise<void> {
  const refreshToken = getRefreshToken();
  await post("/auth/logout", { refreshToken }).catch(() => {});
  clearTokens();
}

export async function getCurrentUser(): Promise<AuthUser> {
  const token = getAccessToken();
  if (!token) throw new Error("Not authenticated");
  return get<AuthUser>("/auth/me", token);
}

export function getGoogleAuthUrl(): string {
  return `${API_BASE}/auth/google`;
}

export function getGitHubAuthUrl(): string {
  return `${API_BASE}/auth/github`;
}
