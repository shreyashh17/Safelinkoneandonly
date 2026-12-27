import * as SecureStore from 'expo-secure-store';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://safelinkoneandonly-sree.onrender.com').replace(/\/$/, '');
const TOKEN_KEY = 'safelink_admin_session';
export type Admin = { uid: string; name: string; email: string; role: 'admin' };
export type AlertItem = { id: string; uid: string; type?: string; message?: string; status?: string; timestamp?: string; latitude?: number; longitude?: number };
export type Complaint = { id: string; uid: string; text?: string; category?: string; status?: string; createdAt?: string; distress?: { isDistress?: boolean } };
export type Citizen = { uid: string; name: string; email: string; phone?: string; role?: string };
export type Location = { uid: string; latitude: number; longitude: number; updatedAt?: string; accuracy?: number };
export type DashboardStats = { totalUsers: number; totalAlerts: number; activeAlerts: number; resolvedAlerts: number; totalComplaints: number; distressComplaints: number };
export type Broadcast = { id: string; title: string; message: string; severity?: string; area?: string; timestamp?: string };

export async function readToken(): Promise<string | null> { return SecureStore.getItemAsync(TOKEN_KEY); }
export async function saveToken(token: string): Promise<void> { await SecureStore.setItemAsync(TOKEN_KEY, token); }
export async function clearToken(): Promise<void> { await SecureStore.deleteItemAsync(TOKEN_KEY); }

export class ApiError extends Error {
  constructor(message: string, public readonly status: number) { super(message); this.name = 'ApiError'; }
}
export async function request<T>(path: string, options: RequestInit = {}, tokenOverride?: string): Promise<T> {
  const token = tokenOverride || await readToken();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 90000);
  try {
    const response = await fetch(API_URL + path, {
      ...options,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers,
      },
    });
    const data: any = await response.json().catch(() => ({}));
    if (!response.ok) throw new ApiError(typeof data.error === 'string' ? data.error : `Request failed (${response.status})`, response.status);
    if (!data || typeof data !== 'object' || Object.keys(data).length === 0) throw new ApiError('SafeLink returned an invalid response. Retry after the server wakes up.', 502);
    return data as T;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(error instanceof Error && error.name === 'AbortError' ? 'The server took too long to respond.' : 'Could not connect to SafeLink. Check your internet connection.', 0);
  } finally { clearTimeout(timeout); }
}

export async function signIn(email: string, password: string): Promise<Admin> {
  const result = await request<Admin & { token: string }>('/api/auth/login', {
    method: 'POST', body: JSON.stringify({ email: email.trim(), password }),
  });
  if (result.role !== 'admin') throw new ApiError('This is an administrator-only app. Your account does not have admin access.', 403);
  if (!result.token || !result.uid) throw new ApiError('Invalid login response. Please retry.', 502);
  await saveToken(result.token);
  return { uid: result.uid, name: result.name, email: result.email, role: 'admin' };
}

export async function restoreSession(): Promise<Admin | null> {
  const token = await readToken();
  if (!token) return null;
  try {
    const user = await request<Admin>('/api/auth/me', {}, token);
    if (user.role !== 'admin') { await clearToken(); return null; }
    return user;
  } catch (error) {
    // Retain token if Render is asleep or the device is offline; never show admin data without verification.
    if (!(error instanceof ApiError) || ![401, 403, 404].includes(error.status)) throw error;
    await clearToken(); return null;
  }
}

export async function loadDashboard() {
  const [stats, alerts, complaints, citizens, locations, announcements] = await Promise.all([
    request<DashboardStats>('/api/admin/stats'),
    request<AlertItem[]>('/api/admin/alerts'),
    request<Complaint[]>('/api/admin/complaints'),
    request<Citizen[]>('/api/admin/users'),
    request<Location[]>('/api/admin/locations'),
    request<Broadcast[]>('/api/broadcast'),
  ]);
  return { stats, alerts, complaints, citizens, locations, announcements };
}

export async function resolveAlert(id: string): Promise<void> {
  await request(`/api/sos/${encodeURIComponent(id)}/resolve`, { method: 'PATCH' });
}

export async function publishAnnouncement(title: string, message: string, severity: string, area: string): Promise<void> {
  await request('/api/broadcast', { method: 'POST', body: JSON.stringify({ title, message, severity, area }) });
}
