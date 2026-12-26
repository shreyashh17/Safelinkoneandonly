import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator, Alert, Linking, Platform, RefreshControl, SafeAreaView,
  ScrollView, StatusBar, StyleSheet, Text, TextInput, TouchableOpacity, View,
  KeyboardAvoidingView,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar as ExpoStatusBar } from 'expo-status-bar';

type Page = 'Overview' | 'SOS' | 'Complaints' | 'Users' | 'Locations' | 'Broadcast';
type Session = { uid: string; name: string; email: string; role: string; token: string };
type AlertItem = { id: string; uid?: string; type?: string; message?: string; status?: string; latitude?: number; longitude?: number; timestamp?: string };
type Complaint = { id?: string; uid?: string; text?: string; category?: string; status?: string; createdAt?: string; latitude?: number; longitude?: number; distress?: { isDistress?: boolean; matchedKeywords?: string[] } };
type User = { uid: string; name?: string; email?: string; phone?: string; role?: string; createdAt?: string };
type Location = { uid?: string; latitude?: number; longitude?: number; updatedAt?: string };
type Stats = { activeAlerts?: number; resolvedAlerts?: number; totalUsers?: number; totalComplaints?: number; alertsByDay?: { date: string; count: number }[] };
type Dashboard = { stats: Stats; alerts: AlertItem[]; complaints: Complaint[]; users: User[]; locations: Location[] };
const BLANK: Dashboard = { stats: {}, alerts: [], complaints: [], users: [], locations: [] };
const BASE = (process.env.EXPO_PUBLIC_API_URL || 'https://safelinkoneandonly-sree.onrender.com').replace(/\/$/, '');
const KEY = 'safelink-admin-session';
const C = { bg: '#080E1A', card: '#121D30', raised: '#1A2A42', border: '#293950', white: '#F2F7FF', muted: '#94A8C0', blue: '#60ADFF', red: '#FF6473', green: '#4AD6A3', yellow: '#F5BF64' };

