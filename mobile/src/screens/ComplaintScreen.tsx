import WebBackdrop from '../components/WebBackdrop';
import {theme} from '../theme';
import React, { useState, useRef } from 'react';
import {
    View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView,
    Alert, ActivityIndicator, Platform,
} from 'react-native';
import { Audio } from 'expo-av';
import api from '../services/api';
import { getCurrentLocation } from '../services/location';

const CATEGORIES = ['General', 'Harassment', 'Accident', 'Theft', 'Medical', 'Fire', 'Other'];

export default function ComplaintScreen({ navigation }: any) {
    const [text, setText] = useState('');
    const [category, setCategory] = useState('General');
    const [recording, setRecording] = useState<Audio.Recording | null>(null);
    const [audioUri, setAudioUri] = useState<string | null>(null);
    const [isRecording, setIsRecording] = useState(false);
    const [transcript, setTranscript] = useState('');
    const [loading, setLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);

    const startRecording = async () => {
        try {
            await Audio.requestPermissionsAsync();
            await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true });
            const { recording: rec } = await Audio.Recording.createAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
            setRecording(rec);
            setIsRecording(true);
        } catch (e) { Alert.alert('Error', 'Could not start recording'); }
    };

    const stopRecording = async () => {
        if (!recording) return;
        await recording.stopAndUnloadAsync();
        const uri = recording.getURI();
        setAudioUri(uri);
        setRecording(null);
        setIsRecording(false);
        // Upload and transcribe
        if (uri) {
            setLoading(true);
            try {
                const form = new FormData();
                form.append('audio', { uri, name: 'complaint.m4a', type: 'audio/m4a' } as any);
                const res = await api.post('/api/complaint/transcribe', form, {
                    headers: { 'Content-Type': 'multipart/form-data' },
                });
                setTranscript(res.data.transcript);
                setText(res.data.transcript);
                if (res.data.distress?.isDistress) {
                    Alert.alert('⚠️ Distress Detected', 'Potential distress keywords detected. Sending SOS?', [
                        { text: 'No', style: 'cancel' },
                        { text: 'Send SOS', onPress: () => navigation.navigate('Home') },
                    ]);
                }
            } catch {
                Alert.alert('Info', 'Transcription failed — type your complaint manually');
            } finally { setLoading(false); }
        }
    };

    const submitComplaint = async () => {
        if (loading) return;
        if (!text.trim()) { Alert.alert('Error', 'Please describe your complaint'); return; }
        setLoading(true);
        try {
            const loc = await getCurrentLocation().catch(() => ({}));
            await api.post('/api/complaint/submit', { text, category, ...loc });
            setSubmitted(true);
        } catch (e: any) {
            Alert.alert('Error', e?.response?.data?.error || 'Failed to submit complaint');
        } finally { setLoading(false); }
    };

    if (submitted) {
        return (
            <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
                <Text style={{ fontSize: 64 }}>✅</Text>
                <Text style={styles.successTitle}>Complaint Submitted</Text>
                <Text style={styles.successSub}>Your report was saved to SafeLink. Review status is available on Home. Official emergency services were not contacted.</Text>
                <TouchableOpacity style={styles.button} onPress={() => { setSubmitted(false); setText(''); setTranscript(''); }}>
                    <Text style={styles.buttonText}>Submit Another</Text>
                </TouchableOpacity>
            </View>
        );
    }

    return (
        <View style={styles.container}><WebBackdrop/>
            <View style={styles.header}>
                <TouchableOpacity onPress={() => navigation.goBack()}><Text style={styles.back}>← Back</Text></TouchableOpacity>
                <Text style={styles.headerTitle}>New report</Text>
                <View style={{ width: 60 }} />
            </View>
            <ScrollView contentContainerStyle={styles.scroll}>
                <View style={styles.intro}><Text style={styles.kicker}>REPORT / ASSISTANCE</Text><Text style={styles.introTitle}>Tell us what happened.</Text><Text style={styles.introCopy}>Choose a category and describe the issue. For immediate danger, call 112.</Text></View>{/* Category */}
                <Text style={styles.label}>Category</Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 20 }}>
                    {CATEGORIES.map((c) => (
                        <TouchableOpacity key={c} style={[styles.chip, category === c && styles.chipActive]} onPress={() => setCategory(c)}>
                            <Text style={[styles.chipText, category === c && styles.chipTextActive]}>{c}</Text>
                        </TouchableOpacity>
                    ))}
                </ScrollView>

                {/* Audio Recorder */}
                <Text style={styles.label}>Voice Recording</Text>
                <View style={styles.recorderCard}>
                    <TouchableOpacity style={[styles.recordBtn, isRecording && styles.recordBtnActive]}
                        onPress={isRecording ? stopRecording : startRecording}>
                        <Text style={styles.recordIcon}>{isRecording ? '⏹️' : '🎙️'}</Text>
                        <Text style={styles.recordText}>{isRecording ? 'Tap to Stop' : 'Tap to Record'}</Text>
                    </TouchableOpacity>
                    {loading && <ActivityIndicator color="#3B82F6" style={{ marginTop: 12 }} />}
                    {transcript ? <Text style={styles.transcriptText}>🤖 Transcript: "{transcript}"</Text> : null}
                </View>

                {/* Text Input */}
                <Text style={styles.label}>Complaint Description</Text>
                <TextInput
                    style={styles.textArea} placeholder="Describe the emergency or complaint in detail..."
                    placeholderTextColor="#555" value={text} onChangeText={setText}
                    multiline numberOfLines={6} textAlignVertical="top" />

                <TouchableOpacity style={styles.button} onPress={submitComplaint} disabled={loading}>
                    {loading ? <ActivityIndicator color="#fff" /> : <Text style={styles.buttonText}>Submit Complaint</Text>}
                </TouchableOpacity>
            </ScrollView>
        </View>
    );
}

