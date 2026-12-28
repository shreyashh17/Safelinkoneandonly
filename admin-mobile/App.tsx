import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, AppState, KeyboardAvoidingView, Linking,
  Platform, RefreshControl, ScrollView, StatusBar, StyleSheet, Text,
  TextInput, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  Admin, AlertItem, ApiError, Broadcast, CallLog, Citizen, Complaint, DashboardStats,
  Location, API_URL, clearToken, loadDashboard, publishAnnouncement,
  resolveAlert, restoreSession, setupAdminAccount, signIn, updateComplaintStatus,
} from './src/api';
import { C } from './src/theme';

type Tab = 'overview' | 'alerts' | 'reports' | 'calls' | 'people' | 'updates';
type Dashboard = Awaited<ReturnType<typeof loadDashboard>>;
const TABS: { key: Tab; name: string; symbol: string }[] = [
  { key: 'overview', name: 'Overview', symbol: '◫' },
  { key: 'alerts', name: 'SOS', symbol: '◉' },
  { key: 'reports', name: 'Reports', symbol: '▤' },
  { key: 'calls', name: 'Calls', symbol: '☎' },
  { key: 'people', name: 'People', symbol: '♙' },
  { key: 'updates', name: 'Updates', symbol: '◇' },
];

const fmtDate = (date?: string) => {
  if (!date) return 'Unknown time';
  const d = new Date(date);
  return isNaN(d.getTime()) ? 'Unknown time' : d.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' });
};
const coordsValid = (lat: unknown, lng: unknown) =>
  typeof lat === 'number' && typeof lng === 'number' &&
  Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
const mapOpen = (lat?: number, lng?: number) => {
  if (!coordsValid(lat, lng)) return;
  Linking.openURL(`https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=16/${lat}/${lng}`)
    .catch(() => Alert.alert('Map unavailable', 'Could not open the map application.'));
};
const errorText = (err: unknown) => err instanceof Error ? err.message : 'Something went wrong';

function Label({ children, color = C.muted }: { children: React.ReactNode; color?: string }) {
  return <Text style={{ color, fontSize: 12, lineHeight: 18 }}>{children}</Text>;
}
function Panel({ children, style }: { children: React.ReactNode; style?: any }) {
  return <View style={[styles.panel, style]}>{children}</View>;
}
function Pill({ text, tint = C.blue }: { text: string; tint?: string }) {
  return <View style={[styles.pill, { borderColor: tint + '65', backgroundColor: tint + '18' }]}>
    <Text style={{ color: tint, fontSize: 10, fontWeight: '800', letterSpacing: 0.4 }}>{text.toUpperCase()}</Text>
  </View>;
}
function SmallButton({ title, onPress, variant = 'blue', disabled = false }: {
  title: string; onPress: () => void; variant?: 'blue' | 'green' | 'muted'; disabled?: boolean;
}) {
  const color = variant === 'green' ? C.green : variant === 'muted' ? C.muted : C.blue;
  return <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={onPress}
    style={[styles.smallButton, { borderColor: color + '65', opacity: disabled ? 0.5 : 1 }]}>
    <Text style={{ color, fontWeight: '700', fontSize: 12 }}>{title}</Text>
  </TouchableOpacity>;
}
function SectionTitle({ title, right }: { title: string; right?: string }) {
  return <View style={styles.sectionTitleRow}><Text style={styles.sectionTitle}>{title}</Text>
    {right ? <Label>{right}</Label> : null}</View>;
}
function Stat({ name, value, tint }: { name: string; value: number; tint: string }) {
  return <View style={styles.statCard}>
    <View style={[styles.dot, { backgroundColor: tint }]} />
    <Text style={styles.statNumber}>{value}</Text><Text style={styles.statName}>{name}</Text>
  </View>;
}

