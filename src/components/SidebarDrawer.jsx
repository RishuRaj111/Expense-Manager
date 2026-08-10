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
const DRAWER_WIDTH = Math.min(Math.round(SCREEN_WIDTH * 0.5), 250);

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

    const formatAmount = (val) => {
        if (val === undefined || val === null || isNaN(val)) return '0';
        const num = Number(val);
        return num % 1 === 0 ? num.toFixed(0) : num.toFixed(2);
    };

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
                                    <Text style={styles.headerTitle} numberOfLines={1}>
                                        Account Manager
                                    </Text>
                                    <Text style={styles.headerSubtitle} numberOfLines={1}>
                                        Expense & Ledger
                                    </Text>
                                </View>
                            </View>
                        </View>

                        {/* Overall Financial Summary Section */}
                        <View style={styles.summarySection}>
                            <Text style={styles.sectionTitle}>
                                Summary
                            </Text>
                            <Text style={styles.sectionSubtitle}>
                                ({folders.length} account{folders.length === 1 ? '' : 's'})
                            </Text>

                            <Card style={styles.summaryCard} mode="elevated">
                                <Card.Content style={{ padding: 10 }}>
                                    <View style={styles.summaryRow}>
                                        <View style={styles.summaryCol}>
                                            <View style={styles.summaryColHeader}>
                                                <Icon name="arrow-down-bold-circle" size={16} color="#4CAF50" />
                                                <Text style={styles.statLabel}>Credit</Text>
                                            </View>
                                            <Text style={styles.creditText}>
                                                ₹{formatAmount(totalCredit)}
                                            </Text>
                                        </View>

                                        <View style={styles.summaryCol}>
                                            <View style={styles.summaryColHeader}>
                                                <Icon name="arrow-up-bold-circle" size={16} color="#F44336" />
                                                <Text style={styles.statLabel}>Debit</Text>
                                            </View>
                                            <Text style={styles.debitText}>
                                                ₹{formatAmount(totalDebit)}
                                            </Text>
                                        </View>
                                    </View>

                                    <Divider style={{ marginVertical: 8 }} />

                                    <View style={styles.balanceRow}>
                                        <Text style={{ fontWeight: 'bold', fontSize: 11, color: '#333' }}>
                                            Net Bal:
                                        </Text>
                                        <Text
                                            style={{
                                                fontWeight: 'bold',
                                                fontSize: 12,
                                                color: overallBalance >= 0 ? '#4CAF50' : '#F44336',
                                            }}
                                        >
                                            ₹{formatAmount(overallBalance)}
                                        </Text>
                                    </View>
                                </Card.Content>
                            </Card>
                        </View>

                        <Divider style={{ marginVertical: 6 }} />

                        {/* Menu Options List */}
                        <View style={styles.menuSection}>
                            <Text style={styles.menuSectionHeader}>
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
                                    <Icon name="account-plus" size={20} color={theme.colors.primary} style={styles.menuIcon} />
                                    <Text style={styles.menuText}>Add New Account</Text>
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
                                    <Icon name="database-export" size={20} color="#0288D1" style={styles.menuIcon} />
                                    <Text style={styles.menuText}>Export Database</Text>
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
                                    <Icon name="database-import" size={20} color="#7B1FA2" style={styles.menuIcon} />
                                    <Text style={styles.menuText}>Import Database</Text>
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
                                    <Icon name="file-excel-box" size={20} color="#2E7D32" style={styles.menuIcon} />
                                    <Text style={styles.menuText}>Export Excel</Text>
                                </View>
                            </TouchableRipple>

                            <Divider style={{ marginVertical: 8 }} />

                            <TouchableRipple
                                style={styles.menuItem}
                                onPress={() => {
                                    onClose();
                                    onExit();
                                }}
                            >
                                <View style={styles.menuItemInner}>
                                    <Icon name="exit-to-app" size={20} color={theme.colors.error} style={styles.menuIcon} />
                                    <Text style={[styles.menuText, { color: theme.colors.error, fontWeight: 'bold' }]}>
                                        Exit App
                                    </Text>
                                </View>
                            </TouchableRipple>
                        </View>
                    </ScrollView>

                    {/* Drawer Footer */}
                    <View style={styles.footer}>
                        <Text style={styles.footerText}>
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
        padding: 12,
        paddingTop: 16,
        borderBottomLeftRadius: 12,
        borderBottomRightRadius: 12,
    },
    headerRow: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    logo: {
        width: 34,
        height: 34,
        borderRadius: 8,
        marginRight: 8,
        backgroundColor: '#FFFFFF',
    },
    headerTextContainer: {
        flex: 1,
    },
    headerTitle: {
        color: '#FFFFFF',
        fontWeight: 'bold',
        fontSize: 14,
    },
    headerSubtitle: {
        color: 'rgba(255, 255, 255, 0.85)',
        marginTop: 1,
        fontSize: 10,
    },
    summarySection: {
        padding: 10,
        paddingBottom: 4,
    },
    sectionTitle: {
        fontWeight: 'bold',
        color: '#333',
        fontSize: 12,
    },
    sectionSubtitle: {
        color: '#757575',
        marginBottom: 4,
        fontSize: 10,
    },
    summaryCard: {
        backgroundColor: '#F8F9FA',
        borderRadius: 10,
        marginTop: 2,
    },
    summaryRow: {
        flexDirection: 'column',
        gap: 6,
    },
    summaryCol: {
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
    },
    summaryColHeader: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    statLabel: {
        color: '#666',
        marginLeft: 4,
        fontSize: 11,
    },
    creditText: {
        color: '#4CAF50',
        fontWeight: 'bold',
        fontSize: 12,
    },
    debitText: {
        color: '#F44336',
        fontWeight: 'bold',
        fontSize: 12,
    },
    balanceRow: {
        flexDirection: 'row',
        justifyContent: 'space-between',
        alignItems: 'center',
        paddingHorizontal: 2,
    },
    menuSection: {
        paddingVertical: 2,
    },
    menuSectionHeader: {
        paddingHorizontal: 10,
        paddingVertical: 6,
        color: '#9E9E9E',
        fontWeight: 'bold',
        letterSpacing: 0.6,
        fontSize: 10,
    },
    menuItem: {
        paddingHorizontal: 10,
        paddingVertical: 8,
    },
    menuItemInner: {
        flexDirection: 'row',
        alignItems: 'center',
    },
    menuIcon: {
        marginRight: 8,
        width: 20,
    },
    menuText: {
        color: '#212121',
        fontWeight: '500',
        fontSize: 12,
        flexShrink: 1,
    },
    footer: {
        padding: 8,
        borderTopWidth: 1,
        borderTopColor: '#EEEEEE',
        alignItems: 'center',
    },
    footerText: {
        color: '#9E9E9E',
        fontSize: 10,
    },
});
