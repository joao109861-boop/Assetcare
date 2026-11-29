const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Erro ao conectar', err);
        return;
    }
    db.run(`ALTER TABLE ONBOARDING_CARACTERISTICAS ADD COLUMN cabo_malha TEXT;`, (err) => {
        if(err) {
            if(err.message.includes('duplicate column name')) console.log('Coluna já existe.');
            else console.error(err);
        }
        else console.log('Coluna cabo_malha adicionada com sucesso.');
    });
});