function Login({ onSuccess }: { onSuccess: (admin: Admin) => void }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [setup, setSetup] = useState(false);
  const [existing, setExisting] = useState(true);
  const [setupKey, setSetupKey] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    if (!email.includes('@') || password.length < 6) { setError('Enter your email and password (at least 6 characters).'); return; }
    if (setup && (!setupKey.trim() || (!existing && !name.trim()))) { setError('Enter the private admin setup key and your full name for a new account.'); return; }
    setBusy(true); setError('');
    try {
      const admin = setup ? await setupAdminAccount(name, email, password, setupKey, existing) : await signIn(email, password);
      setSetupKey('');
      onSuccess(admin);
    }
    catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };
  return <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={styles.loginScroll} keyboardShouldPersistTaps="handled">
      <View style={styles.logo}><Text style={styles.logoGlyph}>✦</Text></View>
      <View style={styles.onlineRow}><View style={styles.onlineDot}/><Text style={styles.overline}>SAFELINK / ADMIN OPERATIONS</Text></View>
      <Text style={styles.loginHeading}>Monitor. Act.{ '\n' }Stay connected.</Text>
      <Text style={styles.loginSub}>A focused operations dashboard for SOS alerts, citizen reports and announcements — synced with the SafeLink app and website.</Text>
      <Panel style={{ marginTop: 34 }}>
        <Text style={styles.formHeading}>{setup ? 'Activate administrator access' : 'Administrator sign in'}</Text>
        <Text style={styles.inputLabel}>EMAIL ADDRESS</Text>
        <TextInput placeholder="admin@example.com" placeholderTextColor={C.subtle} value={email}
          onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email"
          style={styles.input} accessibilityLabel="Admin email" />
        <Text style={styles.inputLabel}>PASSWORD</Text>
        <TextInput placeholder="Your password" placeholderTextColor={C.subtle} value={password}
          onChangeText={setPassword} secureTextEntry autoComplete="current-password"
          style={styles.input} accessibilityLabel="Admin password" />
        {setup && <>
          <View style={styles.filterRow}>
            <SmallButton title="Existing citizen account" onPress={() => setExisting(true)} variant={existing ? 'green' : 'muted'} />
            <SmallButton title="Create new admin account" onPress={() => setExisting(false)} variant={!existing ? 'green' : 'muted'} />
          </View>
          {!existing && <>
            <Text style={styles.inputLabel}>FULL NAME</Text>
            <TextInput style={styles.input} value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor={C.subtle} />
          </>}
          <Text style={styles.inputLabel}>PRIVATE ADMIN SETUP KEY</Text>
          <TextInput style={styles.input} value={setupKey} onChangeText={setSetupKey} secureTextEntry autoCapitalize="none" autoCorrect={false} placeholder="Key configured on Render" placeholderTextColor={C.subtle} />
          <Label>The key must match the protected ADMIN_SETUP_KEY on Render. It is sent only to the backend over HTTPS and is never saved on your device.</Label>
        </>}
        {error ? <Text style={styles.error}>{error}</Text> : null}
        <TouchableOpacity onPress={submit} disabled={busy} style={[styles.primaryButton, { opacity: busy ? .6 : 1 }]}>
          {busy ? <ActivityIndicator color={C.bg} /> : <Text style={styles.primaryText}>{setup ? 'Verify key and activate admin  →' : 'Sign in to console  →'}</Text>}
        </TouchableOpacity>
        <Text style={styles.loginHint}>Only authorized administrator accounts can sign in. Administrator setup requires the private setup key configured by the project owner.</Text>
      <SmallButton title={setup ? 'Back to sign in' : 'First time? Activate admin account'} onPress={() => { setSetup(!setup); setError(''); setSetupKey(''); }} />
      <SmallButton title="Open SafeLink website" variant="muted" onPress={() => Linking.openURL('https://safelink-web-seven.vercel.app').catch(() => Alert.alert('Cannot open website'))} />
      <Label>First connection can take up to 90 seconds on the free server.</Label>
      </Panel>
      <Text style={styles.disclaimer}>DEMO ENVIRONMENT · NOT A PUBLIC EMERGENCY SERVICE</Text>
    </ScrollView>
  </KeyboardAvoidingView>;
}

function Overview({ data, go }: { data: Dashboard; go: (tab: Tab) => void }) {
  const { stats, alerts, complaints, locations } = data;
  const active = alerts.filter(item => item.status === 'active');
  const latest = active.slice(0, 3);
  return <>
    <View style={styles.hero}>
      <View style={styles.heroTop}><Pill text="Shared live data" tint={C.green} /><Text style={styles.heroSymbol}>✳</Text></View>
      <Text style={styles.heroNumber}>{stats.activeAlerts}</Text>
      <Text style={styles.heroTitle}>Active SOS queue</Text>
      <Text style={styles.heroDesc}>Created by citizen devices and visible in the web dashboard.</Text>
      <TouchableOpacity onPress={() => go('alerts')} style={styles.heroLink}><Text style={styles.heroLinkText}>Review alert queue  →</Text></TouchableOpacity>
    </View>
    <SectionTitle title="Network snapshot" right="Auto-refresh enabled" />
    <View style={styles.statGrid}>
      <Stat name="Citizen accounts" value={stats.totalUsers} tint={C.blue} />
      <Stat name="Total SOS" value={stats.totalAlerts} tint={C.red} />
      <Stat name="Resolved" value={stats.resolvedAlerts} tint={C.green} />
      <Stat name="Reports" value={stats.totalComplaints} tint={C.yellow} />
    </View>
    <SectionTitle title="Priority queue" right={`${latest.length} shown`} />
    {latest.length ? latest.map(item => <Panel key={item.id}>
      <View style={styles.cardTop}><Pill text="Needs review" tint={C.red} /><Label>{fmtDate(item.timestamp)}</Label></View>
      <Text style={styles.cardTitle}>{item.type || 'SOS'} · {item.message || 'Location alert'}</Text>
      <Label>Citizen ID: {(item.uid || 'Unknown').slice(0, 12)}…</Label>
    </Panel>) : <Panel><Text style={styles.emptyTitle}>Queue is clear</Text><Label>No active demo SOS alerts at the moment.</Label></Panel>}
    <View style={styles.summaryLine}><Label>{locations.length} location updates in the shared store</Label><Label>{complaints.length} complaints logged</Label></View>
  </>;
}

