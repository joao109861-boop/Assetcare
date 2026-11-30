/**
 * Banco de Dados "Mock" (Baseado no Manual)
 * Estes são os valores recomendados que estariam ocultos na aba Parâmetros Base da Planilha.
 * Podem ser ajustados pela equipe de engenharia futuramente.
 */

const DB = {
    // Parâmetros Globais da Operação
    globals: {
        custoHoraTecnico: 140.00,        // $ 140/h
        hhMedioCorretiva: 4.0,           // 4 horas de intervenção média
        custoDeslocamento: 350.00,       // Fixo por chamado
        taxaDescontoAnual: 0.12,         // 12%
        fatorVarianciaRisco: 0.35,       // \u03c3 = 35%
        markupImprevistos: 0.10          // 10%
    },

    // Custos Fixos Operacionais Mensais (Viabilidade)
    fixedCosts: {
        salarioTecnicoCampo: 8500.00,
        qtdTecnicos: 1,
        salarioAnalista: 7000.00,
        softwareGestao: 1500.00,
        veiculoLogistica: 2800.00,
        ferramental: 600.00,
        reservaFalhaCatastrofica: 2000.00,
        overheadMaoDeObra: 0.10          // 10% sobre salários
    },

    // Parâmetros Estatísticos por Tipo de Ativo
    assets: [
        {
            tipo: "Motor Elétrico até 30 kW",
            mtbfMin: 3.5,
            mtbfMax: 6.0,
            custoCorretivaMin: 1200,
            custoCorretivaMax: 3500,
            custoSobressalentePool: 150, // Custo mensal da depreciação da peça em estoque
            custoPreventivaAnual: 800
        },
        {
            tipo: "Motor Elétrico 31 a 150 kW",
            mtbfMin: 4.0,
            mtbfMax: 7.5,
            custoCorretivaMin: 4000,
            custoCorretivaMax: 12000,
            custoSobressalentePool: 350,
            custoPreventivaAnual: 1400
        },
        {
            tipo: "Bomba Centrífuga Peq. Porte",
            mtbfMin: 2.5,
            mtbfMax: 4.5,
            custoCorretivaMin: 1500,
            custoCorretivaMax: 4200,
            custoSobressalentePool: 200,
            custoPreventivaAnual: 900
        },
        {
            tipo: "Compressor de Parafuso",
            mtbfMin: 2.0,
            mtbfMax: 4.0,
            custoCorretivaMin: 6000,
            custoCorretivaMax: 15000,
            custoSobressalentePool: 500,
            custoPreventivaAnual: 2500
        },
        {
            tipo: "Painel Elétrico (Inversor/Soft)",
            mtbfMin: 5.0,
            mtbfMax: 10.0,
            custoCorretivaMin: 3000,
            custoCorretivaMax: 8000,
            custoSobressalentePool: 250,
            custoPreventivaAnual: 600
        },
        {
            tipo: "Transmissor de Temperatura",
            mtbfMin: 5.0,
            mtbfMax: 10.0,
            custoCorretivaMin: 500,
            custoCorretivaMax: 2000,
            custoSobressalentePool: 50,
            custoPreventivaAnual: 200
        },
        {
            tipo: "Transmissor de Vazão",
            mtbfMin: 5.0,
            mtbfMax: 10.0,
            custoCorretivaMin: 500,
            custoCorretivaMax: 2000,
            custoSobressalentePool: 50,
            custoPreventivaAnual: 200
        },
        {
            tipo: "Transmissor de Nível",
            mtbfMin: 5.0,
            mtbfMax: 10.0,
            custoCorretivaMin: 500,
            custoCorretivaMax: 2000,
            custoSobressalentePool: 50,
            custoPreventivaAnual: 200
        },
        {
            tipo: "Transmissor de Pressão",
            mtbfMin: 5.0,
            mtbfMax: 10.0,
            custoCorretivaMin: 500,
            custoCorretivaMax: 2000,
            custoSobressalentePool: 50,
            custoPreventivaAnual: 200
        },
        {
            tipo: "Transmissor de Condutividade",
            mtbfMin: 5.0,
            mtbfMax: 10.0,
            custoCorretivaMin: 500,
            custoCorretivaMax: 2000,
            custoSobressalentePool: 50,
            custoPreventivaAnual: 200
        },
        {
            tipo: "Transmissor de pH",
            mtbfMin: 5.0,
            mtbfMax: 10.0,
            custoCorretivaMin: 500,
            custoCorretivaMax: 2000,
            custoSobressalentePool: 50,
            custoPreventivaAnual: 200
        },
        {
            tipo: "Válvula de Controle",
            mtbfMin: 3.0,
            mtbfMax: 6.0,
            custoCorretivaMin: 2000,
            custoCorretivaMax: 6000,
            custoSobressalentePool: 300,
            custoPreventivaAnual: 800
        },
        {
            tipo: "Inversor de Frequencia",
            mtbfMin: 4.0,
            mtbfMax: 8.0,
            custoCorretivaMin: 3000,
            custoCorretivaMax: 10000,
            custoSobressalentePool: 400,
            custoPreventivaAnual: 500
        },
        {
            tipo: "Soft-Starter",
            mtbfMin: 5.0,
            mtbfMax: 10.0,
            custoCorretivaMin: 2000,
            custoCorretivaMax: 6000,
            custoSobressalentePool: 200,
            custoPreventivaAnual: 400
        },
        {
            tipo: "PLC",
            mtbfMin: 6.0,
            mtbfMax: 10.0,
            custoCorretivaMin: 3000,
            custoCorretivaMax: 9000,
            custoSobressalentePool: 300,
            custoPreventivaAnual: 400
        },
        {
            tipo: "CARTÃO",
            mtbfMin: 8.0,
            mtbfMax: 12.0,
            custoCorretivaMin: 1000,
            custoCorretivaMax: 4000,
            custoSobressalentePool: 100,
            custoPreventivaAnual: 200
        },
        {
            tipo: "INTERFACE",
            mtbfMin: 5.0,
            mtbfMax: 8.0,
            custoCorretivaMin: 2000,
            custoCorretivaMax: 6000,
            custoSobressalentePool: 200,
            custoPreventivaAnual: 300
        }
    ],

    // Multiplicadores de Nível de Serviço (SLA)
    slaMultipliers: {
        "CRÍTICO": { fatorSobressalente: 2.5, fatorMOD: 2.0 },
        "PRIORITÁRIO": { fatorSobressalente: 1.7, fatorMOD: 1.5 },
        "PADRÃO": { fatorSobressalente: 1.2, fatorMOD: 1.1 },
        "NORMAL": { fatorSobressalente: 1.0, fatorMOD: 1.0 }
    },

    // Fatores de Variação Contratual
    modalityFactors: {
        "ESSENTIAL": 0.85,
        "PLUS": 1.00,
        "PREMIUM": 1.20
    },

    durationFactors: {
        12: 1.00,
        24: 0.95,
        36: 0.92,
        48: 0.88,
        60: 0.85
    },

    // Critérios da Matriz de Risco (Pesos)
    riskCriteria: [
        { id: "idade", nome: "Idade do ativo", peso: 0.20 },
        { id: "historico", nome: "Histórico de falhas", peso: 0.20 },
        { id: "condicao", nome: "Condição na vistoria", peso: 0.20 },
        { id: "ambiente", nome: "Ambiente operacional", peso: 0.15 },
        { id: "instalacao", nome: "Qualidade da instalação", peso: 0.10 },
        { id: "manutencao", nome: "Manutenção prévia", peso: 0.10 },
        { id: "criticidade", nome: "Criticidade para produção", peso: 0.05 }
    ]
};
