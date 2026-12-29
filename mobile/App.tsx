import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, View } from 'react-native';
import { AuthProvider, useAuth } from './src/context/AuthContext';
import SplashScreen from './src/screens/SplashScreen';
import AuthScreen from './src/screens/AuthScreen';
import CitizenPortal from './src/screens/CitizenPortal';
import ComplaintScreen from './src/screens/ComplaintScreen';
import EventScreen from './src/screens/EventScreen';
import MapScreen from './src/screens/MapScreen';
import NearbyScreen from './src/screens/NearbyScreen';
import ReportsScreen from './src/screens/ReportsScreen';
import ContactsScreen from './src/screens/ContactsScreen';
import SettingsScreen from './src/screens/SettingsScreen';


const Stack = createNativeStackNavigator();

function AppNavigator() {
    const { user, loading } = useAuth();

    // The portal owns consent-based GPS sharing; never upload automatically on login.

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
                        <Stack.Screen name="Home" component={CitizenPortal} />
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