function AlertsTab({ items, resolving, onResolve, citizens }: {
  items: AlertItem[]; resolving: string | null; onResolve: (id: string) => void; citizens: Citizen[];
}) {
  const [filter, setFilter] = useState<'active' | 'all'>('active');
  const [search, setSearch] = useState('');
  const byId = new Map(citizens.map(u => [u.uid, u]));
  const shown = items.filter(a => (filter === 'all' || a.status === 'active') && [a.id, a.type, a.message, byId.get(a.uid)?.name].join(' ').toLowerCase().includes(search.toLowerCase()));
  return <>
    <TextInput style={styles.input} value={search} onChangeText={setSearch} placeholder="Search alerts or citizen name" placeholderTextColor={C.subtle} />
    <View style={styles.filterRow}>
      <TouchableOpacity onPress={() => setFilter('active')} style={[styles.filter, filter === 'active' && styles.filterSelected]}><Text style={[styles.filterText, filter === 'active' && styles.filterSelectedText]}>Active ({items.filter(a => a.status === 'active').length})</Text></TouchableOpacity>
      <TouchableOpacity onPress={() => setFilter('all')} style={[styles.filter, filter === 'all' && styles.filterSelected]}><Text style={[styles.filterText, filter === 'all' && styles.filterSelectedText]}>All ({items.length})</Text></TouchableOpacity>
    </View>
    {!shown.length && <Panel><Text style={styles.emptyTitle}>Nothing here</Text><Label>New demo SOS alerts will appear when users submit them.</Label></Panel>}
    {shown.map(item => {
      const citizen = byId.get(item.uid);
      const active = item.status === 'active';
      return <Panel key={item.id}>
        <View style={styles.cardTop}><Pill text={item.status || 'unknown'} tint={active ? C.red : C.green} /><Label>{fmtDate(item.timestamp)}</Label></View>
        <Text style={styles.cardTitle}>{item.type || 'SOS'} alert</Text>
        <Text style={styles.cardBody}>{item.message || 'No message provided.'}</Text>
        <View style={styles.rule} />
        <Text style={styles.rowText}>Citizen: <Text style={styles.rowEmphasis}>{citizen?.name || 'Unknown user'}</Text></Text>
        <Label>{citizen?.email || item.uid}</Label>
        {coordsValid(item.latitude, item.longitude) && <Label>GPS: {item.latitude?.toFixed(5)}, {item.longitude?.toFixed(5)}</Label>}
        <View style={styles.actions}>
          {coordsValid(item.latitude, item.longitude) && <SmallButton title="View GPS map ↗" onPress={() => mapOpen(item.latitude, item.longitude)} />}
          {active && <SmallButton title={resolving === item.id ? 'Saving…' : 'Mark resolved'} variant="green"
            disabled={!!resolving} onPress={() => onResolve(item.id)} />}
        </View>
      </Panel>;
    })}
  </>;
}

function ReportsTab({ items, citizens, updating, onUpdate }: { items: Complaint[]; citizens: Citizen[]; updating: string | null; onUpdate: (id: string, status: 'in_progress' | 'resolved') => void }) {
  const byId = new Map(citizens.map(u => [u.uid, u]));
  return <>
    <SectionTitle title="Citizen reports" right={`${items.length} total`} />
    {!items.length && <Panel><Text style={styles.emptyTitle}>No reports</Text><Label>Submitted citizen complaints will appear here.</Label></Panel>}
    {items.map(item => <Panel key={item.id}>
      <View style={styles.cardTop}><Pill text={item.distress?.isDistress ? 'Distress keyword' : item.category || 'General'} tint={item.distress?.isDistress ? C.red : C.yellow} /><Label>{fmtDate(item.createdAt)}</Label></View>
      <Text style={styles.cardBody}>{item.text || 'No report text.'}</Text>
      <View style={styles.rule} /><Label>By {byId.get(item.uid)?.name || item.uid}</Label>
      <Label>Status: {item.status || 'open'}</Label>
      <View style={styles.actions}>
        {item.status !== 'in_progress' && item.status !== 'resolved' && <SmallButton title="Mark in progress" disabled={!!updating} onPress={() => onUpdate(item.id, 'in_progress')} />}
        {item.status !== 'resolved' && <SmallButton title={updating === item.id ? 'Saving…' : 'Resolve report'} variant="green" disabled={!!updating} onPress={() => onUpdate(item.id, 'resolved')} />}
      </View>
    </Panel>)}
  </>;
}

