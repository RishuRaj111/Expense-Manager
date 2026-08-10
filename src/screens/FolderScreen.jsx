import React, { useState, useCallback, useEffect } from 'react';
import { View, StyleSheet, FlatList, Alert, Platform, TouchableOpacity, ScrollView } from 'react-native';
import {
    Text, FAB, Portal, Dialog, Button, TextInput, Searchbar,
    Card, IconButton, useTheme, Snackbar, SegmentedButtons, Divider, RadioButton, Menu
} from 'react-native-paper';
import { useFocusEffect } from '@react-navigation/native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getTransactionsByFolder, addTransaction, deleteTransaction, updateTransaction } from '../database/database';
import { autoBackupDatabase } from '../services/exportService';

export default function FolderScreen({ route, navigation }) {
    const { folder_id, folder_name } = route.params;
    const theme = useTheme();
    const insets = useSafeAreaInsets();

    const [transactions, setTransactions] = useState([]);
    const [modalVisible, setModalVisible] = useState(false);
    const [snackbarVisible, setSnackbarVisible] = useState(false);
    const [snackbarMessage, setSnackbarMessage] = useState('');

    // Action Menu State
    const [actionMenuVisible, setActionMenuVisible] = useState(false);
    const [menuAnchor, setMenuAnchor] = useState({ x: 0, y: 0 });
    const [selectedItem, setSelectedItem] = useState(null);

    // Search State
    const [searchQuery, setSearchQuery] = useState('');
    const [isSearching, setIsSearching] = useState(false);

    // Form state
    const [description, setDescription] = useState('');
    const [amount, setAmount] = useState('');
    const [type, setType] = useState('debit');
    const [date, setDate] = useState(new Date());
    const [showDatePicker, setShowDatePicker] = useState(false);

    // Original date preservation
    const [originalDateString, setOriginalDateString] = useState(null);
    const [isDateChanged, setIsDateChanged] = useState(false);

    // Edit state
    const [editingId, setEditingId] = useState(null);

    const fetchTransactions = useCallback(async () => {
        try {
            const data = await getTransactionsByFolder(folder_id);
            
            // Sort data robustly in javascript to handle any date format inconsistencies across older devices
            const sortedData = [...data].sort((a, b) => {
                const parseDate = (itemDate) => {
                    if (!itemDate) return new Date(0).getTime();
                    const parts = itemDate.split('-');
                    if (parts.length === 3) {
                        let year = parseInt(parts[0], 10);
                        let month = parseInt(parts[1], 10) - 1;
                        let day = parseInt(parts[2], 10);

                        if (parts[0].length === 4) {
                            // YYYY-MM-DD
                        } else if (parts[2].length === 4) {
                            // DD-MM-YYYY
                            day = parseInt(parts[0], 10);
                            year = parseInt(parts[2], 10);
                        } else {
                            // Legacy DD-MM-YY form (e.g., 14-09-21)
                            day = parseInt(parts[0], 10);
                            year = 2000 + parseInt(parts[2], 10);
                        }
                        return new Date(year, month, day).getTime();
                    }
                    return new Date(0).getTime();
                };

                const dateA = parseDate(a.date);
                const dateB = parseDate(b.date);

                if (dateA !== dateB) {
                    return dateB - dateA; // Descending order (newest date first)
                }
                
                // If dates are the same, secondary sort by id (newest transaction first)
                return b.id - a.id;
            });

            setTransactions(sortedData);
        } catch (error) {
            showSnackbar('Failed to load transactions');
        }
    }, [folder_id]);

    useFocusEffect(
        useCallback(() => {
            fetchTransactions();
        }, [fetchTransactions])
    );

    // Dynamic filtering
    const filteredTransactions = transactions.filter(t => {
        if (!searchQuery) return true;
        const query = searchQuery.toLowerCase();
        return (
            (t.description && t.description.toLowerCase().includes(query)) ||
            (t.amount && t.amount.toString().includes(query)) ||
            (t.date && t.date.includes(query))
        );
    });

    // Dynamic calculations
    const totalCredit = transactions
        .filter(t => t.type === 'credit')
        .reduce((sum, t) => sum + t.amount, 0);

    const totalDebit = transactions
        .filter(t => t.type === 'debit')
        .reduce((sum, t) => sum + t.amount, 0);

    const balance = totalCredit - totalDebit;

    // Header Export Button
    useEffect(() => {
        navigation.setOptions({
            headerTitle: isSearching ? () => (
                <Searchbar
                    placeholder="Search..."
                    onChangeText={setSearchQuery}
                    value={searchQuery}
                    autoFocus
                    style={{ height: 40, elevation: 0, backgroundColor: '#f0f0f0', minWidth: Platform.OS === 'android' ? 220 : 180 }}
                    inputStyle={{ minHeight: 40, padding: 0 }}
                />
            ) : folder_name,
            headerRight: isSearching ? () => (
                <IconButton
                    icon="close"
                    size={24}
                    onPress={() => {
                        setSearchQuery('');
                        setIsSearching(false);
                    }}
                    style={{ margin: 0, marginRight: 8 }}
                />
            ) : () => (
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                    <IconButton
                        icon="magnify"
                        size={24}
                        onPress={() => setIsSearching(true)}
                        style={{ margin: 0 }}
                    />
                </View>
            ),
        });
    }, [navigation, transactions, folder_name, totalCredit, totalDebit, balance, isSearching, searchQuery]);

    const showSnackbar = (msg) => {
        setSnackbarMessage(msg);
        setSnackbarVisible(true);
    };

    const resetForm = () => {
        setDescription('');
        setAmount('');
        setType('debit');
        setDate(new Date());
        setOriginalDateString(null);
        setIsDateChanged(false);
        setEditingId(null);
    };

    const showModal = () => {
        resetForm();
        setModalVisible(true);
    };

    const hideModal = () => {
        setModalVisible(false);
        setEditingId(null);
    };

    const openActionMenu = (event, item) => {
        setSelectedItem(item);
        if (event && event.nativeEvent) {
            setMenuAnchor({ x: event.nativeEvent.pageX, y: event.nativeEvent.pageY });
        }
        setActionMenuVisible(true);
    };

    const closeActionMenu = () => {
        setActionMenuVisible(false);
        setSelectedItem(null);
    };

    const handleActionEdit = () => {
        const item = selectedItem;
        closeActionMenu();
        if (item) openEditModal(item);
    };

    const handleActionDelete = () => {
        const id = selectedItem?.id;
        closeActionMenu();
        if (id) handleDeleteTransaction(id);
    };

    const openEditModal = (item) => {
        setEditingId(item.id);
        setDescription(item.description);
        setAmount(String(item.amount));
        setType(item.type);
        setOriginalDateString(item.date);
        setIsDateChanged(false);

        // Parse the date string safely into a Date object
        const parts = item.date.split('-');
        if (parts.length === 3) {
            let year = parseInt(parts[0], 10);
            let month = parseInt(parts[1], 10) - 1;
            let day = parseInt(parts[2], 10);

            if (parts[0].length === 4) {
                // YYYY-MM-DD
            } else if (parts[2].length === 4) {
                // DD-MM-YYYY
                day = parseInt(parts[0], 10);
                year = parseInt(parts[2], 10);
            } else {
                // Legacy DD-MM-YY form (e.g., 14-09-21)
                day = parseInt(parts[0], 10);
                year = 2000 + parseInt(parts[2], 10);
            }

            setDate(new Date(year, month, day));
        } else {
            setDate(new Date());
        }
        setModalVisible(true);
    };

    const onDateChange = (event, selectedDate) => {
        setShowDatePicker(false);
        if (selectedDate) {
            setDate(selectedDate);
            setIsDateChanged(true);
        }
    };

    const formatDateForDB = (d) => {
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
    };

    const handleSaveTransaction = async () => {
        if (!description.trim()) {
            showSnackbar('Description is required');
            return;
        }
        const parsedAmount = parseFloat(amount);
        if (isNaN(parsedAmount) || parsedAmount <= 0) {
            showSnackbar('Enter a valid amount');
            return;
        }
        try {
            // Preserve exact original date string unless explicitly changed by user
            const dateStr = (editingId && !isDateChanged && originalDateString) 
                ? originalDateString 
                : formatDateForDB(date);

            if (editingId) {
                await updateTransaction(editingId, description.trim(), parsedAmount, type, dateStr);
            } else {
                await addTransaction(folder_id, description.trim(), parsedAmount, type, dateStr, null);
            }
            hideModal();
            fetchTransactions();

            // Run backup asynchronously (non-blocking)
            autoBackupDatabase().then(success => {
                if (success) showSnackbar('Backup updated');
            });
        } catch (error) {
            showSnackbar(editingId ? 'Error updating transaction' : 'Error adding transaction');
        }
    };

    const handleDeleteTransaction = (id) => {
        Alert.alert(
            'Delete Transaction',
            'Are you sure you want to delete this transaction?',
            [
                { text: 'Cancel', style: 'cancel' },
                {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: async () => {
                        try {
                            await deleteTransaction(id);
                            fetchTransactions();
                            
                            // Run backup asynchronously
                            autoBackupDatabase().then(success => {
                                if (success) showSnackbar('Backup updated');
                            });
                        } catch (error) {
                            showSnackbar('Failed to delete');
                        }
                    }
                }
            ]
        );
    };

    const formatAmount = (val) => {
        if (val === undefined || val === null || isNaN(val)) return '0';
        const num = Number(val);
        return num % 1 === 0 ? num.toFixed(0) : num.toFixed(2);
    };

    const formatCurrency = (val) => {
        return '₹' + formatAmount(val);
    };

    const formatDisplayDate = (dateStr) => {
        if (!dateStr) return '';
        const parts = dateStr.split('-');
        if (parts.length === 3 && parts[0].length === 4) {
            // Convert YYYY-MM-DD to DD-MM-YY
            return `${parts[2]}-${parts[1]}-${parts[0].slice(-2)}`;
        }
        return dateStr;
    };

    const renderHeader = () => (
        <View style={styles.tableHeader}>
            <Text style={[styles.headerText, styles.colDate]}>Date</Text>
            <Text style={[styles.headerText, styles.colDesc]}>Description</Text>
            <Text style={[styles.headerText, styles.colAmount, styles.textRight]}>Credit</Text>
            <Text style={[styles.headerText, styles.colAmount, styles.textRight]}>Debit</Text>
        </View>
    );

    const renderRow = ({ item }) => {
        const isCredit = item.type === 'credit';
        return (
            <TouchableOpacity style={styles.tableRow} onPress={(e) => openActionMenu(e, item)}>
                <Text style={[styles.rowText, styles.colDate]}>{formatDisplayDate(item.date)}</Text>
                <Text style={[styles.rowText, styles.colDesc]} numberOfLines={2}>{item.description}</Text>
                <Text style={[styles.rowText, styles.colAmount, styles.textRight, { color: '#4CAF50' }]}>
                    {isCredit ? formatAmount(item.amount) : '-'}
                </Text>
                <Text style={[styles.rowText, styles.colAmount, styles.textRight, { color: '#F44336' }]}>
                    {!isCredit ? formatAmount(item.amount) : '-'}
                </Text>
            </TouchableOpacity>
        );
    };

    return (
        <View style={styles.container}>
            {/* Summary Section - REMOVED */}

            {/* Transaction Table */}
            <View style={styles.tableContainer}>
                {renderHeader()}
                {filteredTransactions.length === 0 ? (
                    <View style={styles.emptyState}>
                        <Text variant="bodyLarge" style={{ color: theme.colors.outline }}>
                            {searchQuery ? "No matching transactions found." : "No transactions yet."}
                        </Text>
                    </View>
                ) : (
                    <FlatList
                        data={filteredTransactions}
                        keyExtractor={(item) => item.id.toString()}
                        renderItem={renderRow}
                        contentContainerStyle={{ paddingBottom: 100 }}
                    />
                )}
            </View>

            {/* FAB */}
            <FAB
                icon="plus"
                style={[styles.fab, { bottom: insets.bottom + 30 }]} // Increased bottom margin
                onPress={showModal}
                color="white"
            />

            {/* Action Menu Dialog */}
            <Menu
                visible={actionMenuVisible}
                onDismiss={closeActionMenu}
                anchor={menuAnchor}
                contentStyle={{ backgroundColor: 'white', borderRadius: 8, elevation: 4 }}
            >
                <Menu.Item
                    onPress={handleActionEdit}
                    title="Edit"
                    leadingIcon="pencil"
                />
                <Menu.Item
                    onPress={handleActionDelete}
                    title="Delete"
                    leadingIcon="delete"
                    titleStyle={{ color: theme.colors.error }}
                />
            </Menu>

            {/* Add/Edit Transaction Dialog */}
            <Portal>
                <Dialog visible={modalVisible} onDismiss={hideModal} style={styles.dialog} dismissable={false}>
                    <Dialog.Title>{editingId ? 'Edit Transaction' : 'New Transaction'}</Dialog.Title>
                    <Dialog.ScrollArea style={{ maxHeight: 450 }}>
                        <ScrollView contentContainerStyle={styles.formContainer}>
                            {/* 1. Transaction Date */}
                            <TouchableOpacity onPress={() => setShowDatePicker(true)}>
                                <TextInput
                                    label="Transaction Date"
                                    value={date.toDateString()}
                                    mode="outlined"
                                    style={styles.input}
                                    editable={false}
                                    right={<TextInput.Icon icon="calendar" onPress={() => setShowDatePicker(true)} />}
                                />
                            </TouchableOpacity>

                            {showDatePicker && (
                                <DateTimePicker
                                    value={date}
                                    mode="date"
                                    display="default"
                                    onChange={onDateChange}
                                />
                            )}

                            {/* 2. Transaction Type */}
                            <View style={[styles.input, { flexDirection: 'row', alignItems: 'center' }]}>
                                <Text variant="labelLarge" style={{ marginRight: 16 }}>Type:</Text>
                                <RadioButton.Group onValueChange={newValue => setType(newValue)} value={type}>
                                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                        <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: 16 }}>
                                            <RadioButton value="credit" color="#4CAF50" />
                                            <Text>Credit</Text>
                                        </View>
                                        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                                            <RadioButton value="debit" color="#F44336" />
                                            <Text>Debit</Text>
                                        </View>
                                    </View>
                                </RadioButton.Group>
                            </View>

                            {/* 3. Amount */}
                            <TextInput
                                label="Amount"
                                value={amount}
                                onChangeText={setAmount}
                                mode="outlined"
                                keyboardType="decimal-pad"
                                left={<TextInput.Affix text="₹" />}
                                style={styles.input}
                            />

                            {/* 4. Description (Particular) */}
                            <TextInput
                                label="Particular"
                                value={description}
                                onChangeText={setDescription}
                                mode="outlined"
                                style={styles.input}
                            />
                        </ScrollView>
                    </Dialog.ScrollArea>
                    <Dialog.Actions style={{ justifyContent: 'space-between', paddingHorizontal: 16, paddingBottom: 16 }}>
                        <Button
                            onPress={hideModal}
                            mode="outlined"
                            style={[styles.pillButton, { borderColor: theme.colors.outline }]}
                        >
                            CANCEL
                        </Button>
                        <Button
                            mode="contained"
                            onPress={handleSaveTransaction}
                            style={styles.pillButton}
                        >
                            {editingId ? 'SAVE' : 'ADD'}
                        </Button>
                    </Dialog.Actions>
                </Dialog>
            </Portal>

            {/* Snackbar */}
            <Snackbar
                visible={snackbarVisible}
                onDismiss={() => setSnackbarVisible(false)}
                duration={3000}
                action={{ label: 'OK', onPress: () => setSnackbarVisible(false) }}
            >
                {snackbarMessage}
            </Snackbar>
        </View>
    );
}

