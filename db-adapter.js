require('dotenv').config();
const path = require('path');

/**
 * Converte uma linha retornada pelo @libsql/client em um objeto JS simples
 * (compatível com o formato retornado pelo sqlite3).
 */
function rowToObject(columns, row) {
    if (!row) return undefined;
    const obj = {};
    for (let i = 0; i < columns.length; i++) {
        const val = row[i];
        obj[columns[i]] = typeof val === 'bigint' ? Number(val) : val;
    }
    return obj;
}

/**
 * Normaliza parâmetros opcionais (sql, cb) ou (sql, params, cb).
 */
function normalizeArgs(params, callback) {
    if (typeof params === 'function') {
        return { args: [], cb: params };
    }
    const args = Array.isArray(params) ? params : (params !== undefined && params !== null ? [params] : []);
    // Converte undefined para null pois @libsql/client não aceita undefined em args
    const sanitized = args.map(v => (v === undefined ? null : v));
    return { args: sanitized, cb: typeof callback === 'function' ? callback : null };
}

/**
 * Cria instância compatível com a API do sqlite3:
 * - Se TURSO_DATABASE_URL estiver definida → usa @libsql/client (Turso / Cloud)
 * - Caso contrário → usa sqlite3 local (database.sqlite)
 */
function createDatabase(onConnect) {
    const tursoUrl = process.env.TURSO_DATABASE_URL;
    const tursoToken = process.env.TURSO_AUTH_TOKEN;

    if (tursoUrl) {
        const { createClient } = require('@libsql/client');
        const client = createClient({
            url: tursoUrl,
            authToken: tursoToken
        });

        // Fila sequencial para preservar a semântica do db.serialize() do sqlite3
        let queue = Promise.resolve();
        const enqueue = (task) => {
            queue = queue.then(task, task);
            return queue;
        };

        const adapter = {
            isTurso: true,

            serialize(fn) {
                if (typeof fn === 'function') fn();
            },

            run(sql, params, callback) {
                const { args, cb } = normalizeArgs(params, callback);
                // Pragmas locais de arquivo SQLite não são necessários no Turso
                if (/^\s*PRAGMA\s+(journal_mode|busy_timeout)/i.test(sql)) {
                    if (cb) setImmediate(() => cb.call({ lastID: 0, changes: 0 }, null));
                    return adapter;
                }

                enqueue(async () => {
                    try {
                        const res = await client.execute({ sql, args });
                        const ctx = {
                            lastID: res.lastInsertRowid !== undefined && res.lastInsertRowid !== null
                                ? Number(res.lastInsertRowid)
                                : 0,
                            changes: res.rowsAffected || 0
                        };
                        if (cb) cb.call(ctx, null);
                    } catch (err) {
                        if (cb) cb.call({ lastID: 0, changes: 0 }, err);
                    }
                });
                return adapter;
            },

            get(sql, params, callback) {
                const { args, cb } = normalizeArgs(params, callback);
                enqueue(async () => {
                    try {
                        const res = await client.execute({ sql, args });
                        const row = res.rows && res.rows.length > 0
                            ? rowToObject(res.columns, res.rows[0])
                            : undefined;
                        if (cb) cb(null, row);
                    } catch (err) {
                        if (cb) cb(err, undefined);
                    }
                });
                return adapter;
            },

            all(sql, params, callback) {
                const { args, cb } = normalizeArgs(params, callback);
                enqueue(async () => {
                    try {
                        const res = await client.execute({ sql, args });
                        const rows = (res.rows || []).map(r => rowToObject(res.columns, r));
                        if (cb) cb(null, rows);
                    } catch (err) {
                        if (cb) cb(err, []);
                    }
                });
                return adapter;
            },

            prepare(sql) {
                const pending = [];
                return {
                    run(...runArgs) {
                        let cb = null;
                        if (runArgs.length > 0 && typeof runArgs[runArgs.length - 1] === 'function') {
                            cb = runArgs.pop();
                        }
                        const flatArgs = (runArgs.length === 1 && Array.isArray(runArgs[0]))
                            ? runArgs[0]
                            : runArgs;
                        const sanitized = flatArgs.map(v => (v === undefined ? null : v));

                        const p = enqueue(async () => {
                            try {
                                const res = await client.execute({ sql, args: sanitized });
                                const ctx = {
                                    lastID: res.lastInsertRowid !== undefined && res.lastInsertRowid !== null
                                        ? Number(res.lastInsertRowid)
                                        : 0,
                                    changes: res.rowsAffected || 0
                                };
                                if (cb) cb.call(ctx, null);
                            } catch (err) {
                                if (cb) cb.call({ lastID: 0, changes: 0 }, err);
                            }
                        });
                        pending.push(p);
                    },
                    finalize(cb) {
                        Promise.all(pending)
                            .then(() => { if (typeof cb === 'function') cb(null); })
                            .catch(err => { if (typeof cb === 'function') cb(err); });
                    }
                };
            },

            waitReady() {
                return queue;
            }
        };

        console.log('Conectado ao banco Turso (SQLite na Nuvem).');
        if (typeof onConnect === 'function') {
            setImmediate(() => onConnect(null));
        }
        return adapter;
    }

    // Fallback local: sqlite3 tradicional
    const sqlite3 = require('sqlite3').verbose();
    const dbPath = path.resolve(__dirname, 'database.sqlite');
    const localDb = new sqlite3.Database(dbPath, (err) => {
        if (typeof onConnect === 'function') onConnect(err);
    });
    localDb.isTurso = false;
    localDb.waitReady = () => Promise.resolve();
    return localDb;
}

module.exports = { createDatabase };

