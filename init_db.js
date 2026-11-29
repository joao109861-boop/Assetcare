const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath, (err) => {
    if (err) {
        console.error('Erro ao conectar', err);
        return;
    }
    db.run(`
        CREATE TABLE IF NOT EXISTS ONBOARDING_CARACTERISTICAS (
            id_caracteristica INTEGER PRIMARY KEY AUTOINCREMENT,
            id_ativo INTEGER UNIQUE,
            potencia_nominal TEXT,
            potencia_unidade TEXT,
            velocidade_nominal TEXT,
            frequencia TEXT,
            tensao TEXT,
            corrente_nominal TEXT,
            fator_potencia TEXT,
            classe_isolamento TEXT,
            grau_protecao TEXT,
            tipo_partida TEXT,
            cabo_vias TEXT,
            cabo_bitola TEXT,
            carcaca TEXT,
            pes_dimensoes TEXT,
            furos_axial TEXT,
            furos_radial TEXT,
            eixo_diametro TEXT,
            eixo_comprimento TEXT,
            tipo_conexao TEXT,
            sentido_rotacao TEXT,
            tipo_montagem TEXT,
            fixacao TEXT,
            posicao TEXT,
            data_inclusao TEXT
        )
    `, (err) => {
        if(err) console.error(err);
        else console.log('Tabela ONBOARDING_CARACTERISTICAS verificada/criada com sucesso.');
    });
});