const styles = StyleSheet.create({
    container: {
        flex: 1,
        backgroundColor: '#fff',
    },
    summaryContainer: {
        backgroundColor: '#f8f9fa',
        paddingVertical: 12,
        paddingHorizontal: 16,
        margin: 12,
        borderRadius: 12,
        elevation: 2,
    },
    summaryRow: {
        flexDirection: 'row',
        justifyContent: 'space-evenly',
        alignItems: 'center',
    },
    summaryItem: {
        alignItems: 'center',
        flex: 1,
    },
    summaryLabel: {
        fontSize: 11,
        color: '#888',
        marginBottom: 2,
    },
    summaryValue: {
        fontSize: 14,
        fontWeight: 'bold',
    },
    balanceHighlight: {
        fontSize: 16,
        fontWeight: '900',
    },
    tableContainer: {
        flex: 1,
        marginTop: 4,
    },
    tableHeader: {
        flexDirection: 'row',
        backgroundColor: '#eeeeee',
        paddingVertical: 10,
        paddingHorizontal: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#ddd',
    },
    tableRow: {
        flexDirection: 'row',
        paddingVertical: 10,
        paddingHorizontal: 8,
        borderBottomWidth: 1,
        borderBottomColor: '#eee',
        alignItems: 'center',
    },
    headerText: {
        fontWeight: 'bold',
        fontSize: 12,
        color: '#555',
    },
    rowText: {
        fontSize: 13,
        color: '#333',
    },
    textRight: {
        textAlign: 'right',
    },
    colDate: {
        width: 80,
    },
    colDesc: {
        flex: 1,
        paddingHorizontal: 4,
    },
    colAmount: {
        width: 75,
    },
    emptyState: {
        padding: 40,
        alignItems: 'center',
    },
    fab: {
        position: 'absolute',
        margin: 16,
        right: 0,
        backgroundColor: '#6200ee',
    },
    dialog: {
        maxHeight: '85%',
    },
    formContainer: {
        paddingVertical: 8,
    },
    input: {
        marginBottom: 16,
    },
    pillButton: {
        borderRadius: 25,
        minWidth: 100,
    },
});
