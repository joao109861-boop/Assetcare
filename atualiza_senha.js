const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const db = new sqlite3.Database(path.resolve(__dirname, 'database.sqlite'));

db.run("ALTER TABLE CLIENTES ADD COLUMN senha TEXT", () => {
    // try to alter, if failed it might exist
    db.run(\`UPDATE CLIENTES SET senha = 'Joler010986*' WHERE contato_email = 'alexandre@biox.com.py'\`, function(err) {
        if (err) {
            console.error("Erro ao atualizar senha:", err.message);
        } else {
            console.log(\`Senha atualizada com sucesso. Registros afetados: \${this.changes}\`);
        }
    });
});