function CallsTab({ items, citizens }: { items: CallLog[]; citizens: Citizen[] }) {
  const byId = new Map(citizens.map(u => [u.uid, u]));
  return <>
    <SectionTitle title="Emergency call attempts" right={`${items.length} logged`} />
    <Panel><Label>These are citizen-reported call attempts. An entry does not prove that a call connected or that help was dispatched.</Label></Panel>
    {!items.length && <Panel><Text style={styles.emptyTitle}>No call attempts logged</Text></Panel>}
    {items.map(item => <Panel key={item.id}>
      <View style={styles.cardTop}><Pill text={item.serviceType || 'Call attempt'} /><Label>{fmtDate(item.timestamp)}</Label></View>
      <Text style={styles.cardTitle}>{item.stationName || 'Emergency service'}</Text>
      <Label>By {byId.get(item.uid)?.name || 'Unknown citizen'}</Label>
      {item.stationPhone ? <Label>Number: {item.stationPhone}</Label> : null}
      {coordsValid(item.latitude, item.longitude) && <View style={styles.actions}>
        <SmallButton title="Reported location ↗" onPress={() => mapOpen(item.latitude, item.longitude)} />
      </View>}
    </Panel>)}
  </>;
}

function PeopleTab({ citizens, locations }: { citizens: Citizen[]; locations: Location[] }) {
  const byId = new Map(locations.map(item => [item.uid, item]));
  return <>
    <SectionTitle title="Registered accounts" right={`${citizens.length} total`} />
    {!citizens.length && <Panel><Text style={styles.emptyTitle}>No accounts</Text></Panel>}
    {citizens.map(item => {
      const loc = byId.get(item.uid);
      return <Panel key={item.uid}>
        <View style={styles.personRow}>
          <View style={styles.avatar}><Text style={styles.avatarText}>{(item.name || 'U')[0].toUpperCase()}</Text></View>
          <View style={{ flex: 1 }}><Text style={styles.personName}>{item.name || 'Unnamed'}</Text><Label>{item.email}</Label></View>
          <Pill text={item.role || 'user'} tint={item.role === 'admin' ? C.purple : C.blue} />
        </View>
        {item.phone ? <Label>Phone: {item.phone}</Label> : null}
        {loc && coordsValid(loc.latitude, loc.longitude) && <View style={styles.actions}>
          <SmallButton title="Last reported location ↗" onPress={() => mapOpen(loc.latitude, loc.longitude)} />
          <Label>{fmtDate(loc.updatedAt)}</Label>
        </View>}
      </Panel>;
    })}
  </>;
}