async function api<T>(path: string, token?: string, method = 'GET', body?: object): Promise<T> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const res = await fetch(BASE + path, {
      method, signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      ...(body ? { body: JSON.stringify(body) } : {}),
    });
    const data: any = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(res.status + ': ' + (data.error || 'Request failed'));
    return data as T;
  } catch (error) {
    if (error instanceof Error && error.name === 'AbortError') throw new Error('Server did not respond. Check your connection or Render service.');
    throw error;
  } finally { clearTimeout(timeout); }
}
const messageOf = (e: unknown) => e instanceof Error ? e.message : 'An unexpected error occurred';
function showDate(d?: string) { const x = new Date(d || ''); return Number.isNaN(x.getTime()) ? '—' : x.toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }); }
const validCoords = (a?: number, b?: number) => typeof a === 'number' && typeof b === 'number' && Number.isFinite(a) && Number.isFinite(b) && a >= -90 && a <= 90 && b >= -180 && b <= 180;
async function mapOpen(a?: number, b?: number) {
  if (!validCoords(a, b)) return Alert.alert('Location unavailable');
  try { await Linking.openURL('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(a + ',' + b)); }
  catch { Alert.alert('Unable to open maps'); }
}
function Button({ text, onPress, danger, disabled }: { text: string; onPress: () => void; danger?: boolean; disabled?: boolean }) {
  return <TouchableOpacity accessibilityRole="button" disabled={disabled} onPress={onPress} style={[st.button, danger && { backgroundColor: C.red }, disabled && { opacity: 0.5 }]}><Text style={st.buttonText}>{text}</Text></TouchableOpacity>;
}
function Tag({ text, color = C.blue }: { text: string; color?: string }) {
  return <View style={[st.tag, { borderColor: color }]}><Text style={[st.tagText, { color }]}>{text}</Text></View>;
}
function Title({ text, aside }: { text: string; aside?: string }) {
  return <View style={st.titleRow}><Text style={st.title}>{text}</Text>{aside ? <Text style={st.muted}>{aside}</Text> : null}</View>;
}
function Card({ children, active }: { children: React.ReactNode; active?: boolean }) {
  return <View style={[st.card, active && { borderLeftWidth: 3, borderLeftColor: C.red }]}>{children}</View>;
}
function Empty({ text }: { text: string }) { return <Card><Text style={st.muted}>{text}</Text></Card>; }
function SOSCard({ item, resolve, busy }: { item: AlertItem; resolve: (id: string) => void; busy: boolean }) {
  return <Card active={item.status === 'active'}>
    <View style={st.split}><Tag text={item.type || 'SOS'} color={C.red}/><Tag text={(item.status || 'unknown').toUpperCase()} color={item.status === 'active' ? C.yellow : C.green}/></View>
    <Text style={st.body}>{item.message || 'SOS triggered'}</Text><Text style={st.muted}>User: {item.uid || 'unknown'}</Text>
    <Text style={st.muted}>{showDate(item.timestamp)}</Text>
    <TouchableOpacity disabled={!validCoords(item.latitude, item.longitude)} onPress={() => { void mapOpen(item.latitude, item.longitude); }}>
      <Text style={st.link}>{validCoords(item.latitude, item.longitude) ? item.latitude?.toFixed(4) + ', ' + item.longitude?.toFixed(4) + ' · Open map ↗' : 'Location unavailable'}</Text>
    </TouchableOpacity>
    {item.status === 'active' ? <Button text="Mark resolved" danger disabled={busy} onPress={() => resolve(item.id)}/> : null}
  </Card>;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const current = useRef<Session | null>(null);
  const loadingData = useRef(false);
  const [startup, setStartup] = useState(true);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [page, setPage] = useState<Page>('Overview');
  const [dashboard, setDashboard] = useState<Dashboard>(BLANK);
  const [filter, setFilter] = useState<'active' | 'all'>('active');
  const [announcementTitle, setAnnouncementTitle] = useState('');
  const [announcementMessage, setAnnouncementMessage] = useState('');
  const [area, setArea] = useState('All Areas');
  const [severity, setSeverity] = useState<'info' | 'warning' | 'critical'>('info');

  const signOut = useCallback(async () => {
    current.current = null;
    await AsyncStorage.removeItem(KEY);
    setSession(null); setDashboard(BLANK); setPassword('');
  }, []);

  const refresh = useCallback(async (s?: Session, pull = false) => {
    const active = s || current.current;
    if (!active || loadingData.current) return;
    loadingData.current = true;
    if (pull) setRefreshing(true);
    try {
      const [stats, alerts, complaints, users, locations] = await Promise.all([
        api<Stats>('/api/admin/stats', active.token),
        api<AlertItem[]>('/api/admin/alerts', active.token),
        api<Complaint[]>('/api/admin/complaints', active.token),
        api<User[]>('/api/admin/users', active.token),
        api<Location[]>('/api/admin/locations', active.token),
      ]);
      if (current.current?.token === active.token) {
        setDashboard({ stats, alerts, complaints, users, locations }); setError('');
      }
    } catch (e) {
      const msg = messageOf(e);
      if (/^(401|403):/.test(msg)) {
        await signOut();
        setError('Admin session expired or access denied. Sign in again.');
      } else setError(msg);
    } finally { loadingData.current = false; setRefreshing(false); }
  }, [signOut]);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const saved = await AsyncStorage.getItem(KEY);
        if (saved) {
          const old: Session = JSON.parse(saved);
          if (!old.token) throw new Error('Invalid saved session');
          const me = await api<Session>('/api/auth/me', old.token);
          if (me.role !== 'admin') throw new Error('Not an admin');
          const verified = { ...old, ...me, token: old.token };
          if (mounted) { current.current = verified; setSession(verified); void refresh(verified); }
        }
      } catch { await AsyncStorage.removeItem(KEY); }
      finally { if (mounted) setStartup(false); }
    })();
    return () => { mounted = false; };
  }, [refresh]);

  useEffect(() => {
    if (!session) return;
    const id = setInterval(() => { void refresh(); }, 30000);
    return () => clearInterval(id);
  }, [session, refresh]);

  const login = async () => {
    if (!email.trim() || !password) return Alert.alert('Enter email and password');
    setBusy(true); setError('');
    try {
      const result = await api<Session>('/api/auth/login', undefined, 'POST', { email: email.trim().toLowerCase(), password });
      if (result.role !== 'admin') throw new Error('Citizen accounts cannot access the administrator app.');
      const check = await api<Session>('/api/auth/me', result.token);
      if (check.role !== 'admin') throw new Error('Admin authorization could not be verified.');
      const verified = { ...result, ...check, token: result.token };
      await AsyncStorage.setItem(KEY, JSON.stringify(verified));
      current.current = verified; setSession(verified); setPassword('');
      void refresh(verified);
    } catch (e) { setError(messageOf(e)); }
    finally { setBusy(false); }
  };

  const resolve = (id: string) => Alert.alert('Resolve this SOS?', 'This changes the status for every SafeLink client. Confirm the situation before resolving.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Resolve', style: 'destructive', onPress: () => {
      (async () => {
        if (!current.current) return;
        setBusy(true);
        try { await api('/api/sos/' + encodeURIComponent(id) + '/resolve', current.current.token, 'PATCH'); Alert.alert('Alert resolved'); await refresh(undefined, true); }
        catch (e) { Alert.alert('Update failed', messageOf(e)); }
        finally { setBusy(false); }
      })();
    } },
  ]);

  const sendBroadcast = () => {
    if (!announcementTitle.trim() || !announcementMessage.trim()) return Alert.alert('Title and message required');
    Alert.alert('Send demo broadcast?', 'The notice will be saved by SafeLink and sent to connected clients. Push or SMS delivery is not guaranteed.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Send', onPress: () => {
        (async () => {
          if (!current.current) return;
          setBusy(true);
          try {
            await api('/api/broadcast', current.current.token, 'POST', {
              title: announcementTitle.trim(), message: announcementMessage.trim(),
              severity, area: area.trim() || 'All Areas',
            });
            setAnnouncementTitle(''); setAnnouncementMessage('');
            Alert.alert('Broadcast accepted', 'The backend recorded the demo announcement.');
          } catch (e) { Alert.alert('Broadcast failed', messageOf(e)); }
          finally { setBusy(false); }
        })();
      } },
    ]);
  };

  const active = dashboard.alerts.filter(a => a.status === 'active');
  const metrics = [
    { label: 'Active SOS', n: dashboard.stats.activeAlerts ?? active.length, color: C.red },
    { label: 'Resolved SOS', n: dashboard.stats.resolvedAlerts ?? 0, color: C.green },
    { label: 'Users', n: dashboard.stats.totalUsers ?? dashboard.users.length, color: C.blue },
    { label: 'Complaints', n: dashboard.stats.totalComplaints ?? dashboard.complaints.length, color: C.yellow },
  ];

  function content() {
    if (page === 'Overview') return <>
      <View style={st.hero}><Text style={st.eyebrow}>COMMAND & MONITORING</Text><Text style={st.heroTitle}>SafeLink Admin</Text><Text style={st.muted}>Portfolio demo · Foreground refresh every 30 seconds</Text>
        <Text style={[st.link, { color: C.green }]}>● Connected to the shared SafeLink API</Text></View>
      <View style={st.metrics}>{metrics.map(x => <View key={x.label} style={st.metric}><Text style={[st.metricN, { color: x.color }]}>{x.n}</Text><Text style={st.muted}>{x.label}</Text></View>)}</View>
      <Title text="Active SOS" aside={active.length + ' open'}/>
      {active.length ? active.slice(0, 5).map(a => <SOSCard key={a.id} item={a} resolve={resolve} busy={busy}/>) : <Empty text="No active alerts in the demo store"/>}
      <Title text="Last 7 days" aside="SOS count"/>
      <Card>{dashboard.stats.alertsByDay?.length ? dashboard.stats.alertsByDay.map((d, i) => {
        const max = Math.max(1, ...(dashboard.stats.alertsByDay || []).map(x => x.count));
        return <View key={i} style={st.barRow}><Text style={st.barName}>{d.date}</Text><View style={st.barTrack}><View style={[st.barFill, { width: ((d.count / max * 100) + '%') as `${number}%` }]}/></View><Text style={st.barName}>{d.count}</Text></View>;
      }) : <Text style={st.muted}>No analytics available</Text>}</Card>
    </>;
    if (page === 'SOS') {
      const list = filter === 'active' ? active : dashboard.alerts;
      return <><Title text="SOS response queue" aside={list.length + ' records'}/>
        <View style={st.options}>{(['active', 'all'] as const).map(x => <TouchableOpacity key={x} style={[st.option, filter === x && st.optionOn]} onPress={() => setFilter(x)}><Text style={[st.optionText, filter === x && st.optionTextOn]}>{x === 'active' ? 'Active' : 'All'}</Text></TouchableOpacity>)}</View>
        {list.length ? list.map(a => <SOSCard key={a.id} item={a} resolve={resolve} busy={busy}/>) : <Empty text="No alerts in this view"/>}
      </>;
    }
    if (page === 'Complaints') return <><Title text="Citizen complaints" aside={dashboard.complaints.length + ' reports'}/>
      {dashboard.complaints.length ? dashboard.complaints.map((x, i) => <Card key={x.id || String(i)}>
        <View style={st.split}><Tag text={x.category || 'general'}/><Tag text={x.distress?.isDistress ? 'DISTRESS' : (x.status || 'open').toUpperCase()} color={x.distress?.isDistress ? C.red : C.yellow}/></View>
        <Text style={st.body}>{x.text || 'No details'}</Text><Text style={st.muted}>Citizen: {x.uid || 'Unknown'}</Text><Text style={st.muted}>{showDate(x.createdAt)}</Text>
        {x.distress?.matchedKeywords?.length ? <Text style={[st.muted, { color: C.yellow }]}>Detected: {x.distress.matchedKeywords.join(', ')}</Text> : null}
        <TouchableOpacity onPress={() => { void mapOpen(x.latitude, x.longitude); }} disabled={!validCoords(x.latitude, x.longitude)}><Text style={st.link}>{validCoords(x.latitude, x.longitude) ? 'Open location ↗' : 'Location unavailable'}</Text></TouchableOpacity>
      </Card>) : <Empty text="No complaints have been submitted"/>}</>;
    if (page === 'Users') return <><Title text="Registered users" aside={dashboard.users.length + ' accounts'}/>
      {dashboard.users.length ? dashboard.users.map(x => <Card key={x.uid}><View style={st.split}><Text style={st.cardTitle}>{x.name || 'Unknown'}</Text><Tag text={x.role === 'admin' ? 'ADMIN' : 'USER'} color={x.role === 'admin' ? C.red : C.blue}/></View><Text style={st.muted}>{x.email || '—'}</Text>{x.phone ? <Text style={st.muted}>Phone: {x.phone}</Text> : null}<Text style={st.muted}>Joined {showDate(x.createdAt)}</Text></Card>) : <Empty text="No registered users"/>}</>;
    if (page === 'Locations') return <><Title text="Shared locations" aside={dashboard.locations.length + ' records'}/><Text style={st.note}>Shared locations may be out of date. Do not assume GPS records are live.</Text>
      {dashboard.locations.length ? dashboard.locations.map((x, i) => <Card key={(x.uid || 'unknown') + i}><Text style={st.cardTitle}>{x.uid || 'Unknown user'}</Text><Text style={st.muted}>Updated: {showDate(x.updatedAt)}</Text><TouchableOpacity disabled={!validCoords(x.latitude, x.longitude)} onPress={() => { void mapOpen(x.latitude, x.longitude); }}><Text style={st.link}>{validCoords(x.latitude, x.longitude) ? x.latitude?.toFixed(4) + ', ' + x.longitude?.toFixed(4) + ' · Open map ↗' : 'Location unavailable'}</Text></TouchableOpacity></Card>) : <Empty text="No location records shared"/>}</>;
    return <><Title text="New broadcast" aside="Admin-only"/><Text style={st.note}>This posts a demo notice to the shared backend. Native push, SMS and external dispatch are not guaranteed.</Text><Card>
      <Text style={st.fieldLabel}>Title</Text><TextInput style={st.input} placeholder="Safety drill" placeholderTextColor={C.muted} maxLength={90} value={announcementTitle} onChangeText={setAnnouncementTitle}/>
      <Text style={st.fieldLabel}>Message</Text><TextInput style={[st.input, { height: 110, textAlignVertical: 'top' }]} multiline placeholder="Announcement message" placeholderTextColor={C.muted} maxLength={1000} value={announcementMessage} onChangeText={setAnnouncementMessage}/>
      <Text style={st.fieldLabel}>Area</Text><TextInput style={st.input} maxLength={100} placeholder="All Areas" placeholderTextColor={C.muted} value={area} onChangeText={setArea}/>
      <Text style={st.fieldLabel}>Severity</Text><View style={st.options}>{(['info', 'warning', 'critical'] as const).map(x => <TouchableOpacity key={x} style={[st.option, severity === x && st.optionOn]} onPress={() => setSeverity(x)}><Text style={[st.optionText, severity === x && st.optionTextOn]}>{x.toUpperCase()}</Text></TouchableOpacity>)}</View>
      <Button text={busy ? 'Sending…' : 'Review and send'} disabled={busy} onPress={sendBroadcast}/></Card></>;
  }

  return <SafeAreaView style={st.root}><ExpoStatusBar style="light"/><StatusBar backgroundColor={C.bg} barStyle="light-content"/>
    {startup ? <View style={st.center}><ActivityIndicator size="large" color={C.blue}/><Text style={st.muted}>Checking admin session…</Text></View>
    : !session ? <KeyboardAvoidingView style={st.loginRoot} behavior={Platform.OS === 'ios' ? 'padding' : undefined}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={st.loginBody}>
      <View style={st.logo}><Text style={st.logoLetter}>S</Text></View><Text style={st.brand}>SafeLink</Text><Text style={st.eyebrow}>ADMIN COMMAND CENTER</Text><Text style={st.loginTitle}>Authorized access only.</Text>
      <Text style={st.note}>Sign in with an existing SafeLink administrator. Citizen accounts cannot access the control panel.</Text>
      {error ? <Text style={st.error}>{error}</Text> : null}
      <Text style={st.fieldLabel}>Admin email</Text><TextInput autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="admin@example.com" placeholderTextColor={C.muted} style={st.input} value={email} onChangeText={setEmail}/>
      <Text style={st.fieldLabel}>Password</Text><TextInput secureTextEntry placeholder="Password" placeholderTextColor={C.muted} style={st.input} value={password} onChangeText={setPassword} onSubmitEditing={() => { void login(); }}/>
      <Button text={busy ? 'Verifying…' : 'Sign in'} disabled={busy} onPress={() => { void login(); }}/>
      <Text style={st.footer}>SafeLink demo · Not an official emergency response service</Text>
    </ScrollView></KeyboardAvoidingView>
    : <View style={{ flex: 1 }}>
      <View style={st.header}><View><Text style={st.headerTitle}>SAFELINK <Text style={{ color: C.blue }}>ADMIN</Text></Text><Text style={st.muted}>{session.name || session.email}</Text></View>
        <TouchableOpacity style={st.signout} onPress={() => Alert.alert('Sign out?', 'End the admin session on this device?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => { void signOut(); } }])}><Text style={st.signoutText}>Sign out</Text></TouchableOpacity>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={st.tabs} contentContainerStyle={st.tabsInner}>{(['Overview', 'SOS', 'Complaints', 'Users', 'Locations', 'Broadcast'] as Page[]).map(x => <TouchableOpacity key={x} onPress={() => setPage(x)} style={[st.tab, page === x && st.tabActive]}><Text style={[st.tabText, page === x && { color: C.white }]}>{x}</Text></TouchableOpacity>)}</ScrollView>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={st.content} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { void refresh(undefined, true); }} tintColor={C.blue}/>}>
        {error ? <Card><Text style={st.error}>{error}</Text><TouchableOpacity onPress={() => { void refresh(undefined, true); }}><Text style={st.link}>Retry ↻</Text></TouchableOpacity></Card> : null}
        {content()}
        <TouchableOpacity style={st.refresh} onPress={() => { void refresh(undefined, true); }}><Text style={st.link}>↻ Refresh dashboard data</Text></TouchableOpacity>
        <Text style={st.footer}>Portfolio demo only · No background dispatch · 30-second foreground sync</Text>
      </ScrollView>
    </View>}
  </SafeAreaView>;
}

const st = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg }, center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 17, borderBottomColor: C.border, borderBottomWidth: 1 }, headerTitle: { color: C.white, fontWeight: '900', letterSpacing: 1, fontSize: 15 },
  muted: { color: C.muted, fontSize: 12, lineHeight: 20 }, signout: { borderWidth: 1, borderColor: C.border, padding: 10, borderRadius: 9 }, signoutText: { color: C.muted, fontSize: 12, fontWeight: '700' },
  tabs: { maxHeight: 58, borderBottomWidth: 1, borderBottomColor: C.border, flexGrow: 0 }, tabsInner: { alignItems: 'center', paddingHorizontal: 10 },
  tab: { padding: 14, borderRadius: 10 }, tabActive: { backgroundColor: C.raised }, tabText: { color: C.muted, fontSize: 13, fontWeight: '700' },
  content: { padding: 17, paddingBottom: 36 }, hero: { padding: 23, backgroundColor: '#13243B', borderRadius: 18, marginBottom: 16, borderWidth: 1, borderColor: '#285075' },
  eyebrow: { color: C.blue, fontSize: 10, letterSpacing: 2, fontWeight: '900' }, heroTitle: { color: C.white, fontSize: 29, fontWeight: '900', marginVertical: 10 },
  metrics: { flexDirection: 'row', flexWrap: 'wrap', gap: 11, marginBottom: 16 }, metric: { width: '48%', padding: 17, minHeight: 100, borderRadius: 15, backgroundColor: C.card, borderWidth: 1, borderColor: C.border },
  metricN: { fontWeight: '900', fontSize: 29, marginBottom: 9 }, titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 13, marginBottom: 12 }, title: { color: C.white, fontWeight: '900', fontSize: 18 },
  card: { backgroundColor: C.card, borderWidth: 1, borderColor: C.border, borderRadius: 16, padding: 16, marginBottom: 12 }, body: { color: C.white, fontSize: 14, fontWeight: '600', lineHeight: 22, marginVertical: 12 },
  cardTitle: { color: C.white, fontWeight: '800', fontSize: 15, flex: 1 }, split: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 },
  tag: { borderWidth: 1, borderRadius: 7, paddingHorizontal: 9, paddingVertical: 5 }, tagText: { fontWeight: '800', fontSize: 10 }, link: { color: C.blue, fontSize: 12, fontWeight: '800', marginTop: 11, marginBottom: 5 },
  button: { backgroundColor: C.blue, padding: 15, alignItems: 'center', borderRadius: 10, marginTop: 12 }, buttonText: { color: C.bg, fontWeight: '900', fontSize: 14 },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }, option: { paddingHorizontal: 13, paddingVertical: 10, borderWidth: 1, borderColor: C.border, borderRadius: 9 }, optionOn: { backgroundColor: C.blue, borderColor: C.blue },
  optionText: { color: C.muted, fontSize: 12, fontWeight: '800' }, optionTextOn: { color: C.bg }, note: { color: C.muted, fontSize: 13, lineHeight: 20, marginBottom: 15 },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 11 }, barName: { color: C.muted, fontSize: 10, width: 43 }, barTrack: { flex: 1, height: 8, backgroundColor: C.raised, borderRadius: 5 }, barFill: { height: 8, backgroundColor: C.blue, borderRadius: 5 },
  fieldLabel: { color: C.white, fontSize: 12, fontWeight: '800', marginTop: 14, marginBottom: 8 }, input: { color: C.white, fontSize: 15, minHeight: 51, borderRadius: 10, backgroundColor: C.raised, borderWidth: 1, borderColor: C.border, paddingHorizontal: 14, paddingVertical: 10 },
  refresh: { alignItems: 'center', borderWidth: 1, borderColor: C.border, borderRadius: 11, padding: 12, marginTop: 20 }, footer: { color: '#7186A0', fontSize: 11, textAlign: 'center', marginTop: 21, lineHeight: 18 },
  error: { color: '#FFB8C1', fontSize: 13, lineHeight: 19, marginBottom: 10 }, loginRoot: { flex: 1 }, loginBody: { paddingHorizontal: 27, paddingVertical: 45, flexGrow: 1, justifyContent: 'center' },
  logo: { backgroundColor: C.blue, width: 67, height: 67, borderRadius: 18, justifyContent: 'center', alignItems: 'center', marginBottom: 19 }, logoLetter: { color: C.bg, fontSize: 41, fontWeight: '900' },
  brand: { color: C.white, fontSize: 36, fontWeight: '900' }, loginTitle: { color: C.white, fontSize: 24, fontWeight: '900', marginTop: 36, marginBottom: 10 },
});
