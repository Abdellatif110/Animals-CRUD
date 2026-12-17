const { DatabaseSync } = require('node:sqlite');
const path = require('path');
const fs = require('fs');

class SQLitePool {
  constructor() {
    let dbPath = path.join(__dirname, 'database.sqlite');
    if (process.env.VERCEL) {
      const tmpPath = '/tmp/database.sqlite';
      if (!fs.existsSync(tmpPath)) fs.copyFileSync(dbPath, tmpPath);
      dbPath = tmpPath;
    }
    this.db = new DatabaseSync(dbPath);
    console.log('Connected to SQLite database');
  }
  getConnection(callback) {
    const connection = {
      query: (sql, params, queryCallback) => {
        if (typeof params === 'function') { queryCallback = params; params = []; }
        let processedSql = sql;
        let remainingParams = [...(params || [])];
        while (processedSql.includes('??') && remainingParams.length > 0) {
          const param = remainingParams.shift();
          processedSql = processedSql.replace('??', param);
        }
        try {
          const stmt = this.db.prepare(processedSql);
          const upper = processedSql.trim().toUpperCase();
          if (upper.startsWith('SELECT') || upper.startsWith('PRAGMA')) {
            const rows = stmt.all(...remainingParams);
            if (queryCallback) queryCallback(null, rows);
          } else {
            const info = stmt.run(...remainingParams);
            const result = { insertId: Number(info.lastInsertRowid), affectedRows: Number(info.changes) };
            if (queryCallback) queryCallback(null, result);
          }
        } catch (err) {
          console.error('SQLite query error:', err.message, 'SQL:', processedSql);
          if (queryCallback) queryCallback(err);
        }
      },
      release: () => {}
    };
    if (callback) callback(null, connection);
    return connection;
  }
  query(sql, params, callback) {
    this.getConnection((err, connection) => {
      if (err) { if (callback) callback(err); return; }
      connection.query(sql, params, callback);
    });
  }
  promise() { return { query: (sql, params) => new Promise((resolve, reject) => this.query(sql, params, (err, rows) => err ? reject(err) : resolve([rows]))), execute: (sql, params) => new Promise((resolve, reject) => this.query(sql, params, (err, rows) => err ? reject(err) : resolve([rows]))) }; }   end(callback) { if (callback) callback(); }
}

module.exports = new SQLitePool();