const styles = StyleSheet.create({
    intro:{backgroundColor:theme.surface,borderColor:theme.borderStrong,borderWidth:1,borderRadius:20,padding:18,marginBottom:22},kicker:{color:theme.blueText,fontSize:11,fontWeight:'800',letterSpacing:1},introTitle:{color:theme.text,fontSize:23,fontWeight:'900',marginTop:8},introCopy:{color:theme.muted,fontSize:13,lineHeight:20,marginTop:8},
    container: { flex: 1, backgroundColor: theme.bg },
    header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 20, paddingTop: Platform.OS === 'ios' ? 60 : 40, borderBottomWidth: 1, borderBottomColor: theme.borderStrong },
    back: { color: theme.blueText, fontSize: 16, fontWeight: '600' },
    headerTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
    scroll: { padding: 20, paddingBottom: 40 },
    label: { color: theme.muted, fontSize: 13, fontWeight: '600', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 1 },
    chip: { paddingHorizontal: 16, paddingVertical: 12, backgroundColor: theme.surface, borderRadius: 20, marginRight: 8, borderWidth: 1, borderColor: theme.surface2 },
    chipActive: { backgroundColor: theme.blueSolid, borderColor: '#477DFF' },
    chipText: { color: theme.muted, fontWeight: '600' },
    chipTextActive: { color: '#fff' },
    recorderCard: { backgroundColor: theme.surface, borderRadius: 16, padding: 20, marginBottom: 20, alignItems: 'center', borderWidth: 1, borderColor: theme.surface2 },
    recordBtn: { flexDirection: 'row', alignItems: 'center', backgroundColor: theme.surface2, padding: 14, borderRadius: 12, gap: 10 },
    recordBtnActive: { backgroundColor: '#3B82F633', borderWidth: 1, borderColor: '#477DFF' },
    recordIcon: { fontSize: 24 },
    recordText: { color: '#fff', fontWeight: '600', fontSize: 15 },
    transcriptText: { color: theme.green, fontSize: 13, marginTop: 12, textAlign: 'center', fontStyle: 'italic' },
    textArea: { backgroundColor: theme.surface, borderRadius: 14, padding: 16, color: '#fff', fontSize: 15, minHeight: 120, borderWidth: 1, borderColor: theme.surface2, marginBottom: 20 },
    button: { backgroundColor: theme.blueSolid, borderRadius: 12, padding: 16, alignItems: 'center' },
    buttonText: { color: '#fff', fontWeight: '700', fontSize: 16 },
    successTitle: { fontSize: 22, fontWeight: '700', color: '#fff', marginTop: 16 },
    successSub: { color: theme.muted, marginTop: 8, textAlign: 'center', paddingHorizontal: 40, marginBottom: 32 },
});