function UpdatesTab({ announcements, onPublish }: { announcements: Broadcast[]; onPublish: (title: string, message: string, severity: string, area: string) => Promise<void> }) {
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [area, setArea] = useState('All Areas');
  const [severity, setSeverity] = useState('info');
  const [busy, setBusy] = useState(false);
  const submit = () => {
    if (!title.trim() || !message.trim()) { Alert.alert('Missing information', 'Enter an announcement title and message.'); return; }
    Alert.alert('Publish demo announcement?', 'This will appear in the citizen app and web portal. It does not notify government or emergency services.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Publish', onPress: async () => {
        setBusy(true);
        try { await onPublish(title.trim(), message.trim(), severity, area.trim() || 'All Areas'); setTitle(''); setMessage(''); Alert.alert('Published', 'Your demo announcement was saved to the shared SafeLink backend.'); }
        catch (e) { Alert.alert('Could not publish', errorText(e)); }
        finally { setBusy(false); }
      } },
    ]);
  };
  return <>
    <SectionTitle title="New announcement" right="Shared with citizens" />
    <Panel>
      <Text style={styles.inputLabel}>TITLE</Text>
      <TextInput style={styles.input} placeholder="e.g. Safety drill update" placeholderTextColor={C.subtle}
        maxLength={100} value={title} onChangeText={setTitle} />
      <Text style={styles.inputLabel}>MESSAGE</Text>
      <TextInput style={[styles.input, styles.messageInput]} multiline textAlignVertical="top"
        placeholder="What should users know?" placeholderTextColor={C.subtle} maxLength={750}
        value={message} onChangeText={setMessage} />
      <Text style={styles.inputLabel}>AREA</Text>
      <TextInput style={styles.input} placeholder="All Areas" placeholderTextColor={C.subtle}
        maxLength={100} value={area} onChangeText={setArea} />
      <Text style={styles.inputLabel}>PRIORITY</Text>
      <View style={styles.filterRow}>
        {(['info', 'warning', 'critical'] as const).map(p => <TouchableOpacity key={p} onPress={() => setSeverity(p)}
          style={[styles.filter, severity === p && styles.filterSelected]}>
          <Text style={[styles.filterText, severity === p && styles.filterSelectedText]}>{p}</Text>
        </TouchableOpacity>)}
      </View>
      <TouchableOpacity style={[styles.primaryButton, { opacity: busy ? .5 : 1 }]} disabled={busy} onPress={submit}>
        {busy ? <ActivityIndicator color={C.bg} /> : <Text style={styles.primaryText}>Publish to SafeLink  →</Text>}
      </TouchableOpacity>
      <Label>For demo communications only. No emergency-service dispatch or SMS is triggered here.</Label>
    </Panel>
    <SectionTitle title="Recent announcements" right={`${announcements.length} shown`} />
    {!announcements.length && <Panel><Text style={styles.emptyTitle}>No announcements</Text></Panel>}
    {announcements.map(item => <Panel key={item.id}>
      <View style={styles.cardTop}><Pill text={item.severity || 'info'} tint={item.severity === 'critical' ? C.red : item.severity === 'warning' ? C.yellow : C.blue} /><Label>{fmtDate(item.timestamp)}</Label></View>
      <Text style={styles.cardTitle}>{item.title}</Text><Text style={styles.cardBody}>{item.message}</Text>
      <Label>Area: {item.area || 'All Areas'}</Label>
    </Panel>)}
  </>;
}

