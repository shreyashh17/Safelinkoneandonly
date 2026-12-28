import React, { useEffect } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, View } from 'react-native';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import SplashScreen from './src/screens/SplashScreen';
import AuthScreen from './src/screens/AuthScreen';
import HomeScreen from './src/screens/HomeScreen';
import ComplaintScreen from './src/screens/ComplaintScreen';
import EventScreen from './src/screens/EventScreen';
import MapScreen from './src/screens/MapScreen';
import NearbyScreen from './src/screens/NearbyScreen';
import ReportsScreen from './src/screens/ReportsScreen';
import ContactsScreen from './src/screens/ContactsScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { loadZones, startGeofenceMonitoring, stopGeofenceMonitoring } from './src/services/geofence';
import { Alert } from 'react-native';

const Stack = createNativeStackNavigator();

function AppNavigator() {
    const { user, loading } = useAuth();

    // Only run foreground geofence checks after login. No real push dispatch is configured.
    useEffect(() => {
        if (!user) return;

        // Start geofence monitoring
        loadZones().then((zones) => {
            if (zones.length === 0) return;
            startGeofenceMonitoring(
                zones,
                (zone) => {
                    Alert.alert(
                        '📍 Safety Zone Entered',
                        `You have entered "${zone.name}". Event safety monitoring is now active.`,
                        [{ text: 'OK' }]
                    );
                },
                (zone) => {
                    Alert.alert('📍 Zone Exited', `You have left "${zone.name}".`, [{ text: 'OK' }]);
                }
            );
        });

        return () => stopGeofenceMonitoring();
    }, [user]);

    if (loading) {
        return (
            <View style={{ flex: 1, backgroundColor: '#070913', justifyContent: 'center', alignItems: 'center' }}>
                <ActivityIndicator color="#3B82F6" size="large" />
            </View>
        );
    }

    return (
        <NavigationContainer>
            <Stack.Navigator
                screenOptions={{ headerShown: false, contentStyle: { backgroundColor: '#070913' } }}
            >
                {!user ? (
                    <>
                        <Stack.Screen name="Splash" component={SplashScreen} />
                        <Stack.Screen name="Auth" component={AuthScreen} />
                    </>
                ) : (
                    <>
                        <Stack.Screen name="Home" component={HomeScreen} />
                        <Stack.Screen name="Complaint" component={ComplaintScreen} />
                        <Stack.Screen name="Reports" component={ReportsScreen} />
                        <Stack.Screen name="Contacts" component={ContactsScreen} />
                        <Stack.Screen name="Event" component={EventScreen} />
                        <Stack.Screen name="Map" component={MapScreen} />
                        <Stack.Screen name="Nearby" component={NearbyScreen} />
                        <Stack.Screen name="Settings" component={SettingsScreen} />
                    </>
                )}
            </Stack.Navigator>
        </NavigationContainer>
    );
}

export default function App() {
    return (
        <AuthProvider>
            <AppNavigator />
        </AuthProvider>
    );
}
