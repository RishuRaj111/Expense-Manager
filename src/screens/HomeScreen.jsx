import React, { useState, useEffect, useCallback } from 'react';
import { View, StyleSheet, FlatList, Alert, BackHandler, Image, AppState, TouchableOpacity } from 'react-native';
import { Text, Portal, Dialog, Button, TextInput, Card, IconButton, useTheme, Snackbar, Menu, Divider, Checkbox } from 'react-native-paper';
import { useFocusEffect } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';
import { getFolderSummaries, createFolder, deleteFolder, updateFolder, getTransactionsByFolder } from '../database/database';
import { importDatabase } from '../services/importService';
import { exportFullDatabase, exportMultipleFoldersAsExcel, shareFile, autoBackupDatabase } from '../services/exportService';

import SidebarDrawer from '../components/SidebarDrawer';

export default function HomeScreen({ navigation }) {
    // 1. All hooks at the top level
    const [folders, setFolders] = useState([]);
    const [visible, setVisible] = useState(false);
    const [folderName, setFolderName] = useState('');
    const [snackbarVisible, setSnackbarVisible] = useState(false);
    const [snackbarMessage, setSnackbarMessage] = useState('');
    const [loading, setLoading] = useState(false);
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const [sidebarVisible, setSidebarVisible] = useState(false);
    const [exportModalVisible, setExportModalVisible] = useState(false);
    const [selectedFoldersForExport, setSelectedFoldersForExport] = useState({});

    // Custom exit dialog
    const [exitDialogVisible, setExitDialogVisible] = useState(false);

    // Rename state
    const [renameVisible, setRenameVisible] = useState(false);
    const [renameId, setRenameId] = useState(null);
    const [renameName, setRenameName] = useState('');

    const fetchFolders = useCallback(async () => {
        try {
            const data = await getFolderSummaries();
            setFolders(data);
        } catch (error) {
            console.error('Fetch folders error:', error);
        }
    }, []);

    useEffect(() => {
        const backAction = () => {
            if (navigation.isFocused()) {
                setExitDialogVisible(true);
                return true;
            }
            return false;
        };

        const backHandler = BackHandler.addEventListener(
            'hardwareBackPress',
            backAction,
        );

        return () => backHandler.remove();
    }, [navigation]);

    // Ensure exit modal does not persist when returning from background
    useEffect(() => {
        const subscription = AppState.addEventListener('change', nextAppState => {
            if (nextAppState === 'active') {
                setExitDialogVisible(false);
            }
        });
        return () => subscription.remove();
    }, []);

    useFocusEffect(
        useCallback(() => {
            fetchFolders();
        }, [fetchFolders])
    );

    // Header options hook
    useEffect(() => {
        navigation.setOptions({
            headerLeft: () => (
                <IconButton
                    icon="menu"
                    onPress={() => setSidebarVisible(true)}
                    disabled={loading}
                />
            ),
        });
    }, [navigation, loading]);

    // 2. Handlers
    const showSnackbar = useCallback((message) => {
        setSnackbarMessage(message);
        setSnackbarVisible(true);
    }, []);

    const showDialog = () => setVisible(true);
    const hideDialog = () => {
        setVisible(false);
        setFolderName('');
    };

    const handleImportData = async () => {
        setLoading(true);

        try {
            const stats = await importDatabase();

            if (stats) {
                const message = `Import Result:
• Folders Created: ${stats.foldersCreated}
• Folders Reused: ${stats.foldersReused}
• Transactions: ${stats.transactionsImported}
• Skipped (Duplicates): ${stats.transactionsSkipped}
• Errors: ${stats.errors}`;

                Alert.alert('Import Complete', message);
                fetchFolders();
                autoBackupDatabase();
            }

        } catch (error) {
            console.error('Import error:', error);
            Alert.alert('Import Failed', error.message || 'An error occurred during import');
        } finally {
            setLoading(false);
        }
    };



    const handleFullBackup = async () => {
        setLoading(true);
        try {
            const filePath = await exportFullDatabase();
            Alert.alert(
                'Backup Successful',
                `The file is saved.\nIf you want to share it, click Share.`,
                [
                    { text: 'OK', style: 'cancel' },
                    { text: 'Share', onPress: () => shareFile(filePath) }
                ]
            );
        } catch (error) {
            console.error('Backup error:', error);
            Alert.alert('Backup Failed', error.message || 'Could not create database backup');
        } finally {
            setLoading(false);
        }
    };

    const handleMultipleExport = async () => {
        const selectedIds = Object.keys(selectedFoldersForExport).filter(id => selectedFoldersForExport[id]);
        if (selectedIds.length === 0) {
            showSnackbar('Please select at least one account');
            return;
        }

        setLoading(true);
        try {
            const foldersData = [];
            for (const id of selectedIds) {
                const folder = folders.find(f => f.id.toString() === id);
                if (folder) {
                    const transactions = await getTransactionsByFolder(folder.id);
                    foldersData.push({
                        folderName: folder.name,
                        transactions,
                        totalCredit: folder.total_credit || 0,
                        totalDebit: folder.total_debit || 0,
                        balance: folder.balance || 0
                    });
                }
            }
            
            const filePath = await exportMultipleFoldersAsExcel(foldersData);
            setExportModalVisible(false);
            setSelectedFoldersForExport({});
            
            Alert.alert(
                'Export Successful',
                `The file is saved.\nIf you want to share it, click Share.`,
                [
                    { text: 'OK', style: 'cancel' },
                    { text: 'Share', onPress: () => shareFile(filePath) }
                ]
            );
        } catch (error) {
            console.error('Export error:', error);
            Alert.alert('Export Failed', error.message || 'Could not export to Excel');
        } finally {
            setLoading(false);
        }
    };

    const handleCreateFolder = async () => {
        const name = folderName.trim();
        if (!name) {
            showSnackbar('Account name cannot be empty');
            return;
        }

        // Prevent duplicates
        const exists = folders.some(f => f.name.toLowerCase() === name.toLowerCase());
        if (exists) {
            showSnackbar('An account with this name already exists');
            return;
        }

        try {
            await createFolder(name);
            hideDialog();
            fetchFolders();
            autoBackupDatabase();
            showSnackbar('Account created successfully');
        } catch (error) {
            showSnackbar('Error creating account');
            console.error(error);
        }
    };

    const handleDeleteFolder = (id, name) => {
        Alert.alert(
            'Delete Account',
            `Are you sure you want to delete account "${name}"? This will also delete all associated transactions.`,
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteFolder(id);
                            await fetchFolders();
                            autoBackupDatabase();

                            // Slight delay to handle SQLite disk-sync latency on Android auto-commits
                            setTimeout(() => {
                                fetchFolders();
                            }, 150);

                            showSnackbar('Account deleted');
                        } catch (error) {
                            showSnackbar('Failed to delete account');
                            console.error(error);
                        }
                    }
                }
            ]
        );
    };

    // Rename handlers
    const openRenameDialog = (id, currentName) => {
        setRenameId(id);
        setRenameName(currentName);
        setRenameVisible(true);
    };

    const hideRenameDialog = () => {
        setRenameVisible(false);
        setRenameId(null);
        setRenameName('');
    };

    const handleRenameFolder = async () => {
        const name = renameName.trim();
        if (!name) {
            showSnackbar('Account name cannot be empty');
            return;
        }
        const exists = folders.some(f => f.name.toLowerCase() === name.toLowerCase() && f.id !== renameId);
        if (exists) {
            showSnackbar('An account with this name already exists');
            return;
        }
        try {
            await updateFolder(renameId, name);
            hideRenameDialog();
            fetchFolders();
            autoBackupDatabase();
            showSnackbar('Account renamed');
        } catch (error) {
            showSnackbar('Error renaming account');
            console.error(error);
        }
    };

    const navigateToFolder = (folder) => {
        navigation.navigate('Folder', {
            folder_id: folder.id,
            folder_name: folder.name
        });
    };

    const formatAmount = (val) => {
        if (val === undefined || val === null || isNaN(val)) return '0';
        const num = Number(val);
        return num % 1 === 0 ? num.toFixed(0) : num.toFixed(2);
    };

    const renderItem = ({ item }) => (
        <Card style={styles.card} onPress={() => navigateToFolder(item)} mode="elevated">
            <View style={styles.cardInner}>
                <View style={styles.cardHeader}>
                    <View style={styles.folderNameRow}>
                        <View style={[styles.folderIconBadge, { backgroundColor: theme.colors.primaryContainer || '#E8DEF8' }]}>
                            <Icon
                                name="folder-account"
                                color={theme.colors.primary}
                                size={24}
                            />
                        </View>
                        <View style={styles.titleContainer}>
                            <Text variant="titleMedium" style={styles.folderTitle} numberOfLines={1}>
                                {item.name}
                            </Text>
                            <Text variant="labelSmall" style={styles.subTitle}>
                                Account Ledger
                            </Text>
                        </View>
                    </View>

                    <View style={styles.actionButtonsRow}>
                        <TouchableOpacity
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            style={styles.actionIconBtn}
                            onPress={() => openRenameDialog(item.id, item.name)}
                        >
                            <Icon name="pencil" size={18} color={theme.colors.primary} />
                        </TouchableOpacity>

                        <TouchableOpacity
                            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                            style={styles.actionIconBtn}
                            onPress={() => handleDeleteFolder(item.id, item.name)}
                        >
                            <Icon name="delete" size={18} color={theme.colors.error} />
                        </TouchableOpacity>
                    </View>
                </View>

                <View style={styles.statsContainer}>
                    <View style={styles.statBox}>
                        <Text style={styles.statLabel}>Credit</Text>
                        <Text style={styles.creditText}>₹{formatAmount(item.total_credit)}</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statBox}>
                        <Text style={styles.statLabel}>Debit</Text>
                        <Text style={styles.debitText}>₹{formatAmount(item.total_debit)}</Text>
                    </View>
                    <View style={styles.statDivider} />
                    <View style={styles.statBox}>
                        <Text style={styles.statLabel}>Balance</Text>
                        <Text style={[styles.balanceText, { color: item.balance >= 0 ? '#4CAF50' : '#F44336' }]}>
                            ₹{formatAmount(item.balance)}
                        </Text>
                    </View>
                </View>
            </View>
        </Card>
    );

    return (
        <View style={styles.container}>
            {folders.length === 0 ? (
                <View style={styles.emptyState}>
                    <Text variant="bodyLarge" style={{ color: theme.colors.outline }}>
                        No accounts yet. Create one to get started!
                    </Text>
                </View>
            ) : (
                <FlatList
                    data={folders}
                    keyExtractor={(item) => item.id.toString()}
                    renderItem={renderItem}
                    contentContainerStyle={styles.listContainer}
                />
            )}

            <SidebarDrawer
                visible={sidebarVisible}
                onClose={() => setSidebarVisible(false)}
                folders={folders}
                onNewFolder={showDialog}
                onBackup={handleFullBackup}
                onRestore={handleImportData}
                onExportExcel={() => setExportModalVisible(true)}
                onExit={() => setExitDialogVisible(true)}
            />



            {/* Create Folder Dialog */}
            <Portal>
                <Dialog visible={visible} onDismiss={hideDialog} dismissable={false}>
                    <Dialog.Title>New Account</Dialog.Title>
                    <Dialog.Content>
                        <TextInput
                            label="Account Name"
                            value={folderName}
                            onChangeText={setFolderName}
                            mode="outlined"
                            autoFocus
                        />
                    </Dialog.Content>
                    <Dialog.Actions>
                        <Button onPress={hideDialog}>Cancel</Button>
                        <Button onPress={handleCreateFolder} mode="contained">Create</Button>
                    </Dialog.Actions>
                </Dialog>
            </Portal>

            {/* Rename Folder Dialog */}
            <Portal>
                <Dialog visible={renameVisible} onDismiss={hideRenameDialog} dismissable={false}>
                    <Dialog.Title>Rename Account</Dialog.Title>
                    <Dialog.Content>
                        <TextInput
                            label="Account Name"
                            value={renameName}
                            onChangeText={setRenameName}
                            mode="outlined"
                            autoFocus
                        />
                    </Dialog.Content>
                    <Dialog.Actions>
                        <Button onPress={hideRenameDialog}>Cancel</Button>
                        <Button onPress={handleRenameFolder} mode="contained">Save</Button>
                    </Dialog.Actions>
                </Dialog>
            </Portal>

            {/* Export As Excel Dialog */}
            <Portal>
                <Dialog visible={exportModalVisible} onDismiss={() => setExportModalVisible(false)} dismissable={false}>
                    <Dialog.Title>Export as Excel</Dialog.Title>
                    <Dialog.Content>
                        <FlatList
                            data={folders}
                            keyExtractor={(item) => item.id.toString()}
                            style={{ maxHeight: 300 }}
                            renderItem={({ item }) => (
                                <View style={{ flexDirection: 'row', alignItems: 'center', marginVertical: 4 }}>
                                    <Checkbox
                                        status={selectedFoldersForExport[item.id] ? 'checked' : 'unchecked'}
                                        onPress={() => {
                                            setSelectedFoldersForExport(prev => ({
                                                ...prev,
                                                [item.id]: !prev[item.id]
                                            }));
                                        }}
                                    />
                                    <Text>{item.name}</Text>
                                </View>
                            )}
                        />
                    </Dialog.Content>
                    <Dialog.Actions>
                        <Button onPress={() => setExportModalVisible(false)}>Cancel</Button>
                        <Button onPress={handleMultipleExport} mode="contained">Export</Button>
                    </Dialog.Actions>
                </Dialog>
            </Portal>

            {/* Custom Exit Dialog */}
            <Portal>
                <Dialog visible={exitDialogVisible} onDismiss={() => setExitDialogVisible(false)} dismissable={false}>
                    <View style={{ alignItems: 'center', marginTop: 24, marginBottom: 8 }}>
                        <Image source={require('../assets/icon.png')} style={{ width: 64, height: 64, borderRadius: 12 }} resizeMode="contain" />
                    </View>
                    <Dialog.Title style={{ textAlign: 'center' }}>Account Manager</Dialog.Title>
                    <Dialog.Content>
                        <Text style={{ textAlign: 'center' }}>Are you sure you want to exit?</Text>
                    </Dialog.Content>
                    <Dialog.Actions style={{ justifyContent: 'space-evenly', width: '100%', paddingBottom: 16 }}>
                        <Button onPress={() => setExitDialogVisible(false)} mode="outlined" style={{ flex: 1, marginHorizontal: 8 }}>
                            No
                        </Button>
                        <Button 
                            onPress={() => {
                                setExitDialogVisible(false);
                                BackHandler.exitApp();
                            }} 
                            mode="contained" 
                            style={{ flex: 1, marginHorizontal: 8 }} 
                            buttonColor={theme.colors.error}
                        >
                            Yes
                        </Button>
                    </Dialog.Actions>
                </Dialog>
            </Portal>

            <Snackbar
                visible={snackbarVisible}
                onDismiss={() => setSnackbarVisible(false)}
                duration={3000}
                action={{
                    label: 'OK',
                    onPress: () => {
                        setSnackbarVisible(false);
                    },
                }}
            >
                {snackbarMessage}
            </Snackbar>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#f5f5f5',
    },
    listContainer: {
        paddingHorizontal: 12,
        paddingTop: 12,
        paddingBottom: 24,
    },
    emptyState: {
        flex: 1,
        justifyContent: 'center',
        alignItems: 'center',
    },
    card: {
        marginBottom: 12, // Spacing between sequence folders
        backgroundColor: '#FFFFFF',
        elevation: 2,
        borderRadius: 14,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 6,
    },
    cardInner: {
        paddingHorizontal: 14,
        paddingVertical: 12, // Increased vertical card height
    },
    cardHeader: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
    },
    folderNameRow: {
        flexDirection: 'row',
        alignItems: 'center',
        flex: 1,
        marginRight: 8,
    },
    folderIconBadge: {
        width: 40,
        height: 40,
        borderRadius: 10,
        justifyContent: 'center',
        alignItems: 'center',
        marginRight: 10,
    },
    titleContainer: {
        flex: 1,
    },
    folderTitle: {
        fontWeight: 'bold',
        fontSize: 16,
        color: '#1F2937',
    },
    subTitle: {
        fontSize: 11,
        color: '#6B7280',
        marginTop: 1,
    },
    actionButtonsRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    actionIconBtn: {
        padding: 6,
        marginLeft: 4,
    },
    statsContainer: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        backgroundColor: '#F9FAFB',
        borderRadius: 10,
        paddingVertical: 10,
        paddingHorizontal: 10,
        marginTop: 12,
        borderWidth: 1,
        borderColor: '#F3F4F6',
    },
    statBox: {
        flex: 1,
        alignItems: 'center',
    },
    statDivider: {
        width: 1,
        height: 22,
        backgroundColor: '#E5E7EB',
    },
    statLabel: {
        color: '#6B7280',
        fontSize: 11,
        fontWeight: '500',
        marginBottom: 2,
    },
    creditText: {
        color: '#4CAF50',
        fontWeight: 'bold',
        fontSize: 13,
    },
    debitText: {
        color: '#F44336',
        fontWeight: 'bold',
        fontSize: 13,
    },
    balanceText: {
        fontWeight: 'bold',
        fontSize: 13,
    },
});
