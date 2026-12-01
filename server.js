require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const multer = require('multer');
const nodemailer = require('nodemailer');
const QRCode = require('qrcode');
const { createDatabase } = require('./db-adapter');

const app = express();
const PORT = process.env.PORT || 3000;
const IS_VERCEL = !!process.env.VERCEL;
const USE_BLOB = !!(process.env.BLOB_READ_WRITE_TOKEN || IS_VERCEL);

async function salvarArquivoBlob(file, prefixoPasta) {
    if (!process.env.BLOB_READ_WRITE_TOKEN) {
        throw new Error('Vercel Blob não configurado (defina BLOB_READ_WRITE_TOKEN nas variáveis de ambiente da Vercel).');
    }
    const { put } = require('@vercel/blob');
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname || '');
    const safeName = `${prefixoPasta}/${file.fieldname || 'file'}-${uniqueSuffix}${ext}`;
    const blob = await put(safeName, file.buffer, {
        access: 'public',
        contentType: file.mimetype || 'application/octet-stream'
    });
    return blob.url;
}

// Configuração de Middlewares e Headers CORS / Private Network Access
app.use((req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
    res.header('Access-Control-Allow-Private-Network', 'true');
    if (req.method === 'OPTIONS') {
        return res.sendStatus(200);
    }
    next();
});
app.use(cors());
app.use(express.json({ limit: '15mb' }));
app.use(express.static(__dirname));


