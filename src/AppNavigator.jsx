import React, { useRef, useEffect } from 'react';
import { AppState } from 'react-native';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import LoginScreen from './screens/LoginScreen';
import HomeScreen from './screens/HomeScreen';
import FolderScreen from './screens/FolderScreen';

const Stack = createNativeStackNavigator();
export const navigationRef = createNavigationContainerRef();

export default function AppNavigator() {
    const appState = useRef(AppState.currentState);
    const backgroundTime = useRef(null);

    useEffect(() => {
        const subscription = AppState.addEventListener('change', nextAppState => {
            if (nextAppState.match(/inactive|background/) && appState.current === 'active') {
                backgroundTime.current = Date.now();
            } else if (
                appState.current.match(/inactive|background/) &&
                nextAppState === 'active'
            ) {
                const cooldownPassed = backgroundTime.current && (Date.now() - backgroundTime.current > 60000);
                if (cooldownPassed) {
                    if (navigationRef.isReady()) {
                        const currentRoute = navigationRef.getCurrentRoute();
                        if (currentRoute && currentRoute.name !== 'Login') {
                            navigationRef.navigate('Login');
                        }
                    }
                }
                backgroundTime.current = null;
            }
            appState.current = nextAppState;
        });

        return () => {
            subscription.remove();
        };
    }, []);

    return (
        <NavigationContainer ref={navigationRef}>
            <Stack.Navigator initialRouteName="Login">
                <Stack.Screen name="Login" component={LoginScreen} options={{ headerShown: false, gestureEnabled: false }} />
                <Stack.Screen name="Home" component={HomeScreen} options={{ title: 'Account Manager' }} />
                <Stack.Screen
                    name="Folder"
                    component={FolderScreen}
                    options={({ route }) => ({ title: route.params?.folder_name || 'Folder' })}
                />
            </Stack.Navigator>
        </NavigationContainer>
    );
}
