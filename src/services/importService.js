import { Platform } from 'react-native';
import { pick, errorCodes, isErrorWithCode, types } from '@react-native-documents/picker';
import RNFS from 'react-native-fs';
import SQLite from 'react-native-sqlite-storage';
import { getFolderByName, createFolder } from '../database/database';

const TEMP_DB_NAME = 'import_temp.db';

export const importDatabase = async () => {
    let tempDb = null;

    try {
        // 1. Pick file
        const result = await pick({ type: [types.allFiles] });
        const res = result[0];

        if (!res || !res.name || !res.name.endsWith('.db')) {
            throw new Error('Please select a valid SQLite .db file');
        }

        // 2. Copy DB to accessible location
        let destPath = '';
        if (Platform.OS === 'android') {
            const databasesDir = `${RNFS.DocumentDirectoryPath}/../databases`;
            await RNFS.mkdir(databasesDir);
            destPath = `${databasesDir}/${TEMP_DB_NAME}`;
        } else {
            const libraryDir = `${RNFS.LibraryDirectoryPath}/LocalDatabase`;
            await RNFS.mkdir(libraryDir);
            destPath = `${libraryDir}/${TEMP_DB_NAME}`;
        }

        if (await RNFS.exists(destPath)) {
            await RNFS.unlink(destPath);
        }

        await RNFS.copyFile(res.uri, destPath);

        // 3. Open temp DB
        tempDb = await SQLite.openDatabase({ name: TEMP_DB_NAME, location: 'default' });

        // 4. Detect schema
        const tablesResult = await tempDb.executeSql("SELECT name FROM sqlite_master WHERE type='table'");
        const tables = [];

        for (let i = 0; i < tablesResult[0].rows.length; i++) {
            tables.push(tablesResult[0].rows.item(i).name);
        }

        const isLegacyImport = tables.includes('AccountsName') && tables.includes('AccountDescription');
        const isNewImport = tables.includes('folders') && tables.includes('transactions');

        if (!isLegacyImport && !isNewImport) {
            throw new Error(`Unrecognized database format: ${tables.join(', ')}`);
        }

        let importStats = {
            foldersCreated: 0,
            foldersReused: 0,
            transactionsImported: 0,
            transactionsSkipped: 0,
            errors: 0
        };

        // ==========================================
        // STEP 1: CREATE / MAP FOLDERS
        // ==========================================
        let folderMap = new Map(); // name → id
        let oldIdToNewIdMap = new Map(); // old id → new id

        if (isLegacyImport) {
            const folders = await tempDb.executeSql('SELECT * FROM AccountsName');

            for (let i = 0; i < folders[0].rows.length; i++) {
                const item = folders[0].rows.item(i);
                const name = (item.Accounts || item.Account || '').trim();

                if (!name) continue;

                let existing = await getFolderByName(name);
                let folder_id;

                if (!existing) {
                    await createFolder(name);
                    existing = await getFolderByName(name);
                    folder_id = existing.id;
                    importStats.foldersCreated++;
                } else {
                    folder_id = existing.id;
                    importStats.foldersReused++;
                }

                folderMap.set(name.toLowerCase(), folder_id);
            }
        }

        if (isNewImport) {
            const folders = await tempDb.executeSql('SELECT * FROM folders');

            for (let i = 0; i < folders[0].rows.length; i++) {
                const item = folders[0].rows.item(i);
                const name = item.name;

                let existing = await getFolderByName(name);
                let folder_id;

                if (!existing) {
                    await createFolder(name);
                    existing = await getFolderByName(name);
                    folder_id = existing.id;
                    importStats.foldersCreated++;
                } else {
                    folder_id = existing.id;
                    importStats.foldersReused++;
                }

                oldIdToNewIdMap.set(String(item.id), folder_id);
            }
        }

        // ==========================================
        // STEP 2: IMPORT TRANSACTIONS (FIXED PART)
        // ==========================================
        const db = await SQLite.openDatabase({ name: 'expense_manager.db', location: 'default' });

        let transactionResults;

        if (isLegacyImport) {
            transactionResults = await tempDb.executeSql('SELECT * FROM AccountDescription');
        } else {
            transactionResults = await tempDb.executeSql('SELECT * FROM transactions');
        }

        const existingTxSet = new Set();
        const existingTxResult = await db.executeSql('SELECT folder_id, description, amount, date FROM transactions');
        if (existingTxResult[0].rows.length > 0) {
            for (let i = 0; i < existingTxResult[0].rows.length; i++) {
                const row = existingTxResult[0].rows.item(i);
                const key = `${row.folder_id}_${String(row.description || '').trim()}_${parseFloat(row.amount || 0)}_${row.date || ''}`.toLowerCase();
                existingTxSet.add(key);
            }
        }

        await db.transaction((tx) => {

            for (let i = 0; i < transactionResults[0].rows.length; i++) {

                const item = transactionResults[0].rows.item(i);

                let folder_id;

                if (isLegacyImport) {
                    const accountName = (item.Account || '').toLowerCase().trim();
                    folder_id = folderMap.get(accountName);
                } else {
                    folder_id = oldIdToNewIdMap.get(String(item.folder_id));
                }

                if (!folder_id) {
                    importStats.errors++;
                    continue;
                }

                const credit = parseFloat(item.Credit || 0);
                const debit = parseFloat(item.Debit || 0);

                let amount = parseFloat(item.amount || 0);
                let type = item.type || 'debit';

                if (isLegacyImport) {
                    if (credit > 0) {
                        amount = credit;
                        type = 'credit';
                    } else if (debit > 0) {
                        amount = debit;
                        type = 'debit';
                    }
                }

                const description = String(item.description || item.Description || 'Imported Transaction').trim();
                const date = item.date || item.Date || new Date().toISOString().split('T')[0];
                const time = item.time || item.Time || null;

                const dupKey = `${folder_id}_${description}_${amount}_${date}`.toLowerCase();

                if (existingTxSet.has(dupKey)) {
                    importStats.transactionsSkipped++;
                    continue;
                }

                existingTxSet.add(dupKey);

                tx.executeSql(
                    `INSERT INTO transactions (folder_id, description, amount, type, date, time)
                     VALUES (?, ?, ?, ?, ?, ?)`,
                    [folder_id, description, amount, type, date, time]
                );

                importStats.transactionsImported++;
            }
        });

        return importStats;

    } catch (error) {
        if (isErrorWithCode(error) && error.code === errorCodes.OPERATION_CANCELED) {
            return null;
        }
        console.error('Import Error:', error);
        throw error;
    } finally {
        if (tempDb) {
            await tempDb.close();
        }

        let destPath = Platform.OS === 'android'
            ? `${RNFS.DocumentDirectoryPath}/../databases/${TEMP_DB_NAME}`
            : `${RNFS.LibraryDirectoryPath}/LocalDatabase/${TEMP_DB_NAME}`;

        if (await RNFS.exists(destPath)) {
            await RNFS.unlink(destPath).catch(() => { });
        }
    }
};