// Inicializando o Banco de Dados (Turso na nuvem ou SQLite local)
const db = createDatabase((err) => {
    if (err) {
        console.error('Erro ao conectar com o banco de dados:', err.message);
    } else {
        console.log(db.isTurso ? 'Pronto para inicializar tabelas no Turso.' : 'Conectado ao banco SQLite local.');

        db.run("PRAGMA journal_mode = WAL;");
        db.run("PRAGMA busy_timeout = 5000;");

        db.serialize(() => {

        // Setup da tabela CLIENTES
        db.run(`
            CREATE TABLE IF NOT EXISTS CLIENTES (
                id_cliente INTEGER PRIMARY KEY AUTOINCREMENT,
                nome_empresa TEXT,
                unidade TEXT,
                cnpj TEXT,
                contato_nome TEXT,
                contato_telefone TEXT,
                contato_email TEXT,
                senha TEXT,
                distancia_km REAL DEFAULT 0,
                tempo_viagem_horas REAL DEFAULT 0,
                custo_deslocamento REAL DEFAULT 0,
                cidade_uf TEXT
            )
        `, (err) => {
            if (err) {
                console.error("Erro ao criar a tabela CLIENTES:", err.message);
            } else {
                console.log("Tabela CLIENTES está pronta para uso.");
                db.run("ALTER TABLE CLIENTES ADD COLUMN distancia_km REAL DEFAULT 0", () => {});
                db.run("ALTER TABLE CLIENTES ADD COLUMN tempo_viagem_horas REAL DEFAULT 0", () => {});
                db.run("ALTER TABLE CLIENTES ADD COLUMN custo_deslocamento REAL DEFAULT 0", () => {});
                db.run("ALTER TABLE CLIENTES ADD COLUMN cidade_uf TEXT", () => {});
            }
        });

        // Setup da tabela USUARIOS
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
        `);     // Tabela CONTRATOS (com vínculo ao cliente)
            db.run(`
                CREATE TABLE IF NOT EXISTS CONTRATOS (
                    id_contrato INTEGER PRIMARY KEY AUTOINCREMENT,
                    codigo_contrato TEXT,
                    id_cliente INTEGER,
                    data_inicio TEXT,
                    data_renovacao TEXT,
                    numero_ativos INTEGER DEFAULT 0,
                    valor_mensal REAL DEFAULT 0,
                    status TEXT DEFAULT 'Em Simulação',
                    motivo_recusa TEXT,
                    duracao_meses INTEGER DEFAULT 24,
                    FOREIGN KEY (id_cliente) REFERENCES CLIENTES(id_cliente)
                )
            `, (err) => {
                if (err) console.error("Erro ao criar CONTRATOS:", err.message);
                else {
                    console.log("Tabela CONTRATOS pronta.");
                    db.run("ALTER TABLE CONTRATOS ADD COLUMN motivo_recusa TEXT", () => {}); // Ignore error se a coluna já existir
                    db.run("ALTER TABLE CONTRATOS ADD COLUMN duracao_meses INTEGER DEFAULT 24", () => {}); // Ignore error se a coluna já existir
                    db.run("ALTER TABLE CONTRATOS ADD COLUMN moeda TEXT DEFAULT 'USD'", () => {});
                    db.run("ALTER TABLE CONTRATOS ADD COLUMN dia_venc INTEGER DEFAULT 10", () => {});
                    db.run("ALTER TABLE CONTRATOS ADD COLUMN prazo_analise INTEGER DEFAULT 5", () => {});
                    db.run("ALTER TABLE CONTRATOS ADD COLUMN dados_json TEXT", () => {});
                    db.run("ALTER TABLE CONTRATOS ADD COLUMN revisao_atual INTEGER DEFAULT -1", () => {});
                }
            });

            // Tabela CONTRATO_REVISOES (snapshots imutáveis REV00, REV01...)
            db.run(`
                CREATE TABLE IF NOT EXISTS CONTRATO_REVISOES (
                    id_revisao INTEGER PRIMARY KEY AUTOINCREMENT,
                    id_contrato INTEGER NOT NULL,
                    codigo_revisao TEXT NOT NULL,
                    numero_revisao INTEGER NOT NULL,
                    token_acesso TEXT UNIQUE NOT NULL,
                    status_revisao TEXT DEFAULT 'Enviado',
                    email_destinatario TEXT,
                    mensagem_envio TEXT,
                    solicitado_por TEXT,
                    data_solicitacao TEXT,
                    pdf_url TEXT,
                    snapshot_json TEXT,
                    modo_envio TEXT DEFAULT 'SIMULADO',
                    email_html_url TEXT,
                    FOREIGN KEY (id_contrato) REFERENCES CONTRATOS(id_contrato)
                )
            `, (err) => {
                if (err) console.error("Erro ao criar CONTRATO_REVISOES:", err.message);
                else console.log("Tabela CONTRATO_REVISOES pronta.");
            });

            // Tabela CONTRATO_HISTORICO_ACOES (rastreio imutável de todas as ações)
            db.run(`
                CREATE TABLE IF NOT EXISTS CONTRATO_HISTORICO_ACOES (
                    id_acao INTEGER PRIMARY KEY AUTOINCREMENT,
                    id_contrato INTEGER NOT NULL,
                    id_revisao INTEGER,
                    codigo_revisao TEXT,
                    tipo_acao TEXT NOT NULL,
                    realizado_por TEXT,
                    cargo_documento TEXT,
                    observacoes TEXT,
                    assinatura_base64 TEXT,
                    arquivo_assinado_url TEXT,
                    ip_origem TEXT,
                    data_hora TEXT NOT NULL,
                    FOREIGN KEY (id_contrato) REFERENCES CONTRATOS(id_contrato),
                    FOREIGN KEY (id_revisao) REFERENCES CONTRATO_REVISOES(id_revisao)
                )
            `, (err) => {
                if (err) console.error("Erro ao criar CONTRATO_HISTORICO_ACOES:", err.message);
                else console.log("Tabela CONTRATO_HISTORICO_ACOES pronta.");
            });

            // Tabela ATIVOS_CONTRATO
            db.run(`
                CREATE TABLE IF NOT EXISTS ATIVOS_CONTRATO (
                    id_ativo INTEGER PRIMARY KEY AUTOINCREMENT,
                    id_contrato INTEGER,
                    tag TEXT,
                    descricao TEXT,
                    duracao_meses INTEGER,
                    tipo_ativo TEXT,
                    modalidade TEXT,
                    sla TEXT,
                    preditivo TEXT,
                    mensalidade_bruta REAL,
                    onboarding REAL,
                    fabricante TEXT,
                    modelo TEXT,
                    valor_estimado REAL,
                    id_instalado INTEGER,
                    FOREIGN KEY (id_contrato) REFERENCES CONTRATOS(id_contrato)
                )
            `, (err) => {
                if (err) console.error("Erro ao criar ATIVOS_CONTRATO:", err.message);
                else {
                    console.log("Tabela ATIVOS_CONTRATO pronta.");
                    db.run("ALTER TABLE ATIVOS_CONTRATO ADD COLUMN valor_estimado REAL", () => {});
                    db.run("ALTER TABLE ATIVOS_CONTRATO ADD COLUMN fabricante TEXT", () => {});
                    db.run("ALTER TABLE ATIVOS_CONTRATO ADD COLUMN modelo TEXT", () => {});
                    db.run("ALTER TABLE ATIVOS_CONTRATO ADD COLUMN id_instalado INTEGER", () => {});
                }
            });

            // Tabelas de Onboarding
            db.run(`
                CREATE TABLE IF NOT EXISTS ONBOARDING_COMENTARIOS_GERAIS (
                    id_comentario INTEGER PRIMARY KEY AUTOINCREMENT,
                    id_ativo INTEGER,
                    id_usuario INTEGER,
                    nome_usuario TEXT,
                    comentario TEXT,
                    data_inclusao TEXT
                )
            `);
            db.run(`
                CREATE TABLE IF NOT EXISTS ONBOARDING_MIDIAS (
                    id_midia INTEGER PRIMARY KEY AUTOINCREMENT,
                    id_ativo INTEGER,
                    id_usuario INTEGER,
                    nome_usuario TEXT,
                    tipo TEXT,
                    caminho_arquivo TEXT,
                    comentario_individual TEXT,
                    data_inclusao TEXT
                )
            `);
            
            // Tabela de Variáveis do Preditivo
            db.run(`
                CREATE TABLE IF NOT EXISTS ONBOARDING_PREDITIVAS (
                    id_preditiva INTEGER PRIMARY KEY AUTOINCREMENT,
                    id_ativo INTEGER,
                    tipo_variavel TEXT,
                    comentario TEXT,
                    data_inclusao TEXT
                )
            `);

            // Tabela de Características do Motor
            db.run(`
                CREATE TABLE IF NOT EXISTS ONBOARDING_CARAC_MOTOR (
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
                    cabo_malha TEXT,
                    carcaca TEXT,
                    pes_dimensoes TEXT,
                    furos_axial TEXT,
                    furos_radial TEXT,
                    eixo_diametro TEXT,
                    eixo_comprimento TEXT,
                    rolamento_dianteiro TEXT,
                    rolamento_traseiro TEXT,
                    fabricante TEXT,
                    modelo TEXT,
                    aplicacao TEXT,
                    categoria_mercado TEXT,
                    tipo_conexao TEXT,
                    sentido_rotacao TEXT,
                    tipo_montagem TEXT,
                    fixacao TEXT,
                    posicao TEXT,
                    caixa_ligacao_largura TEXT,
                    caixa_ligacao_altura TEXT,
                    caixa_ligacao_profundidade TEXT,
                    caixa_ligacao_posicao TEXT,
                    caixa_ligacao_terminais TEXT,
                    caixa_ligacao_medida_terminal TEXT,
                    data_inclusao TEXT
                )
            `, (err) => {
                if (err) console.error("Erro ao criar ONBOARDING_CARAC_MOTOR:", err.message);
                else {
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN caixa_ligacao_terminais TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN caixa_ligacao_medida_terminal TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN rolamento_dianteiro TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN rolamento_traseiro TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN fabricante TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN modelo TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN aplicacao TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN categoria_mercado TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN material_condutor TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN bitola_fio_awg TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN classe_termica TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN tipo_fio TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN verniz_impregnacao TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN quantidade_estimada_kg REAL", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN quantidade_bobinas INTEGER", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN voltas_por_bobina INTEGER", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN equipamento_movido TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN inversor_fabricante TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN inversor_modelo TEXT", () => {});
                    db.run("ALTER TABLE ONBOARDING_CARAC_MOTOR ADD COLUMN inversor_comunicacao TEXT", () => {});
                }
            });

            // Tabela de Características do Inversor de Frequência
            db.run(`
                CREATE TABLE IF NOT EXISTS ONBOARDING_CARAC_INVERSOR (
                    id_caracteristica INTEGER PRIMARY KEY AUTOINCREMENT,
                    id_ativo INTEGER UNIQUE,
                    fabricante TEXT,
                    modelo TEXT,
                    familia TEXT,
                    alimentacao TEXT,
                    fases TEXT,
                    corrente_saida REAL,
                    corrente_ct REAL,
                    corrente_vt REAL,
                    potencia_kw REAL,
                    potencia_kw_ct REAL,
                    potencia_kw_vt REAL,
                    potencia_hp REAL,
                    potencia_hp_ct REAL,
                    potencia_hp_vt REAL,
                    tamanho TEXT,
                    grau_protecao TEXT,
                    alto_mm REAL,
                    ancho_mm REAL,
                    prof_mm REAL,
                    peso_kg REAL,
                    transistor_frenado TEXT,
                    comunicacao TEXT,
                    equipamento_movido TEXT,
                    data_inclusao TEXT
                )
            `, (err) => {
                if (err) console.error("Erro ao criar ONBOARDING_CARAC_INVERSOR:", err.message);
                else console.log("Tabela ONBOARDING_CARAC_INVERSOR pronta.");
            });

            // Tabela de Modelos Padrão de Motor
            db.run(`
                CREATE TABLE IF NOT EXISTS MOTOR_MODELOS_PADRAO (
                    id_modelo INTEGER PRIMARY KEY AUTOINCREMENT,
                    fabricante TEXT NOT NULL,
                    modelo TEXT NOT NULL,
                    aplicacao TEXT NOT NULL,
                    categoria_mercado TEXT NOT NULL,
                    carcaca TEXT NOT NULL,
                    material_condutor TEXT,
                    bitola_fio_awg TEXT,
                    classe_termica TEXT,
                    tipo_fio TEXT,
                    verniz_impregnacao TEXT,
                    quantidade_estimada_kg REAL,
                    quantidade_bobinas INTEGER,
                    voltas_por_bobina INTEGER
                )
            `, (err) => {
                if (err) console.error("Erro ao criar MOTOR_MODELOS_PADRAO:", err.message);
                else {
                    // Migrações
                    db.run("ALTER TABLE MOTOR_MODELOS_PADRAO ADD COLUMN material_condutor TEXT", () => {});
                    db.run("ALTER TABLE MOTOR_MODELOS_PADRAO ADD COLUMN bitola_fio_awg TEXT", () => {});
                    db.run("ALTER TABLE MOTOR_MODELOS_PADRAO ADD COLUMN classe_termica TEXT", () => {});
                    db.run("ALTER TABLE MOTOR_MODELOS_PADRAO ADD COLUMN tipo_fio TEXT", () => {});
                    db.run("ALTER TABLE MOTOR_MODELOS_PADRAO ADD COLUMN verniz_impregnacao TEXT", () => {});
                    db.run("ALTER TABLE MOTOR_MODELOS_PADRAO ADD COLUMN quantidade_estimada_kg REAL", () => {});
                    db.run("ALTER TABLE MOTOR_MODELOS_PADRAO ADD COLUMN quantidade_bobinas INTEGER", () => {});
                    db.run("ALTER TABLE MOTOR_MODELOS_PADRAO ADD COLUMN voltas_por_bobina INTEGER", () => {});

                    // Atualiza existentes se estiverem NULL para evitar valores vazios
                    db.run("UPDATE MOTOR_MODELOS_PADRAO SET material_condutor = 'Cobre' WHERE material_condutor IS NULL", () => {});
                    db.run("UPDATE MOTOR_MODELOS_PADRAO SET bitola_fio_awg = '18' WHERE bitola_fio_awg IS NULL", () => {});
                    db.run("UPDATE MOTOR_MODELOS_PADRAO SET classe_termica = '180°C (Classe H)' WHERE classe_termica IS NULL", () => {});
                    db.run("UPDATE MOTOR_MODELOS_PADRAO SET tipo_fio = 'Esmaltado' WHERE tipo_fio IS NULL", () => {});
                    db.run("UPDATE MOTOR_MODELOS_PADRAO SET verniz_impregnacao = 'Poliéster' WHERE verniz_impregnacao IS NULL", () => {});
                    db.run("UPDATE MOTOR_MODELOS_PADRAO SET quantidade_estimada_kg = 5.5 WHERE quantidade_estimada_kg IS NULL", () => {});
                    db.run("UPDATE MOTOR_MODELOS_PADRAO SET quantidade_bobinas = 36 WHERE quantidade_bobinas IS NULL", () => {});
                    db.run("UPDATE MOTOR_MODELOS_PADRAO SET voltas_por_bobina = 50 WHERE voltas_por_bobina IS NULL", () => {});

                    // Seed se vazia
                    db.get("SELECT COUNT(*) as total FROM MOTOR_MODELOS_PADRAO", [], (err2, row) => {
                        if (!err2 && row.total === 0) {
                            const seed = [
                                { f: "WEG", m: "W22 Premium", a: "Industrial", cat: "Motores Industriais", car: "IEC 132M", mat: "Cobre", bit: "18", cls: "180°C (Classe H)", tf: "Esmaltado", vr: "Poliéster", qty: 4.5, qb: 36, vb: 50 },
                                { f: "WEG", m: "W22 Super Premium", a: "Saneamento", cat: "Motores de Alta Eficiência", car: "IEC 160M", mat: "Cobre", bit: "16", cls: "180°C (Classe H)", tf: "Esmaltado", vr: "Epóxi", qty: 8.2, qb: 36, vb: 50 },
                                { f: "WEG", m: "W21", a: "Comercial", cat: "Motores de Uso Geral", car: "IEC 100L", mat: "Cobre", bit: "20", cls: "155°C (Classe F)", tf: "Esmaltado", vr: "Poliéster", qty: 3.0, qb: 36, vb: 50 },
                                { f: "WEG", m: "W12", a: "Residencial", cat: "Motores de Uso Geral", car: "IEC 80", mat: "Cobre", bit: "22", cls: "155°C (Classe F)", tf: "Esmaltado", vr: "Poliéster", qty: 1.8, qb: 36, vb: 50 },
                                { f: "WEG", m: "W50", a: "Mineração", cat: "Motores Heavy Duty", car: "IEC 315", mat: "Cobre", bit: "12", cls: "200°C (Classe N)", tf: "Esmaltado Duplo", vr: "Silicone", qty: 32.5, qb: 36, vb: 50 },
                                { f: "WEG", m: "HGF", a: "Siderurgia", cat: "Motores Heavy Duty", car: "IEC 355", mat: "Cobre", bit: "10", cls: "200°C (Classe N)", tf: "Esmaltado Duplo", vr: "Silicone", qty: 54.0, qb: 36, vb: 50 },
                                { f: "Siemens", m: "1LE1", a: "Ventilação", cat: "Motores Industriais", car: "IEC 132S", mat: "Cobre", bit: "18", cls: "180°C (Classe H)", tf: "Esmaltado", vr: "Poliéster", qty: 4.2, qb: 36, vb: 50 },
                                { f: "Siemens", m: "1LA7", a: "Climatização", cat: "Motores Industriais", car: "IEC 90L", mat: "Cobre", bit: "20", cls: "155°C (Classe F)", tf: "Esmaltado", vr: "Poliéster", qty: 2.5, qb: 36, vb: 50 },
                                { f: "Siemens", m: "1LG4", a: "Bombeamento", cat: "Motores Industriais", car: "IEC 160M", mat: "Cobre", bit: "16", cls: "180°C (Classe H)", tf: "Esmaltado", vr: "Epóxi", qty: 7.8, qb: 36, vb: 50 },
                                { f: "Siemens", m: "1LA9", a: "Exaustão", cat: "Motores Industriais", car: "IEC 100L", mat: "Cobre", bit: "20", cls: "155°C (Classe F)", tf: "Esmaltado", vr: "Poliéster", qty: 3.1, qb: 36, vb: 50 },
                                { f: "SEW Eurodrive", m: "DRN", a: "Motoredutores", cat: "Redutores e Motores", car: "IEC 90L", mat: "Cobre", bit: "20", cls: "180°C (Classe H)", tf: "Esmaltado", vr: "Poliéster", qty: 2.8, qb: 36, vb: 50 },
                                { f: "SEW Eurodrive", m: "DR2S", a: "Transportadores", cat: "Redutores e Motores", car: "IEC 80", mat: "Cobre", bit: "22", cls: "155°C (Classe F)", tf: "Esmaltado", vr: "Poliéster", qty: 1.6, qb: 36, vb: 50 },
                                { f: "SEW Eurodrive", m: "DRS", a: "Misturadores", cat: "Redutores e Motores", car: "IEC 90S", mat: "Cobre", bit: "20", cls: "180°C (Classe H)", tf: "Esmaltado", vr: "Poliéster", qty: 2.7, qb: 36, vb: 50 },
                                { f: "SEW Eurodrive", m: "DRE", a: "Pontes Rolantes", cat: "Redutores e Motores", car: "IEC 100L", mat: "Cobre", bit: "18", cls: "180°C (Classe H)", tf: "Esmaltado", vr: "Epóxi", qty: 3.5, qb: 36, vb: 50 },
                                { f: "Eberle", m: "B56", a: "Comercial", cat: "Motores Industriais", car: "IEC 80", mat: "Cobre", bit: "22", cls: "155°C (Classe F)", tf: "Esmaltado", vr: "Poliéster", qty: 1.5, qb: 36, vb: 50 },
                                { f: "Eberle", m: "Monofásico", a: "Residencial", cat: "Motores Monofásicos", car: "IEC 71", mat: "Cobre", bit: "24", cls: "130°C (Classe B)", tf: "Esmaltado", vr: "Poliéster", qty: 0.9, qb: 36, vb: 50 },
                                { f: "Nova Motores", m: "Monofásico", a: "Doméstica", cat: "Motores Monofásicos", car: "IEC 71", mat: "Cobre", bit: "24", cls: "130°C (Classe B)", tf: "Esmaltado", vr: "Poliéster", qty: 0.9, qb: 36, vb: 50 },
                                { f: "Nova Motores", m: "Trifásico", a: "Industrial", cat: "Motores Industriais", car: "IEC 90L", mat: "Cobre", bit: "20", cls: "155°C (Classe F)", tf: "Esmaltado", vr: "Poliéster", qty: 2.6, qb: 36, vb: 50 },
                                { f: "Voges", m: "Linha M", a: "Ventilação", cat: "Motores Industriais", car: "IEC 100L", mat: "Cobre", bit: "20", cls: "155°C (Classe F)", tf: "Esmaltado", vr: "Poliéster", qty: 3.0, qb: 36, vb: 50 },
                                { f: "Voges", m: "Linha T", a: "Bombeamento", cat: "Motores Industriais", car: "IEC 112M", mat: "Cobre", bit: "18", cls: "180°C (Classe H)", tf: "Esmaltado", vr: "Poliéster", qty: 3.8, qb: 36, vb: 50 },
                                { f: "Kolbach", m: "Comercial", a: "Climatização", cat: "Motores de Uso Geral", car: "IEC 80", mat: "Cobre", bit: "22", cls: "155°C (Classe F)", tf: "Esmaltado", vr: "Poliéster", qty: 1.7, qb: 36, vb: 50 },
                                { f: "Kolbach", m: "Industrial", a: "Metalurgia", cat: "Motores Industriais", car: "IEC 132M", mat: "Cobre", bit: "18", cls: "180°C (Classe H)", tf: "Esmaltado", vr: "Epóxi", qty: 4.8, qb: 36, vb: 50 },
                                { f: "ABB", m: "M3BP", a: "Processo Pesado", cat: "Motores Industriais", car: "IEC 160M", mat: "Cobre", bit: "16", cls: "180°C (Classe H)", tf: "Esmaltado Duplo", vr: "Epóxi", qty: 8.5, qb: 36, vb: 50 },
                                { f: "ABB", m: "M2BAX", a: "Uso Geral", cat: "Motores Industriais", car: "IEC 132M", mat: "Cobre", bit: "18", cls: "180°C (Classe H)", tf: "Esmaltado", vr: "Poliéster", qty: 4.6, qb: 36, vb: 50 }
                            ];
                            const stmt = db.prepare("INSERT INTO MOTOR_MODELOS_PADRAO (fabricante, modelo, aplicacao, categoria_mercado, carcaca, material_condutor, bitola_fio_awg, classe_termica, tipo_fio, verniz_impregnacao, quantidade_estimada_kg, quantidade_bobinas, voltas_por_bobina) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
                            seed.forEach(item => {
                                stmt.run(item.f, item.m, item.a, item.cat, item.car, item.mat, item.bit, item.cls, item.tf, item.vr, item.qty, item.qb, item.vb);
                            });
                            stmt.finalize();
                            console.log("MOTOR_MODELOS_PADRAO populado com seed inicial.");
                        }
                    });
                }
            });

            // Tabela de Alertas de Sistema (Notificações)
            db.run(`
                CREATE TABLE IF NOT EXISTS ONBOARDING_NOTIFICACOES (
                    id_notificacao INTEGER PRIMARY KEY AUTOINCREMENT,
                    tipo TEXT NOT NULL,
                    mensagem TEXT NOT NULL,
                    lida INTEGER DEFAULT 0,
                    data_inclusao TEXT NOT NULL
                )
            `);

            // Tabela de Custos Fixos por Cliente (Viabilidade)
            db.run(`
                CREATE TABLE IF NOT EXISTS CUSTOS_FIXOS_CLIENTE (
                    id_custo INTEGER PRIMARY KEY AUTOINCREMENT,
                    id_cliente INTEGER UNIQUE,
                    salario_tecnico REAL,
                    qtd_tecnicos INTEGER,
                    salario_analista REAL,
                    software_gestao REAL,
                    veiculo_logistica REAL,
                    ferramental REAL,
                    reserva_falha REAL,
                    overhead_mo REAL,
                    FOREIGN KEY (id_cliente) REFERENCES CLIENTES(id_cliente)
                )
            `);

            // Tabela de Ativos Instalados na Unidade do Cliente
            db.run(`
                CREATE TABLE IF NOT EXISTS CLIENTE_ATIVOS_INSTALADOS (
                    id_instalado        INTEGER PRIMARY KEY AUTOINCREMENT,
                    id_cliente          INTEGER NOT NULL,
                    grupo               TEXT NOT NULL, -- 'Motor', 'Inversor', 'PLC', 'CARTÃO', 'INTERFACE'
                    fabricante          TEXT,
                    tipo                TEXT,
                    resumo              TEXT,
                    quantidade          INTEGER DEFAULT 1,
                    order_number        TEXT,
                    ativo_status        TEXT DEFAULT 'Ativo',
                    saude_percent       INTEGER DEFAULT 100,
                    criticidade         TEXT DEFAULT 'Média',
                    redundante          INTEGER DEFAULT 0,
                    downtime_custo_hora REAL DEFAULT 0.0,
                    descricao           TEXT,
                    valor_estimado      REAL,
                    coberto             INTEGER DEFAULT 0,
                    FOREIGN KEY (id_cliente) REFERENCES CLIENTES(id_cliente)
                )
            `, (err) => {
                if (err) console.error("Erro ao criar CLIENTE_ATIVOS_INSTALADOS:", err.message);
                else console.log("Tabela CLIENTE_ATIVOS_INSTALADOS pronta.");
            });

            // Tabela de Características de Automação (PLC, CARTÃO, INTERFACE)
            db.run(`
                CREATE TABLE IF NOT EXISTS ONBOARDING_CARAC_AUTOMACAO (
                    id_caracteristica INTEGER PRIMARY KEY AUTOINCREMENT,
                    id_ativo INTEGER UNIQUE,
                    fabricante TEXT,
                    modelo TEXT,
                    order_number TEXT,
                    resumo TEXT,
                    descricao TEXT,
                    valor_estimado REAL,
                    data_inclusao TEXT
                )
            `, (err) => {
                if (err) console.error("Erro ao criar ONBOARDING_CARAC_AUTOMACAO:", err.message);
                else console.log("Tabela ONBOARDING_CARAC_AUTOMACAO pronta.");
            });

            // Tabela de Estoque Estratégico
            db.run(`
                CREATE TABLE IF NOT EXISTS ESTOQUE_ESTRATEGICO (
                    id_estoque         INTEGER PRIMARY KEY AUTOINCREMENT,
                    codigo_estoque     TEXT UNIQUE,
                    tipo_ativo         TEXT NOT NULL,
                    quantidade         INTEGER DEFAULT 1,
                    data_cadastro      TEXT,
                    fabricante         TEXT,
                    modelo             TEXT,
                    potencia_nominal   TEXT,
                    potencia_unidade   TEXT,
                    velocidade_nominal TEXT,
                    frequencia         TEXT,
                    tensao             TEXT,
                    corrente_nominal   TEXT,
                    fator_potencia     TEXT,
                    classe_isolamento  TEXT,
                    grau_protecao      TEXT,
                    tipo_partida       TEXT,
                    cabo_vias          TEXT,
                    cabo_bitola        TEXT,
                    cabo_malha         TEXT,
                    carcaca            TEXT,
                    pes_dimensoes      TEXT,
                    furos_axial        TEXT,
                    furos_radial       TEXT,
                    eixo_diametro      TEXT,
                    eixo_comprimento   TEXT,
                    rolamento_dianteiro TEXT,
                    rolamento_traseiro TEXT,
                    material_condutor  TEXT,
                    bitola_fio_awg     TEXT,
                    classe_termica     TEXT,
                    tipo_fio           TEXT,
                    verniz_impregnacao TEXT,
                    quantidade_estimada_kg REAL,
                    quantidade_bobinas INTEGER,
                    voltas_por_bobina INTEGER,
                    caixa_posicao      TEXT,
                    caixa_altura       TEXT,
                    caixa_largura      TEXT,
                    caixa_profundidade TEXT,
                    caixa_terminais    TEXT,
                    caixa_medida_terminal TEXT,
                    valor_estimado     REAL
                )
            `, (err) => {
                if (err) console.error('Erro ao criar ESTOQUE_ESTRATEGICO:', err.message);
                else {
                    console.log('Tabela ESTOQUE_ESTRATEGICO pronta.');
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN rolamento_dianteiro TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN rolamento_traseiro TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN fabricante TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN modelo TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN material_condutor TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN bitola_fio_awg TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN classe_termica TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN tipo_fio TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN verniz_impregnacao TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN quantidade_estimada_kg REAL", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN quantidade_bobinas INTEGER", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN voltas_por_bobina INTEGER", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN valor_estimado REAL", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN resumo TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN order_number TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN ativo_status TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN descricao TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN codigo_substituto TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN sala TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN prateleira TEXT", () => {});
                    db.run("ALTER TABLE ESTOQUE_ESTRATEGICO ADD COLUMN nivel TEXT", () => {});
                    db.run("ALTER TABLE ATIVOS_CONTRATO ADD COLUMN id_estoque INTEGER", () => {});
                    db.run("ALTER TABLE CLIENTE_ATIVOS_INSTALADOS ADD COLUMN id_estoque INTEGER", () => {});

                    db.run(`
                        CREATE TABLE IF NOT EXISTS ESTOQUE_ARQUIVOS (
                            id_arquivo INTEGER PRIMARY KEY AUTOINCREMENT,
                            id_estoque INTEGER NOT NULL,
                            tipo TEXT NOT NULL, -- 'datasheet' ou 'plaqueta'
                            caminho_arquivo TEXT NOT NULL,
                            nome_original TEXT NOT NULL,
                            data_inclusao TEXT NOT NULL,
                            FOREIGN KEY (id_estoque) REFERENCES ESTOQUE_ESTRATEGICO(id_estoque) ON DELETE CASCADE
                        )
                    `, (err) => {
                        if (err) console.error('Erro ao criar ESTOQUE_ARQUIVOS:', err.message);
                        else {
                            console.log('Tabela ESTOQUE_ARQUIVOS pronta.');
                            executarMigracaoAwg();
                            executarMigracaoQtdEstimada();
                        }
                    });

                    db.run(`
                        CREATE TABLE IF NOT EXISTS ESTOQUE_FORNECEDORES (
                            id_fornecedor INTEGER PRIMARY KEY AUTOINCREMENT,
                            id_estoque    INTEGER NOT NULL,
                            empresa       TEXT NOT NULL,
                            nome_contato  TEXT,
                            email         TEXT,
                            telefone      TEXT,
                            observacoes   TEXT,
                            data_cadastro TEXT,
                            FOREIGN KEY (id_estoque) REFERENCES ESTOQUE_ESTRATEGICO(id_estoque) ON DELETE CASCADE
                        )
                    `, (err) => {
                        if (err) console.error('Erro ao criar ESTOQUE_FORNECEDORES:', err.message);
                        else console.log('Tabela ESTOQUE_FORNECEDORES pronta.');
                    });

                    db.run(`
                        CREATE TABLE IF NOT EXISTS ESTOQUE_LINKS (
                            id_link       INTEGER PRIMARY KEY AUTOINCREMENT,
                            id_estoque    INTEGER NOT NULL,
                            titulo        TEXT NOT NULL,
                            url           TEXT NOT NULL,
                            tipo          TEXT DEFAULT 'suporte', -- 'suporte', 'busca', 'manual'
                            data_inclusao TEXT NOT NULL,
                            FOREIGN KEY (id_estoque) REFERENCES ESTOQUE_ESTRATEGICO(id_estoque) ON DELETE CASCADE
                        )
                    `, (err) => {
                        if (err) console.error('Erro ao criar ESTOQUE_LINKS:', err.message);
                        else console.log('Tabela ESTOQUE_LINKS pronta.');
                    });

                    // ── Tabelas de Ordens de Cotação Automática (RFQ) ──
                    db.run(`
                        CREATE TABLE IF NOT EXISTS COTACAO_SOLICITACOES (
                            id_cotacao            INTEGER PRIMARY KEY AUTOINCREMENT,
                            codigo_rfq            TEXT UNIQUE NOT NULL,
                            id_estoque            INTEGER NOT NULL,
                            quantidade_solicitada REAL NOT NULL,
                            unidade_medida        TEXT DEFAULT 'und',
                            status                TEXT DEFAULT 'RASCUNHO',
                            motivo_criticidade    TEXT,
                            endereco_entrega      TEXT,
                            prazo_resposta_dias   INTEGER DEFAULT 3,
                            notas_internas        TEXT,
                            usuario_criador       TEXT,
                            usuario_aprovador     TEXT,
                            data_criacao          TEXT NOT NULL,
                            data_aprovacao        TEXT,
                            FOREIGN KEY (id_estoque) REFERENCES ESTOQUE_ESTRATEGICO(id_estoque) ON DELETE CASCADE
                        )
                    `, (err) => {
                        if (err) console.error('Erro ao criar COTACAO_SOLICITACOES:', err.message);
                        else console.log('Tabela COTACAO_SOLICITACOES pronta.');
                    });

                    db.run(`
                        CREATE TABLE IF NOT EXISTS COTACAO_FORNECEDORES (
                            id_consulta         INTEGER PRIMARY KEY AUTOINCREMENT,
                            id_cotacao          INTEGER NOT NULL,
                            id_fornecedor       INTEGER NOT NULL,
                            empresa             TEXT NOT NULL,
                            nome_contato        TEXT,
                            email_destinatario  TEXT NOT NULL,
                            telefone            TEXT,
                            status_envio        TEXT DEFAULT 'PENDENTE',
                            message_id          TEXT,
                            data_envio          TEXT,
                            tentativas_envio    INTEGER DEFAULT 0,
                            ultimo_erro         TEXT,
                            status_resposta     TEXT DEFAULT 'AGUARDANDO',
                            data_resposta       TEXT,
                            FOREIGN KEY (id_cotacao) REFERENCES COTACAO_SOLICITACOES(id_cotacao) ON DELETE CASCADE,
                            FOREIGN KEY (id_fornecedor) REFERENCES ESTOQUE_FORNECEDORES(id_fornecedor) ON DELETE CASCADE
                        )
                    `, (err) => {
                        if (err) console.error('Erro ao criar COTACAO_FORNECEDORES:', err.message);
                        else console.log('Tabela COTACAO_FORNECEDORES pronta.');
                    });

                    db.run(`
                        CREATE TABLE IF NOT EXISTS COTACAO_MENSAGENS_ENVIO (
                            id_mensagem     INTEGER PRIMARY KEY AUTOINCREMENT,
                            id_consulta     INTEGER NOT NULL,
                            assunto         TEXT NOT NULL,
                            corpo_texto     TEXT NOT NULL,
                            corpo_html      TEXT NOT NULL,
                            caminho_arquivo TEXT,
                            data_geracao    TEXT NOT NULL,
                            FOREIGN KEY (id_consulta) REFERENCES COTACAO_FORNECEDORES(id_consulta) ON DELETE CASCADE
                        )
                    `, (err) => {
                        if (err) console.error('Erro ao criar COTACAO_MENSAGENS_ENVIO:', err.message);
                        else console.log('Tabela COTACAO_MENSAGENS_ENVIO pronta.');
                    });

                    db.run(`
                        CREATE TABLE IF NOT EXISTS CONFIGURACOES_SISTEMA (
                            chave     TEXT PRIMARY KEY,
                            valor     TEXT,
                            descricao TEXT
                        )
                    `, (err) => {
                        if (err) console.error('Erro ao criar CONFIGURACOES_SISTEMA:', err.message);
                        else {
                            console.log('Tabela CONFIGURACOES_SISTEMA pronta.');
                            inicializarConfiguracoesPadrao();
                        }
                    });
                }
            });
        });
    }
});

// ─── Helpers ────────────────────────────────────────────────────────────────

function inicializarConfiguracoesPadrao() {
    const padroes = [
        ['modo_simulado', '1', 'Modo Simulado (Dry-Run): grava mensagens e simula envio sem disparar e-mails reais'],
        ['endereco_entrega_padrao', 'Avenida Industrial, 1000 - Galpão 4, São Paulo - SP, Brasil - CEP 01000-000', 'Endereço fixo de entrega informado nas RFQs'],
        ['remetente_nome', 'AssetCare Supply Team', 'Nome do remetente das cotações'],
        ['remetente_email', 'procurement@assetcare.com', 'E-mail do remetente'],
        ['assinatura_padrao', 'AssetCare Strategic Inventory Management\nContact: procurement@assetcare.com', 'Assinatura inserida no rodapé dos e-mails'],
        ['smtp_host', '', 'Servidor SMTP'],
        ['smtp_port', '587', 'Porta SMTP (587 ou 465)'],
        ['smtp_secure', '0', 'Usar SSL/TLS (1 para sim, 0 para STARTTLS/não)'],
        ['smtp_user', '', 'Usuário SMTP'],
        ['smtp_pass', '', 'Senha SMTP'],
        ['email_teste_redirecionamento', '', 'Se preenchido, redireciona todos os e-mails para este endereço em testes reais'],
        ['whatsapp_central_atendimento', '595991950411', 'Número WhatsApp da Central de Atendimento IHTECH AssetCare (+595991950411)'],
        // Configurações SMTP exclusivas de Contratos
        ['contratos_modo_simulado', '1', 'Modo Simulado exclusivo de Contratos (1 = grava HTML sem enviar SMTP real)'],
        ['contratos_remetente_nome', 'AssetCare Contratos', 'Nome do remetente nos e-mails de aprovação de contrato'],
        ['contratos_remetente_email', '', 'E-mail remetente para envio de contratos'],
        ['contratos_smtp_host', '', 'Servidor SMTP exclusivo de Contratos'],
        ['contratos_smtp_port', '587', 'Porta SMTP exclusiva de Contratos (587 ou 465)'],
        ['contratos_smtp_secure', '0', 'Usar SSL/TLS em Contratos (1 = SSL/465, 0 = STARTTLS)'],
        ['contratos_smtp_user', '', 'Usuário SMTP exclusivo de Contratos'],
        ['contratos_smtp_pass', '', 'Senha / App Password SMTP exclusiva de Contratos'],
        ['contratos_email_redirecionamento', '', 'Redirecionar todos os e-mails de contratos para este endereço em testes'],
        ['contratos_url_base', '', 'URL base pública para links de aprovação (ex: https://assetcare.seudominio.com). Se vazio, usa a origem da requisição.']
    ];

    padroes.forEach(([chave, valor, desc]) => {
        db.run(
            `INSERT OR IGNORE INTO CONFIGURACOES_SISTEMA (chave, valor, descricao) VALUES (?, ?, ?)`,
            [chave, valor, desc]
        );
    });

    // Garante que o WhatsApp da Central esteja preenchido
    db.run(
        `UPDATE CONFIGURACOES_SISTEMA SET valor = '595991950411' WHERE chave = 'whatsapp_central_atendimento' AND (valor IS NULL OR valor = '')`
    );
}

function gerarCodigoRFQ(callback) {
    const ano = new Date().getFullYear();
    db.get(
        `SELECT codigo_rfq FROM COTACAO_SOLICITACOES WHERE codigo_rfq LIKE 'RFQ-${ano}-%' ORDER BY id_cotacao DESC LIMIT 1`,
        [],
        (err, row) => {
            let nextNum = 1;
            if (row && row.codigo_rfq) {
                const parts = row.codigo_rfq.split('-');
                if (parts.length >= 3) {
                    const num = parseInt(parts[2], 10);
                    if (!isNaN(num)) nextNum = num + 1;
                }
            }
            const cod = `RFQ-${ano}-${String(nextNum).padStart(4, '0')}`;
            callback(cod);
        }
    );
}

function formatarEspecificacoesTecnicas(item) {
    if (!item) return 'As per manufacturer standard specifications';
    const specs = [];
    if (item.tipo_ativo && item.tipo_ativo.startsWith('Motor Elétrico')) {
        if (item.potencia_nominal) specs.push(`Rated Power: ${item.potencia_nominal} ${item.potencia_unidade || 'kW'}`);
        if (item.velocidade_nominal) specs.push(`Rated Speed: ${item.velocidade_nominal} rpm`);
        if (item.tensao) specs.push(`Voltage: ${item.tensao}`);
        if (item.corrente_nominal) specs.push(`Rated Current: ${item.corrente_nominal} A`);
        if (item.fator_potencia) specs.push(`Power Factor: ${item.fator_potencia}`);
        if (item.frequencia) specs.push(`Frequency: ${item.frequencia}`);
        if (item.carcaca) specs.push(`Frame (Carcaça): ${item.carcaca}`);
        if (item.grau_protecao) specs.push(`Degree of Protection: ${item.grau_protecao}`);
        if (item.classe_isolamento) specs.push(`Insulation Class: ${item.classe_isolamento}`);
        if (item.eixo_diametro) specs.push(`Shaft Diameter: ${item.eixo_diametro} mm`);
        if (item.rolamento_dianteiro) specs.push(`Front Bearing: ${item.rolamento_dianteiro}`);
        if (item.rolamento_traseiro) specs.push(`Rear Bearing: ${item.rolamento_traseiro}`);
    } else if (item.tipo_ativo === 'Inversor de Frequencia') {
        if (item.potencia_nominal) specs.push(`Power: ${item.potencia_nominal} ${item.potencia_unidade || 'kW'}`);
        if (item.tensao) specs.push(`Input Voltage: ${item.tensao}`);
        if (item.corrente_nominal) specs.push(`Output Current: ${item.corrente_nominal} A`);
        if (item.carcaca) specs.push(`Chassis / Frame: ${item.carcaca}`);
        if (item.grau_protecao) specs.push(`Protection: ${item.grau_protecao}`);
        if (item.caixa_terminais) specs.push(`Communication: ${item.caixa_terminais}`);
    } else if (item.tipo_ativo === 'Rolamento Estratégico') {
        if (item.modelo) specs.push(`Bearing Model: ${item.modelo}`);
        if (item.fabricante) specs.push(`Manufacturer: ${item.fabricante}`);
    } else if (item.tipo_ativo === 'Fio de Rebobinamento') {
        if (item.bitola_fio_awg) specs.push(`Wire Gauge (AWG): ${item.bitola_fio_awg}`);
        if (item.material_condutor) specs.push(`Conductor Material: ${item.material_condutor}`);
        if (item.classe_termica) specs.push(`Thermal Class: ${item.classe_termica}`);
    } else {
        if (item.order_number) specs.push(`Part Number: ${item.order_number}`);
        if (item.resumo) specs.push(`Summary: ${item.resumo}`);
        if (item.descricao) specs.push(`Description: ${item.descricao}`);
    }
    return specs.length > 0 ? specs.join('; ') : 'As per manufacturer standard specifications';
}

function gerarMinutaEmailRFQ({ rfq_reference, item, fornecedor, quantidade, unidade, delivery_address, sender_signature }) {
    const contactName = (fornecedor && fornecedor.nome_contato) ? fornecedor.nome_contato : (fornecedor ? fornecedor.empresa : 'Supplier');
    const manufacturer = (item && item.fabricante) ? item.fabricante : 'Standard / OEM';
    const model = (item && item.modelo) ? item.modelo : ((item && item.tipo_ativo) ? item.tipo_ativo : 'Specified Item');
    const productCode = (item && item.order_number) ? item.order_number : ((item && item.codigo_estoque) ? item.codigo_estoque : 'N/A');
    const technicalSpecs = formatarEspecificacoesTecnicas(item);
    const unit = unidade || 'units';
    const addr = delivery_address || 'Avenida Industrial, 1000 - Galpão 4, São Paulo - SP, Brasil';
    const sig = sender_signature || 'AssetCare Strategic Inventory Management';

    const assunto = `[AssetCare ${rfq_reference}] – ${manufacturer} ${model} – Qty ${quantidade}`;

    const corpoTexto = `Dear ${contactName},

Please provide your formal quotation for the following item:

- Item / Category: ${(item && item.tipo_ativo) || 'Industrial Spare Part'}
- Manufacturer: ${manufacturer}
- Model / Series: ${model}
- Part Number / Reference: ${productCode}
- Technical Specifications: ${technicalSpecs}
- Required Quantity: ${quantidade} ${unit}

Please include in your quotation:
1. Unit price and total price.
2. Currency (USD, EUR, BRL).
3. Stock availability and quantity ready to ship.
4. Lead time and estimated delivery schedule.
5. Payment terms.
6. Freight cost and shipping terms (applicable Incoterm).
7. Quotation validity.
8. Technical datasheet / specifications sheet.
9. Any technical deviations from the requested model.

Delivery Address:
${addr}

Please reply within 3 calendar days keeping reference [${rfq_reference}] in the subject line.

Note: This inquiry is a formal Request for Quotation (RFQ) only and does not constitute a purchase order.

Best regards,
${sig}`;

    const corpoHtml = `<!DOCTYPE html>
<html>
<head><meta charset="utf-8"></head>
<body style="font-family: Arial, sans-serif; color: #1e293b; line-height: 1.6; max-width: 680px; margin: 0 auto; padding: 20px;">
    <div style="border-bottom: 2px solid #0284c7; padding-bottom: 12px; margin-bottom: 20px;">
        <h2 style="color: #0369a1; margin: 0 0 4px 0;">Request for Quotation (RFQ)</h2>
        <span style="font-size: 13px; color: #64748b; font-weight: bold;">Reference: ${rfq_reference}</span>
    </div>

    <p>Dear <strong>${contactName}</strong>,</p>
    <p>Please provide your formal quotation for the following industrial spare part:</p>

    <table style="width: 100%; border-collapse: collapse; margin: 16px 0; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 6px;">
        <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 8px 12px; font-weight: bold; width: 35%; color: #475569;">Item / Category:</td><td style="padding: 8px 12px;">${(item && item.tipo_ativo) || '—'}</td></tr>
        <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 8px 12px; font-weight: bold; color: #475569;">Manufacturer:</td><td style="padding: 8px 12px;">${manufacturer}</td></tr>
        <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 8px 12px; font-weight: bold; color: #475569;">Model / Series:</td><td style="padding: 8px 12px;">${model}</td></tr>
        <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 8px 12px; font-weight: bold; color: #475569;">Part Number / Code:</td><td style="padding: 8px 12px;">${productCode}</td></tr>
        <tr style="border-bottom: 1px solid #e2e8f0;"><td style="padding: 8px 12px; font-weight: bold; color: #475569;">Specifications:</td><td style="padding: 8px 12px;">${technicalSpecs}</td></tr>
        <tr><td style="padding: 8px 12px; font-weight: bold; color: #475569;">Required Quantity:</td><td style="padding: 8px 12px; font-size: 15px; font-weight: bold; color: #0284c7;">${quantidade} ${unit}</td></tr>
    </table>

    <p><strong>Please include in your quotation:</strong></p>
    <ol style="padding-left: 20px; color: #334155;">
        <li>Unit price and total price.</li>
        <li>Currency (USD, EUR, BRL).</li>
        <li>Stock availability and quantity ready to ship.</li>
        <li>Lead time and estimated delivery schedule.</li>
        <li>Payment terms.</li>
        <li>Freight cost and shipping terms (applicable Incoterm).</li>
        <li>Quotation validity.</li>
        <li>Technical datasheet.</li>
        <li>Any technical deviations from the requested model.</li>
    </ol>

    <div style="background: #f1f5f9; border-left: 4px solid #0284c7; padding: 12px 16px; margin: 20px 0; border-radius: 4px;">
        <strong style="color: #0f172a; display: block; margin-bottom: 4px;">Delivery Address:</strong>
        <span style="color: #475569;">${addr.replace(/\n/g, '<br>')}</span>
    </div>

    <p style="color: #d97706; font-size: 13px; font-weight: 600;">
        ⏱️ Please reply within <strong>3 calendar days</strong> and keep reference <code>[${rfq_reference}]</code> in your subject line.
    </p>

    <p style="font-size: 12px; color: #64748b; font-style: italic; margin-top: 20px;">
        Note: This inquiry is a formal Request for Quotation (RFQ) only and does not constitute a purchase order.
    </p>

    <div style="margin-top: 24px; padding-top: 14px; border-top: 1px solid #e2e8f0; font-size: 13px; color: #475569;">
        ${sig.replace(/\n/g, '<br>')}
    </div>
</body>
</html>`;

    return { assunto, corpoTexto, corpoHtml };
}

function executarMigracaoAwg() {
    console.log("Iniciando migração da coluna bitola_fio_awg...");
    // 1. Tabela ESTOQUE_ESTRATEGICO
    db.all("SELECT id_estoque, bitola_fio_awg FROM ESTOQUE_ESTRATEGICO", [], (err, rows) => {
        if (!err && rows) {
            rows.forEach(row => {
                if (row.bitola_fio_awg) {
                    const match = String(row.bitola_fio_awg).match(/\d+/);
                    const novoVal = match ? match[0] : null;
                    if (novoVal !== row.bitola_fio_awg) {
                        db.run("UPDATE ESTOQUE_ESTRATEGICO SET bitola_fio_awg = ? WHERE id_estoque = ?", [novoVal, row.id_estoque], (err2) => {
                            if (err2) console.error(`Erro ao migrar item estoque ${row.id_estoque}:`, err2.message);
                            else console.log(`Item estoque ${row.id_estoque} migrado com sucesso para: ${novoVal}`);
                        });
                    }
                }
            });
        }
    });
    // 2. Tabela MOTOR_MODELOS_PADRAO
    db.all("SELECT id_modelo, bitola_fio_awg FROM MOTOR_MODELOS_PADRAO", [], (err, rows) => {
        if (!err && rows) {
            rows.forEach(row => {
                if (row.bitola_fio_awg) {
                    const match = String(row.bitola_fio_awg).match(/\d+/);
                    const novoVal = match ? match[0] : null;
                    if (novoVal !== row.bitola_fio_awg) {
                        db.run("UPDATE MOTOR_MODELOS_PADRAO SET bitola_fio_awg = ? WHERE id_modelo = ?", [novoVal, row.id_modelo], (err2) => {
                            if (err2) console.error(`Erro ao migrar modelo padrão ${row.id_modelo}:`, err2.message);
                            else console.log(`Modelo padrão ${row.id_modelo} migrado com sucesso para: ${novoVal}`);
                        });
                    }
                }
            });
        }
    });
}

function executarMigracaoQtdEstimada() {
    console.log("Iniciando migração da coluna quantidade_estimada_kg...");
    
    function extrairMaiorNumero(val) {
        if (val === null || val === undefined) return null;
        if (typeof val === 'number') return val;
        
        const str = String(val).replace(/,/g, '.').trim();
        const matches = str.match(/\d+(?:\.\d+)?/g);
        if (!matches || matches.length === 0) return null;
        const numeros = matches.map(m => parseFloat(m));
        return Math.max(...numeros);
    }

    // 1. Tabela ESTOQUE_ESTRATEGICO
    db.all("SELECT id_estoque, quantidade_estimada_kg FROM ESTOQUE_ESTRATEGICO", [], (err, rows) => {
        if (!err && rows) {
            rows.forEach(row => {
                if (row.quantidade_estimada_kg !== null && row.quantidade_estimada_kg !== undefined) {
                    const novoVal = extrairMaiorNumero(row.quantidade_estimada_kg);
                    if (novoVal !== null && novoVal !== parseFloat(row.quantidade_estimada_kg)) {
                        db.run("UPDATE ESTOQUE_ESTRATEGICO SET quantidade_estimada_kg = ? WHERE id_estoque = ?", [novoVal, row.id_estoque], (err2) => {
                            if (err2) console.error(`Erro ao migrar quantidade_estimada_kg item estoque ${row.id_estoque}:`, err2.message);
                            else console.log(`Item estoque ${row.id_estoque} (qtd_estimada) migrado com sucesso para: ${novoVal}`);
                        });
                    }
                }
            });
        }
    });

    // 2. Tabela MOTOR_MODELOS_PADRAO
    db.all("SELECT id_modelo, quantidade_estimada_kg FROM MOTOR_MODELOS_PADRAO", [], (err, rows) => {
        if (!err && rows) {
            rows.forEach(row => {
                if (row.quantidade_estimada_kg !== null && row.quantidade_estimada_kg !== undefined) {
                    const novoVal = extrairMaiorNumero(row.quantidade_estimada_kg);
                    if (novoVal !== null && novoVal !== parseFloat(row.quantidade_estimada_kg)) {
                        db.run("UPDATE MOTOR_MODELOS_PADRAO SET quantidade_estimada_kg = ? WHERE id_modelo = ?", [novoVal, row.id_modelo], (err2) => {
                            if (err2) console.error(`Erro ao migrar quantidade_estimada_kg modelo padrão ${row.id_modelo}:`, err2.message);
                            else console.log(`Modelo padrão ${row.id_modelo} (qtd_estimada) migrado com sucesso para: ${novoVal}`);
                        });
                    }
                }
            });
        }
    });
}


// Mapa de prefixos para tipos de ativo do estoque estratégico
const PREFIXOS_ESTOQUE = {
    'Motor Elétrico até 30 kW':    'MOT',
    'Motor Elétrico 31 a 150 kW':  'MOT',
    'Bomba Centrífuga Peq. Porte': 'BOM',
    'Compressor de Parafuso':      'CMP',
    'Painel Elétrico (Inversor/Soft)': 'PAI',
    'Transmissor de Temperatura':  'TMP',
    'Transmissor de Vazão':        'TVZ',
    'Transmissor de Nível':        'TNV',
    'Transmissor de Pressão':      'TPR',
    'Transmissor de Condutividade':'TCO',
    'Transmissor de pH':           'TPH',
    'Válvula de Controle':         'VLV',
    'Inversor de Frequencia':      'INV',
    'Soft-Starter':                'SST',
    'Rolamento Estratégico':       'ROL',
    'Fio de Rebobinamento':        'FIO',
    'PLC':                         'PLC',
    'CARTÃO':                      'CRT',
    'INTERFACE':                   'INT'
};

function obterPrefixoEstoque(tipoAtivo) {
    if (!tipoAtivo) return 'EE';
    if (PREFIXOS_ESTOQUE[tipoAtivo]) return PREFIXOS_ESTOQUE[tipoAtivo];
    const t = tipoAtivo.toLowerCase();
    if (t.includes('motor')) return 'MOT';
    if (t.includes('bomba')) return 'BOM';
    if (t.includes('compressor')) return 'CMP';
    if (t.includes('painel')) return 'PAI';
    if (t.includes('inversor')) return 'INV';
    if (t.includes('soft')) return 'SST';
    if (t.includes('rolamento')) return 'ROL';
    if (t.includes('fio')) return 'FIO';
    if (t.includes('plc') || t.includes('clp')) return 'PLC';
    if (t.includes('cart') || t.includes('card')) return 'CRT';
    if (t.includes('interf')) return 'INT';
    if (t.includes('valv') || t.includes('válv')) return 'VLV';
    if (t.includes('ph')) return 'TPH';
    if (t.includes('condutiv')) return 'TCO';
    if (t.includes('press')) return 'TPR';
    if (t.includes('nível') || t.includes('nivel')) return 'TNV';
    if (t.includes('vaz')) return 'TVZ';
    if (t.includes('temp')) return 'TMP';
    return 'EE';
}

function gerarCodigoEstoque(tipoAtivo, cb) {
    const prefixo = obterPrefixoEstoque(tipoAtivo);
    db.all(
        `SELECT codigo_estoque FROM ESTOQUE_ESTRATEGICO WHERE codigo_estoque LIKE ?`,
        [`${prefixo}-%`],
        (err, rows) => {
            let maxNum = 0;
            if (rows && rows.length > 0) {
                rows.forEach(r => {
                    const match = (r.codigo_estoque || '').match(new RegExp(`^${prefixo}-(\\d+)`));
                    if (match) {
                        const n = parseInt(match[1], 10);
                        if (n > maxNum) maxNum = n;
                    }
                });
            }
            const seq = String(maxNum + 1).padStart(3, '0');
            cb(`${prefixo}-${seq}`);
        }
    );
}

function gerarCodigoContrato(idCliente, nomeCliente, cb) {
    const ano = new Date().getFullYear();
    const hoje = new Date();
    const dd = String(hoje.getDate()).padStart(2, '0');
    const mm = String(hoje.getMonth() + 1).padStart(2, '0');
    const aaaa = hoje.getFullYear();
    const dataStr = `${dd}_${mm}_${aaaa}`;
    const nomeSimplificado = nomeCliente.trim().toUpperCase();

    // Conta contratos do cliente neste ano
    db.get(
        `SELECT COUNT(*) as total FROM CONTRATOS
         WHERE id_cliente = ? AND strftime('%Y', data_inicio) = ?`,
        [idCliente, String(ano)],
        (err, row) => {
            const seq = String((row ? row.total : 0) + 1).padStart(3, '0');
            const codigo = `CTR-${idCliente}-${ano}-${seq} - ${nomeSimplificado} ${dataStr}`;
            cb(codigo);
        }
    );
}

// ─── Endpoints de Login ──────────────────────────────────────────────────────

// ─── Endpoints de Clientes ───────────────────────────────────────────────────
// Endpoint para Cadastro de Cliente e seu Usuario Padrão
app.post('/api/clientes', (req, res) => {
    const { nome_empresa, unidade, cnpj, contato_nome, contato_telefone, contato_email, senha } = req.body;
    
    // Auto-create client folder
    if (nome_empresa) {
        const safeNome = nome_empresa.replace(/[^a-z0-9]/gi, '_').toLowerCase();
        const dir = path.join(__dirname, 'DATA', 'clientes', safeNome);
        try { fs.mkdirSync(dir, { recursive: true }); } catch (err) {}
    }

    const queryCliente = `
        INSERT INTO CLIENTES (nome_empresa, unidade, cnpj, contato_nome, contato_telefone, contato_email, senha)
        VALUES (?, ?, ?, ?, ?, ?, ?)
    `;

    db.run(queryCliente, [nome_empresa, unidade, cnpj, contato_nome, contato_telefone, contato_email, senha], function(err) {
        if (err) return res.status(500).json({ error: "Erro interno no servidor ao cadastrar empresa." });
        const id_cliente = this.lastID;

        const queryUsuario = `
            INSERT INTO USUARIOS (id_cliente, nome, email, telefone, senha, nivel_acesso)
            VALUES (?, ?, ?, ?, ?, 'Cliente')
        `;
        db.run(queryUsuario, [id_cliente, contato_nome, contato_email, contato_telefone, senha], function(err2) {
            if (err2) return res.status(500).json({ error: "Erro interno ao cadastrar usuário." });
            res.status(201).json({ message: "Cliente e Usuário cadastrados com sucesso!", id_cliente: id_cliente });
        });
    });
});

// Endpoint de Login (Valida no USUARIOS)
app.post('/api/login', (req, res) => {
    const { email, senha } = req.body;
    db.get("SELECT U.*, C.nome_empresa FROM USUARIOS U LEFT JOIN CLIENTES C ON (U.id_cliente = C.id_cliente) WHERE U.email = ?", [email], (err, row) => {
        if (err) return res.status(500).json({ error: "Erro interno no servidor." });
        if (!row || row.senha !== senha) return res.status(401).json({ error: "E-mail ou senha incorretos." });
        res.json({ message: "Login bem sucedido", cliente: row });
    });
});

// Endpoint para Listar Usuários (Acesso Admin)
app.get('/api/usuarios', (req, res) => {
    db.all(`SELECT U.*, C.nome_empresa FROM USUARIOS U LEFT JOIN CLIENTES C ON (U.id_cliente = C.id_cliente) ORDER BY U.id_usuario DESC`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: "Erro ao buscar usuários." });
        res.json(rows);
    });
});

// Endpoint para Alterar Nível de Acesso
app.patch('/api/usuarios/:id', (req, res) => {
    const { id } = req.params;
    const { nivel_acesso } = req.body;
    if (!nivel_acesso) return res.status(400).json({ error: "Nível de acesso obrigatório." });

    db.run(`UPDATE USUARIOS SET nivel_acesso = ? WHERE id_usuario = ?`, [nivel_acesso, id], function(err) {
        if (err) return res.status(500).json({ error: "Erro ao atualizar permissão." });
        res.json({ message: "Permissão atualizada com sucesso!" });
    });
});

// Endpoint para Editar todos os dados do Usuário
app.put('/api/usuarios/:id', (req, res) => {
    const { id } = req.params;
    let { id_cliente, nome, email, telefone, nivel_acesso } = req.body;
    
    // Convert to null if the 'IHTECH Matriz' option is chosen
    if(!id_cliente || id_cliente === 'null') id_cliente = null;

    db.run(`UPDATE USUARIOS SET id_cliente = ?, nome = ?, email = ?, telefone = ?, nivel_acesso = ? WHERE id_usuario = ?`, 
        [id_cliente, nome, email, telefone, nivel_acesso, id], function(err) {
        if (err) return res.status(500).json({ error: "Erro ao atualizar usuário." });
        res.json({ message: "Usuário atualizado com sucesso!" });
    });
});

// Endpoint para Remover Usuário
app.delete('/api/usuarios/:id', (req, res) => {
    const { id } = req.params;
    db.run(`DELETE FROM USUARIOS WHERE id_usuario = ?`, [id], function(err) {
        if (err) return res.status(500).json({ error: "Erro ao excluir usuário." });
        res.json({ message: "Usuário excluído com sucesso!" });
    });
});

app.get('/api/clientes', (req, res) => {
    db.all(`SELECT * FROM CLIENTES`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: "Erro ao buscar clientes." });
        res.json(rows);
    });
});

// Endpoint para buscar dados de um cliente por ID
app.get('/api/clientes/:id', (req, res) => {
    const { id } = req.params;
    db.get(`SELECT * FROM CLIENTES WHERE id_cliente = ?`, [id], (err, row) => {
        if (err) return res.status(500).json({ error: "Erro ao buscar dados do cliente." });
        if (!row) return res.status(404).json({ error: "Cliente não encontrado." });
        res.json(row);
    });
});

// Endpoint para atualizar dados e localização do cliente
app.put('/api/clientes/:id', (req, res) => {
    const { id } = req.params;
    const { nome_empresa, unidade, cidade_uf, distancia_km, tempo_viagem_horas, custo_deslocamento } = req.body;
    
    db.run(
        `UPDATE CLIENTES SET 
            nome_empresa = COALESCE(?, nome_empresa),
            unidade = COALESCE(?, unidade),
            cidade_uf = COALESCE(?, cidade_uf),
            distancia_km = COALESCE(?, distancia_km),
            tempo_viagem_horas = COALESCE(?, tempo_viagem_horas),
            custo_deslocamento = COALESCE(?, custo_deslocamento)
         WHERE id_cliente = ?`,
        [nome_empresa, unidade, cidade_uf, distancia_km, tempo_viagem_horas, custo_deslocamento, id],
        function(err) {
            if (err) return res.status(500).json({ error: "Erro ao atualizar localização do cliente." });
            res.json({ message: "Dados de localização do cliente atualizados com sucesso!" });
        }
    );
});

// ─── Endpoints de Contratos ──────────────────────────────────────────────────

// Criar novo contrato (status inicial: Em Simulação)
app.post('/api/contratos', (req, res) => {
    const { id_cliente, duracao_meses, valor_mensal, moeda, dia_venc, prazo_analise, data_inicio, status, dados_json, ativos } = req.body;
    if (!id_cliente) return res.status(400).json({ error: 'id_cliente obrigatório.' });

    db.get(`SELECT nome_empresa FROM CLIENTES WHERE id_cliente = ?`, [id_cliente], (err, cliente) => {
        if (err || !cliente) return res.status(404).json({ error: 'Cliente não encontrado.' });

        gerarCodigoContrato(id_cliente, cliente.nome_empresa, (codigo) => {
            const dInicio = data_inicio || new Date().toISOString().split('T')[0];
            const meses = parseInt(duracao_meses) || 24;
            const dataRenovacao = new Date(dInicio);
            dataRenovacao.setMonth(dataRenovacao.getMonth() + meses);
            const dataRenovacaoStr = dataRenovacao.toISOString().split('T')[0];

            const vMensal = valor_mensal !== undefined ? parseFloat(valor_mensal) : 0;
            const cMoeda = moeda || 'USD';
            const dVenc = dia_venc !== undefined ? parseInt(dia_venc) : 10;
            const pAnalise = prazo_analise !== undefined ? parseInt(prazo_analise) : 5;
            const st = status || 'Em Simulação';
            const dJson = dados_json ? (typeof dados_json === 'object' ? JSON.stringify(dados_json) : dados_json) : null;
            const numAtivos = Array.isArray(ativos) ? ativos.length : 0;

            db.run(
                `INSERT INTO CONTRATOS (codigo_contrato, id_cliente, data_inicio, data_renovacao, status, duracao_meses, valor_mensal, moeda, dia_venc, prazo_analise, dados_json, numero_ativos)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                [codigo, id_cliente, dInicio, dataRenovacaoStr, st, meses, vMensal, cMoeda, dVenc, pAnalise, dJson, numAtivos],
                function(err) {
                    if (err) return res.status(500).json({ error: "Erro ao criar contrato: " + err.message });
                    const newId = this.lastID;

                    if (Array.isArray(ativos) && ativos.length > 0) {
                        const stmt = db.prepare(`
                            INSERT INTO ATIVOS_CONTRATO (
                                id_contrato, tag, descricao, duracao_meses, tipo_ativo, modalidade, sla, preditivo,
                                mensalidade_bruta, onboarding, fabricante, modelo, valor_estimado, id_instalado
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        `);
                        ativos.forEach(a => {
                            stmt.run(
                                newId, a.tag || '', a.descricao || '', meses, a.tipo_ativo || 'OUTROS',
                                a.modalidade || 'ESSENTIAL', a.sla || 'PADRÃO', a.preditivo || 'Não',
                                a.mensalidade_bruta || 0, a.onboarding || 0, a.fabricante || '',
                                a.modelo || '', a.valor_estimado || 0, a.id_instalado || null
                            );
                        });
                        stmt.finalize(() => {
                            res.status(201).json({
                                id_contrato: newId,
                                codigo_contrato: codigo,
                                data_inicio: dInicio,
                                data_renovacao: dataRenovacaoStr,
                                status: st,
                                duracao_meses: meses,
                                valor_mensal: vMensal,
                                numero_ativos: numAtivos
                            });
                        });
                    } else {
                        res.status(201).json({
                            id_contrato: newId,
                            codigo_contrato: codigo,
                            data_inicio: dInicio,
                            data_renovacao: dataRenovacaoStr,
                            status: st,
                            duracao_meses: meses,
                            valor_mensal: vMensal,
                            numero_ativos: numAtivos
                        });
                    }
                }
            );
        });
    });
});

