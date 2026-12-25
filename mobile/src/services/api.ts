import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

// The APK talks to the live Render API. Override only for local development.
// Never add a Supabase service-role key or another server secret here.
export const API_BASE_URL = (process.env.EXPO_PUBLIC_API_URL ||
    'https://safelinkoneandonly-sree.onrender.com').replace(/\/$/, '');

const api = axios.create({
    baseURL: API_BASE_URL,
    timeout: 20000,
});

api.interceptors.request.use(async (config) => {
    const token = await AsyncStorage.getItem('token');
    if (token) config.headers.Authorization = `Bearer ${token}`;
    return config;
});

export default api;
