const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) throw err;
    db.run("UPDATE USUARIOS SET telefone = '+595991950411' WHERE email = 'joao.tavoni@ihtech.com.py'", function(err) {
        if (err) console.error(err.message);
        else console.log('Sucesso na insercao do telefone: ' + this.changes);
    });
});