// ─── Configuração SMTP Exclusiva de Contratos ───────────────────────────────

const CONTRATOS_SMTP_KEYS = [
    'contratos_modo_simulado',
    'contratos_remetente_nome',
    'contratos_remetente_email',
    'contratos_smtp_host',
    'contratos_smtp_port',
    'contratos_smtp_secure',
    'contratos_smtp_user',
    'contratos_smtp_pass',
    'contratos_email_redirecionamento',
    'contratos_url_base'
];

function carregarConfigSmtpContratos() {
    return new Promise((resolve, reject) => {
        const placeholders = CONTRATOS_SMTP_KEYS.map(() => '?').join(',');
        db.all(
            `SELECT chave, valor FROM CONFIGURACOES_SISTEMA WHERE chave IN (${placeholders})`,
            CONTRATOS_SMTP_KEYS,
            (err, rows) => {
                if (err) return reject(err);
                const cfg = {};
                CONTRATOS_SMTP_KEYS.forEach(k => { cfg[k] = ''; });
                (rows || []).forEach(r => { cfg[r.chave] = r.valor; });
                resolve(cfg);
            }
        );
    });
}

app.get('/api/contratos/config-smtp', async (req, res) => {
    try {
        const cfg = await carregarConfigSmtpContratos();
        res.json(cfg);
    } catch (err) {
        res.status(500).json({ error: 'Erro ao carregar configurações SMTP de contratos: ' + err.message });
    }
});

app.put('/api/contratos/config-smtp', (req, res) => {
    const body = req.body || {};
    const keys = CONTRATOS_SMTP_KEYS.filter(k => Object.prototype.hasOwnProperty.call(body, k));
    if (keys.length === 0) return res.json({ message: 'Nenhuma alteração enviada.' });

    let pendentes = keys.length;
    keys.forEach(k => {
        db.run(
            `INSERT INTO CONFIGURACOES_SISTEMA (chave, valor) VALUES (?, ?)
             ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor`,
            [k, String(body[k] ?? '')],
            () => {
                pendentes--;
                if (pendentes === 0) {
                    res.json({ message: 'Configurações SMTP de Contratos salvas com sucesso!' });
                }
            }
        );
    });
});

app.post('/api/contratos/config-smtp/testar', async (req, res) => {
    try {
        const cfg = await carregarConfigSmtpContratos();
        const host = req.body.contratos_smtp_host || cfg.contratos_smtp_host;
        const port = req.body.contratos_smtp_port || cfg.contratos_smtp_port || 587;
        const secure = req.body.contratos_smtp_secure ?? cfg.contratos_smtp_secure;
        const user = req.body.contratos_smtp_user || cfg.contratos_smtp_user;
        const pass = req.body.contratos_smtp_pass || cfg.contratos_smtp_pass;
        const remetenteNome = req.body.contratos_remetente_nome || cfg.contratos_remetente_nome || 'AssetCare Contratos';
        const remetenteEmail = req.body.contratos_remetente_email || cfg.contratos_remetente_email || user;
        const destino = req.body.destino_teste || req.body.destino;

        if (!host || !user) {
            return res.status(400).json({ error: 'Host e usuário SMTP são obrigatórios para testar.' });
        }
        if (!pass || String(pass).trim() === '') {
            return res.status(400).json({ error: 'Informe a Senha / App Password do servidor SMTP de Contratos.' });
        }

        const transporter = nodemailer.createTransport({
            host,
            port: parseInt(port, 10) || 587,
            secure: secure === '1' || secure === true || parseInt(port, 10) === 465,
            auth: { user, pass }
        });

        await transporter.verify();

        if (destino) {
            await transporter.sendMail({
                from: `"${remetenteNome}" <${remetenteEmail}>`,
                to: destino,
                subject: '[AssetCare Contratos] Teste de Conexão SMTP',
                text: 'Olá! Este é um e-mail de teste da configuração SMTP exclusiva do módulo de Contratos do AssetCare.'
            });
        }

        res.json({ message: 'Conexão SMTP de Contratos validada com sucesso!' + (destino ? ` E-mail enviado para ${destino}.` : '') });
    } catch (err) {
        res.status(500).json({ error: 'Falha no teste SMTP de Contratos: ' + err.message });
    }
});

// Buscar contrato específico por ID
app.get('/api/contratos/:id', (req, res) => {
    const { id } = req.params;
    const query = `
        SELECT C.*, CL.nome_empresa, CL.unidade, CL.cidade_uf, CL.cnpj, CL.contato_nome, CL.contato_telefone, CL.contato_email
        FROM CONTRATOS C
        LEFT JOIN CLIENTES CL ON C.id_cliente = CL.id_cliente
        WHERE C.id_contrato = ?
    `;
    db.get(query, [id], (err, contrato) => {
        if (err) return res.status(500).json({ error: "Erro ao buscar contrato: " + err.message });
        if (!contrato) return res.status(404).json({ error: "Contrato não encontrado." });
        res.json(contrato);
    });
});

// Atualizar contrato completo
app.put('/api/contratos/:id', (req, res) => {
    const { id } = req.params;
    const {
        duracao_meses, valor_mensal, moeda, dia_venc, prazo_analise,
        data_inicio, status, dados_json, ativos
    } = req.body;

    db.get('SELECT * FROM CONTRATOS WHERE id_contrato = ?', [id], (err, row) => {
        if (err || !row) return res.status(404).json({ error: "Contrato não encontrado." });

        let duracao = parseInt(duracao_meses) || row.duracao_meses || 24;
        let dInicio = data_inicio || row.data_inicio;
        let dRenov = row.data_renovacao;
        if (dInicio) {
            const dt = new Date(dInicio);
            if (!isNaN(dt.getTime())) {
                dt.setMonth(dt.getMonth() + duracao);
                dRenov = dt.toISOString().split('T')[0];
            }
        }

        const vMensal = valor_mensal !== undefined ? parseFloat(valor_mensal) : row.valor_mensal;
        const cMoeda = moeda || row.moeda || 'USD';
        const dVenc = dia_venc !== undefined ? parseInt(dia_venc) : (row.dia_venc || 10);
        const pAnalise = prazo_analise !== undefined ? parseInt(prazo_analise) : (row.prazo_analise || 5);
        const st = status || row.status || 'Em Simulação';
        const dJson = dados_json !== undefined ? (typeof dados_json === 'object' ? JSON.stringify(dados_json) : dados_json) : row.dados_json;
        const numAtivos = Array.isArray(ativos) ? ativos.length : row.numero_ativos;

        const updateSql = `
            UPDATE CONTRATOS 
            SET duracao_meses = ?, data_inicio = ?, data_renovacao = ?, valor_mensal = ?,
                moeda = ?, dia_venc = ?, prazo_analise = ?, status = ?, dados_json = ?, numero_ativos = ?
            WHERE id_contrato = ?
        `;

        db.run(updateSql, [duracao, dInicio, dRenov, vMensal, cMoeda, dVenc, pAnalise, st, dJson, numAtivos, id], function(err) {
            if (err) return res.status(500).json({ error: "Erro ao atualizar contrato: " + err.message });

            if (Array.isArray(ativos)) {
                db.serialize(() => {
                    db.run('DELETE FROM ATIVOS_CONTRATO WHERE id_contrato = ?', [id], () => {
                        if (ativos.length === 0) {
                            return res.json({ message: "Contrato atualizado com sucesso.", id_contrato: id, status: st });
                        }
                        const stmt = db.prepare(`
                            INSERT INTO ATIVOS_CONTRATO (
                                id_contrato, tag, descricao, duracao_meses, tipo_ativo, modalidade, sla, preditivo,
                                mensalidade_bruta, onboarding, fabricante, modelo, valor_estimado, id_instalado
                            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        `);
                        ativos.forEach(a => {
                            stmt.run(
                                id, a.tag || '', a.descricao || '', duracao, a.tipo_ativo || 'OUTROS',
                                a.modalidade || 'ESSENTIAL', a.sla || 'PADRÃO', a.preditivo || 'Não',
                                a.mensalidade_bruta || 0, a.onboarding || 0, a.fabricante || '',
                                a.modelo || '', a.valor_estimado || 0, a.id_instalado || null
                            );
                        });
                        stmt.finalize(() => {
                            res.json({ message: "Contrato e ativos atualizados com sucesso.", id_contrato: id, status: st });
                        });
                    });
                });
            } else {
                res.json({ message: "Contrato atualizado com sucesso.", id_contrato: id, status: st });
            }
        });
    });
});

// Listar contratos (filtrado por cliente se informado)
app.get('/api/contratos', (req, res) => {
    const { id_cliente } = req.query;
    let query = `
        SELECT C.*, CL.nome_empresa, CL.unidade, CL.cidade_uf, CL.contato_email, CL.contato_nome,
               (SELECT COUNT(*) FROM CONTRATO_REVISOES R WHERE R.id_contrato = C.id_contrato) AS total_revisoes,
               (SELECT COUNT(*) FROM CONTRATO_HISTORICO_ACOES H WHERE H.id_contrato = C.id_contrato) AS total_acoes
        FROM CONTRATOS C
        LEFT JOIN CLIENTES CL ON C.id_cliente = CL.id_cliente
    `;
    let params = [];
    if (id_cliente) {
        query += ` WHERE C.id_cliente = ?`;
        params = [id_cliente];
    }
    query += ` ORDER BY C.id_contrato DESC`;

    db.all(query, params, (err, rows) => {
        if (err) return res.status(500).json({ error: "Erro ao buscar contratos." });
        res.json(rows);
    });
});

// ─── Fluxo de Revisões, Aprovação por E-mail, Assinatura e Cancelamento ─────

const uploadContrato = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: IS_VERCEL ? 4.5 * 1024 * 1024 : 20 * 1024 * 1024 }
});

async function salvarArquivoContrato(buffer, nomeArquivo, mimetype, idContrato) {
    const safeFile = nomeArquivo.replace(/[^a-zA-Z0-9._-]/g, '_');
    if (USE_BLOB) {
        return await salvarArquivoBlob(
            { buffer, originalname: safeFile, fieldname: 'contrato', mimetype: mimetype || 'application/pdf' },
            `contratos/contrato_${idContrato}`
        );
    }
    const dir = path.join(__dirname, 'DATA', 'contratos', `contrato_${idContrato}`);
    fs.mkdirSync(dir, { recursive: true });
    const fullPath = path.join(dir, safeFile);
    fs.writeFileSync(fullPath, buffer);
    return `/DATA/contratos/contrato_${idContrato}/${safeFile}`;
}

function getClientIp(req) {
    const fwd = req.headers['x-forwarded-for'];
    if (fwd) return String(fwd).split(',')[0].trim();
    return req.socket?.remoteAddress || req.ip || 'desconhecido';
}

function gerarHtmlEmailAprovacao({ contrato, cliente, codigoRevisao, linkAprovacao, mensagemEnvio, solicitadoPor, dataFormatada }) {
    const valorFormatado = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: contrato.moeda || 'USD' }).format(Number(contrato.valor_mensal) || 0);
    const msgBloco = mensagemEnvio
        ? `<div style="background:#f8fafc;border-left:4px solid #2563eb;padding:12px 16px;margin:18px 0;border-radius:4px;color:#334155;font-size:14px;"><strong>Mensagem da equipe AssetCare:</strong><br/>${String(mensagemEnvio).replace(/</g, '&lt;').replace(/\n/g, '<br/>')}</div>`
        : '';

    return `<!DOCTYPE html>
<html lang="pt-BR">
<head><meta charset="UTF-8"><title>Aprovação de Contrato ${contrato.codigo_contrato} (${codigoRevisao})</title></head>
<body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;color:#1e293b;">
  <div style="max-width:640px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e2e8f0;">
    <div style="background:#0f172a;color:#ffffff;padding:24px 28px;">
      <div style="font-size:12px;letter-spacing:1px;text-transform:uppercase;color:#38bdf8;font-weight:bold;">AssetCare • Solicitação de Aprovação</div>
      <h1 style="margin:8px 0 0;font-size:20px;">Contrato ${contrato.codigo_contrato} — ${codigoRevisao}</h1>
    </div>
    <div style="padding:28px;">
      <p style="margin-top:0;font-size:15px;">Olá, <strong>${cliente.contato_nome || cliente.nome_empresa || 'Cliente'}</strong>,</p>
      <p style="font-size:14px;line-height:1.6;color:#475569;">
        Enviamos em anexo o documento PDF referente à revisão <strong>${codigoRevisao}</strong> do contrato <strong>${contrato.codigo_contrato}</strong> para sua leitura e validação.
      </p>
      <table style="width:100%;border-collapse:collapse;margin:18px 0;font-size:13px;background:#f8fafc;border-radius:8px;">
        <tr><td style="padding:10px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Código do Contrato</td><td style="padding:10px 14px;font-weight:bold;border-bottom:1px solid #e2e8f0;">${contrato.codigo_contrato} (${codigoRevisao})</td></tr>
        <tr><td style="padding:10px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Empresa</td><td style="padding:10px 14px;font-weight:bold;border-bottom:1px solid #e2e8f0;">${cliente.nome_empresa || '—'}</td></tr>
        <tr><td style="padding:10px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Ativos Cobertos</td><td style="padding:10px 14px;font-weight:bold;border-bottom:1px solid #e2e8f0;">${contrato.numero_ativos || 0}</td></tr>
        <tr><td style="padding:10px 14px;color:#64748b;border-bottom:1px solid #e2e8f0;">Valor Mensal</td><td style="padding:10px 14px;font-weight:bold;border-bottom:1px solid #e2e8f0;">${valorFormatado}</td></tr>
        <tr><td style="padding:10px 14px;color:#64748b;">Solicitado por</td><td style="padding:10px 14px;">${solicitadoPor} em ${dataFormatada}</td></tr>
      </table>
      ${msgBloco}
      <p style="font-size:14px;line-height:1.6;color:#475569;">
        Acesse a página exclusiva abaixo para ler o documento completo e escolher uma das opções: <strong>Aprovar</strong>, <strong>Assinar</strong> (eletronicamente ou anexando o contrato digitalizado) ou <strong>Solicitar Revisão</strong>:
      </p>
      <div style="text-align:center;margin:28px 0;">
        <a href="${linkAprovacao}" style="display:inline-block;background:#2563eb;color:#ffffff;text-decoration:none;font-weight:bold;padding:14px 28px;border-radius:8px;font-size:15px;">
          Abrir Contrato e Responder (${codigoRevisao})
        </a>
      </div>
      <p style="font-size:12px;color:#94a3b8;word-break:break-all;">
        Caso o botão não funcione, copie e cole este link no navegador:<br/>
        <a href="${linkAprovacao}" style="color:#2563eb;">${linkAprovacao}</a>
      </p>
    </div>
    <div style="background:#f8fafc;padding:16px 28px;font-size:12px;color:#64748b;border-top:1px solid #e2e8f0;">
      Rastreio automático AssetCare • Todas as revisões e ações são registradas com data, hora e histórico imutável.
    </div>
  </div>
</body>
</html>`;
}

// Solicitar Aprovação ao Cliente (gera REV00, REV01..., congela PDF e dispara e-mail)
app.post('/api/contratos/:id/solicitar-aprovacao', uploadContrato.single('pdf'), async (req, res) => {
    const idContrato = req.params.id;
    const { email_destinatario, mensagem_envio, solicitado_por } = req.body || {};

    if (!req.file || !req.file.buffer) {
        return res.status(400).json({ error: 'O arquivo PDF do contrato é obrigatório para solicitar aprovação.' });
    }

    try {
        const contrato = await new Promise((resolve, reject) => {
            db.get(
                `SELECT C.*, CL.nome_empresa, CL.unidade, CL.cidade_uf, CL.cnpj, CL.contato_nome, CL.contato_telefone, CL.contato_email
                 FROM CONTRATOS C
                 LEFT JOIN CLIENTES CL ON C.id_cliente = CL.id_cliente
                 WHERE C.id_contrato = ?`,
                [idContrato],
                (err, row) => err ? reject(err) : resolve(row)
            );
        });

        if (!contrato) return res.status(404).json({ error: 'Contrato não encontrado.' });
        if (contrato.status === 'Cancelado') {
            return res.status(400).json({ error: 'Contratos cancelados não podem ser enviados para aprovação.' });
        }

        const destinatario = (email_destinatario || contrato.contato_email || '').trim();
        if (!destinatario) {
            return res.status(400).json({ error: 'Informe um e-mail de destinatário válido.' });
        }

        const ativos = await new Promise((resolve, reject) => {
            db.all(`SELECT * FROM ATIVOS_CONTRATO WHERE id_contrato = ?`, [idContrato], (err, rows) => err ? reject(err) : resolve(rows || []));
        });

        const revRow = await new Promise((resolve, reject) => {
            db.get(`SELECT MAX(numero_revisao) AS max_rev FROM CONTRATO_REVISOES WHERE id_contrato = ?`, [idContrato], (err, row) => err ? reject(err) : resolve(row));
        });

        const nextRevNum = (revRow && revRow.max_rev !== null && revRow.max_rev !== undefined) ? (Number(revRow.max_rev) + 1) : 0;
        const codigoRevisao = `REV${String(nextRevNum).padStart(2, '0')}`;
        const tokenAcesso = crypto.randomBytes(32).toString('hex');
        const agoraIso = new Date().toISOString();
        const dataFormatada = new Date(agoraIso).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' });
        const autor = (solicitado_por || 'Administrador').trim();

        const safeCod = String(contrato.codigo_contrato || `contrato_${idContrato}`).replace(/[^a-zA-Z0-9_-]/g, '_');
        const nomePdf = `${safeCod}_${codigoRevisao}_${Date.now()}.pdf`;
        const pdfUrl = await salvarArquivoContrato(req.file.buffer, nomePdf, 'application/pdf', idContrato);

        const cfg = await carregarConfigSmtpContratos();
        const isSimulado = cfg.contratos_modo_simulado !== '0';

        const baseUrl = (cfg.contratos_url_base && cfg.contratos_url_base.trim())
            ? cfg.contratos_url_base.trim().replace(/\/+$/, '')
            : `${req.protocol}://${req.get('host')}`;
        const linkAprovacao = `${baseUrl}/aprovacao-contrato.html?token=${tokenAcesso}`;

        const htmlEmail = gerarHtmlEmailAprovacao({
            contrato,
            cliente: contrato,
            codigoRevisao,
            linkAprovacao,
            mensagemEnvio: mensagem_envio || '',
            solicitadoPor: autor,
            dataFormatada
        });

        let emailHtmlUrl = null;
        let modoEnvio = isSimulado ? 'SIMULADO' : 'SMTP';

        if (isSimulado) {
            const htmlFile = `email_${safeCod}_${codigoRevisao}_${Date.now()}.html`;
            emailHtmlUrl = await salvarArquivoContrato(Buffer.from(htmlEmail, 'utf-8'), htmlFile, 'text/html', idContrato);
        } else {
            if (!cfg.contratos_smtp_host || !cfg.contratos_smtp_user || !cfg.contratos_smtp_pass) {
                return res.status(400).json({
                    error: 'Configuração SMTP exclusiva de Contratos incompleta. Configure em "Config. SMTP Contratos" ou ative o Modo Simulado.'
                });
            }
            const transporter = nodemailer.createTransport({
                host: cfg.contratos_smtp_host,
                port: parseInt(cfg.contratos_smtp_port, 10) || 587,
                secure: cfg.contratos_smtp_secure === '1' || parseInt(cfg.contratos_smtp_port, 10) === 465,
                auth: {
                    user: cfg.contratos_smtp_user,
                    pass: cfg.contratos_smtp_pass
                }
            });

            const remetenteNome = cfg.contratos_remetente_nome || 'AssetCare Contratos';
            const remetenteEmail = cfg.contratos_remetente_email || cfg.contratos_smtp_user;
            const destinoFinal = (cfg.contratos_email_redirecionamento && cfg.contratos_email_redirecionamento.trim())
                ? cfg.contratos_email_redirecionamento.trim()
                : destinatario;

            await transporter.sendMail({
                from: `"${remetenteNome}" <${remetenteEmail}>`,
                to: destinoFinal,
                subject: `[AssetCare] Aprovação de Contrato ${contrato.codigo_contrato} (${codigoRevisao})`,
                html: htmlEmail,
                attachments: [
                    {
                        filename: `${safeCod}_${codigoRevisao}.pdf`,
                        content: req.file.buffer,
                        contentType: 'application/pdf'
                    }
                ]
            });
        }

        const snapshot = JSON.stringify({
            contrato: {
                id_contrato: contrato.id_contrato,
                codigo_contrato: contrato.codigo_contrato,
                data_inicio: contrato.data_inicio,
                data_renovacao: contrato.data_renovacao,
                numero_ativos: contrato.numero_ativos,
                valor_mensal: contrato.valor_mensal,
                duracao_meses: contrato.duracao_meses,
                moeda: contrato.moeda || 'USD',
                nome_empresa: contrato.nome_empresa,
                unidade: contrato.unidade,
                cidade_uf: contrato.cidade_uf
            },
            ativos
        });

        const idRevisao = await new Promise((resolve, reject) => {
            db.run(
                `INSERT INTO CONTRATO_REVISOES
                 (id_contrato, codigo_revisao, numero_revisao, token_acesso, status_revisao, email_destinatario, mensagem_envio, solicitado_por, data_solicitacao, pdf_url, snapshot_json, modo_envio, email_html_url)
                 VALUES (?, ?, ?, ?, 'Enviado', ?, ?, ?, ?, ?, ?, ?, ?)`,
                [idContrato, codigoRevisao, nextRevNum, tokenAcesso, destinatario, mensagem_envio || '', autor, agoraIso, pdfUrl, snapshot, modoEnvio, emailHtmlUrl],
                function(err) { err ? reject(err) : resolve(this.lastID); }
            );
        });

        await new Promise((resolve, reject) => {
            db.run(
                `INSERT INTO CONTRATO_HISTORICO_ACOES
                 (id_contrato, id_revisao, codigo_revisao, tipo_acao, realizado_por, observacoes, ip_origem, data_hora)
                 VALUES (?, ?, ?, 'SOLICITACAO_ENVIADA', ?, ?, ?, ?)`,
                [
                    idContrato,
                    idRevisao,
                    codigoRevisao,
                    autor,
                    `Enviado para ${destinatario} (${modoEnvio})${mensagem_envio ? ' — ' + mensagem_envio : ''}`,
                    getClientIp(req),
                    agoraIso
                ],
                (err) => err ? reject(err) : resolve()
            );
        });

        await new Promise((resolve, reject) => {
            db.run(
                `UPDATE CONTRATOS SET status = 'Solicitado', revisao_atual = ? WHERE id_contrato = ?`,
                [nextRevNum, idContrato],
                (err) => err ? reject(err) : resolve()
            );
        });

        res.status(201).json({
            message: isSimulado
                ? `Revisão ${codigoRevisao} registrada em Modo Simulado (PDF congelado e link de aprovação gerados).`
                : `Revisão ${codigoRevisao} enviada com sucesso para ${destinatario} com PDF anexo!`,
            id_revisao: idRevisao,
            codigo_revisao: codigoRevisao,
            token_acesso: tokenAcesso,
            link_aprovacao: linkAprovacao,
            pdf_url: pdfUrl,
            email_html_url: emailHtmlUrl,
            modo_envio: modoEnvio
        });
    } catch (err) {
        console.error('Erro ao solicitar aprovação:', err);
        res.status(500).json({ error: 'Erro ao solicitar aprovação do contrato: ' + err.message });
    }
});

