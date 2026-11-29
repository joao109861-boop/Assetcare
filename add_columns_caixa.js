const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Erro ao conectar', err);
        return;
    }
    const cols = ['caixa_ligacao_largura', 'caixa_ligacao_altura', 'caixa_ligacao_profundidade', 'caixa_ligacao_posicao'];
    let i = 0;
    const addCol = () => {
        if (i >= cols.length) {
            console.log('Todas as colunas adicionadas com sucesso.');
            return;
        }
        db.run(`ALTER TABLE ONBOARDING_CARACTERISTICAS ADD COLUMN ${cols[i]} TEXT;`, (err) => {
            if (err && !err.message.includes('duplicate column')) {
                console.error('Erro ao adicionar', cols[i], err);
            }
            i++;
            addCol();
        });
    };
    addCol();
});