function Console({ admin, onSignOut }: { admin: Admin; onSignOut: () => void }) {
  const [tab, setTab] = useState<Tab>('overview');
  const [data, setData] = useState<Dashboard | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [resolving, setResolving] = useState<string | null>(null);
  const [updatingComplaint, setUpdatingComplaint] = useState<string | null>(null);
  const refreshingRef = useRef(false);
  const reload = useCallback(async (showSpinner = false) => {
    if (refreshingRef.current) return;
    refreshingRef.current = true;
    if (showSpinner) setRefreshing(true);
    try { setData(await loadDashboard()); setError(''); }
    catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
        await clearToken(); onSignOut(); return;
      }
      setError(errorText(e));
    } finally { refreshingRef.current = false; setLoading(false); setRefreshing(false); }
  }, [onSignOut]);

  useEffect(() => {
    reload();
    // Shared backend WebSocket events trigger a refresh; polling covers disconnections and offline resumes.
    let socket: WebSocket | null = null;
    let connected = false;
    try { socket = new WebSocket(API_URL.replace(/^http/, 'ws')); }
    catch { /* Polling still works if WebSockets are unavailable. */ }
    const channel = socket;
    const auth = async () => {
      const { readToken } = await import('./src/api');
      const token = await readToken();
      if (token && channel?.readyState === WebSocket.OPEN) channel.send(JSON.stringify({ type: 'auth', token }));
    };
    if (channel) channel.onopen = () => { connected = true; auth().catch(() => {}); };
    if (channel) channel.onmessage = event => {
      try {
        const body = JSON.parse(String(event.data));
        if (body.type !== 'connected') reload();
      } catch { /* Invalid event: polling remains available. */ }
    };
    if (channel) channel.onerror = () => { connected = false; };
    const poll = setInterval(() => reload(), 15000);
    const sub = AppState.addEventListener('change', next => { if (next === 'active') reload(); });
    return () => { sub.remove(); clearInterval(poll); if (channel && (connected || channel.readyState === WebSocket.CONNECTING)) channel.close(); };
  }, [reload]);

  const askResolve = (id: string) => Alert.alert('Resolve demo SOS?', 'This changes the shared alert status. Confirm only after reviewing it; no emergency service is contacted.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Mark resolved', onPress: async () => {
      setResolving(id);
      try { await resolveAlert(id); await reload(true); }
      catch (e) { Alert.alert('Resolution failed', errorText(e)); }
      finally { setResolving(null); }
    } },
  ]);
  const askUpdateComplaint = (id: string, status: 'in_progress' | 'resolved') => Alert.alert('Update report?', `Set this demo report to ${status.replace('_', ' ')}?`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Confirm', onPress: async () => {
      setUpdatingComplaint(id);
      try { await updateComplaintStatus(id, status); await reload(true); }
      catch (e) { Alert.alert('Report update failed', errorText(e)); }
      finally { setUpdatingComplaint(null); }
    } },
  ]);
  const signout = () => Alert.alert('Sign out?', 'Sign out of this admin device?', [
    { text: 'Stay', style: 'cancel' },
    { text: 'Sign out', onPress: async () => { await clearToken(); onSignOut(); } },
  ]);

  return <View style={{ flex: 1 }}>
    <View style={styles.topbar}>
      <View style={styles.brandRow}><Text style={styles.brandMark}>✦</Text>
        <View><Text style={styles.brandName}>SAFELINK<Text style={{ color: C.blue }}> / ADMIN</Text></Text>
          <Text style={styles.brandSub}>CONNECTED OPERATIONS CONSOLE</Text></View></View>
      <TouchableOpacity onPress={signout} style={styles.signout} accessibilityLabel="Sign out"><Text style={{ color: C.muted, fontWeight: '700' }}>Exit</Text></TouchableOpacity>
    </View>
    <ScrollView style={{ flex: 1 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => reload(true)} tintColor={C.blue} />}
      contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <View style={styles.pageIntro}>
        <View><Text style={styles.greeting}>{tab === 'overview' ? 'Command overview' : TABS.find(t => t.key === tab)?.name} <Text style={{ color: C.blue }}>✳</Text></Text>
          <Label>{tab === 'overview' ? `Welcome back, ${(admin.name || 'Admin').split(' ')[0]} · Shared demo network` : 'Synced with citizens and website'}</Label></View>
        <TouchableOpacity accessibilityRole="button" style={styles.refresh} onPress={() => reload(true)}><Text style={styles.refreshText}>↻</Text></TouchableOpacity>
      </View>
      {data?.warnings?.length ? <View style={styles.warningBox}><Text style={styles.warningText}>Some sections are temporarily unavailable: {data.warnings.join(', ')}. Pull down to retry.</Text></View> : null}
      {error ? <View style={styles.errorBox}><Text style={styles.error}>{error}</Text><Label>Pull down to retry. The Render free instance may be waking up.</Label></View> : null}
      {loading && !data ? <View style={styles.loading}><ActivityIndicator size="large" color={C.blue} /><Label>Loading secure admin data…</Label></View> : null}
      {data && tab === 'overview' && <Overview data={data} go={setTab} />}
      {data && tab === 'alerts' && <AlertsTab items={data.alerts} citizens={data.citizens} resolving={resolving} onResolve={askResolve} />}
      {data && tab === 'reports' && <ReportsTab items={data.complaints} citizens={data.citizens} updating={updatingComplaint} onUpdate={askUpdateComplaint} />}
      {data && tab === 'calls' && <CallsTab items={data.callLogs} citizens={data.citizens} />}
      {data && tab === 'people' && <PeopleTab citizens={data.citizens} locations={data.locations} />}
      {data && tab === 'updates' && <UpdatesTab announcements={data.announcements} onPublish={async (title, message, severity, area) => { await publishAnnouncement(title, message, severity, area); await reload(true); }} />}
      <Text style={styles.footer}>SAFELINK · CONNECTED OPERATIONS · DEMO ONLY</Text>
      <Text style={styles.footerSub}>Not a monitored emergency response system. Use official emergency services for real incidents.</Text>
    </ScrollView>
    <View style={styles.bottomNav}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
        {TABS.map(item => <TouchableOpacity key={item.key} accessibilityRole="tab" accessibilityState={{ selected: tab === item.key }}
          onPress={() => setTab(item.key)} style={[styles.tab, tab === item.key && styles.tabActive]}>
          <Text style={[styles.tabSymbol, tab === item.key && { color: C.blue }]}>{item.symbol}</Text>
          <Text style={[styles.tabText, tab === item.key && { color: C.white }]}>{item.name}</Text>
        </TouchableOpacity>)}
      </ScrollView>
    </View>
  </View>;
}