// Histórico completo e imutável de revisões e ações do contrato
app.get('/api/contratos/:id/historico', (req, res) => {
    const idContrato = req.params.id;
    db.all(
        `SELECT * FROM CONTRATO_REVISOES WHERE id_contrato = ? ORDER BY numero_revisao DESC`,
        [idContrato],
        (errRev, revisoes) => {
            if (errRev) return res.status(500).json({ error: 'Erro ao carregar revisões.' });
            db.all(
                `SELECT * FROM CONTRATO_HISTORICO_ACOES WHERE id_contrato = ? ORDER BY id_acao DESC`,
                [idContrato],
                (errAcoes, acoes) => {
                    if (errAcoes) return res.status(500).json({ error: 'Erro ao carregar histórico de ações.' });
                    res.json({
                        revisoes: revisoes || [],
                        acoes: acoes || []
                    });
                }
            );
        }
    );
});

// Arquivar / Cancelar Contrato (somente Administrador — nunca exclui fisicamente)
app.post('/api/contratos/:id/cancelar', (req, res) => {
    const idContrato = req.params.id;
    const { realizado_por, nivel_acesso, motivo } = req.body || {};

    if (nivel_acesso !== 'Administrador') {
        return res.status(403).json({ error: 'Apenas Administradores podem arquivar ou cancelar um contrato.' });
    }

    const agoraIso = new Date().toISOString();
    db.get(`SELECT id_contrato, status, revisao_atual FROM CONTRATOS WHERE id_contrato = ?`, [idContrato], (err, contrato) => {
        if (err) return res.status(500).json({ error: 'Erro ao consultar contrato.' });
        if (!contrato) return res.status(404).json({ error: 'Contrato não encontrado.' });

        const codRev = (contrato.revisao_atual !== null && contrato.revisao_atual >= 0)
            ? `REV${String(contrato.revisao_atual).padStart(2, '0')}`
            : 'SIMULAÇÃO';

        db.run(`UPDATE CONTRATOS SET status = 'Cancelado' WHERE id_contrato = ?`, [idContrato], (errUpd) => {
            if (errUpd) return res.status(500).json({ error: 'Erro ao cancelar contrato.' });

            db.run(
                `INSERT INTO CONTRATO_HISTORICO_ACOES
                 (id_contrato, codigo_revisao, tipo_acao, realizado_por, observacoes, ip_origem, data_hora)
                 VALUES (?, ?, 'CANCELADO', ?, ?, ?, ?)`,
                [
                    idContrato,
                    codRev,
                    realizado_por || 'Administrador',
                    motivo || 'Contrato arquivado/cancelado pelo administrador.',
                    getClientIp(req),
                    agoraIso
                ],
                (errLog) => {
                    if (errLog) console.error('Erro ao registrar cancelamento:', errLog.message);
                    res.json({ message: 'Contrato arquivado/cancelado com sucesso. Todo o histórico foi preservado.', status: 'Cancelado' });
                }
            );
        });
    });
});

// Bloqueio permanente de exclusão física para garantir rastreabilidade
app.delete('/api/contratos/:id', (req, res) => {
    return res.status(403).json({
        error: 'Contratos e termos revisados não podem ser excluídos fisicamente por política de rastreio. Utilize o cancelamento administrativo.'
    });
});

// ─── Endpoints Públicos da Página do Cliente (por Token Único) ──────────────

app.get('/api/aprovacao/:token', (req, res) => {
    const { token } = req.params;
    db.get(
        `SELECT R.*, C.codigo_contrato, C.status AS contrato_status, C.revisao_atual,
                CL.nome_empresa, CL.unidade, CL.cidade_uf, CL.contato_nome, CL.contato_email
         FROM CONTRATO_REVISOES R
         INNER JOIN CONTRATOS C ON R.id_contrato = C.id_contrato
         LEFT JOIN CLIENTES CL ON C.id_cliente = CL.id_cliente
         WHERE R.token_acesso = ?`,
        [token],
        (err, rev) => {
            if (err) return res.status(500).json({ error: 'Erro ao consultar token de aprovação.' });
            if (!rev) return res.status(404).json({ error: 'Link de aprovação inválido ou não encontrado.' });

            db.all(
                `SELECT id_acao, codigo_revisao, tipo_acao, realizado_por, cargo_documento, observacoes, arquivo_assinado_url, data_hora
                 FROM CONTRATO_HISTORICO_ACOES
                 WHERE id_contrato = ?
                 ORDER BY id_acao DESC`,
                [rev.id_contrato],
                (errHist, historico) => {
                    if (errHist) return res.status(500).json({ error: 'Erro ao carregar histórico.' });
                    let snapshot = null;
                    try { snapshot = rev.snapshot_json ? JSON.parse(rev.snapshot_json) : null; } catch (_) {}

                    const isRevisaoAtual = Number(rev.numero_revisao) === Number(rev.revisao_atual);
                    const contratoCancelado = rev.contrato_status === 'Cancelado';

                    res.json({
                        revisao: {
                            id_revisao: rev.id_revisao,
                            id_contrato: rev.id_contrato,
                            codigo_contrato: rev.codigo_contrato,
                            codigo_revisao: rev.codigo_revisao,
                            numero_revisao: rev.numero_revisao,
                            status_revisao: rev.status_revisao,
                            contrato_status: rev.contrato_status,
                            email_destinatario: rev.email_destinatario,
                            mensagem_envio: rev.mensagem_envio,
                            solicitado_por: rev.solicitado_por,
                            data_solicitacao: rev.data_solicitacao,
                            pdf_url: rev.pdf_url,
                            nome_empresa: rev.nome_empresa,
                            unidade: rev.unidade,
                            cidade_uf: rev.cidade_uf,
                            contato_nome: rev.contato_nome,
                            is_revisao_atual: isRevisaoAtual,
                            contrato_cancelado: contratoCancelado
                        },
                        snapshot,
                        historico: historico || []
                    });
                }
            );
        }
    );
});

app.post('/api/aprovacao/:token/aprovar', (req, res) => {
    const { token } = req.params;
    const { realizado_por, cargo_documento, observacoes } = req.body || {};

    if (!realizado_por || !String(realizado_por).trim()) {
        return res.status(400).json({ error: 'Informe o nome completo de quem está aprovando.' });
    }

    db.get(
        `SELECT R.*, C.status AS contrato_status, C.revisao_atual
         FROM CONTRATO_REVISOES R
         INNER JOIN CONTRATOS C ON R.id_contrato = C.id_contrato
         WHERE R.token_acesso = ?`,
        [token],
        (err, rev) => {
            if (err) return res.status(500).json({ error: 'Erro ao validar aprovação.' });
            if (!rev) return res.status(404).json({ error: 'Link de aprovação inválido.' });
            if (rev.contrato_status === 'Cancelado') return res.status(400).json({ error: 'Este contrato foi cancelado.' });
            if (Number(rev.numero_revisao) !== Number(rev.revisao_atual)) {
                return res.status(400).json({ error: 'Esta revisão já foi substituída por uma versão mais recente.' });
            }
            if (rev.status_revisao !== 'Enviado') {
                return res.status(400).json({ error: `Esta revisão está em status "${rev.status_revisao}" e não pode ser aprovada novamente.` });
            }

            const agoraIso = new Date().toISOString();
            db.serialize(() => {
                db.run(`UPDATE CONTRATO_REVISOES SET status_revisao = 'Aprovado' WHERE id_revisao = ?`, [rev.id_revisao]);
                db.run(`UPDATE CONTRATOS SET status = 'Aprovado' WHERE id_contrato = ?`, [rev.id_contrato]);
                db.run(
                    `INSERT INTO CONTRATO_HISTORICO_ACOES
                     (id_contrato, id_revisao, codigo_revisao, tipo_acao, realizado_por, cargo_documento, observacoes, ip_origem, data_hora)
                     VALUES (?, ?, ?, 'APROVADO', ?, ?, ?, ?, ?)`,
                    [
                        rev.id_contrato,
                        rev.id_revisao,
                        rev.codigo_revisao,
                        String(realizado_por).trim(),
                        String(cargo_documento || '').trim(),
                        String(observacoes || 'Termos comerciais aprovados pelo cliente.').trim(),
                        getClientIp(req),
                        agoraIso
                    ],
                    (errLog) => {
                        if (errLog) return res.status(500).json({ error: 'Erro ao registrar aprovação.' });
                        res.json({
                            message: `Contrato aprovado na revisão ${rev.codigo_revisao}! Agora você pode prosseguir para a assinatura.`,
                            status_revisao: 'Aprovado'
                        });
                    }
                );
            });
        }
    );
});

