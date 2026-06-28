import SQLite from 'react-native-sqlite-storage';

// Enable Promise API and Debug for detailed logging (optional)
SQLite.enablePromise(true);
SQLite.DEBUG(false);

export const DATABASE_NAME = 'expense_manager.db';

export const getDBConnection = async () => {
    const db = await SQLite.openDatabase({ name: DATABASE_NAME, location: 'default' });
    await db.executeSql('PRAGMA foreign_keys = ON;');
    return db;
};

export const initializeDatabase = async () => {
    try {
        const db = await getDBConnection();

        await db.executeSql('PRAGMA foreign_keys = ON;');

        await db.executeSql(
            `CREATE TABLE IF NOT EXISTS folders (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          name TEXT UNIQUE,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP
        );`
        );

        // Create transactions table
        await db.executeSql(
            `CREATE TABLE IF NOT EXISTS transactions (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          folder_id INTEGER,
          description TEXT,
          amount REAL,
          type TEXT CHECK(type IN ('credit', 'debit')),
          date TEXT,
          time TEXT,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY(folder_id) REFERENCES folders(id) ON DELETE CASCADE
        );`
        );

        // Create index for performance
        await db.executeSql(`CREATE INDEX IF NOT EXISTS idx_transactions_folder_id ON transactions (folder_id);`);

        // Create settings table for app configuration (like password)
        await db.executeSql(
            `CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value TEXT
            );`
        );

        console.log('Database initialized successfully');
    } catch (error) {
        console.error('Database initialization error: ', error);
        throw error;
    }
};

// ==========================================
// FOLDERS
// ==========================================

export const createFolder = async (name) => {
    try {
        const db = await getDBConnection();
        const results = await db.executeSql(`INSERT INTO folders (name) VALUES (?)`, [name]);
        return results[0].insertId;
    } catch (error) {
        console.error(`Error creating folder ${name}: `, error);
        throw error;
    }
};

export const getAllFolders = async () => {
    try {
        const db = await getDBConnection();
        const results = await db.executeSql(`SELECT * FROM folders ORDER BY LOWER(name) ASC`);
        const folders = [];
        results.forEach(result => {
            for (let i = 0; i < result.rows.length; i++) {
                folders.push(result.rows.item(i));
            }
        });
        return folders;
    } catch (error) {
        console.error('Error fetching folders: ', error);
        throw error;
    }
};

export const deleteFolder = async (id) => {
    try {
        const db = await getDBConnection();
        const results = await db.executeSql(`DELETE FROM folders WHERE id = ?`, [id]);
        return results[0].rowsAffected > 0;
    } catch (error) {
        console.error(`Error deleting folder ${id}: `, error);
        throw error;
    }
};

// ==========================================
// IMPORT / MERGE HELPERS
// ==========================================

export const getFolderByName = async (name) => {
    try {
        const db = await getDBConnection();
        const results = await db.executeSql('SELECT * FROM folders WHERE name = ?', [name]);
        if (results[0].rows.length > 0) {
            return results[0].rows.item(0);
        } else {
            return null;
        }
    } catch (error) {
        console.error(`Error getting folder by name ${name}: `, error);
        throw error;
    }
};

export const checkDuplicateTransaction = async (folder_id, description, amount, date) => {
    try {
        const db = await getDBConnection();
        const results = await db.executeSql(
            'SELECT id FROM transactions WHERE folder_id = ? AND description = ? AND amount = ? AND date = ? LIMIT 1',
            [folder_id, description, amount, date]
        );
        return results[0].rows.length > 0;
    } catch (error) {
        console.error('Error checking duplicate transaction: ', error);
        throw error;
    }
};

// ==========================================
// TRANSACTIONS
// ==========================================

export const addTransaction = async (folder_id, description, amount, type, date, time = null) => {
    try {
        const db = await getDBConnection();
        const results = await db.executeSql(
            `INSERT INTO transactions (folder_id, description, amount, type, date, time) VALUES (?, ?, ?, ?, ?, ?)`,
            [folder_id, description, amount, type, date, time]
        );
        return results[0].insertId;
    } catch (error) {
        console.error('Error adding transaction: ', error);
        throw error;
    }
};

