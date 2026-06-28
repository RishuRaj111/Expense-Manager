import React, { useEffect } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { PaperProvider } from 'react-native-paper';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import AppNavigator from './src/AppNavigator';
import { initializeDatabase } from './src/database/database';
import { ErrorBoundary } from './src/ErrorBoundary';

export default function App() {
    useEffect(() => {
        initializeDatabase().catch(e => console.log('DB INIT ERROR:', e));
    }, []);

    return (
        <ErrorBoundary>
            <GestureHandlerRootView style={{ flex: 1 }}>
                <SafeAreaProvider>
                    <PaperProvider>
                        <AppNavigator />
                    </PaperProvider>
                </SafeAreaProvider>
            </GestureHandlerRootView>
        </ErrorBoundary>
    );
}
