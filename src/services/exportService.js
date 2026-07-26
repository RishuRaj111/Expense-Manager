import { Platform, PermissionsAndroid } from 'react-native';
import RNFS from 'react-native-fs';
import Share from 'react-native-share';
import XLSX from 'xlsx';
import { DATABASE_NAME } from '../database/database';

// ==========================================
// PERMISSIONS
// ==========================================

export const requestStoragePermission = async () => {
    if (Platform.OS !== 'android') return true;

    try {
        // Android 13+ (API 33) uses different permissions
        if (Platform.Version >= 33) {
            // No need for WRITE_EXTERNAL_STORAGE on API 33+ for many tasks,
            // but for writing to public Downloads, we might need special handling.
            // For now, let's assume it's granted or use SAF via share.
            return true; 
        }

        // For Android 10 (API 29) to 12 (API 32)
        const hasWritePermission = await PermissionsAndroid.check(
            PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE
        );

        if (hasWritePermission) return true;

        const granted = await PermissionsAndroid.request(
            PermissionsAndroid.PERMISSIONS.WRITE_EXTERNAL_STORAGE,
            {
                title: 'Storage Permission',
                message: 'This app needs storage access to save exported files.',
                buttonNeutral: 'Ask Me Later',
                buttonNegative: 'Cancel',
                buttonPositive: 'OK',
            }
        );
        return granted === PermissionsAndroid.RESULTS.GRANTED;
    } catch (err) {
        console.log('Permission error:', err);
        return false;
    }
};

// ==========================================
// EXPORT AS EXCEL
// ==========================================

export const exportAsExcel = async (folderName, transactions, totalCredit, totalDebit, balance) => {
    const hasPermission = await requestStoragePermission();
    if (!hasPermission) {
        throw new Error('Storage permission denied');
    }

    // Build data rows
    const data = transactions.map(t => ({
        Date: t.date,
        Description: t.description,
        Credit: t.type === 'credit' ? t.amount : 0,
        Debit: t.type === 'debit' ? t.amount : 0,
    }));

    // Add empty row + summary
    data.push({});
    data.push({ Date: '', Description: 'Total Credit', Credit: totalCredit, Debit: '' });
    data.push({ Date: '', Description: 'Total Debit', Credit: '', Debit: totalDebit });
    data.push({ Date: '', Description: 'Balance', Credit: balance >= 0 ? balance : '', Debit: balance < 0 ? Math.abs(balance) : '' });

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, folderName.substring(0, 31)); // Sheet name max 31 chars

    // Write to base64 string directly
    const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });

    const fileName = `${folderName.replace(/\s+/g, '_')}_${Date.now()}.xlsx`;
    // Use DocumentDirectoryPath for internal saving, then Copy to Download for visibility if permission allows
    // Or just use DownloadDirectoryPath if it works.
    const filePath = `${RNFS.DownloadDirectoryPath}/${fileName}`;
    
    try {
        await RNFS.writeFile(filePath, base64, 'base64');
        return filePath;
    } catch (e) {
        // Fallback to internal storage if Downloads is restricted
        const fallbackPath = `${RNFS.DocumentDirectoryPath}/${fileName}`;
        await RNFS.writeFile(fallbackPath, base64, 'base64');
        return fallbackPath;
    }
};

// ==========================================
// SHARE FILE
// ==========================================

export const exportMultipleFoldersAsExcel = async (foldersData) => {
    const hasPermission = await requestStoragePermission();
    if (!hasPermission) {
        throw new Error('Storage permission denied');
    }

    const wb = XLSX.utils.book_new();

    foldersData.forEach(folder => {
        const data = folder.transactions.map(t => ({
            Date: t.date,
            Description: t.description,
            Credit: t.type === 'credit' ? t.amount : 0,
            Debit: t.type === 'debit' ? t.amount : 0,
        }));

        data.push({});
        data.push({ Date: '', Description: 'Total Credit', Credit: folder.totalCredit, Debit: '' });
        data.push({ Date: '', Description: 'Total Debit', Credit: '', Debit: folder.totalDebit });
        data.push({ Date: '', Description: 'Balance', Credit: folder.balance >= 0 ? folder.balance : '', Debit: folder.balance < 0 ? Math.abs(folder.balance) : '' });

        const ws = XLSX.utils.json_to_sheet(data);
        XLSX.utils.book_append_sheet(wb, ws, folder.folderName.substring(0, 31));
    });

    const base64 = XLSX.write(wb, { type: 'base64', bookType: 'xlsx' });
    const fileName = `Export_${Date.now()}.xlsx`;
    const filePath = `${RNFS.DownloadDirectoryPath}/${fileName}`;
    
    try {
        await RNFS.writeFile(filePath, base64, 'base64');
        return filePath;
    } catch (e) {
        const fallbackPath = `${RNFS.DocumentDirectoryPath}/${fileName}`;
        await RNFS.writeFile(fallbackPath, base64, 'base64');
        return fallbackPath;
    }
};