class AdminErrorBoundary extends React.Component<{children: React.ReactNode}, {failed: boolean; message: string}> {
  state = { failed: false, message: '' };
  static getDerivedStateFromError(error: Error) { return { failed: true, message: error.message || 'Unknown rendering error' }; }
  componentDidCatch(error: Error) { console.error('Admin screen rendering error:', error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <View style={styles.recoveryRoot}>
      <Text style={styles.recoveryHeading}>Something went wrong.</Text>
      <Text style={styles.recoveryText}>You can restart the screen. Your account and shared data are not affected.</Text>
      <Text style={styles.recoveryDetail}>{this.state.message}</Text>
      <TouchableOpacity style={styles.primaryButton} onPress={() => this.setState({failed:false, message:''})}>
        <Text style={styles.primaryText}>Retry SafeLink Admin</Text>
      </TouchableOpacity>
    </View>;
  }
}

export default function App() {
  const [admin, setAdmin] = useState<Admin | null>(null);
  const [checking, setChecking] = useState(true);
  const [restoreError, setRestoreError] = useState('');
  const signOut = useCallback(() => setAdmin(null), []);
  const verify = useCallback(async () => {
    setChecking(true); setRestoreError('');
    try { setAdmin(await restoreSession()); }
    catch (e) { setRestoreError(errorText(e)); }
    finally { setChecking(false); }
  }, []);
  useEffect(() => { verify(); }, [verify]);
  return <AdminErrorBoundary><SafeAreaProvider><SafeAreaView style={styles.root} edges={['top', 'left', 'right', 'bottom']}>
    <StatusBar barStyle="light-content" backgroundColor={C.bg} />
    {checking ? <View style={styles.loading}><ActivityIndicator size="large" color={C.blue} /><Label>Verifying administrator session…</Label></View>
      : restoreError ? <View style={styles.loading}><Text style={styles.emptyTitle}>Cannot verify session</Text><Label>{restoreError}</Label>
          <SmallButton title="Retry connection" onPress={verify} />
          <SmallButton title="Sign in with another account" variant="muted" onPress={async () => { await clearToken(); setRestoreError(''); }} />
        </View>
      : admin ? <Console admin={admin} onSignOut={signOut} /> : <Login onSuccess={setAdmin} />}
  </SafeAreaView></SafeAreaProvider></AdminErrorBoundary>;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  onlineRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 8 },
  onlineDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: C.green },
  bottomNav: { borderTopWidth: 1, borderTopColor: C.border, backgroundColor: C.surface },
  warningBox: { borderWidth: 1, borderColor: C.yellow + '60', backgroundColor: C.yellow + '15', padding: 14, borderRadius: 12, marginBottom: 14 },
  warningText: { color: C.yellow, fontSize: 12, lineHeight: 19 },
  recoveryRoot: { flex: 1, backgroundColor: C.bg, justifyContent: 'center', padding: 28 },
  recoveryHeading: { color: C.white, fontSize: 26, fontWeight: '900', marginBottom: 12 },
  recoveryText: { color: C.muted, fontSize: 14, lineHeight: 21, marginBottom: 14 },
  recoveryDetail: { color: C.subtle, fontSize: 12, marginBottom: 25 },
  loginScroll: { flexGrow: 1, paddingHorizontal: 24, paddingVertical: 36, justifyContent: 'center' },
  logo: { height: 60, width: 60, borderRadius: 18, backgroundColor: C.blue + '25', borderWidth: 1, borderColor: C.blue + '85', alignItems: 'center', justifyContent: 'center', marginBottom: 23 },
  logoGlyph: { fontSize: 36, color: C.blue }, overline: { color: C.blue, fontSize: 11, fontWeight: '900', letterSpacing: 2 },
  loginHeading: { fontSize: 40, fontWeight: '900', letterSpacing: -1.8, color: C.white, marginTop: 11, lineHeight: 44 },
  loginSub: { fontSize: 14, lineHeight: 23, color: C.muted, marginTop: 12 },
  panel: { backgroundColor: C.surface, padding: 18, borderWidth: 1, borderColor: C.border, borderRadius: 19, marginBottom: 13, elevation: 1 },
  formHeading: { color: C.white, fontSize: 17, fontWeight: '800', marginBottom: 22 },
  inputLabel: { color: C.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1.2, marginBottom: 9, marginTop: 8 },
  input: { backgroundColor: C.bg, borderColor: C.border, borderWidth: 1, borderRadius: 11, paddingHorizontal: 15, paddingVertical: 14, color: C.white, fontSize: 14, marginBottom: 17 },
  messageInput: { height: 120 }, primaryButton: { backgroundColor: C.blue, borderRadius: 12, minHeight: 49, alignItems: 'center', justifyContent: 'center', marginTop: 6, marginBottom: 13 },
  primaryText: { color: C.bg, fontWeight: '900', fontSize: 14 }, error: { color: C.red, fontSize: 13, lineHeight: 20, marginBottom: 13 },
  loginHint: { color: C.muted, fontSize: 12, lineHeight: 19 }, disclaimer: { color: C.subtle, fontSize: 10, letterSpacing: 1.2, textAlign: 'center', marginTop: 24 },
  topbar: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 19, paddingTop: 13, paddingBottom: 15, borderBottomWidth: 1, borderBottomColor: C.border },
  brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 }, brandMark: { color: C.blue, fontSize: 29 }, brandName: { color: C.white, fontWeight: '900', fontSize: 17, letterSpacing: -.5 }, brandSub: { color: C.subtle, fontWeight: '800', fontSize: 8, letterSpacing: 1.1, marginTop: 3 },
  signout: { paddingVertical: 9, paddingHorizontal: 13, borderRadius: 9, borderWidth: 1, borderColor: C.border },
  tabRow: { flexGrow: 1, justifyContent: 'space-between', paddingHorizontal: 7, paddingTop: 6, paddingBottom: 4, gap: 3 },
  tab: { minWidth: 55, minHeight: 59, paddingVertical: 7, paddingHorizontal: 7, borderRadius: 12, flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1, borderColor: 'transparent' },
  tabActive: { backgroundColor: C.surface2, borderColor: C.border }, tabSymbol: { fontSize: 19, fontWeight: '800', color: C.subtle }, tabText: { color: C.muted, fontSize: 12, fontWeight: '700' },
  content: { paddingHorizontal: 18, paddingTop: 20, paddingBottom: 50 },
  pageIntro: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 21 }, greeting: { fontSize: 24, fontWeight: '900', color: C.white, letterSpacing: -.7 },
  refresh: { height: 39, width: 39, borderRadius: 12, borderWidth: 1, borderColor: C.border, justifyContent: 'center', alignItems: 'center' }, refreshText: { color: C.blue, fontWeight: '700', fontSize: 25 },
  hero: { backgroundColor: '#13374D', borderRadius: 22, borderColor: '#2A718C', borderWidth: 1, padding: 23, marginBottom: 26, elevation: 3 },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }, heroSymbol: { fontSize: 28, color: C.blue }, heroNumber: { color: C.white, fontWeight: '900', fontSize: 62, marginTop: 11, letterSpacing: -2 },
  heroTitle: { color: C.white, fontWeight: '900', fontSize: 19 }, heroDesc: { color: '#B0D2DD', fontSize: 13, lineHeight: 20, marginTop: 5 },
  heroLink: { marginTop: 19, alignSelf: 'flex-start', borderBottomWidth: 1, borderBottomColor: C.blue, paddingBottom: 5 }, heroLinkText: { color: C.blue, fontWeight: '900', fontSize: 13 },
  sectionTitleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, marginTop: 9 }, sectionTitle: { color: C.white, fontWeight: '900', fontSize: 17 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', marginBottom: 18 },
  statCard: { width: '48%', borderRadius: 16, backgroundColor: C.surface, borderWidth: 1, borderColor: C.border, marginBottom: 12, padding: 16 },
  dot: { width: 9, height: 9, borderRadius: 5, marginBottom: 15 }, statNumber: { fontSize: 29, fontWeight: '900', color: C.white }, statName: { color: C.muted, fontSize: 12, marginTop: 6 },
  pill: { borderRadius: 7, paddingHorizontal: 9, paddingVertical: 5, borderWidth: 1, alignSelf: 'flex-start' },
  cardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12, gap: 8 },
  cardTitle: { color: C.white, fontSize: 15, fontWeight: '800', lineHeight: 22, marginBottom: 8 }, cardBody: { color: '#C9D5E4', fontSize: 14, lineHeight: 22, marginBottom: 10 },
  rule: { height: 1, backgroundColor: C.border, marginVertical: 11 }, rowText: { color: C.muted, fontSize: 12, marginBottom: 5 }, rowEmphasis: { color: C.white, fontWeight: '800' },
  actions: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 14 }, smallButton: { borderWidth: 1, borderRadius: 9, paddingHorizontal: 12, paddingVertical: 9 },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 18 }, filter: { borderRadius: 10, borderWidth: 1, borderColor: C.border, paddingHorizontal: 13, paddingVertical: 10 },
  filterSelected: { backgroundColor: C.blue + '25', borderColor: C.blue }, filterText: { color: C.muted, fontSize: 12, fontWeight: '700' }, filterSelectedText: { color: C.blue },
  emptyTitle: { color: C.white, fontSize: 16, fontWeight: '800', marginBottom: 8 },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 }, avatar: { height: 42, width: 42, borderRadius: 12, backgroundColor: C.blue + '25', justifyContent: 'center', alignItems: 'center' }, avatarText: { fontSize: 17, fontWeight: '900', color: C.blue }, personName: { color: C.white, fontWeight: '800', fontSize: 14 },
  summaryLine: { gap: 5, marginVertical: 9 }, loading: { flex: 1, minHeight: 280, gap: 18, justifyContent: 'center', alignItems: 'center', padding: 24 },
  errorBox: { backgroundColor: C.red + '16', padding: 14, borderRadius: 12, borderWidth: 1, borderColor: C.red + '70', marginBottom: 15 },
  footer: { color: C.subtle, fontWeight: '800', textAlign: 'center', fontSize: 10, letterSpacing: 1, marginTop: 22 }, footerSub: { color: C.subtle, textAlign: 'center', fontSize: 11, lineHeight: 17, marginTop: 9 },
});