export const getTransactionsByFolder = async (folder_id) => {
    try {
        const db = await getDBConnection();
        const results = await db.executeSql(
            `SELECT * FROM transactions WHERE folder_id = ? ORDER BY 
                CASE 
                    WHEN substr(date, 5, 1) = '-' THEN date 
                    WHEN length(date) = 10 AND substr(date, 3, 1) = '-' THEN substr(date, 7, 4) || '-' || substr(date, 4, 2) || '-' || substr(date, 1, 2) 
                    WHEN length(date) = 8 AND substr(date, 3, 1) = '-' THEN '20' || substr(date, 7, 2) || '-' || substr(date, 4, 2) || '-' || substr(date, 1, 2) 
                    ELSE date 
                END DESC, 
                time DESC`,
            [folder_id]
        );
        const transactions = [];
        results.forEach(result => {
            for (let i = 0; i < result.rows.length; i++) {
                transactions.push(result.rows.item(i));
            }
        });
        return transactions;
    } catch (error) {
        console.error(`Error fetching transactions for folder ${folder_id}: `, error);
        throw error;
    }
};

export const deleteTransaction = async (id) => {
    try {
        const db = await getDBConnection();
        const results = await db.executeSql(`DELETE FROM transactions WHERE id = ?`, [id]);
        return results[0].rowsAffected > 0;
    } catch (error) {
        console.error(`Error deleting transaction ${id}: `, error);
        throw error;
    }
};

export const updateFolder = async (id, newName) => {
    try {
        const db = await getDBConnection();
        const results = await db.executeSql(
            `UPDATE folders SET name = ? WHERE id = ?`,
            [newName, id]
        );
        return results[0].rowsAffected > 0;
    } catch (error) {
        console.error(`Error updating folder ${id}: `, error);
        throw error;
    }
};

export const updateTransaction = async (id, description, amount, type, date) => {
    try {
        const db = await getDBConnection();
        const results = await db.executeSql(
            `UPDATE transactions SET description = ?, amount = ?, type = ?, date = ? WHERE id = ?`,
            [description, amount, type, date, id]
        );
        return results[0].rowsAffected > 0;
    } catch (error) {
        console.error(`Error updating transaction ${id}: `, error);
        throw error;
    }
};

export const getFolderSummaries = async () => {
    try {
        const db = await getDBConnection();
        const query = `
            SELECT 
                f.id, 
                f.name, 
                f.created_at,
                SUM(CASE WHEN t.type = 'credit' THEN t.amount ELSE 0 END) as total_credit,
                SUM(CASE WHEN t.type = 'debit' THEN t.amount ELSE 0 END) as total_debit
            FROM folders f
            LEFT JOIN transactions t ON f.id = t.folder_id
            GROUP BY f.id
            ORDER BY LOWER(f.name) ASC
        `;
        const results = await db.executeSql(query);
        const summaries = [];
        results.forEach(result => {
            for (let i = 0; i < result.rows.length; i++) {
                const item = result.rows.item(i);
                summaries.push({
                    ...item,
                    balance: (item.total_credit || 0) - (item.total_debit || 0)
                });
            }
        });
        return summaries;
    } catch (error) {
        console.error('Error fetching folder summaries: ', error);
        throw error;
    }
};

// ==========================================
// SETTINGS
// ==========================================

export const getSetting = async (key) => {
    try {
        const db = await getDBConnection();
        const results = await db.executeSql(`SELECT value FROM settings WHERE key = ?`, [key]);
        if (results[0].rows.length > 0) {
            return results[0].rows.item(0).value;
        }
        return null;
    } catch (error) {
        console.error(`Error fetching setting ${key}: `, error);
        throw error;
    }
};

export const setSetting = async (key, value) => {
    try {
        const db = await getDBConnection();
        await db.executeSql(
            `INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`,
            [key, value]
        );
        return true;
    } catch (error) {
        console.error(`Error setting ${key}: `, error);
        throw error;
    }
};
