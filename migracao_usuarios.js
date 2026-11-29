const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.resolve(__dirname, 'database.sqlite');

const db = new sqlite3.Database(dbPath, (err) => {
    if (err) throw err;

    db.serialize(() => {
        // Criar Tabela USUARIOS
        db.run(`
            CREATE TABLE IF NOT EXISTS USUARIOS (
                id_usuario INTEGER PRIMARY KEY AUTOINCREMENT,
                id_cliente INTEGER,
                nome TEXT,
                email TEXT,
                telefone TEXT,
                senha TEXT,
                nivel_acesso TEXT DEFAULT 'Cliente',
                FOREIGN KEY (id_cliente) REFERENCES CLIENTES(id_cliente)
            )
        `, (err) => {
            if (err) {
                console.error("Erro ao criar USUARIOS:", err.message);
                return;
            }
            console.log("Tabela USUARIOS criada ou verificada com sucesso.");

            // Extrair e migrar dados antigos
            db.all("SELECT * FROM CLIENTES", [], (err, rows) => {
                if (err) {
                    console.error("Erro ao ler CLIENTES para migração:", err.message);
                    return;
                }

                let operations = rows.length + 1; // +1 pro Admin
                let completed = 0;

                const checkDone = () => {
                    completed++;
                    if (completed === operations) {
                        console.log("Migração de usuários concluída com sucesso!");
                    }
                };

                rows.forEach(r => {
                    db.get("SELECT COUNT(*) as count FROM USUARIOS WHERE email = ?", [r.contato_email], (err, u) => {
                        if (u && u.count === 0) {
                            db.run(
                                `INSERT INTO USUARIOS (id_cliente, nome, email, telefone, senha, nivel_acesso) VALUES (?, ?, ?, ?, ?, 'Cliente')`, 
                                [r.id_cliente, r.contato_nome, r.contato_email, r.contato_telefone, r.senha],
                                checkDone
                            );
                        } else {
                            checkDone();
                        }
                    });
                });

                // Insere Super User Joao
                db.get("SELECT COUNT(*) as count FROM USUARIOS WHERE email = 'joao.tavoni@ihtech.com.py'", [], (err, u) => {
                    if (u && u.count === 0) {
                        db.run(
                            `INSERT INTO USUARIOS (id_cliente, nome, email, telefone, senha, nivel_acesso) VALUES (NULL, 'João Tavoni', 'joao.tavoni@ihtech.com.py', '', 'Joler010986*', 'Administrador')`,
                            checkDone
                        );
                    } else {
                        checkDone();
                    }
                });
            });
        });
    });
});
