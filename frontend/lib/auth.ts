import { systemMessage } from "@/lib/ui-messages";
import { api } from "@/lib/api-client";

export type UserRole = "TECH_LEAD" | "DEVELOPER";

export function roleLabel(role: string) {
  if (role === "TECH_LEAD") return "Tech Lead";
  if (role === "DEVELOPER") return "Developer";
  return role;
}

export interface AuthUser {
  projectId: string;
  projectName: string;
  hasManagedIntegrations: boolean;
  id: string;
  email: string;
  name: string;
  role: UserRole;
}

export interface AuthSession {
  token: string;
  user: AuthUser;
}

const TOKEN_STORAGE_KEY = "triase_auth_token";
const USER_STORAGE_KEY = "triase_auth_user";

function canUseStorage(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function saveAuthSession(session: AuthSession): void {
  if (!canUseStorage()) {
    return;
  }

  window.localStorage.setItem(TOKEN_STORAGE_KEY, session.token);
  window.localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(session.user));
}

export function getAuthToken(): string | null {
  if (!canUseStorage()) {
    return null;
  }

  return window.localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function getStoredUser(): AuthUser | null {
  if (!canUseStorage()) {
    return null;
  }

  const raw = window.localStorage.getItem(USER_STORAGE_KEY);
  if (!raw) {
    return null;
  }

  try {
    return JSON.parse(raw) as AuthUser;
  } catch {
    return null;
  }
}

export function clearAuthSession(): void {
  if (!canUseStorage()) {
    return;
  }

  window.localStorage.removeItem(TOKEN_STORAGE_KEY);
  window.localStorage.removeItem(USER_STORAGE_KEY);
}

export function getAuthHeaders(): Record<string, string> {
  const token = getAuthToken();
  if (!token) {
    return {};
  }

  return { Authorization: `Bearer ${token}` };
}

export function extractApiError(error: unknown, fallback: string): string {
  if (!error || typeof error !== "object") {
    return fallback;
  }

  const record = error as { value?: unknown; message?: unknown };
  if (record.value && typeof record.value === "object") {
    // Eden represents HTML responses as an async stream and coerces it into Error.message.
    if (Symbol.asyncIterator in record.value) return fallback;
    const valueRecord = record.value as { error?: unknown; message?: unknown };
    if (typeof valueRecord.error === "string" && valueRecord.error.trim()) {
      return systemMessage(valueRecord.error);
    }
    if (typeof valueRecord.message === "string" && valueRecord.message.trim()) {
      return systemMessage(valueRecord.message);
    }
  } else if (typeof record.value === "string" && record.value.trim()) {
    return record.value.trimStart().startsWith("<") ? fallback : systemMessage(record.value);
  }

  if (typeof record.message === "string" && record.message.trim()) {
    return record.message.trimStart().startsWith("<") ? fallback : systemMessage(record.message);
  }

  return fallback;
}

export async function verifyStoredSession(): Promise<AuthUser | null> {
  const token = getAuthToken();
  if (!token) {
    return null;
  }

  try {
    const response = await api.api.auth.me.get({
      headers: { Authorization: `Bearer ${token}` },
    });

    if (response.error || !response.data?.user) {
      if (response.status === 401) {
        clearAuthSession();
      }
      return null;
    }

    saveAuthSession({ token, user: response.data.user });
    return response.data.user;
  } catch {
    return null;
  }
}

export async function logoutActiveSession(): Promise<void> {
  const token = getAuthToken();
  try {
    if (token) {
      await api.api.auth.logout.post(undefined, {
        headers: { Authorization: `Bearer ${token}` },
      });
    }
  } finally {
    clearAuthSession();
  }
}
