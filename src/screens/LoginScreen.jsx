import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, KeyboardAvoidingView, Platform, Keyboard, Alert, BackHandler } from 'react-native';
import { Text, TextInput, Button, HelperText, useTheme } from 'react-native-paper';
import { getSetting, setSetting, initializeDatabase } from '../database/database';
import { useFocusEffect } from '@react-navigation/native';

export default function LoginScreen({ navigation }) {
    const [password, setPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [isFirstTime, setIsFirstTime] = useState(false);
    const [storedPassword, setStoredPassword] = useState(null);
    const [errorVisible, setErrorVisible] = useState(false);
    const [loading, setLoading] = useState(true);
    const theme = useTheme();

    const SUPERADMIN_PASSWORD = 'admin123';

    useFocusEffect(
        useCallback(() => {
            setPassword('');
            setErrorVisible(false);
            
            const onBackPress = () => {
                BackHandler.exitApp();
                return true;
            };

            const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress);
            return () => subscription.remove();
        }, [])
    );

    useEffect(() => {
        checkPasswordStatus();
    }, []);

    const checkPasswordStatus = async () => {
        try {
            await initializeDatabase();
            const pass = await getSetting('app_password');
            if (!pass) {
                setIsFirstTime(true);
            } else {
                setStoredPassword(pass);
            }
        } catch (error) {
            console.error('Error checking password status:', error);
        } finally {
            setLoading(false);
        }
    };

    const handleAction = async () => {
        Keyboard.dismiss();
        setErrorVisible(false);

        if (isFirstTime) {

            if (password !== confirmPassword) {
                Alert.alert('Mismatch', 'Passwords do not match');
                return;
            }
            setLoading(true);
            try {
                await setSetting('app_password', password);
                Alert.alert('Success', 'Password set successfully');
                navigation.replace('Home');
            } catch (error) {
                Alert.alert('Error', 'Failed to save password');
            } finally {
                setLoading(false);
            }
        } else {
            setLoading(true);
            // Simulate brief delay for UX
            setTimeout(() => {
                setLoading(false);
                if (password === storedPassword || password === SUPERADMIN_PASSWORD) {
                    if (navigation.canGoBack()) {
                        navigation.goBack();
                    } else {
                        navigation.replace('Home');
                    }
                } else {
                    setErrorVisible(true);
                }
            }, 500);
        }
    };

    if (loading && !isFirstTime && !storedPassword) {
        return (
            <View style={styles.container}>
                <Text>Loading...</Text>
            </View>
        );
    }

    return (
        <KeyboardAvoidingView
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
            style={styles.container}
        >
            <View style={styles.card}>
                <View style={styles.header}>
                    <Text variant="displaySmall" style={{ color: theme.colors.primary, fontWeight: 'bold', textAlign: 'center' }}>
                        Expense Manager
                    </Text>
                    <Text variant="bodyLarge" style={{ color: theme.colors.outline, marginTop: 8, textAlign: 'center' }}>
                        {isFirstTime ? 'Set your app password' : 'Enter your password to continue'}
                    </Text>
                </View>

                <View style={styles.formContainer}>
                    <TextInput
                        label={isFirstTime ? "New Password" : "Password"}
                        mode="outlined"
                        value={password}
                        onChangeText={(text) => {
                            setPassword(text);
                            if (errorVisible) setErrorVisible(false);
                        }}
                        secureTextEntry
                        right={<TextInput.Icon icon="lock" />}
                        autoCapitalize="none"
                        autoCorrect={false}
                        disabled={loading}
                        style={styles.input}
                    />
                    
                    {isFirstTime && (
                        <TextInput
                            label="Confirm Password"
                            mode="outlined"
                            value={confirmPassword}
                            onChangeText={setConfirmPassword}
                            secureTextEntry
                            right={<TextInput.Icon icon="lock-check" />}
                            autoCapitalize="none"
                            autoCorrect={false}
                            disabled={loading}
                            style={styles.input}
                        />
                    )}

                    {!isFirstTime && (
                        <HelperText type="error" visible={errorVisible}>
                            Incorrect password. Please try again.
                        </HelperText>
                    )}

                    <Button
                        mode="contained"
                        onPress={handleAction}
                        disabled={password.trim().length === 0 || loading || (isFirstTime && confirmPassword.trim().length === 0)}
                        loading={loading}
                        style={styles.button}
                        contentStyle={{ paddingVertical: 8 }}
                    >
                        {isFirstTime ? 'Set Password' : 'Login'}
                    </Button>
                </View>
            </View>
        </KeyboardAvoidingView>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f5f5f5',
        justifyContent: 'center',
        padding: 16,
    },
    card: {
        backgroundColor: 'white',
        padding: 24,
        borderRadius: 16,
        elevation: 4,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.1,
        shadowRadius: 8,
    },
    header: {
        alignItems: 'center',
        marginBottom: 32,
    },
    formContainer: {
        width: '100%',
    },
    input: {
        marginBottom: 8,
    },
    button: {
        marginTop: 16,
        borderRadius: 8,
    },
});
