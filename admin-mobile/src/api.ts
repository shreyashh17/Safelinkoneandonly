import * as SecureStore from 'expo-secure-store';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'https://safelinkoneandonly-sree.onrender.com').replace(/\/$/, '');
const TOKEN_KEY = 'safelink_admin_session';
export type Admin = { uid: string; name: string; email: string; role: 'admin' };
export type AlertItem = { id: string; uid: string; type?: string; message?: string; status?: string; timestamp?: string; latitude?: number; longitude?: number };
export type Complaint = { id: string; uid: string; text?: string; category?: string; status?: string; createdAt?: string; distress?: { isDistress?: boolean } };
export type Citizen = { uid: string; name: string; email: string; phone?: string; role?: string };
export type Location = { uid: string; latitude: number; longitude: number; updatedAt?: string; accuracy?: number };
export type DashboardStats = { totalUsers: number; totalAlerts: number; activeAlerts: number; resolvedAlerts: number; totalComplaints: number; distressComplaints: number };
export type CallLog = { id: string; uid: string; serviceType?: string; stationName?: string; stationPhone?: string; timestamp?: string; latitude?: number; longitude?: number };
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
    // An empty array is a valid response when there are no SOS alerts, reports or calls.
    if (data === null || typeof data !== 'object' || (!Array.isArray(data) && Object.keys(data).length === 0)) throw new ApiError('SafeLink returned an invalid response. Retry after the server wakes up.', 502);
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

export async function setupAdminAccount(name: string, email: string, password: string, adminSetupKey: string, existingAccount: boolean): Promise<Admin> {
  const path = existingAccount ? '/api/auth/upgrade' : '/api/auth/register';
  const result = await request<Admin & { token: string }>(path, {
    method: 'POST',
    body: JSON.stringify({ name: name.trim(), email: email.trim(), password, adminSetupKey, role: 'admin' }),
  });
  if (result.role !== 'admin' || !result.uid || !result.token) throw new ApiError('Administrator setup was not confirmed by the server.', 502);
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
  // One unavailable optional route should not blank the entire admin dashboard.
  const results = await Promise.allSettled([
    request<DashboardStats>('/api/admin/stats'),
    request<AlertItem[]>('/api/admin/alerts'),
    request<Complaint[]>('/api/admin/complaints'),
    request<Citizen[]>('/api/admin/users'),
    request<Location[]>('/api/admin/locations'),
    request<Broadcast[]>('/api/broadcast'),
    request<CallLog[]>('/api/admin/call-logs'),
  ] as const);
  const invalidAuth = results.find(r => r.status === 'rejected' && r.reason instanceof ApiError && [401, 403].includes(r.reason.status));
  if (invalidAuth && invalidAuth.status === 'rejected') throw invalidAuth.reason;
  if (results[0].status === 'rejected') throw results[0].reason;
  const names = ['Statistics', 'SOS', 'Reports', 'People', 'Locations', 'Announcements', 'Calls'];
  const warnings = results.flatMap((r, i) => r.status === 'rejected' ? [names[i]] : []);
  const fallback = <T>(index: number, empty: T): T => {
    const r = results[index];
    return r.status === 'fulfilled' ? r.value as T : empty;
  };
  return {
    stats: results[0].value,
    alerts: fallback<AlertItem[]>(1, []),
    complaints: fallback<Complaint[]>(2, []),
    citizens: fallback<Citizen[]>(3, []),
    locations: fallback<Location[]>(4, []),
    announcements: fallback<Broadcast[]>(5, []),
    callLogs: fallback<CallLog[]>(6, []),
    warnings,
  };
}

export async function resolveAlert(id: string): Promise<void> {
  await request(`/api/sos/${encodeURIComponent(id)}/resolve`, { method: 'PATCH' });
}

export async function publishAnnouncement(title: string, message: string, severity: string, area: string): Promise<void> {
  await request('/api/broadcast', { method: 'POST', body: JSON.stringify({ title, message, severity, area }) });
}

export async function updateComplaintStatus(id: string, status: 'in_progress' | 'resolved'): Promise<void> {
  await request(`/api/admin/complaints/${encodeURIComponent(id)}/status`, {
    method: 'PATCH', body: JSON.stringify({ status }),
  });
}
