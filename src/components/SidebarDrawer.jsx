import React, { useEffect, useRef } from 'react';
import {
    View,
    StyleSheet,
    Modal,
    Animated,
    TouchableWithoutFeedback,
    Dimensions,
    Image,
    ScrollView,
} from 'react-native';
import { Text, useTheme, Divider, TouchableRipple, Card } from 'react-native-paper';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/MaterialCommunityIcons';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const DRAWER_WIDTH = Math.min(SCREEN_WIDTH * 0.8, 320);

export default function SidebarDrawer({
    visible,
    onClose,
    folders = [],
    onNewFolder,
    onBackup,
    onRestore,
    onExportExcel,
    onExit,
}) {
    const theme = useTheme();
    const insets = useSafeAreaInsets();
    const slideAnim = useRef(new Animated.Value(-DRAWER_WIDTH)).current;
    const fadeAnim = useRef(new Animated.Value(0)).current;

    useEffect(() => {
        if (visible) {
            Animated.parallel([
                Animated.timing(slideAnim, {
                    toValue: 0,
                    duration: 250,
                    useNativeDriver: true,
                }),
                Animated.timing(fadeAnim, {
                    toValue: 1,
                    duration: 250,
                    useNativeDriver: true,
                }),
            ]).start();
        } else {
            Animated.parallel([
                Animated.timing(slideAnim, {
                    toValue: -DRAWER_WIDTH,
                    duration: 200,
                    useNativeDriver: true,
                }),
                Animated.timing(fadeAnim, {
                    toValue: 0,
                    duration: 200,
                    useNativeDriver: true,
                }),
            ]).start();
        }
    }, [visible, slideAnim, fadeAnim]);

    // Calculate totals across all folders
    const totalCredit = folders.reduce((sum, f) => sum + (f.total_credit || 0), 0);
    const totalDebit = folders.reduce((sum, f) => sum + (f.total_debit || 0), 0);
    const overallBalance = totalCredit - totalDebit;

    if (!visible) return null;

    return (
        <Modal
            transparent
            visible={visible}
            onRequestClose={onClose}
            animationType="none"
            statusBarTranslucent
        >
            <View style={styles.overlayContainer}>
                {/* Backdrop overlay */}
                <TouchableWithoutFeedback onPress={onClose}>
                    <Animated.View
                        style={[
                            styles.backdrop,
                            {
                                opacity: fadeAnim,
                            },
                        ]}
                    />
                </TouchableWithoutFeedback>

                {/* Animated Drawer Panel */}
                <Animated.View
                    style={[
                        styles.drawerPanel,
                        {
                            width: DRAWER_WIDTH,
                            transform: [{ translateX: slideAnim }],
                            paddingTop: insets.top,
                            paddingBottom: insets.bottom,
                        },
                    ]}
                >
                    <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
                        {/* Header Section */}
                        <View style={[styles.headerContainer, { backgroundColor: theme.colors.primary }]}>
                            <View style={styles.headerRow}>
                                <Image
                                    source={require('../assets/icon.png')}
                                    style={styles.logo}
                                    resizeMode="contain"
                                />
                                <View style={styles.headerTextContainer}>
                                    <Text variant="titleLarge" style={styles.headerTitle}>
                                        Account Manager
                                    </Text>
                                    <Text variant="labelMedium" style={styles.headerSubtitle}>
                                        Expense & Account Ledger
                                    </Text>
                                </View>
                            </View>
                        </View>

                        {/* Overall Financial Summary Section */}
                        <View style={styles.summarySection}>
                            <Text variant="titleMedium" style={styles.sectionTitle}>
                                Financial Summary
                            </Text>
                            <Text variant="labelSmall" style={styles.sectionSubtitle}>
                                (Across all {folders.length} account{folders.length === 1 ? '' : 's'})
                            </Text>

                            <Card style={styles.summaryCard} mode="elevated">
                                <Card.Content style={{ padding: 12 }}>
                                    <View style={styles.summaryRow}>
                                        <View style={styles.summaryCol}>
                                            <Icon name="arrow-down-bold-circle" size={20} color="#4CAF50" />
                                            <Text variant="labelSmall" style={styles.statLabel}>Total Credit</Text>
                                            <Text variant="bodyMedium" style={styles.creditText}>
                                                ₹{totalCredit.toFixed(0)}
                                            </Text>
                                        </View>

                                        <View style={styles.summaryDivider} />

                                        <View style={styles.summaryCol}>
                                            <Icon name="arrow-up-bold-circle" size={20} color="#F44336" />
                                            <Text variant="labelSmall" style={styles.statLabel}>Total Debit</Text>
                                            <Text variant="bodyMedium" style={styles.debitText}>
                                                ₹{totalDebit.toFixed(0)}
                                            </Text>
                                        </View>
                                    </View>

                                    <Divider style={{ marginVertical: 10 }} />

                                    <View style={styles.balanceRow}>
                                        <Text variant="titleSmall" style={{ fontWeight: 'bold' }}>
                                            Net Balance:
                                        </Text>
                                        <Text
                                            variant="titleMedium"
                                            style={{
                                                fontWeight: 'bold',
                                                color: overallBalance >= 0 ? '#4CAF50' : '#F44336',
                                            }}
                                        >
                                            ₹{overallBalance.toFixed(0)}
                                        </Text>
                                    </View>
                                </Card.Content>
                            </Card>
                        </View>

                        <Divider style={{ marginVertical: 8 }} />

                        {/* Menu Options List */}
                        <View style={styles.menuSection}>
                            <Text variant="labelLarge" style={styles.menuSectionHeader}>
                                ACTIONS & OPTIONS
                            </Text>

                            <TouchableRipple
                                style={styles.menuItem}
                                onPress={() => {
                                    onClose();
                                    onNewFolder();
                                }}
                            >
                                <View style={styles.menuItemInner}>
                                    <Icon name="account-plus" size={24} color={theme.colors.primary} style={styles.menuIcon} />
                                    <Text variant="bodyLarge" style={styles.menuText}>Create New Account</Text>
                                </View>
                            </TouchableRipple>

                            <TouchableRipple
                                style={styles.menuItem}
                                onPress={() => {
                                    onClose();
                                    onBackup();
                                }}
                            >
                                <View style={styles.menuItemInner}>
                                    <Icon name="database-export" size={24} color="#0288D1" style={styles.menuIcon} />
                                    <Text variant="bodyLarge" style={styles.menuText}>Backup Database</Text>
                                </View>
                            </TouchableRipple>

                            <TouchableRipple
                                style={styles.menuItem}
                                onPress={() => {
                                    onClose();
                                    onRestore();
                                }}
                            >
                                <View style={styles.menuItemInner}>
                                    <Icon name="database-import" size={24} color="#7B1FA2" style={styles.menuIcon} />
                                    <Text variant="bodyLarge" style={styles.menuText}>Restore Database</Text>
                                </View>
                            </TouchableRipple>

                            <TouchableRipple
                                style={styles.menuItem}
                                onPress={() => {
                                    onClose();
                                    onExportExcel();
                                }}
                            >
                                <View style={styles.menuItemInner}>
                                    <Icon name="file-excel-box" size={24} color="#2E7D32" style={styles.menuIcon} />
                                    <Text variant="bodyLarge" style={styles.menuText}>Export as Excel</Text>
                                </View>
                            </TouchableRipple>

                            <Divider style={{ marginVertical: 12 }} />

                            <TouchableRipple
                                style={styles.menuItem}
                                onPress={() => {
                                    onClose();
                                    onExit();
                                }}
                            >
                                <View style={styles.menuItemInner}>
                                    <Icon name="exit-to-app" size={24} color={theme.colors.error} style={styles.menuIcon} />
                                    <Text variant="bodyLarge" style={[styles.menuText, { color: theme.colors.error, fontWeight: 'bold' }]}>
                                        Exit App
                                    </Text>
                                </View>
                            </TouchableRipple>
                        </View>
                    </ScrollView>

                    {/* Drawer Footer */}
                    <View style={styles.footer}>
                        <Text variant="labelSmall" style={styles.footerText}>
                            Account Manager v1.0.0
                        </Text>
                    </View>
                </Animated.View>
            </View>
        </Modal>
    );
}