app.post('/api/aprovacao/:token/assinar', uploadContrato.single('arquivo_assinado'), async (req, res) => {
    const { token } = req.params;
    const { realizado_por, cargo_documento, assinatura_base64, observacoes } = req.body || {};

    if (!realizado_por || !String(realizado_por).trim()) {
        return res.status(400).json({ error: 'Informe o nome completo do signatário.' });
    }
    if (!assinatura_base64 && !req.file) {
        return res.status(400).json({ error: 'Realize a assinatura eletrônica no quadro ou anexe o documento assinado e digitalizado.' });
    }

    try {
        const rev = await new Promise((resolve, reject) => {
            db.get(
                `SELECT R.*, C.codigo_contrato, C.status AS contrato_status, C.revisao_atual
                 FROM CONTRATO_REVISOES R
                 INNER JOIN CONTRATOS C ON R.id_contrato = C.id_contrato
                 WHERE R.token_acesso = ?`,
                [token],
                (err, row) => err ? reject(err) : resolve(row)
            );
        });

        if (!rev) return res.status(404).json({ error: 'Link de aprovação inválido.' });
        if (rev.contrato_status === 'Cancelado') return res.status(400).json({ error: 'Este contrato foi cancelado.' });
        if (Number(rev.numero_revisao) !== Number(rev.revisao_atual)) {
            return res.status(400).json({ error: 'Esta revisão já foi substituída por uma versão mais recente.' });
        }
        if (rev.status_revisao !== 'Aprovado') {
            return res.status(400).json({ error: 'Aprove os termos comerciais antes de assinar o contrato.' });
        }

        let arquivoAssinadoUrl = null;
        if (req.file && req.file.buffer) {
            const ext = path.extname(req.file.originalname || '.pdf') || '.pdf';
            const safeCod = String(rev.codigo_contrato || `contrato_${rev.id_contrato}`).replace(/[^a-zA-Z0-9_-]/g, '_');
            const nomeArquivo = `${safeCod}_${rev.codigo_revisao}_ASSINADO_${Date.now()}${ext}`;
            arquivoAssinadoUrl = await salvarArquivoContrato(req.file.buffer, nomeArquivo, req.file.mimetype, rev.id_contrato);
        }

        const agoraIso = new Date().toISOString();

        await new Promise((resolve, reject) => {
            db.serialize(() => {
                db.run(`UPDATE CONTRATO_REVISOES SET status_revisao = 'Assinado' WHERE id_revisao = ?`, [rev.id_revisao]);
                db.run(`UPDATE CONTRATOS SET status = 'Ativo' WHERE id_contrato = ?`, [rev.id_contrato]);
                db.run(
                    `UPDATE CLIENTE_ATIVOS_INSTALADOS
                     SET coberto = 1,
                         contrato_cobertura = (SELECT codigo_contrato FROM CONTRATOS WHERE id_contrato = ?)
                     WHERE id_instalado IN (SELECT id_instalado FROM ATIVOS_CONTRATO WHERE id_contrato = ? AND id_instalado IS NOT NULL)`,
                    [rev.id_contrato, rev.id_contrato]
                );
                db.run(
                    `INSERT INTO CONTRATO_HISTORICO_ACOES
                     (id_contrato, id_revisao, codigo_revisao, tipo_acao, realizado_por, cargo_documento, observacoes, assinatura_base64, arquivo_assinado_url, ip_origem, data_hora)
                     VALUES (?, ?, ?, 'ASSINADO', ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        rev.id_contrato,
                        rev.id_revisao,
                        rev.codigo_revisao,
                        String(realizado_por).trim(),
                        String(cargo_documento || '').trim(),
                        String(observacoes || (arquivoAssinadoUrl ? 'Contrato assinado e documento digitalizado anexado.' : 'Contrato assinado eletronicamente.')).trim(),
                        assinatura_base64 || null,
                        arquivoAssinadoUrl,
                        getClientIp(req),
                        agoraIso
                    ],
                    (errLog) => errLog ? reject(errLog) : resolve()
                );
            });
        });

        res.json({
            message: `Contrato assinado e ativado com sucesso (${rev.codigo_revisao})!`,
            status_revisao: 'Assinado',
            arquivo_assinado_url: arquivoAssinadoUrl
        });
    } catch (err) {
        console.error('Erro ao assinar contrato:', err);
        res.status(500).json({ error: 'Erro ao registrar assinatura: ' + err.message });
    }
});

app.post('/api/aprovacao/:token/solicitar-revisao', (req, res) => {
    const { token } = req.params;
    const { realizado_por, cargo_documento, observacoes } = req.body || {};

    if (!realizado_por || !String(realizado_por).trim()) {
        return res.status(400).json({ error: 'Informe seu nome para registrar a solicitação de revisão.' });
    }
    if (!observacoes || !String(observacoes).trim()) {
        return res.status(400).json({ error: 'Descreva o que deseja modificar, alterar ou inserir no contrato.' });
    }

    db.get(
        `SELECT R.*, C.status AS contrato_status, C.revisao_atual
         FROM CONTRATO_REVISOES R
         INNER JOIN CONTRATOS C ON R.id_contrato = C.id_contrato
         WHERE R.token_acesso = ?`,
        [token],
        (err, rev) => {
            if (err) return res.status(500).json({ error: 'Erro ao consultar revisão.' });
            if (!rev) return res.status(404).json({ error: 'Link de aprovação inválido.' });
            if (rev.contrato_status === 'Cancelado') return res.status(400).json({ error: 'Este contrato foi cancelado.' });
            if (Number(rev.numero_revisao) !== Number(rev.revisao_atual)) {
                return res.status(400).json({ error: 'Esta revisão já foi substituída por uma versão mais recente.' });
            }
            if (rev.status_revisao === 'Assinado' || rev.status_revisao === 'Revisão Solicitada') {
                return res.status(400).json({ error: `Esta revisão já foi finalizada com status "${rev.status_revisao}".` });
            }

            const agoraIso = new Date().toISOString();
            const obsLimpa = String(observacoes).trim();

            db.serialize(() => {
                db.run(`UPDATE CONTRATO_REVISOES SET status_revisao = 'Revisão Solicitada' WHERE id_revisao = ?`, [rev.id_revisao]);
                db.run(
                    `UPDATE CONTRATOS SET status = 'Em Simulação', motivo_recusa = ? WHERE id_contrato = ?`,
                    [`[${rev.codigo_revisao}] ${obsLimpa}`, rev.id_contrato]
                );
                db.run(
                    `INSERT INTO CONTRATO_HISTORICO_ACOES
                     (id_contrato, id_revisao, codigo_revisao, tipo_acao, realizado_por, cargo_documento, observacoes, ip_origem, data_hora)
                     VALUES (?, ?, ?, 'REVISAO_SOLICITADA', ?, ?, ?, ?, ?)`,
                    [
                        rev.id_contrato,
                        rev.id_revisao,
                        rev.codigo_revisao,
                        String(realizado_por).trim(),
                        String(cargo_documento || '').trim(),
                        obsLimpa,
                        getClientIp(req),
                        agoraIso
                    ],
                    (errLog) => {
                        if (errLog) return res.status(500).json({ error: 'Erro ao registrar solicitação de revisão.' });
                        res.json({
                            message: `Solicitação de revisão registrada na ${rev.codigo_revisao}! A equipe AssetCare receberá seus ajustes para preparar a próxima revisão.`,
                            status_revisao: 'Revisão Solicitada'
                        });
                    }
                );
            });
        }
    );
});

// ─── Endpoints de Viabilidade Financeira (Custos Fixos) ─────────────────────

app.get('/api/viabilidade/:id_cliente', (req, res) => {
    const { id_cliente } = req.params;
    db.get(`SELECT * FROM CUSTOS_FIXOS_CLIENTE WHERE id_cliente = ?`, [id_cliente], (err, row) => {
        if (err) return res.status(500).json({ error: "Erro ao buscar custos fixos." });
        
        // Se o cliente ainda não tem custos salvos, retorna os defaults de fábrica
        if (!row) {
            return res.json({
                salario_tecnico: 8500.00,
                qtd_tecnicos: 1,
                salario_analista: 7000.00,
                software_gestao: 1500.00,
                veiculo_logistica: 2800.00,
                ferramental: 600.00,
                reserva_falha: 2000.00,
                overhead_mo: 0.10
            });
        }
        res.json(row);
    });
});

app.put('/api/viabilidade/:id_cliente', (req, res) => {
    const { id_cliente } = req.params;
    const { 
        salario_tecnico, qtd_tecnicos, salario_analista, 
        software_gestao, veiculo_logistica, ferramental, 
        reserva_falha, overhead_mo 
    } = req.body;

    const query = `
        INSERT INTO CUSTOS_FIXOS_CLIENTE (
            id_cliente, salario_tecnico, qtd_tecnicos, salario_analista, 
            software_gestao, veiculo_logistica, ferramental, reserva_falha, overhead_mo
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id_cliente) DO UPDATE SET 
            salario_tecnico=excluded.salario_tecnico,
            qtd_tecnicos=excluded.qtd_tecnicos,
            salario_analista=excluded.salario_analista,
            software_gestao=excluded.software_gestao,
            veiculo_logistica=excluded.veiculo_logistica,
            ferramental=excluded.ferramental,
            reserva_falha=excluded.reserva_falha,
            overhead_mo=excluded.overhead_mo
    `;

    db.run(query, [
        id_cliente, salario_tecnico, qtd_tecnicos, salario_analista, 
        software_gestao, veiculo_logistica, ferramental, reserva_falha, overhead_mo
    ], function(err) {
        if (err) return res.status(500).json({ error: "Erro ao atualizar os custos fixos.", details: err.message });
        res.json({ message: "Custos fixos atualizados com sucesso!" });
    });
});

// ─── Endpoints de Ativos Instalados da Unidade do Cliente ───────────────────

// Listar ativos instalados de um cliente (com cálculo dinâmico de cobertura contratual)
app.get('/api/clientes/:id_cliente/ativos-instalados', (req, res) => {
    const { id_cliente } = req.params;
    
    // 1. Buscar ativos sob contratos "Ativo"
    const contractAssetsQuery = `
        SELECT A.tipo_ativo, A.fabricante, A.modelo, A.tag, C.codigo_contrato
        FROM ATIVOS_CONTRATO A
        JOIN CONTRATOS C ON A.id_contrato = C.id_contrato
        WHERE C.id_cliente = ? AND C.status = 'Ativo'
    `;
    
    db.all(contractAssetsQuery, [id_cliente], (err, contractAssets) => {
        if (err) return res.status(500).json({ error: "Erro ao buscar ativos sob contrato.", details: err.message });

        // 2. Buscar ativos instalados do cliente (com a URL do datasheet caso anexado)
        db.all(`
            SELECT I.*, 
                   (SELECT caminho_arquivo FROM ONBOARDING_MIDIAS WHERE (id_ativo = I.id_instalado) AND tipo = 'datasheet' ORDER BY id_midia DESC LIMIT 1) AS datasheet_url
            FROM CLIENTE_ATIVOS_INSTALADOS I 
            WHERE I.id_cliente = ?
        `, [id_cliente], (err2, installedAssets) => {
            if (err2) return res.status(500).json({ error: "Erro ao buscar ativos instalados do cliente.", details: err2.message });

            // Mapeamento dinâmico de cobertura
            const mapped = installedAssets.map(inst => {
                const match = contractAssets.find(c => {
                    // Match por Tag / Part Number se fornecido
                    if (inst.order_number && c.tag && c.tag.toLowerCase().trim() === inst.order_number.toLowerCase().trim()) return true;
                    if (inst.resumo && c.tag && c.tag.toLowerCase().trim() === inst.resumo.toLowerCase().trim()) return true;
                    
                    // Match por tipo de ativo e fabricante
                    const sameType = (inst.grupo.toLowerCase() === 'motor' && c.tipo_ativo.toLowerCase().includes('motor')) ||
                                     (inst.grupo.toLowerCase() === 'inversor' && c.tipo_ativo.toLowerCase().includes('inversor')) ||
                                     (c.tipo_ativo.toLowerCase() === inst.grupo.toLowerCase()) ||
                                     (c.tipo_ativo.toLowerCase().includes(inst.grupo.toLowerCase()));
                    const sameFab = String(inst.fabricante).toLowerCase().trim() === String(c.fabricante).toLowerCase().trim();
                    return sameType && sameFab;
                });
                
                return {
                    ...inst,
                    coberto: match ? 1 : 0,
                    contrato_cobertura: match ? match.codigo_contrato : null
                };
            });

            res.json(mapped);
        });
    });
});

// Cadastrar novo ativo instalado (faz busca e autocadastro no estoque com quantidade 0 se não presente)
app.post('/api/ativos-instalados', (req, res) => {
    const {
        id_cliente, grupo, fabricante, tipo, resumo, quantidade,
        order_number, ativo_status, saude_percent, criticidade,
        redundante, downtime_custo_hora, descricao, valor_estimado
    } = req.body;

    if (!id_cliente || !grupo) {
        return res.status(400).json({ error: "id_cliente e grupo são obrigatórios." });
    }

    const query = `
        INSERT INTO CLIENTE_ATIVOS_INSTALADOS (
            id_cliente, grupo, fabricante, tipo, resumo, quantidade,
            order_number, ativo_status, saude_percent, criticidade,
            redundante, downtime_custo_hora, descricao, valor_estimado
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    db.run(query, [
        id_cliente, grupo, fabricante, tipo, resumo, quantidade || 1,
        order_number, ativo_status || 'Vigente', saude_percent, criticidade || 'Média',
        redundante || 0, downtime_custo_hora || 0.0, descricao, valor_estimado || 0.0
    ], function(err) {
        if (err) return res.status(500).json({ error: "Erro ao cadastrar ativo da unidade.", details: err.message });
        const lastID = this.lastID;

        // Auto check/create in ESTOQUE_ESTRATEGICO
        let tipoAtivoEstoque = grupo;
        if (grupo === 'Motor') {
            tipoAtivoEstoque = 'Motor Elétrico até 30 kW'; // Default
        } else if (grupo === 'Inversor') {
            tipoAtivoEstoque = 'Inversor de Frequencia';
        }

        const modeloEstoque = resumo || order_number || tipo || 'Geral';

        db.get(
            `SELECT * FROM ESTOQUE_ESTRATEGICO WHERE tipo_ativo = ? AND fabricante = ? AND (modelo = ? OR order_number = ?)`,
            [tipoAtivoEstoque, fabricante, modeloEstoque, order_number],
            (err2, row) => {
                if (!err2 && !row) {
                    gerarCodigoEstoque(tipoAtivoEstoque, (codigo) => {
                        const dataHoje = new Date().toISOString().split('T')[0];
                        db.run(
                            `INSERT INTO ESTOQUE_ESTRATEGICO (
                                codigo_estoque, tipo_ativo, quantidade, data_cadastro, fabricante, modelo, order_number, resumo, valor_estimado, descricao
                            ) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?)`,
                            [codigo, tipoAtivoEstoque, dataHoje, fabricante, modeloEstoque, order_number, resumo, valor_estimado, descricao],
                            (err3) => {
                                if (err3) console.error("Erro ao auto-criar estoque estratégico:", err3.message);
                            }
                        );
                    });
                }
            }
        );

        res.status(201).json({ message: "Ativo da unidade cadastrado.", id_instalado: lastID });
    });
});

// Atualizar ativo instalado
app.put('/api/ativos-instalados/:id', (req, res) => {
    const { id } = req.params;
    const {
        grupo, fabricante, tipo, resumo, quantidade, order_number,
        ativo_status, saude_percent, criticidade, redundante,
        downtime_custo_hora, descricao, valor_estimado
    } = req.body;

    const query = `
        UPDATE CLIENTE_ATIVOS_INSTALADOS SET
            grupo = ?, fabricante = ?, tipo = ?, resumo = ?, quantidade = ?,
            order_number = ?, ativo_status = ?, saude_percent = ?, criticidade = ?,
            redundante = ?, downtime_custo_hora = ?, descricao = ?, valor_estimado = ?
        WHERE id_instalado = ?
    `;

    db.run(query, [
        grupo, fabricante, tipo, resumo, quantidade, order_number,
        ativo_status, saude_percent, criticidade, redundante,
        downtime_custo_hora, descricao, valor_estimado, id
    ], function(err) {
        if (err) return res.status(500).json({ error: "Erro ao atualizar ativo da unidade.", details: err.message });
        res.json({ message: "Ativo da unidade atualizado com sucesso." });
    });
});

// Remover ativo instalado
app.delete('/api/ativos-instalados/:id', (req, res) => {
    const { id } = req.params;
    db.run(`DELETE FROM CLIENTE_ATIVOS_INSTALADOS WHERE id_instalado = ?`, [id], function(err) {
        if (err) return res.status(500).json({ error: "Erro ao excluir ativo da unidade." });
        res.json({ message: "Ativo da unidade removido." });
    });
});

// ─── Endpoints de Ativos do Contrato ────────────────────────────────────────

// Localiza item no Estoque Estratégico ou auto-cadastra com specs completas e quantidade 0
function localizarOuCadastrarItemEstoque(ativo, cb) {
    const tipo = (ativo.tipo_ativo || '').trim();
    const fabricante = (ativo.fabricante || '').trim();
    const modelo = (ativo.modelo || '').trim();
    let order_number = (ativo.order_number || '').trim();
    let descricaoInformada = (ativo.descricao || '').trim();
    const valorEstimado = parseFloat(ativo.valor_estimado) || null;
    const idInstalado = ativo.id_instalado ? parseInt(ativo.id_instalado) : null;

    function buscarNoEstoque(ordNum, fab, mod, tipoAtivo, done) {
        // 1º: Por order_number (se preenchido e não for vazio ou traço)
        if (ordNum && ordNum !== 'N/A' && ordNum !== '—' && ordNum !== '-') {
            db.get(
                `SELECT * FROM ESTOQUE_ESTRATEGICO WHERE order_number = ? OR modelo = ?`,
                [ordNum, ordNum],
                (err, row) => {
                    if (!err && row) return done(row);
                    buscarPorModelo(fab, mod, tipoAtivo, done);
                }
            );
        } else {
            buscarPorModelo(fab, mod, tipoAtivo, done);
        }
    }

    function buscarPorModelo(fab, mod, tipoAtivo, done) {
        if (!tipoAtivo) return done(null);
        if (fab && mod) {
            db.get(
                `SELECT * FROM ESTOQUE_ESTRATEGICO 
                 WHERE tipo_ativo = ? AND UPPER(TRIM(fabricante)) = UPPER(TRIM(?)) 
                   AND (UPPER(TRIM(modelo)) = UPPER(TRIM(?)) OR UPPER(TRIM(order_number)) = UPPER(TRIM(?)) OR UPPER(TRIM(resumo)) = UPPER(TRIM(?)))`,
                [tipoAtivo, fab, mod, mod, mod],
                (err, row) => {
                    if (!err && row) return done(row);
                    done(null);
                }
            );
        } else if (mod) {
            db.get(
                `SELECT * FROM ESTOQUE_ESTRATEGICO 
                 WHERE tipo_ativo = ? AND (UPPER(TRIM(modelo)) = UPPER(TRIM(?)) OR UPPER(TRIM(order_number)) = UPPER(TRIM(?)))`,
                [tipoAtivo, mod, mod],
                (err, row) => {
                    if (!err && row) return done(row);
                    done(null);
                }
            );
        } else {
            done(null);
        }
    }

    // Se houver id_instalado, busca dados complementares ricos de CLIENTE_ATIVOS_INSTALADOS
    if (idInstalado) {
        db.get(`SELECT * FROM CLIENTE_ATIVOS_INSTALADOS WHERE id_instalado = ?`, [idInstalado], (errInst, inst) => {
            if (inst) {
                if (!order_number && inst.order_number) order_number = inst.order_number.trim();
                if (!descricaoInformada && inst.descricao) descricaoInformada = inst.descricao.trim();
            }
            executarLocalizacao();
        });
    } else {
        executarLocalizacao();
    }

    function executarLocalizacao() {
        buscarNoEstoque(order_number, fabricante, modelo, tipo, (itemExistente) => {
            if (itemExistente) {
                // Item JÁ existe no estoque estratégico: retorna ele para o contrato herdar suas descrições!
                return cb(null, itemExistente);
            }

            // Item NÃO existe no estoque: cadastrar com todos os dados mais completos possíveis!
            gerarCodigoEstoque(tipo, (novoCodigo) => {
                const dataHoje = new Date().toISOString().split('T')[0];

                // Consolidar descrição técnica enriquecida
                let descConsolidada = descricaoInformada;
                if (!descConsolidada) {
                    descConsolidada = [tipo, fabricante, modelo, order_number ? `Part Number: ${order_number}` : ''].filter(Boolean).join(' · ');
                }

                // Identifica se é descontinuado pelo texto
                let statusCiclo = ativo.ativo_status || 'Vigente';
                if (descConsolidada.toLowerCase().includes('descontinuado')) {
                    statusCiclo = 'Descontinuado';
                }

                let codigoSubstituto = (ativo.codigo_substituto || '').trim() || null;
                if (!codigoSubstituto) {
                    const matchSub = descConsolidada.match(/substituto\s+sugerido:\s*([^.\n]+)/i);
                    if (matchSub && matchSub[1]) {
                        codigoSubstituto = matchSub[1].trim();
                    }
                }

                db.run(
                    `INSERT INTO ESTOQUE_ESTRATEGICO (
                        codigo_estoque, tipo_ativo, quantidade, data_cadastro, fabricante, modelo, order_number, resumo, valor_estimado, descricao, ativo_status, codigo_substituto
                    ) VALUES (?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
                    [
                        novoCodigo,
                        tipo || 'Equipamento',
                        dataHoje,
                        fabricante || null,
                        modelo || null,
                        order_number || null,
                        modelo || tipo || 'Sobressalente',
                        valorEstimado,
                        descConsolidada,
                        statusCiclo,
                        codigoSubstituto
                    ],
                    function(errIns) {
                        if (errIns) {
                            console.error('Erro ao auto-cadastrar item no estoque estratégico:', errIns.message);
                            return cb(errIns, null);
                        }

                        const novoItem = {
                            id_estoque: this.lastID,
                            codigo_estoque: novoCodigo,
                            tipo_ativo: tipo,
                            fabricante: fabricante,
                            modelo: modelo,
                            order_number: order_number,
                            descricao: descConsolidada,
                            valor_estimado: valorEstimado,
                            ativo_status: statusCiclo,
                            codigo_substituto: codigoSubstituto,
                            quantidade: 0
                        };

                        cb(null, novoItem);
                    }
                );
            });
        });
    }
}

// Adicionar ativo a um contrato
app.post('/api/ativos-contrato', (req, res) => {
    const { id_contrato, tag, duracao_meses, tipo_ativo, modalidade, sla, preditivo, mensalidade_bruta, onboarding, fabricante, modelo, valor_estimado, id_instalado } = req.body;
    let { descricao } = req.body;
    if (!id_contrato) return res.status(400).json({ error: 'id_contrato obrigatório.' });

    // Localiza no Estoque Estratégico ou auto-cadastra se inexistente
    localizarOuCadastrarItemEstoque(req.body, (errEst, itemEstoque) => {
        let finalDescricao = descricao;
        let finalFabricante = fabricante;
        let finalModelo = modelo;
        let finalValorEstimado = valor_estimado;

        if (itemEstoque) {
            // Regra acordada: dai para adiante todos os contratos que possuirem este ativo, caminharão com estas descrições oficiais do estoque
            if (itemEstoque.descricao) finalDescricao = itemEstoque.descricao;
            if (itemEstoque.fabricante) finalFabricante = itemEstoque.fabricante;
            if (itemEstoque.modelo) finalModelo = itemEstoque.modelo;
            if (itemEstoque.valor_estimado && !finalValorEstimado) finalValorEstimado = itemEstoque.valor_estimado;
        }

        db.run(
            `INSERT INTO ATIVOS_CONTRATO (id_contrato, tag, descricao, duracao_meses, tipo_ativo, modalidade, sla, preditivo, mensalidade_bruta, onboarding, fabricante, modelo, valor_estimado, id_instalado, id_estoque)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [id_contrato, tag, finalDescricao, duracao_meses, tipo_ativo, modalidade, sla, preditivo, mensalidade_bruta, onboarding, finalFabricante || null, finalModelo || null, finalValorEstimado || null, id_instalado || null, itemEstoque ? itemEstoque.id_estoque : null],
            function(err) {
                if (err) return res.status(500).json({ error: "Erro ao adicionar ativo." });

                // Atualizar totais do contrato
                db.run(
                    `UPDATE CONTRATOS SET
                        numero_ativos = (SELECT COUNT(*) FROM ATIVOS_CONTRATO WHERE id_contrato = ?),
                        valor_mensal  = (SELECT COALESCE(SUM(mensalidade_bruta), 0) FROM ATIVOS_CONTRATO WHERE id_contrato = ?)
                     WHERE id_contrato = ?`,
                    [id_contrato, id_contrato, id_contrato]
                );

                res.status(201).json({ 
                    message: "Ativo adicionado ao contrato com dados harmonizados com o Estoque Estratégico.", 
                    id_ativo: this.lastID,
                    id_estoque: itemEstoque ? itemEstoque.id_estoque : null,
                    codigo_estoque: itemEstoque ? itemEstoque.codigo_estoque : null,
                    descricao_padronizada: finalDescricao
                });
            }
        );
    });
});

// Listar ativos de um contrato
app.get('/api/ativos-contrato', (req, res) => {
    const { id_contrato } = req.query;
    if (!id_contrato) return res.status(400).json({ error: 'id_contrato obrigatório.' });

    const query = `
        SELECT A.*, 
               COALESCE(I.order_number, A.modelo) AS order_number,
               M.potencia_nominal, M.potencia_unidade, M.velocidade_nominal, M.pes_dimensoes, M.eixo_diametro,
               M.rolamento_dianteiro, M.rolamento_traseiro
        FROM ATIVOS_CONTRATO A
        LEFT JOIN ONBOARDING_CARAC_MOTOR M ON A.id_ativo = M.id_ativo
        LEFT JOIN CLIENTE_ATIVOS_INSTALADOS I ON A.id_instalado = I.id_instalado
        WHERE A.id_contrato = ?
    `;

    db.all(query, [id_contrato], (err, rows) => {
        if (err) return res.status(500).json({ error: "Erro ao buscar ativos." });
        res.json(rows);
    });
});

// Remover ativo de um contrato
app.delete('/api/ativos-contrato/:id', (req, res) => {
    const { id } = req.params;
    
    // Precisamos do id_contrato para atualizar os totais depois
    db.get(`SELECT id_contrato FROM ATIVOS_CONTRATO WHERE id_ativo = ?`, [id], (err, row) => {
        if (err || !row) return res.status(404).json({ error: "Ativo não encontrado." });
        const id_contrato = row.id_contrato;

        db.run(`DELETE FROM ATIVOS_CONTRATO WHERE id_ativo = ?`, [id], function(err) {
            if (err) return res.status(500).json({ error: "Erro ao remover ativo." });

            // Atualizar totais do contrato
            db.run(
                `UPDATE CONTRATOS SET
                    numero_ativos = (SELECT COUNT(*) FROM ATIVOS_CONTRATO WHERE id_contrato = ?),
                    valor_mensal  = (SELECT COALESCE(SUM(mensalidade_bruta), 0) FROM ATIVOS_CONTRATO WHERE id_contrato = ?)
                 WHERE id_contrato = ?`,
                [id_contrato, id_contrato, id_contrato]
            );

            res.json({ message: "Ativo removido com sucesso." });
        });
    });
});

// ─── Endpoints de Onboarding (Upload e Banco) ───────────────────────────────

app.use('/DATA', express.static(path.join(__dirname, 'DATA')));

const storage = USE_BLOB ? multer.memoryStorage() : multer.diskStorage({
    destination: function (req, file, cb) {
        const id_cliente = req.headers['x-id-cliente'] || '0';
        const nome_empresa = req.headers['x-nome-empresa'] || 'Cliente';
        const unidade = req.headers['x-unidade'] || 'Unidade';
        const id_ativo = req.headers['x-id-ativo'] || '0';

        const safeNome = nome_empresa.replace(/[^a-z0-9]/gi, '_');
        const safeUnidade = unidade.replace(/[^a-z0-9]/gi, '_');

        const dir = path.join(__dirname, 'DATA', safeNome, safeUnidade, `ativo_${id_ativo}`);
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + ext);
    }
});
const upload = multer({
    storage: storage,
    limits: { fileSize: IS_VERCEL ? 4.5 * 1024 * 1024 : 20 * 1024 * 1024 }
});

// Multer Config para Estoque Estratégico
const storageEstoque = USE_BLOB ? multer.memoryStorage() : multer.diskStorage({
    destination: function (req, file, cb) {
        const id_estoque = req.params.id || '0';
        const dir = path.join(__dirname, 'DATA', 'estoque', `item_${id_estoque}`);
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + ext);
    }
});
const uploadEstoque = multer({
    storage: storageEstoque,
    limits: { fileSize: IS_VERCEL ? 4.5 * 1024 * 1024 : 20 * 1024 * 1024 }
});

// Multer Config para Backups de PLC
const storageBackup = USE_BLOB ? multer.memoryStorage() : multer.diskStorage({
    destination: function (req, file, cb) {
        const dir = path.join(__dirname, 'backups');
        fs.mkdirSync(dir, { recursive: true });
        cb(null, dir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        const ext = path.extname(file.originalname);
        cb(null, file.fieldname + '-' + uniqueSuffix + ext);
    }
});
const uploadBackup = multer({
    storage: storageBackup,
    limits: { fileSize: 50 * 1024 * 1024 } // Limite de 50MB (apenas local)
});

app.use('/backups', express.static(path.join(__dirname, 'backups')));

app.post('/api/onboarding/upload-backup', (req, res, next) => {
    if (IS_VERCEL) {
        return res.status(501).json({
            error: 'Upload de backups grandes de PLC está temporariamente desabilitado na Vercel (limite Serverless de 4.5 MB).'
        });
    }
    next();
}, uploadBackup.single('file'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: "Arquivo não enviado." });
    
    const { id_ativo, id_usuario, nome_usuario } = req.body;
    const data_inclusao = new Date().toISOString();
    
    // Caminho para ser acessado via /backups/nome_arquivo
    const formattedPath = '/backups/' + req.file.filename;

    db.run(
        `INSERT INTO ONBOARDING_MIDIAS (id_ativo, id_usuario, nome_usuario, tipo, caminho_arquivo, comentario_individual, data_inclusao) VALUES (?, ?, ?, 'backup', ?, ?, ?)`,
        [id_ativo, id_usuario, nome_usuario, formattedPath, req.file.originalname, data_inclusao],
        function(err) {
            if (err) return res.status(500).json({ error: "Erro ao registrar backup no banco de dados." });
            res.json({
                message: "Backup enviado com sucesso!",
                caminho_arquivo: formattedPath,
                nome_original: req.file.originalname,
                data_inclusao
            });
        }
    );
});

app.post('/api/onboarding/geral', (req, res) => {
    const { id_ativo, id_usuario, nome_usuario, comentario } = req.body;
    const data_inclusao = new Date().toISOString();
    
    db.run(
        `INSERT INTO ONBOARDING_COMENTARIOS_GERAIS (id_ativo, id_usuario, nome_usuario, comentario, data_inclusao) VALUES (?, ?, ?, ?, ?)`,
        [id_ativo, id_usuario, nome_usuario, comentario, data_inclusao],
        function(err) {
            if (err) return res.status(500).json({ error: "Erro ao salvar comentário geral." });
            res.json({ message: "Comentário salvo.", id_comentario: this.lastID, data_inclusao });
        }
    );
});

app.post('/api/onboarding/midia', upload.single('file'), async (req, res) => {
    const { id_ativo, id_usuario, nome_usuario, tipo, comentario_individual } = req.body;
    const data_inclusao = new Date().toISOString();

    if (!req.file) return res.status(400).json({ error: "Arquivo não enviado." });

    const removerArquivoLocal = () => {
        if (req.file && req.file.path && fs.existsSync(req.file.path)) {
            fs.unlinkSync(req.file.path);
        }
    };

    const proceedWithInsert = async () => {
        let formattedPath = null;
        try {
            if (USE_BLOB) {
                const safeNome = (req.headers['x-nome-empresa'] || 'Cliente').replace(/[^a-z0-9]/gi, '_');
                const idAtivoHeader = req.headers['x-id-ativo'] || id_ativo || '0';
                formattedPath = await salvarArquivoBlob(req.file, `onboarding/${safeNome}/ativo_${idAtivoHeader}`);
            } else {
                const filePath = req.file.path.split(path.join(__dirname, 'DATA'))[1];
                formattedPath = '/DATA' + filePath.replace(/\\/g, '/');
            }
        } catch (errBlob) {
            return res.status(500).json({ error: errBlob.message });
        }

        db.run(
            `INSERT INTO ONBOARDING_MIDIAS (id_ativo, id_usuario, nome_usuario, tipo, caminho_arquivo, comentario_individual, data_inclusao) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [id_ativo, id_usuario, nome_usuario, tipo, formattedPath, comentario_individual, data_inclusao],
            function(err) {
                if (err) return res.status(500).json({ error: "Erro ao salvar mídia." });
                res.json({ message: "Mídia salva.", id_midia: this.lastID, caminho_arquivo: formattedPath, data_inclusao });
            }
        );
    };

    if (tipo === 'datasheet' || tipo === 'plaqueta') {
        db.get(
            `SELECT COUNT(*) as total FROM ONBOARDING_MIDIAS WHERE id_ativo = ? AND tipo = ?`,
            [id_ativo, tipo],
            (err, row) => {
                if (err) {
                    removerArquivoLocal();
                    return res.status(500).json({ error: 'Erro ao verificar limite de arquivos.' });
                }
                if (row && row.total >= 2) {
                    removerArquivoLocal();
                    return res.status(400).json({ error: `Limite de 2 arquivos do tipo ${tipo} já foi atingido.` });
                }
                proceedWithInsert();
            }
        );
    } else {
        proceedWithInsert();
    }
});

app.patch('/api/onboarding/midia/:id', (req, res) => {
    const { id } = req.params;
    const { comentario_individual } = req.body;
    db.run(
        `UPDATE ONBOARDING_MIDIAS SET comentario_individual = ? WHERE id_midia = ?`,
        [comentario_individual, id],
        function(err) {
            if (err) return res.status(500).json({ error: "Erro ao atualizar comentário." });
            res.json({ message: "Comentário atualizado." });
        }
    );
});

app.post('/api/onboarding/carac-motor', (req, res) => {
    const {
        id_ativo, potencia_nominal, potencia_unidade, velocidade_nominal, frequencia,
        tensao, corrente_nominal, fator_potencia, classe_isolamento, grau_protecao,
        tipo_partida, cabo_vias, cabo_bitola, cabo_malha, carcaca, pes_dimensoes, furos_axial,
        furos_radial, eixo_diametro, eixo_comprimento, rolamento_dianteiro, rolamento_traseiro,
        fabricante, modelo, aplicacao, categoria_mercado,
        tipo_conexao, sentido_rotacao, tipo_montagem, fixacao, posicao,
        caixa_ligacao_largura, caixa_ligacao_altura, caixa_ligacao_profundidade, caixa_ligacao_posicao,
        caixa_ligacao_terminais, caixa_ligacao_medida_terminal,
        material_condutor, bitola_fio_awg, classe_termica, tipo_fio, verniz_impregnacao,
        quantidade_estimada_kg, quantidade_bobinas, voltas_por_bobina,
        equipamento_movido, inversor_fabricante, inversor_modelo, inversor_comunicacao
    } = req.body;
    const data_inclusao = new Date().toISOString();

    const query = `
        INSERT INTO ONBOARDING_CARAC_MOTOR (
            id_ativo, potencia_nominal, potencia_unidade, velocidade_nominal, frequencia,
            tensao, corrente_nominal, fator_potencia, classe_isolamento, grau_protecao,
            tipo_partida, cabo_vias, cabo_bitola, cabo_malha, carcaca, pes_dimensoes, furos_axial,
            furos_radial, eixo_diametro, eixo_comprimento, rolamento_dianteiro, rolamento_traseiro,
            fabricante, modelo, aplicacao, categoria_mercado,
            tipo_conexao, sentido_rotacao, tipo_montagem, fixacao, posicao,
            caixa_ligacao_largura, caixa_ligacao_altura, caixa_ligacao_profundidade, caixa_ligacao_posicao,
            caixa_ligacao_terminais, caixa_ligacao_medida_terminal,
            material_condutor, bitola_fio_awg, classe_termica, tipo_fio, verniz_impregnacao,
            quantidade_estimada_kg, quantidade_bobinas, voltas_por_bobina,
            equipamento_movido, inversor_fabricante, inversor_modelo, inversor_comunicacao, data_inclusao
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id_ativo) DO UPDATE SET 
            potencia_nominal=excluded.potencia_nominal,
            potencia_unidade=excluded.potencia_unidade,
            velocidade_nominal=excluded.velocidade_nominal,
            frequencia=excluded.frequencia,
            tensao=excluded.tensao,
            corrente_nominal=excluded.corrente_nominal,
            fator_potencia=excluded.fator_potencia,
            classe_isolamento=excluded.classe_isolamento,
            grau_protecao=excluded.grau_protecao,
            tipo_partida=excluded.tipo_partida,
            cabo_vias=excluded.cabo_vias,
            cabo_bitola=excluded.cabo_bitola,
            cabo_malha=excluded.cabo_malha,
            carcaca=excluded.carcaca,
            pes_dimensoes=excluded.pes_dimensoes,
            furos_axial=excluded.furos_axial,
            furos_radial=excluded.furos_radial,
            eixo_diametro=excluded.eixo_diametro,
            eixo_comprimento=excluded.eixo_comprimento,
            rolamento_dianteiro=excluded.rolamento_dianteiro,
            rolamento_traseiro=excluded.rolamento_traseiro,
            fabricante=excluded.fabricante,
            modelo=excluded.modelo,
            aplicacao=excluded.aplicacao,
            categoria_mercado=excluded.categoria_mercado,
            tipo_conexao=excluded.tipo_conexao,
            sentido_rotacao=excluded.sentido_rotacao,
            tipo_montagem=excluded.tipo_montagem,
            fixacao=excluded.fixacao,
            posicao=excluded.posicao,
            caixa_ligacao_largura=excluded.caixa_ligacao_largura,
            caixa_ligacao_altura=excluded.caixa_ligacao_altura,
            caixa_ligacao_profundidade=excluded.caixa_ligacao_profundidade,
            caixa_ligacao_posicao=excluded.caixa_ligacao_posicao,
            caixa_ligacao_terminais=excluded.caixa_ligacao_terminais,
            caixa_ligacao_medida_terminal=excluded.caixa_ligacao_medida_terminal,
            material_condutor=excluded.material_condutor,
            bitola_fio_awg=excluded.bitola_fio_awg,
            classe_termica=excluded.classe_termica,
            tipo_fio=excluded.tipo_fio,
            verniz_impregnacao=excluded.verniz_impregnacao,
            quantidade_estimada_kg=excluded.quantidade_estimada_kg,
            quantidade_bobinas=excluded.quantidade_bobinas,
            voltas_por_bobina=excluded.voltas_por_bobina,
            equipamento_movido=excluded.equipamento_movido,
            inversor_fabricante=excluded.inversor_fabricante,
            inversor_modelo=excluded.inversor_modelo,
            inversor_comunicacao=excluded.inversor_comunicacao,
            data_inclusao=excluded.data_inclusao
    `;

    db.run(query, [
        id_ativo, potencia_nominal, potencia_unidade, velocidade_nominal, frequencia,
        tensao, corrente_nominal, fator_potencia, classe_isolamento, grau_protecao,
        tipo_partida, cabo_vias, cabo_bitola, cabo_malha, carcaca, pes_dimensoes, furos_axial,
        furos_radial, eixo_diametro, eixo_comprimento, rolamento_dianteiro, rolamento_traseiro,
        fabricante, modelo, aplicacao, categoria_mercado,
        tipo_conexao, sentido_rotacao, tipo_montagem, fixacao, posicao,
        caixa_ligacao_largura, caixa_ligacao_altura, caixa_ligacao_profundidade, caixa_ligacao_posicao,
        caixa_ligacao_terminais, caixa_ligacao_medida_terminal,
        material_condutor, bitola_fio_awg, classe_termica, tipo_fio, verniz_impregnacao,
        quantidade_estimada_kg, quantidade_bobinas, voltas_por_bobina,
        equipamento_movido, inversor_fabricante, inversor_modelo, inversor_comunicacao, data_inclusao
    ], function(err) {
        if (err) return res.status(500).json({ error: "Erro ao salvar características do ativo.", details: err.message });
        res.json({ message: "Características salvas com sucesso!" });
    });
});

app.post('/api/onboarding/carac-inversor', (req, res) => {
    const {
        id_ativo, fabricante, modelo, familia, alimentacao, fases,
        corrente_saida, corrente_ct, corrente_vt,
        potencia_kw, potencia_kw_ct, potencia_kw_vt,
        potencia_hp, potencia_hp_ct, potencia_hp_vt,
        tamanho, grau_protecao, alto_mm, ancho_mm, prof_mm, peso_kg,
        transistor_frenado, comunicacao, equipamento_movido,
        valor_estimado
    } = req.body;
    const data_inclusao = new Date().toISOString();

    const query = `
        INSERT INTO ONBOARDING_CARAC_INVERSOR (
            id_ativo, fabricante, modelo, familia, alimentacao, fases,
            corrente_saida, corrente_ct, corrente_vt,
            potencia_kw, potencia_kw_ct, potencia_kw_vt,
            potencia_hp, potencia_hp_ct, potencia_hp_vt,
            tamanho, grau_protecao, alto_mm, ancho_mm, prof_mm, peso_kg,
            transistor_frenado, comunicacao, equipamento_movido, data_inclusao
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id_ativo) DO UPDATE SET 
            fabricante=excluded.fabricante,
            modelo=excluded.modelo,
            familia=excluded.familia,
            alimentacao=excluded.alimentacao,
            fases=excluded.fases,
            corrente_saida=excluded.corrente_saida,
            corrente_ct=excluded.corrente_ct,
            corrente_vt=excluded.corrente_vt,
            potencia_kw=excluded.potencia_kw,
            potencia_kw_ct=excluded.potencia_kw_ct,
            potencia_kw_vt=excluded.potencia_kw_vt,
            potencia_hp=excluded.potencia_hp,
            potencia_hp_ct=excluded.potencia_hp_ct,
            potencia_hp_vt=excluded.potencia_hp_vt,
            tamanho=excluded.tamanho,
            grau_protecao=excluded.grau_protecao,
            alto_mm=excluded.alto_mm,
            ancho_mm=excluded.ancho_mm,
            prof_mm=excluded.prof_mm,
            peso_kg=excluded.peso_kg,
            transistor_frenado=excluded.transistor_frenado,
            comunicacao=excluded.comunicacao,
            equipamento_movido=excluded.equipamento_movido,
            data_inclusao=excluded.data_inclusao
    `;

    db.run(query, [
        id_ativo, fabricante, modelo, familia, alimentacao, fases,
        corrente_saida, corrente_ct, corrente_vt,
        potencia_kw, potencia_kw_ct, potencia_kw_vt,
        potencia_hp, potencia_hp_ct, potencia_hp_vt,
        tamanho, grau_protecao, alto_mm, ancho_mm, prof_mm, peso_kg,
        transistor_frenado, comunicacao, equipamento_movido, data_inclusao
    ], function(err) {
        if (err) return res.status(500).json({ error: "Erro ao salvar características do inversor.", details: err.message });
        
        if (valor_estimado !== undefined && valor_estimado !== null && valor_estimado !== '') {
            db.run(`UPDATE ATIVOS_CONTRATO SET valor_estimado = ? WHERE id_ativo = ?`, [valor_estimado, id_ativo], (err2) => {
                if (err2) console.error("Erro ao atualizar valor_estimado em ATIVOS_CONTRATO:", err2.message);
            });
        }
        res.json({ message: "Características do inversor salvas com sucesso!" });
    });
});

app.post('/api/onboarding/carac-automacao', (req, res) => {
    const {
        id_ativo, fabricante, modelo, order_number, resumo, descricao, valor_estimado
    } = req.body;
    const data_inclusao = new Date().toISOString();

    const query = `
        INSERT INTO ONBOARDING_CARAC_AUTOMACAO (
            id_ativo, fabricante, modelo, order_number, resumo, descricao, valor_estimado, data_inclusao
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(id_ativo) DO UPDATE SET 
            fabricante=excluded.fabricante,
            modelo=excluded.modelo,
            order_number=excluded.order_number,
            resumo=excluded.resumo,
            descricao=excluded.descricao,
            valor_estimado=excluded.valor_estimado,
            data_inclusao=excluded.data_inclusao
    `;

    db.run(query, [
        id_ativo, fabricante, modelo, order_number, resumo, descricao, valor_estimado, data_inclusao
    ], function(err) {
        if (err) return res.status(500).json({ error: "Erro ao salvar características de automação.", details: err.message });
        
        if (valor_estimado !== undefined && valor_estimado !== null && valor_estimado !== '') {
            db.run(`UPDATE ATIVOS_CONTRATO SET valor_estimado = ? WHERE id_ativo = ?`, [valor_estimado, id_ativo], (err2) => {
                if (err2) console.error("Erro ao atualizar valor_estimado em ATIVOS_CONTRATO:", err2.message);
            });
        }
        res.json({ message: "Características de automação salvas com sucesso!" });
    });
});

app.get('/api/consultar-preco-gemini', (req, res) => {
    const { fabricante, modelo } = req.query;
    if (!fabricante || !modelo) {
        return res.status(400).json({ error: "Fabricante e modelo são obrigatórios." });
    }

    const https = require('node:https');
    const apiKey = process.env.GEMINI_API_KEY;
    const searchQuery = encodeURIComponent(`${fabricante} ${modelo} preço`);
    const searchLinks = {
        google: `https://www.google.com/search?q=${searchQuery}`,
        shopping: `https://www.google.com/search?tbm=shop&q=${searchQuery}`,
        mercado_livre: `https://lista.mercadolivre.com.br/${searchQuery}`
    };

    if (!apiKey) {
        return res.json({
            status: "fallback",
            mensagem: "Chave GEMINI_API_KEY não configurada no servidor. Fornecendo links de busca rápida na web.",
            links: searchLinks
        });
    }

    const queryText = `Qual é a faixa de preço estimada no mercado brasileiro (em reais, BRL) para o seguinte equipamento industrial: Fabricante: ${fabricante}, Modelo: ${modelo}? Responda de forma sucinta com a faixa de valores ou preço único estimado de mercado e uma breve explicação em português.`;

    const postData = JSON.stringify({
        contents: [{ parts: [{ text: queryText }] }]
    });

    const options = {
        hostname: 'generativelanguage.googleapis.com',
        path: `/v1beta/models/gemini-1.5-flash:generateContent?key=${apiKey}`,
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'Content-Length': Buffer.byteLength(postData)
        }
    };

    const reqGemini = https.request(options, (resGemini) => {
        let data = '';
        resGemini.on('data', (chunk) => data += chunk);
        resGemini.on('end', () => {
            if (resGemini.statusCode >= 200 && resGemini.statusCode < 300) {
                try {
                    const parsed = JSON.parse(data);
                    const responseText = parsed.candidates?.[0]?.content?.parts?.[0]?.text || "Não foi possível obter resposta do Gemini.";
                    res.json({
                        status: "success",
                        resposta: responseText.trim(),
                        links: searchLinks
                    });
                } catch (e) {
                    res.json({
                        status: "fallback",
                        mensagem: "Erro ao parsear resposta do Gemini. Fornecendo links de busca rápida.",
                        links: searchLinks
                    });
                }
            } else {
                res.json({
                    status: "fallback",
                    mensagem: `Erro na API do Gemini (Status ${resGemini.statusCode}). Fornecendo links de busca rápida.`,
                    links: searchLinks
                });
            }
        });
    });

    reqGemini.on('error', (e) => {
        res.json({
            status: "fallback",
            mensagem: `Erro de conexão: ${e.message}. Fornecendo links de busca rápida.`,
            links: searchLinks
        });
    });

    reqGemini.write(postData);
    reqGemini.end();
});

app.get('/api/onboarding/inversor-modelos', (req, res) => {
    db.all("SELECT * FROM INVERSOR_MODELOS_PADRAO ORDER BY fabricante, familia, modelo", [], (err, rows) => {
        if (err) return res.status(500).json({ error: "Erro ao buscar modelos de inversor." });
        res.json(rows);
    });
});

app.post('/api/onboarding/inversor-modelos', (req, res) => {
    const {
        fabricante, modelo, familia, alimentacao, fases,
        corrente_saida, corrente_ct, corrente_vt,
        potencia_kw, potencia_kw_ct, potencia_kw_vt,
        potencia_hp, potencia_hp_ct, potencia_hp_vt,
        tamanho_ip20, alto_ip20, ancho_ip20, prof_ip20, peso_ip20,
        tamanho_ip56, alto_ip56, ancho_ip56, prof_ip56, peso_ip56,
        transistor_frenado, usuario_nome
    } = req.body;

    if (!fabricante || !modelo) return res.status(400).json({ error: "Fabricante e modelo são obrigatórios." });

    db.get("SELECT * FROM INVERSOR_MODELOS_PADRAO WHERE LOWER(fabricante) = LOWER(?) AND LOWER(modelo) = LOWER(?)", [fabricante, modelo], (err, row) => {
        if (err) return res.status(500).json({ error: "Erro ao verificar modelo de inversor." });
        
        const actionSave = () => {
            const data_inclusao = new Date().toISOString();
            const msg = `O usuário ${usuario_nome || 'Técnico'} adicionou um novo modelo de inversor: ${fabricante} - ${modelo} (Família: ${familia || 'N/D'}).`;
            
            db.run(
                "INSERT INTO ONBOARDING_NOTIFICACOES (tipo, mensagem, data_inclusao) VALUES (?, ?, ?)",
                ['Novo Modelo Inversor', msg, data_inclusao],
                function(err3) {
                    if (err3) console.error("Erro ao inserir notificação:", err3.message);
                }
            );
        };

        if (row) {
            return res.json({ message: "Modelo já cadastrado.", id_modelo: row.id_modelo });
        }

        const query = `
            INSERT INTO INVERSOR_MODELOS_PADRAO (
                fabricante, modelo, familia, alimentacao, fases,
                corrente_saida, corrente_ct, corrente_vt,
                potencia_kw, potencia_kw_ct, potencia_kw_vt,
                potencia_hp, potencia_hp_ct, potencia_hp_vt,
                tamanho_ip20, alto_ip20, ancho_ip20, prof_ip20, peso_ip20,
                tamanho_ip56, alto_ip56, ancho_ip56, prof_ip56, peso_ip56,
                transistor_frenado
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        db.run(query, [
            fabricante, modelo, familia || "Outra", alimentacao || "", fases || "",
            corrente_saida || null, corrente_ct || null, corrente_vt || null,
            potencia_kw || null, potencia_kw_ct || null, potencia_kw_vt || null,
            potencia_hp || null, potencia_hp_ct || null, potencia_hp_vt || null,
            tamanho_ip20 || null, alto_ip20 || null, ancho_ip20 || null, prof_ip20 || null, peso_ip20 || null,
            tamanho_ip56 || null, alto_ip56 || null, ancho_ip56 || null, prof_ip56 || null, peso_ip56 || null,
            transistor_frenado || ""
        ], function(err2) {
            if (err2) return res.status(500).json({ error: "Erro ao salvar novo modelo de inversor.", details: err2.message });
            actionSave();
            res.status(201).json({ message: "Novo modelo de inversor cadastrado com sucesso!", id_modelo: this.lastID });
        });
    });
});

// Buscar fabricantes/modelos padronizados
app.get('/api/onboarding/motor-modelos', (req, res) => {
    db.all("SELECT * FROM MOTOR_MODELOS_PADRAO ORDER BY fabricante, modelo", [], (err, rows) => {
        if (err) return res.status(500).json({ error: "Erro ao buscar modelos de motor." });
        res.json(rows);
    });
});

// Adicionar um novo fabricante/modelo customizado (+ Novo Item)
app.post('/api/onboarding/motor-modelos', (req, res) => {
    const { fabricante, modelo, aplicacao, categoria_mercado, carcaca, material_condutor, bitola_fio_awg, classe_termica, tipo_fio, verniz_impregnacao, quantidade_estimada_kg, quantidade_bobinas, voltas_por_bobina, usuario_nome } = req.body;
    if (!fabricante || !modelo) return res.status(400).json({ error: "Fabricante e modelo são obrigatórios." });

    // Primeiro, verifica se já existe
    db.get("SELECT * FROM MOTOR_MODELOS_PADRAO WHERE LOWER(fabricante) = LOWER(?) AND LOWER(modelo) = LOWER(?)", [fabricante, modelo], (err, row) => {
        if (err) return res.status(500).json({ error: "Erro ao verificar fabricante/modelo." });
        
        const actionSave = () => {
            const data_inclusao = new Date().toISOString();
            const msg = `O usuário ${usuario_nome || 'Técnico'} adicionou um novo modelo de motor: ${fabricante} - ${modelo} (Carcaça: ${carcaca || 'N/D'}, Aplicação: ${aplicacao || 'N/D'}).`;
            
            db.run(
                "INSERT INTO ONBOARDING_NOTIFICACOES (tipo, mensagem, data_inclusao) VALUES (?, ?, ?)",
                ['Novo Modelo Motor', msg, data_inclusao],
                function(err3) {
                    if (err3) console.error("Erro ao inserir notificação:", err3.message);
                }
            );
        };

        if (row) {
            // Já existe, não faz nada mas retorna sucesso
            return res.json({ message: "Modelo já cadastrado.", id_modelo: row.id_modelo });
        }

        // Insere
        db.run(
            `INSERT INTO MOTOR_MODELOS_PADRAO 
             (fabricante, modelo, aplicacao, categoria_mercado, carcaca, material_condutor, bitola_fio_awg, classe_termica, tipo_fio, verniz_impregnacao, quantidade_estimada_kg, quantidade_bobinas, voltas_por_bobina) 
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
                fabricante, modelo, aplicacao || "Industrial", categoria_mercado || "Motores Industriais", carcaca || "",
                material_condutor || null, bitola_fio_awg || null, classe_termica || null, tipo_fio || null, verniz_impregnacao || null, quantidade_estimada_kg || null,
                quantidade_bobinas || null, voltas_por_bobina || null
            ],
            function(err2) {
                if (err2) return res.status(500).json({ error: "Erro ao salvar novo modelo." });
                actionSave();
                res.status(201).json({ message: "Novo modelo cadastrado com sucesso!", id_modelo: this.lastID });
            }
        );
    });
});

// Listar notificações do sistema (Alertas)
app.get('/api/onboarding/notificacoes', (req, res) => {
    db.all("SELECT * FROM ONBOARDING_NOTIFICACOES ORDER BY id_notificacao DESC", [], (err, rows) => {
        if (err) return res.status(500).json({ error: "Erro ao buscar notificações." });
        res.json(rows);
    });
});

// Marcar notificação como lida
app.post('/api/onboarding/notificacoes/ler', (req, res) => {
    const { id_notificacao } = req.body;
    db.run("UPDATE ONBOARDING_NOTIFICACOES SET lida = 1 WHERE id_notificacao = ?", [id_notificacao], function(err) {
        if (err) return res.status(500).json({ error: "Erro ao atualizar notificação." });
        res.json({ message: "Notificação marcada como lida." });
    });
});

app.post('/api/onboarding/preditivo', (req, res) => {
    const { id_ativo, tipo_variavel, comentario } = req.body;
    const data_inclusao = new Date().toISOString();
    
    db.run(
        `INSERT INTO ONBOARDING_PREDITIVAS (id_ativo, tipo_variavel, comentario, data_inclusao) VALUES (?, ?, ?, ?)`,
        [id_ativo, tipo_variavel, comentario, data_inclusao],
        function(err) {
            if (err) return res.status(500).json({ error: "Erro ao salvar variável preditiva." });
            res.json({ message: "Variável salva.", id_preditiva: this.lastID, data_inclusao });
        }
    );
});

app.patch('/api/onboarding/preditivo/:id', (req, res) => {
    const { id } = req.params;
    const { comentario } = req.body;
    db.run(
        `UPDATE ONBOARDING_PREDITIVAS SET comentario = ? WHERE id_preditiva = ?`,
        [comentario, id],
        function(err) {
            if (err) return res.status(500).json({ error: "Erro ao atualizar comentário da variável preditiva." });
            res.json({ message: "Comentário atualizado." });
        }
    );
});

app.delete('/api/onboarding/preditivo/:id', (req, res) => {
    const { id } = req.params;
    db.run(`DELETE FROM ONBOARDING_PREDITIVAS WHERE id_preditiva = ?`, [id], function(err) {
        if (err) return res.status(500).json({ error: "Erro ao remover variável." });
        res.json({ message: "Variável removida." });
    });
});

app.delete('/api/onboarding/midia/:id', (req, res) => {
    const { id } = req.params;
    db.get(`SELECT caminho_arquivo FROM ONBOARDING_MIDIAS WHERE id_midia = ?`, [id], (err, row) => {
        if (err || !row) return res.status(404).json({ error: "Mídia não encontrada no BD." });
        
        // Remove fisicamente
        const actualPath = path.join(__dirname, row.caminho_arquivo);
        if (fs.existsSync(actualPath)) {
            fs.unlinkSync(actualPath);
        }

        db.run(`DELETE FROM ONBOARDING_MIDIAS WHERE id_midia = ?`, [id], (err3) => {
            if (err3) return res.status(500).json({ error: "Erro ao remover registro." });
            res.json({ message: "Mídia removida com sucesso!" });
        });
    });
});

app.get('/api/onboarding/:id_ativo', (req, res) => {
    const { id_ativo } = req.params;
    
    db.get(`SELECT A.preditivo, A.tag, A.descricao, A.tipo_ativo, A.fabricante, A.modelo, A.valor_estimado, CL.nome_empresa FROM ATIVOS_CONTRATO A LEFT JOIN CONTRATOS C ON A.id_contrato = C.id_contrato LEFT JOIN CLIENTES CL ON C.id_cliente = CL.id_cliente WHERE A.id_ativo = ?`, [id_ativo], (err0, ativoRow) => {
        if (err0) return res.status(500).json({ error: "Erro ao buscar ativo." });
        const preditivoFlag = ativoRow ? ativoRow.preditivo : 'Não';
        const ativoTag = ativoRow ? ativoRow.tag : '';
        const ativoDesc = ativoRow ? ativoRow.descricao : '';
        const tipoAtivo = ativoRow ? ativoRow.tipo_ativo : '';
        const nomeEmp = ativoRow ? ativoRow.nome_empresa : null;
        const ativoFabricante = ativoRow ? ativoRow.fabricante : null;
        const ativoModelo = ativoRow ? ativoRow.modelo : null;
        const ativoValorEstimado = ativoRow ? ativoRow.valor_estimado : null;

        db.all(`SELECT * FROM ONBOARDING_COMENTARIOS_GERAIS WHERE id_ativo = ? ORDER BY id_comentario DESC`, [id_ativo], (err, comentarios) => {
            if (err) return res.status(500).json({ error: "Erro ao buscar comentarios." });
            
            db.all(`SELECT * FROM ONBOARDING_MIDIAS WHERE id_ativo = ? ORDER BY id_midia DESC`, [id_ativo], (err2, midias) => {
                if (err2) return res.status(500).json({ error: "Erro ao buscar midias." });
                
                db.all(`SELECT * FROM ONBOARDING_PREDITIVAS WHERE id_ativo = ? ORDER BY id_preditiva ASC`, [id_ativo], (err3, preditivas) => {
                    if (err3) return res.status(500).json({ error: "Erro ao buscar preditivas." });
                    
                    let tableCarac = 'ONBOARDING_CARAC_MOTOR'; // Default
                    if (tipoAtivo && tipoAtivo.toLowerCase().includes('compressor')) {
                        tableCarac = 'ONBOARDING_CARAC_COMPRESSOR';
                    }
                    if (tipoAtivo && (tipoAtivo.toLowerCase().includes('inversor') || tipoAtivo.toLowerCase().includes('painel'))) {
                        tableCarac = 'ONBOARDING_CARAC_INVERSOR';
                    }
                    if (tipoAtivo && (tipoAtivo.includes('PLC') || tipoAtivo.includes('CARTÃO') || tipoAtivo.includes('INTERFACE') || tipoAtivo.toLowerCase().includes('automacao'))) {
                        tableCarac = 'ONBOARDING_CARAC_AUTOMACAO';
                    }

                    db.get(`SELECT * FROM ${tableCarac} WHERE id_ativo = ?`, [id_ativo], (err4, caracteristicas) => {
                        if (err4 && err4.message.includes('no such table')) {
                            // Tabela ainda não existe para esse ativo, prossegue normalmente
                            return res.json({
                                ativo_preditivo: preditivoFlag,
                                ativo_tag: ativoTag,
                                ativo_descricao: ativoDesc,
                                tipo_ativo: tipoAtivo,
                                nome_empresa: nomeEmp,
                                ativo_fabricante: ativoFabricante,
                                ativo_modelo: ativoModelo,
                                ativo_valor_estimado: ativoValorEstimado,
                                comentarios,
                                midias,
                                preditivas,
                                caracteristicas: null
                            });
                        }
                        if (err4) return res.status(500).json({ error: "Erro ao buscar características." });
                        
                        res.json({
                            ativo_preditivo: preditivoFlag,
                            ativo_tag: ativoTag,
                            ativo_descricao: ativoDesc,
                            tipo_ativo: tipoAtivo,
                            nome_empresa: nomeEmp,
                            ativo_fabricante: ativoFabricante,
                            ativo_modelo: ativoModelo,
                            ativo_valor_estimado: ativoValorEstimado,
                            comentarios,
                            midias,
                            preditivas,
                            caracteristicas
                        });
                    });
                });
            });
        });
    });
});

// ─── Endpoints de Estoque Estratégico ───────────────────────────────────────

// Verificar compatibilidade (campos determinantes)
app.post('/api/estoque/verificar-compatibilidade', (req, res) => {
    const { tipo_ativo, potencia_nominal, potencia_unidade, velocidade_nominal, eixo_diametro, tensao, corrente_nominal } = req.body;
    if (tipo_ativo === 'Inversor de Frequencia') {
        db.all(
            `SELECT * FROM ESTOQUE_ESTRATEGICO
             WHERE tipo_ativo = ?
               AND LOWER(TRIM(potencia_nominal))   = LOWER(TRIM(?))
               AND LOWER(TRIM(potencia_unidade))   = LOWER(TRIM(?))
               AND LOWER(TRIM(tensao))             = LOWER(TRIM(?))
               AND LOWER(TRIM(corrente_nominal))   = LOWER(TRIM(?))`,
            [tipo_ativo, potencia_nominal, potencia_unidade, tensao, corrente_nominal],
            (err, rows) => {
                if (err) return res.status(500).json({ error: 'Erro ao verificar compatibilidade.' });
                res.json({ compatíveis: rows });
            }
        );
    } else {
        db.all(
            `SELECT * FROM ESTOQUE_ESTRATEGICO
             WHERE tipo_ativo = ?
               AND LOWER(TRIM(potencia_nominal))   = LOWER(TRIM(?))
               AND LOWER(TRIM(potencia_unidade))   = LOWER(TRIM(?))
               AND LOWER(TRIM(velocidade_nominal)) = LOWER(TRIM(?))
               AND LOWER(TRIM(eixo_diametro))      = LOWER(TRIM(?))`,
            [tipo_ativo, potencia_nominal, potencia_unidade, velocidade_nominal, eixo_diametro],
            (err, rows) => {
                if (err) return res.status(500).json({ error: 'Erro ao verificar compatibilidade.' });
                res.json({ compatíveis: rows });
            }
        );
    }
});

// Criar novo item no estoque
app.post('/api/estoque', (req, res) => {
    const { tipo_ativo, quantidade, potencia_nominal, potencia_unidade, velocidade_nominal, frequencia, tensao,
            corrente_nominal, fator_potencia, classe_isolamento, grau_protecao, tipo_partida, cabo_vias,
            cabo_bitola, cabo_malha, carcaca, pes_dimensoes, furos_axial, furos_radial, eixo_diametro,
            eixo_comprimento, rolamento_dianteiro, rolamento_traseiro,
            fabricante, modelo, material_condutor, bitola_fio_awg, classe_termica, tipo_fio, verniz_impregnacao, quantidade_estimada_kg,
            quantidade_bobinas, voltas_por_bobina,
            caixa_posicao, caixa_altura, caixa_largura, caixa_profundidade,
            caixa_terminais, caixa_medida_terminal, valor_estimado, ativo_status, order_number, resumo, descricao, codigo_substituto,
            sala, prateleira, nivel } = req.body;

    if (!tipo_ativo) return res.status(400).json({ error: 'tipo_ativo obrigatório.' });

    gerarCodigoEstoque(tipo_ativo, (codigo_estoque) => {
        const data_cadastro = new Date().toISOString();
        db.run(
            `INSERT INTO ESTOQUE_ESTRATEGICO
             (codigo_estoque, tipo_ativo, quantidade, data_cadastro,
              potencia_nominal, potencia_unidade, velocidade_nominal, frequencia, tensao,
              corrente_nominal, fator_potencia, classe_isolamento, grau_protecao, tipo_partida,
              cabo_vias, cabo_bitola, cabo_malha, carcaca, pes_dimensoes, furos_axial,
              furos_radial, eixo_diametro, eixo_comprimento, rolamento_dianteiro, rolamento_traseiro,
              fabricante, modelo, material_condutor, bitola_fio_awg, classe_termica, tipo_fio, verniz_impregnacao, quantidade_estimada_kg,
              quantidade_bobinas, voltas_por_bobina,
              caixa_posicao, caixa_altura, caixa_largura, caixa_profundidade, caixa_terminais, caixa_medida_terminal, valor_estimado,
              ativo_status, order_number, resumo, descricao, codigo_substituto,
              sala, prateleira, nivel)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            [codigo_estoque, tipo_ativo, quantidade || 1, data_cadastro,
             potencia_nominal, potencia_unidade, velocidade_nominal, frequencia, tensao,
             corrente_nominal, fator_potencia, classe_isolamento, grau_protecao, tipo_partida,
             cabo_vias, cabo_bitola, cabo_malha, carcaca, pes_dimensoes, furos_axial,
             furos_radial, eixo_diametro, eixo_comprimento, rolamento_dianteiro, rolamento_traseiro,
             fabricante, modelo, material_condutor, bitola_fio_awg, classe_termica, tipo_fio, verniz_impregnacao, quantidade_estimada_kg,
             quantidade_bobinas, voltas_por_bobina,
             caixa_posicao, caixa_altura, caixa_largura, caixa_profundidade, caixa_terminais, caixa_medida_terminal, valor_estimado || null,
             ativo_status || 'Vigente', order_number || null, resumo || null, descricao || null, codigo_substituto || null,
             sala || null, prateleira || null, nivel || null],
            function(err) {
                if (err) return res.status(500).json({ error: 'Erro ao cadastrar item.', details: err.message });
                const id_estoque = this.lastID;
                
                // Sincronizar com ATIVOS_CONTRATO
                if (fabricante && modelo && valor_estimado) {
                    db.run(
                        `UPDATE ATIVOS_CONTRATO 
                         SET valor_estimado = ?
                         WHERE LOWER(TRIM(fabricante)) = LOWER(TRIM(?))
                           AND LOWER(TRIM(modelo)) = LOWER(TRIM(?))`,
                        [valor_estimado, fabricante, modelo]
                    );
                }

                const dirPath = path.join(__dirname, 'DATA', 'estoque', `item_${id_estoque}`);
                if (!fs.existsSync(dirPath)) fs.mkdirSync(dirPath, { recursive: true });

                // Inserir fornecedor inicial opcional, se fornecido
                const f = req.body.fornecedor;
                if (f && f.empresa && String(f.empresa).trim()) {
                    const fData = new Date().toISOString();
                    db.run(
                        `INSERT INTO ESTOQUE_FORNECEDORES (id_estoque, empresa, nome_contato, email, telefone, observacoes, data_cadastro)
                         VALUES (?, ?, ?, ?, ?, ?, ?)`,
                        [id_estoque, String(f.empresa).trim(), f.nome_contato ? String(f.nome_contato).trim() : null, f.email ? String(f.email).trim() : null, f.telefone ? String(f.telefone).trim() : null, f.observacoes ? String(f.observacoes).trim() : null, fData],
                        (errF) => {
                            if (errF) console.error('Erro ao cadastrar fornecedor inicial:', errF.message);
                        }
                    );
                }

                // Inserir link de busca/suporte inicial opcional, se fornecido
                const linkObj = req.body.link || (req.body.link_url ? { url: req.body.link_url, titulo: req.body.link_titulo, tipo: req.body.link_tipo } : null);
                if (linkObj && linkObj.url && String(linkObj.url).trim()) {
                    let urlStr = String(linkObj.url).trim();
                    if (!/^https?:\/\//i.test(urlStr)) urlStr = 'https://' + urlStr;
                    const titStr = (linkObj.titulo && String(linkObj.titulo).trim()) || urlStr;
                    const lData = new Date().toISOString();
                    db.run(
                        `INSERT INTO ESTOQUE_LINKS (id_estoque, titulo, url, tipo, data_inclusao)
                         VALUES (?, ?, ?, ?, ?)`,
                        [id_estoque, titStr, urlStr, linkObj.tipo || 'suporte', lData],
                        (errL) => {
                            if (errL) console.error('Erro ao cadastrar link inicial:', errL.message);
                        }
                    );
                }

                res.status(201).json({ message: 'Item cadastrado com sucesso!', id_estoque, codigo_estoque });
            }
        );
    });
});

// Listar todos os itens do estoque com seus respectivos arquivos, fornecedores e links
app.get('/api/estoque', (req, res) => {
    db.all(`SELECT * FROM ESTOQUE_ESTRATEGICO ORDER BY tipo_ativo, codigo_estoque`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: 'Erro ao buscar estoque.' });
        
        db.all(`SELECT * FROM ESTOQUE_ARQUIVOS`, [], (err2, arquivos) => {
            if (err2) return res.status(500).json({ error: 'Erro ao buscar arquivos do estoque.' });

            db.all(`SELECT * FROM ESTOQUE_FORNECEDORES ORDER BY id_fornecedor ASC`, [], (err3, fornecedores) => {
                if (err3) return res.status(500).json({ error: 'Erro ao buscar fornecedores do estoque.' });
            
                db.all(`SELECT * FROM ESTOQUE_LINKS ORDER BY id_link ASC`, [], (err4, links) => {
                    if (err4) return res.status(500).json({ error: 'Erro ao buscar links de suporte do estoque.' });

                    // Agrupar arquivos por id_estoque
                    const mapaArquivos = {};
                    (arquivos || []).forEach(arq => {
                        if (!mapaArquivos[arq.id_estoque]) {
                            mapaArquivos[arq.id_estoque] = [];
                        }
                        mapaArquivos[arq.id_estoque].push(arq);
                    });

                    // Agrupar fornecedores por id_estoque
                    const mapaFornecedores = {};
                    (fornecedores || []).forEach(f => {
                        if (!mapaFornecedores[f.id_estoque]) {
                            mapaFornecedores[f.id_estoque] = [];
                        }
                        mapaFornecedores[f.id_estoque].push(f);
                    });

                    // Agrupar links por id_estoque
                    const mapaLinks = {};
                    (links || []).forEach(l => {
                        if (!mapaLinks[l.id_estoque]) {
                            mapaLinks[l.id_estoque] = [];
                        }
                        mapaLinks[l.id_estoque].push(l);
                    });
                    
                    // Associar arquivos, fornecedores e links aos respectivos itens
                    const result = rows.map(row => ({
                        ...row,
                        arquivos: mapaArquivos[row.id_estoque] || [],
                        fornecedores: mapaFornecedores[row.id_estoque] || [],
                        links: mapaLinks[row.id_estoque] || []
                    }));
                    
                    res.json(result);
                });
            });
        });
    });
});

// Adicionar link de busca / suporte a um item do estoque
app.post('/api/estoque/:id/links', (req, res) => {
    const { id } = req.params;
    let { titulo, url, tipo } = req.body;
    if (!url || !String(url).trim()) {
        return res.status(400).json({ error: 'URL do link é obrigatória.' });
    }
    url = String(url).trim();
    if (!/^https?:\/\//i.test(url)) {
        url = 'https://' + url;
    }
    titulo = (titulo && String(titulo).trim()) || url;
    const data_inclusao = new Date().toISOString();

    db.run(
        `INSERT INTO ESTOQUE_LINKS (id_estoque, titulo, url, tipo, data_inclusao)
         VALUES (?, ?, ?, ?, ?)`,
        [id, titulo, url, tipo || 'suporte', data_inclusao],
        function(err) {
            if (err) return res.status(500).json({ error: 'Erro ao adicionar link.', details: err.message });
            res.status(201).json({
                message: 'Link adicionado com sucesso.',
                id_link: this.lastID,
                id_estoque: parseInt(id),
                titulo,
                url,
                tipo: tipo || 'suporte',
                data_inclusao
            });
        }
    );
});

// Excluir link de busca / suporte
app.delete('/api/estoque/links/:id_link', (req, res) => {
    const { id_link } = req.params;
    db.run(`DELETE FROM ESTOQUE_LINKS WHERE id_link = ?`, [id_link], function(err) {
        if (err) return res.status(500).json({ error: 'Erro ao excluir link.', details: err.message });
        if (this.changes === 0) return res.status(404).json({ error: 'Link não encontrado.' });
        res.json({ message: 'Link excluído com sucesso.' });
    });
});

// ─── Fornecedores do Estoque Estratégico ─────────────────────────────────────

// Listar todos os fornecedores únicos cadastrados no sistema e suas categorias atendidas
app.get('/api/estoque/fornecedores/cadastrados', (req, res) => {
    const query = `
        SELECT 
            MIN(f.id_fornecedor) as id_fornecedor,
            TRIM(f.empresa) as empresa,
            f.nome_contato,
            f.email,
            f.telefone,
            f.observacoes,
            GROUP_CONCAT(DISTINCT e.tipo_ativo) as categorias_atendidas
        FROM ESTOQUE_FORNECEDORES f
        LEFT JOIN ESTOQUE_ESTRATEGICO e ON f.id_estoque = e.id_estoque
        WHERE f.empresa IS NOT NULL AND TRIM(f.empresa) != ''
        GROUP BY LOWER(TRIM(f.empresa))
        ORDER BY f.empresa COLLATE NOCASE ASC
    `;
    db.all(query, [], (err, rows) => {
        if (err) return res.status(500).json({ error: 'Erro ao buscar catálogo de fornecedores.' });
        res.json(rows || []);
    });
});

// Listar fornecedores de um item específico do estoque
app.get('/api/estoque/:id/fornecedores', (req, res) => {
    const { id } = req.params;
    db.all(`SELECT * FROM ESTOQUE_FORNECEDORES WHERE id_estoque = ? ORDER BY id_fornecedor ASC`, [id], (err, rows) => {
        if (err) return res.status(500).json({ error: 'Erro ao buscar fornecedores do item.' });
        res.json(rows || []);
    });
});

// Cadastrar novo fornecedor para um item do estoque
app.post('/api/estoque/:id/fornecedores', (req, res) => {
    const { id } = req.params;
    const { empresa, nome_contato, email, telefone, observacoes } = req.body;

    if (!empresa || !String(empresa).trim()) {
        return res.status(400).json({ error: 'O nome da empresa é obrigatório.' });
    }

    // Verificar se o item de estoque existe
    db.get(`SELECT id_estoque FROM ESTOQUE_ESTRATEGICO WHERE id_estoque = ?`, [id], (errCheck, item) => {
        if (errCheck) return res.status(500).json({ error: 'Erro ao validar item do estoque.' });
        if (!item) return res.status(404).json({ error: 'Item de estoque não encontrado.' });

        const data_cadastro = new Date().toISOString();
        db.run(
            `INSERT INTO ESTOQUE_FORNECEDORES (id_estoque, empresa, nome_contato, email, telefone, observacoes, data_cadastro)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [id, String(empresa).trim(), nome_contato ? String(nome_contato).trim() : null, email ? String(email).trim() : null, telefone ? String(telefone).trim() : null, observacoes ? String(observacoes).trim() : null, data_cadastro],
            function(err) {
                if (err) return res.status(500).json({ error: 'Erro ao cadastrar fornecedor.', details: err.message });
                res.status(201).json({
                    message: 'Fornecedor cadastrado com sucesso!',
                    id_fornecedor: this.lastID,
                    id_estoque: parseInt(id),
                    empresa: String(empresa).trim(),
                    nome_contato: nome_contato ? String(nome_contato).trim() : null,
                    email: email ? String(email).trim() : null,
                    telefone: telefone ? String(telefone).trim() : null,
                    observacoes: observacoes ? String(observacoes).trim() : null,
                    data_cadastro
                });
            }
        );
    });
});

// Atualizar dados de um fornecedor
app.put('/api/estoque/fornecedores/:id_fornecedor', (req, res) => {
    const { id_fornecedor } = req.params;
    const { empresa, nome_contato, email, telefone, observacoes } = req.body;

    if (!empresa || !String(empresa).trim()) {
        return res.status(400).json({ error: 'O nome da empresa é obrigatório.' });
    }

    db.run(
        `UPDATE ESTOQUE_FORNECEDORES
         SET empresa = ?, nome_contato = ?, email = ?, telefone = ?, observacoes = ?
         WHERE id_fornecedor = ?`,
        [String(empresa).trim(), nome_contato ? String(nome_contato).trim() : null, email ? String(email).trim() : null, telefone ? String(telefone).trim() : null, observacoes ? String(observacoes).trim() : null, id_fornecedor],
        function(err) {
            if (err) return res.status(500).json({ error: 'Erro ao atualizar fornecedor.' });
            if (this.changes === 0) return res.status(404).json({ error: 'Fornecedor não encontrado.' });
            res.json({ message: 'Fornecedor atualizado com sucesso!' });
        }
    );
});

// Remover fornecedor
app.delete('/api/estoque/fornecedores/:id_fornecedor', (req, res) => {
    const { id_fornecedor } = req.params;
    db.run(`DELETE FROM ESTOQUE_FORNECEDORES WHERE id_fornecedor = ?`, [id_fornecedor], function(err) {
        if (err) return res.status(500).json({ error: 'Erro ao remover fornecedor.' });
        if (this.changes === 0) return res.status(404).json({ error: 'Fornecedor não encontrado.' });
        res.json({ message: 'Fornecedor removido com sucesso!' });
    });
});

// Upload de arquivos para um item do estoque estratégico (máx 2 de cada tipo)
app.post('/api/estoque/:id/arquivos', uploadEstoque.single('file'), (req, res) => {
    const { id } = req.params;
    const { tipo } = req.body; // 'datasheet' ou 'plaqueta'
    const removerLocal = () => {
        if (req.file && req.file.path && fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
    };
    
    if (!req.file) {
        return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
    }
    
    if (tipo !== 'datasheet' && tipo !== 'plaqueta') {
        removerLocal();
        return res.status(400).json({ error: "Tipo de arquivo inválido. Deve ser 'datasheet' ou 'plaqueta'." });
    }

    const ext = path.extname(req.file.originalname).toLowerCase();
    if (tipo === 'datasheet' && ext !== '.pdf') {
        removerLocal();
        return res.status(400).json({ error: 'O datasheet deve ser um arquivo no formato PDF.' });
    }
    if (tipo === 'plaqueta' && !['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext)) {
        removerLocal();
        return res.status(400).json({ error: 'A plaqueta deve ser uma imagem (PNG, JPG, JPEG, GIF, WEBP).' });
    }

    // Verificar se já atingiu o limite de 2 arquivos do mesmo tipo
    db.get(
        `SELECT COUNT(*) as total FROM ESTOQUE_ARQUIVOS WHERE id_estoque = ? AND tipo = ?`,
        [id, tipo],
        async (err, row) => {
            if (err) {
                removerLocal();
                return res.status(500).json({ error: 'Erro ao verificar quantidade de arquivos.' });
            }

            if (row && row.total >= 2) {
                removerLocal();
                return res.status(400).json({ error: `Limite de 2 arquivos do tipo ${tipo} já foi atingido para este item.` });
            }

            // Salvar no banco
            const data_inclusao = new Date().toISOString();
            let relativePath = null;
            try {
                if (USE_BLOB) {
                    relativePath = await salvarArquivoBlob(req.file, `estoque/item_${id}`);
                } else {
                    relativePath = `/DATA/estoque/item_${id}/${req.file.filename}`;
                }
            } catch (errBlob) {
                return res.status(500).json({ error: errBlob.message });
            }
            const query = `
                INSERT INTO ESTOQUE_ARQUIVOS (id_estoque, tipo, caminho_arquivo, nome_original, data_inclusao)
                VALUES (?, ?, ?, ?, ?)
            `;

            db.run(query, [id, tipo, relativePath, req.file.originalname, data_inclusao], function(err2) {
                if (err2) {
                    if (fs.existsSync(req.file.path)) fs.unlinkSync(req.file.path);
                    return res.status(500).json({ error: 'Erro ao registrar arquivo no banco de dados.' });
                }

                res.status(201).json({
                    message: 'Arquivo enviado com sucesso!',
                    arquivo: {
                        id_arquivo: this.lastID,
                        id_estoque: parseInt(id),
                        tipo,
                        caminho_arquivo: relativePath,
                        nome_original: req.file.originalname,
                        data_inclusao
                    }
                });
            });
        }
    );
});

// Remover arquivo anexo do estoque
app.delete('/api/estoque/arquivos/:id_arquivo', (req, res) => {
    const { id_arquivo } = req.params;
    
    db.get(`SELECT caminho_arquivo FROM ESTOQUE_ARQUIVOS WHERE id_arquivo = ?`, [id_arquivo], (err, row) => {
        if (err) return res.status(500).json({ error: 'Erro ao buscar arquivo no banco.' });
        if (!row) return res.status(404).json({ error: 'Arquivo não encontrado.' });
        
        // Deletar o arquivo do disco
        const actualPath = path.join(__dirname, row.caminho_arquivo);
        try {
            if (fs.existsSync(actualPath)) {
                fs.unlinkSync(actualPath);
            }
        } catch (fileErr) {
            console.error('Erro ao remover arquivo físico:', fileErr);
        }

        // Remover do banco
        db.run(`DELETE FROM ESTOQUE_ARQUIVOS WHERE id_arquivo = ?`, [id_arquivo], function(err2) {
            if (err2) return res.status(500).json({ error: 'Erro ao remover registro de arquivo do banco.' });
            res.json({ message: 'Arquivo removido com sucesso!' });
        });
    });
});

// Atualizar quantidade, peso ou valor estimado de um item
app.patch('/api/estoque/:id', (req, res) => {
    const { id } = req.params;
    const { quantidade, quantidade_estimada_kg, valor_estimado } = req.body;

    if (quantidade !== undefined) {
        if (quantidade < 0) return res.status(400).json({ error: 'Quantidade inválida.' });
        db.run(`UPDATE ESTOQUE_ESTRATEGICO SET quantidade = ? WHERE id_estoque = ?`, [quantidade, id], function(err) {
            if (err) return res.status(500).json({ error: 'Erro ao atualizar quantidade.' });
            if (this.changes === 0) return res.status(404).json({ error: 'Item não encontrado.' });
            res.json({ message: 'Quantidade atualizada com sucesso!' });
        });
    } else if (quantidade_estimada_kg !== undefined) {
        if (quantidade_estimada_kg < 0) return res.status(400).json({ error: 'Quantidade (Kg) inválida.' });
        db.run(`UPDATE ESTOQUE_ESTRATEGICO SET quantidade_estimada_kg = ? WHERE id_estoque = ?`, [quantidade_estimada_kg, id], function(err) {
            if (err) return res.status(500).json({ error: 'Erro ao atualizar quantidade (Kg).' });
            if (this.changes === 0) return res.status(404).json({ error: 'Item não encontrado.' });
            res.json({ message: 'Quantidade (Kg) atualizada com sucesso!' });
        });
    } else if (valor_estimado !== undefined) {
        db.run(`UPDATE ESTOQUE_ESTRATEGICO SET valor_estimado = ? WHERE id_estoque = ?`, [valor_estimado, id], function(err) {
            if (err) return res.status(500).json({ error: 'Erro ao atualizar valor estimado.' });
            if (this.changes === 0) return res.status(404).json({ error: 'Item não encontrado.' });
            
            // Buscar o fabricante e modelo do item para atualizar ativos compatíveis no contrato
            db.get(`SELECT fabricante, modelo FROM ESTOQUE_ESTRATEGICO WHERE id_estoque = ?`, [id], (err2, item) => {
                if (!err2 && item && item.fabricante && item.modelo) {
                    db.run(
                        `UPDATE ATIVOS_CONTRATO 
                         SET valor_estimado = ?
                         WHERE LOWER(TRIM(fabricante)) = LOWER(TRIM(?))
                           AND LOWER(TRIM(modelo)) = LOWER(TRIM(?))`,
                        [valor_estimado, item.fabricante, item.modelo]
                    );
                }
            });

            res.json({ message: 'Valor estimado atualizado com sucesso!' });
        });
    } else {
        return res.status(400).json({ error: 'Nenhum campo para atualizar fornecido.' });
    }
});

// Atualizar todas as características de um item do estoque
app.put('/api/estoque/:id', (req, res) => {
    const { id } = req.params;
    const {
        quantidade, potencia_nominal, potencia_unidade, velocidade_nominal, frequencia, tensao,
        corrente_nominal, fator_potencia, classe_isolamento, grau_protecao, tipo_partida, cabo_vias,
        cabo_bitola, cabo_malha, carcaca, pes_dimensoes, furos_axial, furos_radial, eixo_diametro,
        eixo_comprimento, rolamento_dianteiro, rolamento_traseiro,
        fabricante, modelo, material_condutor, bitola_fio_awg, classe_termica, tipo_fio, verniz_impregnacao, quantidade_estimada_kg,
        quantidade_bobinas, voltas_por_bobina,
        caixa_posicao, caixa_altura, caixa_largura, caixa_profundidade,
        caixa_terminais, caixa_medida_terminal, valor_estimado,
        ativo_status, order_number, resumo, descricao, codigo_substituto,
        sala, prateleira, nivel
    } = req.body;

    const query = `
        UPDATE ESTOQUE_ESTRATEGICO SET
            quantidade = ?, potencia_nominal = ?, potencia_unidade = ?, velocidade_nominal = ?, frequencia = ?, tensao = ?,
            corrente_nominal = ?, fator_potencia = ?, classe_isolamento = ?, grau_protecao = ?, tipo_partida = ?,
            cabo_vias = ?, cabo_bitola = ?, cabo_malha = ?, carcaca = ?, pes_dimensoes = ?, furos_axial = ?,
            furos_radial = ?, eixo_diametro = ?, eixo_comprimento = ?, rolamento_dianteiro = ?, rolamento_traseiro = ?,
            fabricante = ?, modelo = ?, material_condutor = ?, bitola_fio_awg = ?, classe_termica = ?, tipo_fio = ?, verniz_impregnacao = ?, quantidade_estimada_kg = ?,
            quantidade_bobinas = ?, voltas_por_bobina = ?,
            caixa_posicao = ?, caixa_altura = ?, caixa_largura = ?, caixa_profundidade = ?, caixa_terminais = ?, caixa_medida_terminal = ?,
            valor_estimado = ?, ativo_status = ?, order_number = ?, resumo = ?, descricao = ?, codigo_substituto = ?,
            sala = ?, prateleira = ?, nivel = ?
        WHERE id_estoque = ?
    `;

    db.run(query, [
        quantidade, potencia_nominal, potencia_unidade, velocidade_nominal, frequencia, tensao,
        corrente_nominal, fator_potencia, classe_isolamento, grau_protecao, tipo_partida, cabo_vias,
        cabo_bitola, cabo_malha, carcaca, pes_dimensoes, furos_axial, furos_radial, eixo_diametro,
        eixo_comprimento, rolamento_dianteiro, rolamento_traseiro,
        fabricante, modelo, material_condutor, bitola_fio_awg, classe_termica, tipo_fio, verniz_impregnacao, quantidade_estimada_kg,
        quantidade_bobinas, voltas_por_bobina,
        caixa_posicao, caixa_altura, caixa_largura, caixa_profundidade,
        caixa_terminais, caixa_medida_terminal, valor_estimado || null,
        ativo_status || 'Vigente', order_number || null, resumo || null, descricao || null, codigo_substituto || null,
        sala || null, prateleira || null, nivel || null, id
    ], function(err) {
        if (err) return res.status(500).json({ error: 'Erro ao atualizar item do estoque.', details: err.message });
        if (this.changes === 0) return res.status(404).json({ error: 'Item não encontrado.' });

        // Sincronizar com ATIVOS_CONTRATO
        if (fabricante && modelo && valor_estimado !== undefined) {
            db.run(
                `UPDATE ATIVOS_CONTRATO 
                 SET valor_estimado = ?
                 WHERE LOWER(TRIM(fabricante)) = LOWER(TRIM(?))
                   AND LOWER(TRIM(modelo)) = LOWER(TRIM(?))`,
                [valor_estimado, fabricante, modelo]
            );
        }

        res.json({ message: 'Item updated successfully!' });
    });
});

// Remover item do estoque e seus arquivos associados
app.delete('/api/estoque/:id', (req, res) => {
    const { id } = req.params;
    
    db.all(`SELECT caminho_arquivo FROM ESTOQUE_ARQUIVOS WHERE id_estoque = ?`, [id], (err, files) => {
        if (!err && files) {
            files.forEach(file => {
                const actualPath = path.join(__dirname, file.caminho_arquivo);
                try {
                    if (fs.existsSync(actualPath)) {
                        fs.unlinkSync(actualPath);
                    }
                } catch (e) {}
            });
        }
        
        const dirPath = path.join(__dirname, 'DATA', 'estoque', `item_${id}`);
        try {
            if (fs.existsSync(dirPath)) {
                fs.rmSync(dirPath, { recursive: true, force: true });
            }
        } catch (e) {}

        db.run(`DELETE FROM ESTOQUE_FORNECEDORES WHERE id_estoque = ?`, [id], () => {});

        db.run(`DELETE FROM ESTOQUE_ESTRATEGICO WHERE id_estoque = ?`, [id], function(err2) {
            if (err2) return res.status(500).json({ error: 'Erro ao remover item.' });
            if (this.changes === 0) return res.status(404).json({ error: 'Item não encontrado.' });
            res.json({ message: 'Item removido com sucesso!' });
        });
    });
});

// ─── Configurações do Sistema e Modo Simulado ────────────────────────────────

app.get('/api/configuracoes', (req, res) => {
    db.all(`SELECT * FROM CONFIGURACOES_SISTEMA`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: 'Erro ao buscar configurações.' });
        const configMap = {};
        (rows || []).forEach(r => {
            configMap[r.chave] = r.valor;
        });
        res.json(configMap);
    });
});

app.put('/api/configuracoes', (req, res) => {
    const configs = req.body.configs || req.body;
    if (!configs || typeof configs !== 'object') {
        return res.status(400).json({ error: 'Objeto de configurações inválido.' });
    }

    const keys = Object.keys(configs).filter(k => k !== 'configs');
    let pendentes = keys.length;
    if (pendentes === 0) return res.json({ message: 'Nenhuma alteração.' });

    keys.forEach(k => {
        db.run(
            `INSERT INTO CONFIGURACOES_SISTEMA (chave, valor) VALUES (?, ?)
             ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor`,
            [k, String(configs[k] ?? '')],
            (err) => {
                pendentes--;
                if (pendentes === 0) {
                    res.json({ message: 'Configurações atualizadas com sucesso!' });
                }
            }
        );
    });
});

app.post('/api/configuracoes/testar-smtp', async (req, res) => {
    db.all(`SELECT * FROM CONFIGURACOES_SISTEMA`, [], async (errCfg, cfgRows) => {
        const configMap = {};
        (cfgRows || []).forEach(r => { configMap[r.chave] = r.valor; });

        const host = req.body.host || req.body.smtp_host || configMap['smtp_host'];
        const port = req.body.port || req.body.smtp_port || configMap['smtp_port'] || 587;
        const secure = req.body.secure ?? req.body.smtp_secure ?? configMap['smtp_secure'];
        const user = req.body.user || req.body.smtp_user || configMap['smtp_user'];
        const pass = req.body.pass || req.body.smtp_pass || configMap['smtp_pass'];
        const remetente = req.body.remetente || req.body.email_remetente || configMap['email_remetente'] || user;
        const destino = req.body.destino || req.body.destinatario || req.body.destinatario_teste;

        if (!host || !user) {
            return res.status(400).json({ error: 'Host e usuário SMTP são obrigatórios para teste.' });
        }
        if (!pass || String(pass).trim() === '') {
            return res.status(400).json({ 
                error: 'A Senha / App Password do e-mail não foi preenchida. Para contas Gmail (smtp.gmail.com), gere uma Senha de App de 16 caracteres em myaccount.google.com/apppasswords e cole no campo Senha.' 
            });
        }

        try {
            const transporter = nodemailer.createTransport({
                host: host,
                port: parseInt(port) || 587,
                secure: secure === '1' || secure === true || parseInt(port) === 465,
                auth: { user, pass }
            });

            await transporter.verify();

            if (destino) {
                await transporter.sendMail({
                    from: remetente || user,
                    to: destino,
                    subject: '[AssetCare] Teste de Conexão SMTP',
                    text: 'Olá! Este é um e-mail de teste gerado pelo AssetCare para validar sua configuração de envio SMTP.'
                });
            }

            res.json({ message: 'Conexão SMTP validada com sucesso!' + (destino ? ` E-mail de teste enviado para ${destino}.` : '') });
        } catch (err) {
            res.status(500).json({ error: `Falha no teste SMTP: ${err.message}` });
        }
    });
});

// ─── Ordens de Cotação Automática (RFQ) ──────────────────────────────────────

// Listar todas as ordens de cotação
app.get('/api/cotacoes', (req, res) => {
    const query = `
        SELECT 
            c.*,
            e.codigo_estoque,
            e.codigo_estoque AS codigo_item,
            e.tipo_ativo,
            e.tipo_ativo AS item_tipo,
            e.fabricante,
            e.fabricante AS item_fabricante,
            e.modelo,
            e.modelo AS item_modelo,
            e.quantidade AS estoque_atual,
            e.quantidade AS item_quantidade,
            e.order_number,
            e.resumo,
            e.descricao,
            e.potencia_nominal,
            e.potencia_unidade,
            e.velocidade_nominal,
            e.tensao,
            e.corrente_nominal,
            e.fator_potencia,
            e.frequencia,
            e.carcaca,
            e.bitola_fio_awg,
            e.rolamento_dianteiro,
            e.rolamento_traseiro,
            COUNT(DISTINCT cf.id_consulta) as total_fornecedores,
            COUNT(DISTINCT cf.id_consulta) as total_fornecedores_vinculados,
            COUNT(DISTINCT CASE WHEN cf.status_envio IN ('ENVIADO', 'SIMULADO_SUCESSO') THEN cf.id_consulta END) as total_enviados,
            COUNT(DISTINCT CASE WHEN cf.status_resposta = 'RESPONDIDO' THEN cf.id_consulta END) as total_respostas
        FROM COTACAO_SOLICITACOES c
        LEFT JOIN ESTOQUE_ESTRATEGICO e ON c.id_estoque = e.id_estoque
        LEFT JOIN COTACAO_FORNECEDORES cf ON c.id_cotacao = cf.id_cotacao
        GROUP BY c.id_cotacao
        ORDER BY c.id_cotacao DESC
    `;
    db.all(query, [], (err, rows) => {
        if (err) return res.status(500).json({ error: 'Erro ao buscar cotações.' });
        res.json(rows || []);
    });
});

// Detalhes completos de uma ordem de cotação
app.get('/api/cotacoes/:id', (req, res) => {
    const { id } = req.params;
    db.get(
        `SELECT c.*, 
                e.codigo_estoque, e.codigo_estoque AS codigo_item,
                e.tipo_ativo, e.tipo_ativo AS item_tipo,
                e.fabricante, e.fabricante AS item_fabricante,
                e.modelo, e.modelo AS item_modelo,
                e.quantidade as estoque_atual, e.quantidade AS item_quantidade,
                e.potencia_nominal, e.potencia_nominal AS potencia,
                e.potencia_unidade, e.velocidade_nominal, e.velocidade_nominal AS rpm,
                e.tensao, e.corrente_nominal,
                e.fator_potencia, e.frequencia, e.carcaca, e.grau_protecao, e.classe_isolamento, e.eixo_diametro,
                e.rolamento_dianteiro, e.rolamento_traseiro, e.order_number, e.resumo, e.descricao, e.bitola_fio_awg
         FROM COTACAO_SOLICITACOES c
         LEFT JOIN ESTOQUE_ESTRATEGICO e ON c.id_estoque = e.id_estoque
         WHERE c.id_cotacao = ?`,
        [id],
        (err, cotacao) => {
            if (err) return res.status(500).json({ error: 'Erro ao buscar cotação.' });
            if (!cotacao) return res.status(404).json({ error: 'Cotação não encontrada.' });

            db.all(
                `SELECT cf.*, cm.assunto as msg_assunto, cm.caminho_arquivo as msg_caminho
                 FROM COTACAO_FORNECEDORES cf
                 LEFT JOIN COTACAO_MENSAGENS_ENVIO cm ON cf.id_consulta = cm.id_consulta
                 WHERE cf.id_cotacao = ?`,
                [id],
                (err2, fornecedores) => {
                    if (err2) return res.status(500).json({ error: 'Erro ao buscar fornecedores da cotação.' });
                    cotacao.fornecedores = fornecedores || [];

                    db.all(
                        `SELECT * FROM ESTOQUE_FORNECEDORES WHERE id_estoque = ?`,
                        [cotacao.id_estoque],
                        (err3, fornDisponiveis) => {
                            cotacao.fornecedores_disponiveis = fornDisponiveis || [];

                            // Buscar mensagens de envio já registradas
                            db.all(
                                `SELECT cm.*, cf.empresa, cf.nome_contato, cf.email_destinatario
                                 FROM COTACAO_MENSAGENS_ENVIO cm
                                 JOIN COTACAO_FORNECEDORES cf ON cm.id_consulta = cf.id_consulta
                                 WHERE cf.id_cotacao = ?`,
                                [id],
                                (errM, msgs) => {
                                    cotacao.mensagens = msgs || [];

                                    // Gerar minuta preparada do e-mail para prévia imediata
                                    db.all(`SELECT * FROM CONFIGURACOES_SISTEMA`, [], (errCfg, cfgRows) => {
                                        const configMap = {};
                                        (cfgRows || []).forEach(r => { configMap[r.chave] = r.valor; });
                                        const primeiroForn = (cotacao.fornecedores && cotacao.fornecedores[0]) || (cotacao.fornecedores_disponiveis && cotacao.fornecedores_disponiveis[0]) || null;
                                        cotacao.minuta_preparada = gerarMinutaEmailRFQ({
                                            rfq_reference: cotacao.codigo_rfq,
                                            item: cotacao,
                                            fornecedor: primeiroForn,
                                            quantidade: cotacao.quantidade_solicitada,
                                            unidade: cotacao.unidade_medida || 'und',
                                            delivery_address: cotacao.endereco_entrega || configMap['endereco_entrega_padrao'],
                                            sender_signature: configMap['assinatura_padrao']
                                        });

                                        res.json(cotacao);
                                    });
                                }
                            );
                        }
                    );
                }
            );
        }
    );
});

// Pré-visualização do e-mail em inglês para um fornecedor
app.get('/api/cotacoes/:id/preview-email', (req, res) => {
    const { id } = req.params;
    const { id_fornecedor } = req.query;

    db.get(
        `SELECT c.*, e.*
         FROM COTACAO_SOLICITACOES c
         JOIN ESTOQUE_ESTRATEGICO e ON c.id_estoque = e.id_estoque
         WHERE c.id_cotacao = ?`,
        [id],
        (err, item) => {
            if (err || !item) return res.status(404).json({ error: 'Cotação ou item não encontrado.' });

            db.all(`SELECT * FROM CONFIGURACOES_SISTEMA`, [], (errCfg, cfgRows) => {
                const configMap = {};
                (cfgRows || []).forEach(r => { configMap[r.chave] = r.valor; });

                const getForn = (cb) => {
                    if (id_fornecedor) {
                        db.get(`SELECT * FROM ESTOQUE_FORNECEDORES WHERE id_fornecedor = ?`, [id_fornecedor], (eF, f) => cb(f));
                    } else {
                        db.get(`SELECT * FROM ESTOQUE_FORNECEDORES WHERE id_estoque = ? LIMIT 1`, [item.id_estoque], (eF, f) => cb(f));
                    }
                };

                getForn((fornecedor) => {
                    const minuta = gerarMinutaEmailRFQ({
                        rfq_reference: item.codigo_rfq,
                        item: item,
                        fornecedor: fornecedor,
                        quantidade: item.quantidade_solicitada,
                        unidade: item.unidade_medida || 'und',
                        delivery_address: item.endereco_entrega || configMap['endereco_entrega_padrao'],
                        sender_signature: configMap['assinatura_padrao']
                    });
                    res.json({
                        assunto: minuta.assunto,
                        corpoTexto: minuta.corpoTexto,
                        corpo_texto: minuta.corpoTexto,
                        corpoHtml: minuta.corpoHtml,
                        corpo_html: minuta.corpoHtml,
                        modo_simulado: true
                    });
                });
            });
        }
    );
});

// Detectar automaticamente itens críticos no estoque e gerar solicitações Rascunho
app.post('/api/cotacoes/detectar-criticos', (req, res) => {
    // 1. Buscar estoque
    db.all(`SELECT * FROM ESTOQUE_ESTRATEGICO`, [], (err, itens) => {
        if (err) return res.status(500).json({ error: 'Erro ao buscar estoque estratégico.' });

        // 2. Buscar cotações abertas existentes para não duplicar
        db.all(`SELECT id_estoque FROM COTACAO_SOLICITACOES WHERE status IN ('RASCUNHO', 'APROVADO', 'ENVIADO')`, [], (errCot, cotAbertas) => {
            if (errCot) return res.status(500).json({ error: 'Erro ao verificar cotações ativas.' });

            const estoquesComCotacao = new Set((cotAbertas || []).map(c => c.id_estoque));

            // 3. Buscar contratos ativos para cálculo de capacidade (compatível com coluna status ou status_contrato)
            db.all(`SELECT id_contrato, status FROM CONTRATOS WHERE status = 'Ativo' OR status_contrato = 'Ativo'`, [], (errContr, contratos) => {
                const contratosAtivosIds = new Set((contratos || []).map(c => c.id_contrato));

                db.all(`SELECT * FROM ATIVOS_CONTRATO`, [], (errAtivos, ativos) => {
                    const ativosValidos = (ativos || []).filter(a => contratosAtivosIds.has(a.id_contrato));

                    // Mapeamento de contagem para rolamentos no campo
                    const countsRol = {};
                    ativosValidos.forEach(a => {
                        if (a.tipo_ativo && a.tipo_ativo.startsWith('Motor Elétrico')) {
                            if (a.rolamento_dianteiro) {
                                const m = a.rolamento_dianteiro.trim().toUpperCase();
                                if (m && m !== '—' && m !== 'N/A') countsRol[m] = (countsRol[m] || 0) + 1;
                            }
                            if (a.rolamento_traseiro) {
                                const m = a.rolamento_traseiro.trim().toUpperCase();
                                if (m && m !== '—' && m !== 'N/A') countsRol[m] = (countsRol[m] || 0) + 1;
                            }
                        }
                    });

                    // Identificar itens críticos
                    const criticos = [];

                    (itens || []).forEach(item => {
                        if (estoquesComCotacao.has(item.id_estoque)) return; // Já possui cotação aberta

                        let isCritico = false;
                        let motivo = '';
                        let qtdSugerida = 1;

                        const qtdAtual = item.quantidade || 0;

                        if (qtdAtual === 0) {
                            isCritico = true;
                            motivo = 'Estoque físico zerado (0 und)';
                            qtdSugerida = 1;
                        } else if (item.tipo_ativo === 'Rolamento Estratégico') {
                            const modKey = String(item.modelo || '').trim().toUpperCase();
                            const qtdCampo = countsRol[modKey] || 0;
                            const ideal = qtdCampo > 0 ? Math.ceil(qtdCampo / 5) : 0;
                            if (qtdAtual < ideal) {
                                isCritico = true;
                                motivo = `Estoque abaixo do ideal (${qtdAtual}/${ideal} und)`;
                                qtdSugerida = ideal - qtdAtual;
                            }
                        } else if (item.tipo_ativo && item.tipo_ativo.startsWith('Motor Elétrico')) {
                            // Cobertura 1 para 3 contratos
                            const norm = val => String(val || '').replace(/\s+/g, '').toLowerCase();
                            const compativeis = ativosValidos.filter(a => {
                                if (a.tipo_ativo !== item.tipo_ativo) return false;
                                return norm(a.potencia_nominal) === norm(item.potencia_nominal) &&
                                       norm(a.potencia_unidade) === norm(item.potencia_unidade) &&
                                       norm(a.velocidade_nominal) === norm(item.velocidade_nominal) &&
                                       norm(a.eixo_diametro) === norm(item.eixo_diametro);
                            });
                            const capacidade = qtdAtual * 3;
                            if (compativeis.length >= capacidade) {
                                isCritico = true;
                                motivo = `Capacidade de cobertura esgotada (${compativeis.length}/${capacidade} usados)`;
                                qtdSugerida = Math.ceil((compativeis.length - capacidade + 1) / 3);
                            }
                        }

                        if (isCritico) {
                            criticos.push({ item, motivo, qtdSugerida });
                        }
                    });

                    if (criticos.length === 0) {
                        return res.json({ message: 'Nenhum novo item crítico identificado que necessite de cotação.', criados: 0 });
                    }

                    // Obter endereço de entrega padrão
                    db.get(`SELECT valor FROM CONFIGURACOES_SISTEMA WHERE chave = 'endereco_entrega_padrao'`, [], (errEnd, endRow) => {
                        const enderecoEntrega = (endRow && endRow.valor) ? endRow.valor : 'Avenida Industrial, 1000 - Galpão 4, São Paulo - SP';
                        const now = new Date().toISOString();
                        const ano = new Date().getFullYear();

                        // Buscar o último número sequencial uma única vez para evitar colisão de chave UNIQUE
                        db.get(
                            `SELECT codigo_rfq FROM COTACAO_SOLICITACOES WHERE codigo_rfq LIKE 'RFQ-${ano}-%' ORDER BY id_cotacao DESC LIMIT 1`,
                            [],
                            (errCod, row) => {
                                let seqAtual = 0;
                                if (row && row.codigo_rfq) {
                                    const parts = row.codigo_rfq.split('-');
                                    if (parts.length >= 3) {
                                        const num = parseInt(parts[2], 10);
                                        if (!isNaN(num)) seqAtual = num;
                                    }
                                }

                                let criados = 0;
                                let index = 0;

                                function processarProximoCritico() {
                                    if (index >= criticos.length) {
                                        return res.json({ message: `${criados} ordens de cotação em rascunho geradas com sucesso!`, criados });
                                    }

                                    const crit = criticos[index];
                                    index++;
                                    seqAtual++;
                                    const codigo_rfq = `RFQ-${ano}-${String(seqAtual).padStart(4, '0')}`;

                                    db.run(
                                        `INSERT INTO COTACAO_SOLICITACOES 
                                         (codigo_rfq, id_estoque, quantidade_solicitada, unidade_medida, status, motivo_criticidade, endereco_entrega, data_criacao, usuario_criador)
                                         VALUES (?, ?, ?, ?, 'RASCUNHO', ?, ?, ?, ?)`,
                                        [codigo_rfq, crit.item.id_estoque, crit.qtdSugerida, (crit.item.tipo_ativo === 'Fio de Rebobinamento' ? 'kg' : 'und'), crit.motivo, enderecoEntrega, now, 'Sistema (Detecção Automática)'],
                                        function(errIns) {
                                            if (errIns) {
                                                console.error(`Erro ao inserir RFQ para item ${crit.item.codigo_estoque || crit.item.id_estoque}:`, errIns.message);
                                                processarProximoCritico();
                                                return;
                                            }

                                            const id_cotacao = this.lastID;
                                            criados++;

                                            // Vincular os fornecedores cadastrados deste item
                                            db.all(`SELECT * FROM ESTOQUE_FORNECEDORES WHERE id_estoque = ?`, [crit.item.id_estoque], (errF, fornecedores) => {
                                                if (!errF && fornecedores && fornecedores.length > 0) {
                                                    let fCount = fornecedores.length;
                                                    fornecedores.forEach(f => {
                                                        db.run(
                                                            `INSERT INTO COTACAO_FORNECEDORES (id_cotacao, id_fornecedor, empresa, nome_contato, email_destinatario, telefone)
                                                             VALUES (?, ?, ?, ?, ?, ?)`,
                                                            [id_cotacao, f.id_fornecedor, f.empresa, f.nome_contato, f.email || '', f.telefone || ''],
                                                            () => {
                                                                fCount--;
                                                                if (fCount === 0) processarProximoCritico();
                                                            }
                                                        );
                                                    });
                                                } else {
                                                    processarProximoCritico();
                                                }
                                            });
                                        }
                                    );
                                }

                                processarProximoCritico();
                            }
                        );
                    });
                });
            });
        });
    });
});

// Criar nova ordem de cotação manual
app.post('/api/cotacoes', (req, res) => {
    const id_estoque = req.body.id_estoque || req.body.id_item_estoque;
    const quantidade_solicitada = req.body.quantidade_solicitada;
    const unidade_medida = req.body.unidade_medida;
    const motivo_criticidade = req.body.motivo_criticidade || req.body.motivo || 'Solicitação Manual';
    const notas_internas = req.body.notas_internas;
    const usuario_criador = req.body.usuario_criador;

    if (!id_estoque || !quantidade_solicitada) {
        return res.status(400).json({ error: 'Item de estoque e quantidade solicitada são obrigatórios.' });
    }

    // Verificar se já existe cotação aberta para este item
    db.get(
        `SELECT id_cotacao, codigo_rfq FROM COTACAO_SOLICITACOES WHERE id_estoque = ? AND status IN ('RASCUNHO', 'APROVADO', 'ENVIADO')`,
        [id_estoque],
        (errCheck, cotAberta) => {
            if (cotAberta) {
                return res.status(400).json({ error: `Já existe uma cotação aberta (${cotAberta.codigo_rfq}) para este item.` });
            }

            db.get(`SELECT valor FROM CONFIGURACOES_SISTEMA WHERE chave = 'endereco_entrega_padrao'`, [], (errEnd, endRow) => {
                const endereco = (endRow && endRow.valor) ? endRow.valor : '';
                const now = new Date().toISOString();

                gerarCodigoRFQ((codigo_rfq) => {
                    db.run(
                        `INSERT INTO COTACAO_SOLICITACOES
                         (codigo_rfq, id_estoque, quantidade_solicitada, unidade_medida, status, motivo_criticidade, endereco_entrega, notas_internas, data_criacao, usuario_criador)
                         VALUES (?, ?, ?, ?, 'RASCUNHO', ?, ?, ?, ?, ?)`,
                        [codigo_rfq, id_estoque, parseFloat(quantidade_solicitada) || 1, unidade_medida || 'und', motivo_criticidade || 'Solicitação Manual', endereco, notas_internas || null, now, usuario_criador || 'Gestor'],
                        function(errIns) {
                            if (errIns) return res.status(500).json({ error: 'Erro ao criar ordem de cotação.' });
                            const id_cotacao = this.lastID;

                            // Vincular fornecedores cadastrados para o item
                            db.all(`SELECT * FROM ESTOQUE_FORNECEDORES WHERE id_estoque = ?`, [id_estoque], (errF, fornecedores) => {
                                if (!errF && fornecedores) {
                                    fornecedores.forEach(f => {
                                        db.run(
                                            `INSERT INTO COTACAO_FORNECEDORES (id_cotacao, id_fornecedor, empresa, nome_contato, email_destinatario, telefone)
                                             VALUES (?, ?, ?, ?, ?, ?)`,
                                            [id_cotacao, f.id_fornecedor, f.empresa, f.nome_contato, f.email || '', f.telefone || '']
                                        );
                                    });
                                }
                                res.status(201).json({ message: 'Ordem de cotação criada com sucesso!', id_cotacao, codigo_rfq });
                            });
                        }
                    );
                });
            });
        }
    );
});

// Atualizar rascunho de cotação (quantidade, fornecedores, etc.)
app.put('/api/cotacoes/:id', (req, res) => {
    const { id } = req.params;
    const { quantidade_solicitada, unidade_medida, endereco_entrega, notas_internas, fornecedores_selecionados } = req.body;

    db.get(`SELECT status FROM COTACAO_SOLICITACOES WHERE id_cotacao = ?`, [id], (err, cot) => {
        if (err || !cot) return res.status(404).json({ error: 'Cotação não encontrada.' });
        if (cot.status === 'ENVIADO' || cot.status === 'CONCLUIDO') {
            return res.status(400).json({ error: 'Não é possível alterar uma cotação que já foi enviada ou concluída.' });
        }

        db.run(
            `UPDATE COTACAO_SOLICITACOES 
             SET quantidade_solicitada = ?, unidade_medida = ?, endereco_entrega = ?, notas_internas = ?
             WHERE id_cotacao = ?`,
            [parseFloat(quantidade_solicitada) || 1, unidade_medida || 'und', endereco_entrega || '', notas_internas || '', id],
            (errUp) => {
                if (errUp) return res.status(500).json({ error: 'Erro ao atualizar cotação.' });

                // Se enviou lista de fornecedores selecionados, sincronizar
                if (Array.isArray(fornecedores_selecionados)) {
                    db.run(`DELETE FROM COTACAO_FORNECEDORES WHERE id_cotacao = ?`, [id], () => {
                        let pendentes = fornecedores_selecionados.length;
                        if (pendentes === 0) return res.json({ message: 'Cotação atualizada!' });

                        fornecedores_selecionados.forEach(f => {
                            db.run(
                                `INSERT INTO COTACAO_FORNECEDORES (id_cotacao, id_fornecedor, empresa, nome_contato, email_destinatario, telefone)
                                 VALUES (?, ?, ?, ?, ?, ?)`,
                                [id, f.id_fornecedor, f.empresa, f.nome_contato, f.email || '', f.telefone || ''],
                                () => {
                                    pendentes--;
                                    if (pendentes === 0) res.json({ message: 'Cotação atualizada!' });
                                }
                            );
                        });
                    });
                } else {
                    res.json({ message: 'Cotação atualizada com sucesso!' });
                }
            }
        );
    });
});

// Aprovar e Disparar Cotação (Modo Simulado por padrão ou SMTP real)
app.post('/api/cotacoes/:id/aprovar-enviar', (req, res) => {
    const { id } = req.params;
    const { usuario_aprovador } = req.body;

    // 1. Buscar cotação e item
    db.get(
        `SELECT c.*, e.*
         FROM COTACAO_SOLICITACOES c
         JOIN ESTOQUE_ESTRATEGICO e ON c.id_estoque = e.id_estoque
         WHERE c.id_cotacao = ?`,
        [id],
        (err, item) => {
            if (err || !item) return res.status(404).json({ error: 'Cotação não encontrada.' });

            if (item.status === 'ENVIADO') {
                return res.status(400).json({ error: 'Esta cotação já foi aprovada e enviada.' });
            }

            // 2. Buscar fornecedores da cotação
            db.all(`SELECT * FROM COTACAO_FORNECEDORES WHERE id_cotacao = ?`, [id], (errF, fornecedores) => {
                if (errF || !fornecedores || fornecedores.length === 0) {
                    return res.status(400).json({ error: 'Nenhum fornecedor selecionado para envio desta cotação.' });
                }

                // 3. Buscar configurações
                db.all(`SELECT * FROM CONFIGURACOES_SISTEMA`, [], async (errCfg, cfgRows) => {
                    const configMap = {};
                    (cfgRows || []).forEach(r => { configMap[r.chave] = r.valor; });

                    const isSimulado = configMap['modo_simulado'] !== '0';
                    const now = new Date().toISOString();
                    const deliveryAddress = item.endereco_entrega || configMap['endereco_entrega_padrao'];
                    const senderSignature = configMap['assinatura_padrao'];

                    // Criar pasta para salvar HTMLs das mensagens
                    const dirCotacao = path.join(__dirname, 'DATA', 'cotacoes', `rfq_${item.id_cotacao}`);
                    if (!fs.existsSync(dirCotacao)) fs.mkdirSync(dirCotacao, { recursive: true });

                    // Configurar transporter se não for simulado
                    let transporter = null;
                    if (!isSimulado && configMap['smtp_host']) {
                        transporter = nodemailer.createTransport({
                            host: configMap['smtp_host'],
                            port: parseInt(configMap['smtp_port']) || 587,
                            secure: configMap['smtp_secure'] === '1' || configMap['smtp_port'] === '465',
                            auth: {
                                user: configMap['smtp_user'],
                                pass: configMap['smtp_pass']
                            }
                        });
                    }

                    const resultados = [];

                    for (const f of fornecedores) {
                        const minuta = gerarMinutaEmailRFQ({
                            rfq_reference: item.codigo_rfq,
                            item: item,
                            fornecedor: f,
                            quantidade: item.quantidade_solicitada,
                            unidade: item.unidade_medida || 'und',
                            delivery_address: deliveryAddress,
                            sender_signature: senderSignature
                        });

                        const messageIdSimulado = `<${item.codigo_rfq}-${f.id_consulta}-${Date.now()}@assetcare.local>`;
                        const htmlPath = path.join(dirCotacao, `fornecedor_${f.id_consulta}.html`);
                        fs.writeFileSync(htmlPath, minuta.corpoHtml, 'utf8');
                        const caminhoRelativo = `/DATA/cotacoes/rfq_${item.id_cotacao}/fornecedor_${f.id_consulta}.html`;

                        // Salvar na tabela de mensagens geradas
                        await new Promise((resolve) => {
                            db.run(
                                `INSERT INTO COTACAO_MENSAGENS_ENVIO (id_consulta, assunto, corpo_texto, corpo_html, caminho_arquivo, data_geracao)
                                 VALUES (?, ?, ?, ?, ?, ?)`,
                                [f.id_consulta, minuta.assunto, minuta.corpoTexto, minuta.corpoHtml, caminhoRelativo, now],
                                () => resolve()
                            );
                        });

                        if (isSimulado) {
                            // MODO SIMULADO
                            await new Promise((resolve) => {
                                db.run(
                                    `UPDATE COTACAO_FORNECEDORES 
                                     SET status_envio = 'SIMULADO_SUCESSO', message_id = ?, data_envio = ?, status_resposta = 'AGUARDANDO'
                                     WHERE id_consulta = ?`,
                                    [messageIdSimulado, now, f.id_consulta],
                                    () => resolve()
                                );
                            });
                            resultados.push({ fornecedor: f.empresa, status: 'SIMULADO_SUCESSO' });
                        } else {
                            // MODO REAL SMTP
                            const destinatarioFinal = configMap['email_teste_redirecionamento'] || f.email_destinatario;
                            try {
                                const info = await transporter.sendMail({
                                    from: `"${configMap['remetente_nome'] || 'AssetCare'}" <${configMap['remetente_email'] || configMap['smtp_user']}>`,
                                    to: destinatarioFinal,
                                    subject: minuta.assunto,
                                    text: minuta.corpoTexto,
                                    html: minuta.corpoHtml
                                });

                                await new Promise((resolve) => {
                                    db.run(
                                        `UPDATE COTACAO_FORNECEDORES 
                                         SET status_envio = 'ENVIADO', message_id = ?, data_envio = ?, status_resposta = 'AGUARDANDO'
                                         WHERE id_consulta = ?`,
                                        [info.messageId || messageIdSimulado, now, f.id_consulta],
                                        () => resolve()
                                    );
                                });
                                resultados.push({ fornecedor: f.empresa, status: 'ENVIADO' });
                            } catch (errEnvio) {
                                await new Promise((resolve) => {
                                    db.run(
                                        `UPDATE COTACAO_FORNECEDORES 
                                         SET status_envio = 'FALHA', ultimo_erro = ?, tentativas_envio = tentativas_envio + 1
                                         WHERE id_consulta = ?`,
                                        [errEnvio.message, f.id_consulta],
                                        () => resolve()
                                    );
                                });
                                resultados.push({ fornecedor: f.empresa, status: 'FALHA', erro: errEnvio.message });
                            }
                        }
                    }

                    // Atualizar status da ordem de cotação
                    db.run(
                        `UPDATE COTACAO_SOLICITACOES
                         SET status = 'ENVIADO', data_aprovacao = ?, usuario_aprovador = ?
                         WHERE id_cotacao = ?`,
                        [now, usuario_aprovador || 'Gestor', id],
                        () => {
                            res.json({
                                message: isSimulado 
                                    ? `Cotação ${item.codigo_rfq} aprovada e processada em MODO SIMULADO com sucesso!` 
                                    : `Cotação ${item.codigo_rfq} aprovada e disparada via SMTP com sucesso!`,
                                modo_simulado: isSimulado,
                                resultados
                            });
                        }
                    );
                });
            });
        }
    );
});

// Cancelar ordem de cotação
app.post('/api/cotacoes/:id/cancelar', (req, res) => {
    const { id } = req.params;
    db.run(
        `UPDATE COTACAO_SOLICITACOES SET status = 'CANCELADO' WHERE id_cotacao = ?`,
        [id],
        function(err) {
            if (err) return res.status(500).json({ error: 'Erro ao cancelar cotação.' });
            res.json({ message: 'Cotação cancelada com sucesso.' });
        }
    );
});

// Reativar ordem de cotação cancelada
app.post('/api/cotacoes/:id/reativar', (req, res) => {
    const { id } = req.params;
    db.run(
        `UPDATE COTACAO_SOLICITACOES SET status = 'RASCUNHO' WHERE id_cotacao = ?`,
        [id],
        function(err) {
            if (err) return res.status(500).json({ error: 'Erro ao reativar cotação.' });
            res.json({ message: 'Cotação reativada como Rascunho com sucesso.' });
        }
    );
});

// Excluir ordem de cotação e seus e-mails/arquivos da tela e do banco
app.delete('/api/cotacoes/:id', (req, res) => {
    const { id } = req.params;
    
    // 1. Remover mensagens vinculadas
    db.run(
        `DELETE FROM COTACAO_MENSAGENS_ENVIO WHERE id_consulta IN (SELECT id_consulta FROM COTACAO_FORNECEDORES WHERE id_cotacao = ?)`,
        [id],
        (err1) => {
            if (err1) console.warn('Aviso ao excluir mensagens vinculadas:', err1.message);

            // 2. Remover fornecedores vinculados
            db.run(`DELETE FROM COTACAO_FORNECEDORES WHERE id_cotacao = ?`, [id], (err2) => {
                if (err2) console.warn('Aviso ao excluir fornecedores vinculados:', err2.message);

                // 3. Remover a solicitação de cotação principal
                db.run(`DELETE FROM COTACAO_SOLICITACOES WHERE id_cotacao = ?`, [id], function(err3) {
                    if (err3) return res.status(500).json({ error: 'Erro ao excluir cotação do banco de dados.' });

                    // 4. Remover pasta de arquivos físicos em DATA/cotacoes/rfq_<id>
                    try {
                        const dirCotacao = path.join(__dirname, 'DATA', 'cotacoes', `rfq_${id}`);
                        if (fs.existsSync(dirCotacao)) {
                            fs.rmSync(dirCotacao, { recursive: true, force: true });
                        }
                    } catch (fsErr) {
                        console.warn('Aviso ao remover pasta de arquivos da cotação:', fsErr.message);
                    }

                    res.json({ message: 'Ordem de cotação e e-mails excluídos com sucesso!' });
                });
            });
        }
    );
});

// Excluir todas as cotações com status CANCELADO de uma só vez
app.post('/api/cotacoes/limpar-canceladas', (req, res) => {
    db.all(`SELECT id_cotacao FROM COTACAO_SOLICITACOES WHERE status = 'CANCELADO'`, [], (err, rows) => {
        if (err) return res.status(500).json({ error: 'Erro ao consultar cotações canceladas.' });
        if (!rows || rows.length === 0) {
            return res.json({ message: 'Nenhuma cotação cancelada encontrada.', total: 0 });
        }

        const ids = rows.map(r => r.id_cotacao);
        const placeholders = ids.map(() => '?').join(',');

        db.run(
            `DELETE FROM COTACAO_MENSAGENS_ENVIO WHERE id_consulta IN (SELECT id_consulta FROM COTACAO_FORNECEDORES WHERE id_cotacao IN (${placeholders}))`,
            ids,
            (err1) => {
                if (err1) console.warn('Aviso ao excluir mensagens das canceladas:', err1.message);

                db.run(`DELETE FROM COTACAO_FORNECEDORES WHERE id_cotacao IN (${placeholders})`, ids, (err2) => {
                    if (err2) console.warn('Aviso ao excluir fornecedores das canceladas:', err2.message);

                    db.run(`DELETE FROM COTACAO_SOLICITACOES WHERE id_cotacao IN (${placeholders})`, ids, function(err3) {
                        if (err3) return res.status(500).json({ error: 'Erro ao excluir cotações canceladas.' });

                        // Limpar pastas físicas
                        ids.forEach(id => {
                            try {
                                const dir = path.join(__dirname, 'DATA', 'cotacoes', `rfq_${id}`);
                                if (fs.existsSync(dir)) fs.rmSync(dir, { recursive: true, force: true });
                            } catch (e) {}
                        });

                        res.json({ message: `${ids.length} cotação(ões) cancelada(s) apagada(s) com sucesso!`, total: ids.length });
                    });
                });
            }
        );
    });
});

// Excluir mensagem individual de e-mail disparado
app.delete('/api/cotacoes/mensagens/:id_mensagem', (req, res) => {
    const { id_mensagem } = req.params;
    db.get(
        `SELECT id_mensagem, caminho_arquivo, id_consulta FROM COTACAO_MENSAGENS_ENVIO WHERE id_mensagem = ?`,
        [id_mensagem],
        (err, row) => {
            if (err) return res.status(500).json({ error: 'Erro ao consultar mensagem.' });
            if (!row) return res.status(404).json({ error: 'Mensagem de e-mail não encontrada.' });

            // Tentar remover arquivo físico se existir
            if (row.caminho_arquivo) {
                try {
                    const rel = row.caminho_arquivo.startsWith('/') ? row.caminho_arquivo.slice(1) : row.caminho_arquivo;
                    const filePath = path.join(__dirname, rel);
                    if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
                } catch (e) {
                    console.warn('Aviso ao remover arquivo físico do e-mail:', e.message);
                }
            }

            db.run(`DELETE FROM COTACAO_MENSAGENS_ENVIO WHERE id_mensagem = ?`, [id_mensagem], function(delErr) {
                if (delErr) return res.status(500).json({ error: 'Erro ao excluir mensagem do banco.' });
                res.json({ message: 'E-mail excluído com sucesso!' });
            });
        }
    );
});

// ─── QR Code & Portal de Ativos de Campo (Público / Mobile) ─────────────────

app.get('/api/qrcode', async (req, res) => {
    try {
        const text = req.query.text || '';
        if (!text) return res.status(400).json({ error: 'Parâmetro text é obrigatório.' });
        const dataUrl = await QRCode.toDataURL(text, {
            width: 340,
            margin: 2,
            color: {
                dark: '#0f172a',
                light: '#ffffff'
            }
        });
        res.json({ dataUrl });
    } catch (e) {
        res.status(500).json({ error: e.message });
    }
});

app.post('/api/ativos/vincular-estoque', (req, res) => {
    const { id_ativo, id_instalado, id_estoque } = req.body;
    if (id_ativo) {
        db.run(`UPDATE ATIVOS_CONTRATO SET id_estoque = ? WHERE id_ativo = ?`, [id_estoque || null, id_ativo], function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true, message: 'Sobressalente vinculado ao ativo de contrato!' });
        });
    } else if (id_instalado) {
        db.run(`UPDATE CLIENTE_ATIVOS_INSTALADOS SET id_estoque = ? WHERE id_instalado = ?`, [id_estoque || null, id_instalado], function(err) {
            if (err) return res.status(500).json({ error: err.message });
            res.json({ success: true, message: 'Sobressalente vinculado ao ativo instalado!' });
        });
    } else {
        res.status(400).json({ error: 'id_ativo ou id_instalado é obrigatório.' });
    }
});

app.get('/api/public/ativo-qr/:id', (req, res) => {
    const rawId = req.params.id;

    // 1. Tentar localizar em ATIVOS_CONTRATO (por id_ativo ou por tag)
    const sqlAtivoContrato = `
        SELECT 
            A.id_ativo, A.id_contrato, A.tag, A.descricao, A.tipo_ativo, A.modalidade, A.sla, 
            A.preditivo, A.mensalidade_bruta, A.fabricante, A.modelo, A.valor_estimado, A.id_instalado, A.id_estoque,
            C.codigo_contrato, C.status AS status_contrato,
            CL.id_cliente, CL.nome_empresa, CL.unidade, CL.cidade_uf, CL.contato_nome, CL.contato_telefone,
            I.criticidade, I.saude_percent, I.ativo_status, I.order_number, I.downtime_custo_hora, I.resumo AS resumo_instalado
        FROM ATIVOS_CONTRATO A
        LEFT JOIN CONTRATOS C ON A.id_contrato = C.id_contrato
        LEFT JOIN CLIENTES CL ON C.id_cliente = CL.id_cliente
        LEFT JOIN CLIENTE_ATIVOS_INSTALADOS I ON A.id_instalado = I.id_instalado
        WHERE A.id_ativo = ? OR A.tag = ?
    `;

    db.get(sqlAtivoContrato, [rawId, rawId], (errAtivo, ativoRow) => {
        if (errAtivo) return res.status(500).json({ error: 'Erro ao buscar ativo.', details: errAtivo.message });

        if (!ativoRow) {
            // Tentar localizar em CLIENTE_ATIVOS_INSTALADOS (por id_instalado)
            const sqlInstalado = `
                SELECT 
                    I.id_instalado, I.id_cliente, I.grupo AS tipo_ativo, I.fabricante, I.tipo, I.resumo,
                    I.order_number, I.ativo_status, I.saude_percent, I.criticidade, I.downtime_custo_hora,
                    I.descricao, I.valor_estimado, I.coberto, I.id_estoque,
                    CL.nome_empresa, CL.unidade, CL.cidade_uf, CL.contato_nome, CL.contato_telefone
                FROM CLIENTE_ATIVOS_INSTALADOS I
                LEFT JOIN CLIENTES CL ON I.id_cliente = CL.id_cliente
                WHERE I.id_instalado = ?
            `;
            db.get(sqlInstalado, [rawId], (errInst, instRow) => {
                if (errInst) return res.status(500).json({ error: 'Erro ao buscar ativo instalado.', details: errInst.message });
                if (!instRow) {
                    // Tentar localizar diretamente em ESTOQUE_ESTRATEGICO (por id_estoque ou codigo_estoque)
                    db.get(`SELECT * FROM ESTOQUE_ESTRATEGICO WHERE id_estoque = ? OR codigo_estoque = ?`, [rawId, rawId], (errEstoque, estRow) => {
                        if (errEstoque) return res.status(500).json({ error: 'Erro ao buscar estoque.', details: errEstoque.message });
                        if (!estRow) return res.status(404).json({ error: 'Ativo não encontrado.' });

                        const mappedEst = {
                            id_ativo: null,
                            id_instalado: null,
                            tag: estRow.codigo_estoque,
                            descricao: estRow.descricao || estRow.resumo || `${estRow.tipo_ativo} (${estRow.fabricante || ''} ${estRow.modelo || ''})`,
                            tipo_ativo: estRow.tipo_ativo,
                            fabricante: estRow.fabricante,
                            modelo: estRow.modelo,
                            order_number: estRow.order_number,
                            valor_estimado: estRow.valor_estimado,
                            criticidade: 'Estratégico',
                            saude_percent: 100,
                            coberto: true,
                            sla: 'Reserva Estratégica',
                            nome_empresa: 'IHTECH AssetCare',
                            unidade: 'Almoxarifado Central',
                            cidade_uf: estRow.sala ? `${estRow.sala} • ${estRow.prateleira || ''} • ${estRow.nivel || ''}` : 'Estoque',
                            contato_nome: '',
                            contato_telefone: '',
                            id_estoque: estRow.id_estoque
                        };
                        montarRetornoPublicoAtivo(mappedEst, res);
                    });
                    return;
                }

                // Mapear como ativo genérico
                const mapped = {
                    id_ativo: null,
                    id_instalado: instRow.id_instalado,
                    tag: `TAG-${instRow.id_instalado}`,
                    descricao: instRow.descricao || instRow.resumo || 'Equipamento em Operação',
                    tipo_ativo: instRow.tipo_ativo || instRow.tipo || 'Motor',
                    fabricante: instRow.fabricante,
                    modelo: instRow.tipo,
                    order_number: instRow.order_number,
                    valor_estimado: instRow.valor_estimado,
                    criticidade: instRow.criticidade || 'Média',
                    saude_percent: instRow.saude_percent || 100,
                    coberto: instRow.coberto === 1,
                    sla: 'Standard',
                    nome_empresa: instRow.nome_empresa,
                    unidade: instRow.unidade,
                    cidade_uf: instRow.cidade_uf,
                    contato_nome: instRow.contato_nome,
                    contato_telefone: instRow.contato_telefone,
                    id_estoque: instRow.id_estoque
                };
                montarRetornoPublicoAtivo(mapped, res);
            });
        } else {
            montarRetornoPublicoAtivo(ativoRow, res);
        }
    });
});

function montarRetornoPublicoAtivo(ativo, res) {
    const idAtivoRef = ativo.id_ativo;
    const tipoStr = (ativo.tipo_ativo || '').toLowerCase();

    let categoria = 'MOTOR';
    let tableCarac = 'ONBOARDING_CARAC_MOTOR';

    if (tipoStr.includes('inversor') || tipoStr.includes('frequencia') || tipoStr.includes('drive')) {
        categoria = 'INVERSOR';
        tableCarac = 'ONBOARDING_CARAC_INVERSOR';
    } else if (tipoStr.includes('plc') || tipoStr.includes('cartão') || tipoStr.includes('cartao') || tipoStr.includes('interface') || tipoStr.includes('automacao') || tipoStr.includes('automação')) {
        categoria = 'PLC';
        tableCarac = 'ONBOARDING_CARAC_AUTOMACAO';
    }

    // 1. Mídias (Fotos, Esquemas, Manuais)
    const sqlMidias = idAtivoRef ? `SELECT * FROM ONBOARDING_MIDIAS WHERE id_ativo = ? ORDER BY id_midia ASC` : null;
    const midiasPromise = new Promise((resolve) => {
        if (!sqlMidias) return resolve([]);
        db.all(sqlMidias, [idAtivoRef], (err, rows) => resolve(rows || []));
    });

    // 2. Características Técnicas
    const sqlCarac = idAtivoRef ? `SELECT * FROM ${tableCarac} WHERE id_ativo = ?` : null;
    const caracPromise = new Promise((resolve) => {
        if (!sqlCarac) return resolve(null);
        db.get(sqlCarac, [idAtivoRef], (err, row) => resolve(row || null));
    });

    // 3. Preditivas
    const sqlPred = idAtivoRef ? `SELECT * FROM ONBOARDING_PREDITIVAS WHERE id_ativo = ? ORDER BY id_preditiva ASC` : null;
    const predPromise = new Promise((resolve) => {
        if (!sqlPred) return resolve([]);
        db.all(sqlPred, [idAtivoRef], (err, rows) => resolve(rows || []));
    });

    // 4. WhatsApp Central
    const wpPromise = new Promise((resolve) => {
        db.get(`SELECT valor FROM CONFIGURACOES_SISTEMA WHERE chave = 'whatsapp_central_atendimento'`, [], (err, row) => {
            resolve((row && row.valor && row.valor.trim()) ? row.valor.trim() : '595991950411');
        });
    });

    Promise.all([midiasPromise, caracPromise, predPromise, wpPromise]).then(([midias, caracteristicas, preditivas, whatsappCentral]) => {
        // 5. Sobressalente no Estoque Estratégico
        let sqlEstoque = null;
        let paramsEstoque = [];

        if (ativo.id_estoque) {
            sqlEstoque = `SELECT * FROM ESTOQUE_ESTRATEGICO WHERE id_estoque = ? LIMIT 1`;
            paramsEstoque = [ativo.id_estoque];
        } else if (ativo.fabricante && ativo.modelo) {
            sqlEstoque = `
                SELECT * FROM ESTOQUE_ESTRATEGICO 
                WHERE (LOWER(TRIM(fabricante)) = LOWER(TRIM(?)) AND LOWER(TRIM(modelo)) = LOWER(TRIM(?)))
                   OR (order_number IS NOT NULL AND order_number != '' AND order_number = ?)
                LIMIT 1
            `;
            paramsEstoque = [ativo.fabricante, ativo.modelo, ativo.order_number || ''];
        }

        const resolverFinal = (estoqueRow) => {
            // Categorizar mídias para facilitar o frontend
            const fotos = [];
            const esquemas = [];
            const manuais = [];

            (midias || []).forEach(m => {
                const tipoM = (m.tipo || '').toLowerCase();
                const pathL = (m.caminho_arquivo || '').toLowerCase();
                const comentL = (m.comentario_individual || '').toLowerCase();

                if (tipoM.includes('datasheet') || tipoM.includes('manual') || pathL.endsWith('.pdf')) {
                    manuais.push({
                        id_midia: m.id_midia,
                        titulo: m.comentario_individual || 'Manual / Datasheet Técnico',
                        url: m.caminho_arquivo
                    });
                } else if (tipoM.includes('esquema') || comentL.includes('esquema') || comentL.includes('diagrama') || comentL.includes('ligação') || comentL.includes('ligacao')) {
                    esquemas.push({
                        id_midia: m.id_midia,
                        titulo: m.comentario_individual || 'Esquema de Ligação Elétrica',
                        url: m.caminho_arquivo
                    });
                } else {
                    fotos.push({
                        id_midia: m.id_midia,
                        titulo: m.comentario_individual || 'Registro Fotográfico do Ativo',
                        url: m.caminho_arquivo
                    });
                }
            });

            res.json({
                sucesso: true,
                ativo: {
                    id: ativo.id_ativo || ativo.id_instalado,
                    id_ativo: ativo.id_ativo,
                    id_instalado: ativo.id_instalado,
                    tag: ativo.tag || `TAG-${ativo.id_instalado}`,
                    descricao: ativo.descricao || 'Ativo Industrial',
                    tipo_ativo: ativo.tipo_ativo || 'Equipamento',
                    categoria,
                    fabricante: ativo.fabricante || 'Não Informado',
                    modelo: ativo.modelo || ativo.tipo || 'Padrão',
                    order_number: ativo.order_number || '',
                    valor_estimado: ativo.valor_estimado || 0,
                    criticidade: ativo.criticidade || 'Média',
                    saude_percent: ativo.saude_percent || 100,
                    coberto: ativo.coberto === 1 || !!ativo.id_contrato,
                    empresa: ativo.nome_empresa || 'Cliente IHTECH AssetCare',
                    unidade: ativo.unidade || 'Unidade Principal',
                    cidade_uf: ativo.cidade_uf || '',
                    contato_nome: ativo.contato_nome || '',
                    contato_telefone: ativo.contato_telefone || '',
                    codigo_contrato: ativo.codigo_contrato || 'VIGENTE',
                    sla: ativo.sla || 'Standard'
                },
                caracteristicas: caracteristicas || {},
                midias: {
                    fotos,
                    esquemas,
                    manuais,
                    total: midias.length
                },
                preditivas: preditivas || [],
                estoque_sobressalente: estoqueRow ? {
                    id_estoque: estoqueRow.id_estoque,
                    codigo_estoque: estoqueRow.codigo_estoque,
                    fabricante: estoqueRow.fabricante || ativo.fabricante,
                    modelo: estoqueRow.modelo || ativo.modelo,
                    quantidade: estoqueRow.quantidade || 0,
                    sala: estoqueRow.sala || 'Almoxarifado Central',
                    prateleira: estoqueRow.prateleira || 'Setor A',
                    nivel: estoqueRow.nivel || 'Nível 1',
                    resumo: estoqueRow.resumo,
                    descricao: estoqueRow.descricao
                } : null,
                whatsapp_central: whatsappCentral || '595991950411'
            });
        };

        if (sqlEstoque) {
            db.get(sqlEstoque, paramsEstoque, (errEst, rowEst) => {
                resolverFinal(rowEst || null);
            });
        } else {
            resolverFinal(null);
        }
    }).catch(errGeneral => {
        res.status(500).json({ error: 'Erro ao processar dados do ativo.', details: errGeneral.message });
    });
}

// ─── Rotas Estáticas ─────────────────────────────────────────────────────────

app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'home.html'));
});

// Inicializando o servidor (apenas fora do ambiente Serverless da Vercel)
if (!IS_VERCEL) {
    const server = app.listen(PORT, () => {
        console.log(`\n==============================================`);
        console.log(`🚀 Servidor AssetCare rodando em: http://localhost:${PORT}`);
        console.log(`Arquivos sendo servidos de: ${__dirname}`);
        console.log(`==============================================\n`);
    });

    server.on('error', (err) => {
        if (err.code === 'EADDRINUSE') {
            console.error(`\n❌ ERRO: A porta ${PORT} já está em uso por outro processo!`);
            console.error(`Verifique se o servidor já está rodando em outra janela ou encerre a tarefa que usa a porta ${PORT}.\n`);
        } else {
            console.error('Erro ao iniciar o servidor:', err.message);
        }
    });
}

module.exports = app;