export const shareFile = async (filePath) => {
    const isXlsx = filePath.endsWith('.xlsx');
    const mimeType = isXlsx
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'application/octet-stream';

    await Share.open({
        url: `file://${filePath}`,
        type: mimeType,
        title: 'Share File',
    });
};

// ==========================================
// EXPORT FULL DATABASE (.db)
// ==========================================

export const autoBackupDatabase = async () => {
    try {
        let srcPath = '';
        if (Platform.OS === 'android') {
            srcPath = `${RNFS.DocumentDirectoryPath}/../databases/${DATABASE_NAME}`;
        } else {
            srcPath = `${RNFS.LibraryDirectoryPath}/LocalDatabase/${DATABASE_NAME}`;
        }

        if (!(await RNFS.exists(srcPath))) {
            console.log('Auto-backup: Internal database file not found');
            return false;
        }

        let backupDir = `${RNFS.DownloadDirectoryPath}/ExpenseBackup`;
        let backupPath = `${backupDir}/latest_backup.db`;

        try {
            const hasPermission = await requestStoragePermission();
            if (hasPermission) {
                const dirExists = await RNFS.exists(backupDir);
                if (!dirExists) {
                    await RNFS.mkdir(backupDir);
                }

                if (await RNFS.exists(backupPath)) {
                    await RNFS.unlink(backupPath);
                }

                await RNFS.copyFile(srcPath, backupPath);
                console.log('Auto-backup: Success ->', backupPath);
                return true;
            }
        } catch (err) {
            console.warn('Auto-backup primary path attempt failed, switching to internal fallback path:', err);
        }

        // Internal app storage fallback (always guaranteed writable)
        backupDir = `${RNFS.DocumentDirectoryPath}/ExpenseBackup`;
        backupPath = `${backupDir}/latest_backup.db`;

        const fallbackDirExists = await RNFS.exists(backupDir);
        if (!fallbackDirExists) {
            await RNFS.mkdir(backupDir);
        }

        if (await RNFS.exists(backupPath)) {
            await RNFS.unlink(backupPath);
        }

        await RNFS.copyFile(srcPath, backupPath);
        console.log('Auto-backup (Internal Fallback): Success ->', backupPath);
        return true;
    } catch (error) {
        console.error('Auto-backup Error:', error);
        return false;
    }
};

export const exportFullDatabase = async () => {
    const hasPermission = await requestStoragePermission();
    if (!hasPermission) {
        throw new Error('Storage permission denied');
    }

    let srcPath = '';

    if (Platform.OS === 'android') {
        // Standard Android path for react-native-sqlite-storage
        srcPath = `${RNFS.DocumentDirectoryPath}/../databases/${DATABASE_NAME}`;
    } else {
        // Standard iOS path
        srcPath = `${RNFS.LibraryDirectoryPath}/LocalDatabase/${DATABASE_NAME}`;
    }

    if (!(await RNFS.exists(srcPath))) {
        throw new Error('Internal database file not found at: ' + srcPath);
    }

    const date = new Date();
    const timestamp = `${date.getFullYear()}_${(date.getMonth() + 1).toString().padStart(2, '0')}_${date.getDate().toString().padStart(2, '0')}`;
    const fileName = `expense_backup_${timestamp}.db`;

    const destPath = `${RNFS.DownloadDirectoryPath}/${fileName}`;

    try {
        if (await RNFS.exists(destPath)) {
            await RNFS.unlink(destPath);
        }
        await RNFS.copyFile(srcPath, destPath);

        return destPath;
    } catch (error) {
        // Fallback to Documents
        const fallbackPath = `${RNFS.DocumentDirectoryPath}/${fileName}`;
        await RNFS.copyFile(srcPath, fallbackPath);
        return fallbackPath;
    }
};
