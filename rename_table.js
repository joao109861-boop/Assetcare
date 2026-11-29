const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) return console.error('Erro ao conectar', err);
    db.run("ALTER TABLE ONBOARDING_CARACTERISTICAS RENAME TO ONBOARDING_CARAC_MOTOR;", (err) => {
        if (err) console.error('Erro:', err.message);
        else console.log('Tabela renomeada com sucesso.');
    });
});