const styles = StyleSheet.create({
    overlayContainer: {
        flex: 1,
        flexDirection: 'row',
    },
    backdrop: {
        ...StyleSheet.absoluteFillObject,
        backgroundColor: 'rgba(0, 0, 0, 0.5)',
    },
    drawerPanel: {
        height: '100%',
        backgroundColor: '#FFFFFF',
        elevation: 16,
        shadowColor: '#000',
        shadowOffset: { width: 4, height: 0 },
        shadowOpacity: 0.3,
        shadowRadius: 8,
    },
    headerContainer: {
        padding: 20,
        paddingTop: 24,
        borderBottomLeftRadius: 16,
        borderBottomRightRadius: 16,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    logo: {
        width: 48,
        height: 48,
        borderRadius: 10,
        marginRight: 12,
        backgroundColor: '#FFFFFF',
    },
    headerTextContainer: {
        flex: 1,
    },
    headerTitle: {
        color: '#FFFFFF',
        fontWeight: 'bold',
    },
    headerSubtitle: {
        color: 'rgba(255, 255, 255, 0.8)',
        marginTop: 2,
    },
    summarySection: {
        padding: 16,
        paddingBottom: 8,
    },
    sectionTitle: {
        fontWeight: 'bold',
        color: '#333',
    },
    sectionSubtitle: {
        color: '#757575',
        marginBottom: 8,
    },
    summaryCard: {
        backgroundColor: '#F8F9FA',
        borderRadius: 12,
        marginTop: 4,
    },
    summaryRow: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-around',
    },
    summaryCol: {
        alignItems: 'center',
        flex: 1,
    },
    summaryDivider: {
        width: 1,
        height: '80%',
        backgroundColor: '#E0E0E0',
    },
    statLabel: {
        color: '#666',
        marginTop: 4,
    },
    creditText: {
        color: '#4CAF50',
        fontWeight: 'bold',
        marginTop: 2,
    },
    debitText: {
        color: '#F44336',
        fontWeight: 'bold',
        marginTop: 2,
    },
    balanceRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 4,
    },
    menuSection: {
        paddingVertical: 4,
    },
    menuSectionHeader: {
        paddingHorizontal: 16,
        paddingVertical: 8,
        color: '#9E9E9E',
        fontWeight: 'bold',
        letterSpacing: 0.8,
        fontSize: 11,
    },
    menuItem: {
        paddingHorizontal: 16,
        paddingVertical: 12,
    },
    menuItemInner: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    menuIcon: {
        marginRight: 16,
        width: 24,
    },
    menuText: {
        color: '#212121',
        fontWeight: '500',
    },
    footer: {
        padding: 12,
        borderTopWidth: 1,
        borderTopColor: '#EEEEEE',
        alignItems: 'center',
    },
    footerText: {
        color: '#9E9E9E',
    },
});
