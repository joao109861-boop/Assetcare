/**
 * Motor de Cálculo - AssetCare
 */

class AssetCalculator {
    constructor(db) {
        this.db = db;
    }

    // Retorna detalhes de um ativo específico
    getAssetParams(tipo) {
        return this.db.assets.find(a => a.tipo === tipo);
    }

    // Calcula o Fator de Prazo baseado na duração
    getDurationFactor(months) {
        // Pega a chave mais próxima abaixo ou igual ao valor
        const keys = Object.keys(this.db.durationFactors).map(Number).sort((a,b) => b-a);
        for(let key of keys) {
            if (months >= key) return this.db.durationFactors[key];
        }
        return 1.0;
    }

    // Calcula a Margem de Risco com base no score da Matriz
    calculateRiskMarginFromScore(score) {
        // Interpolação baseada no manual (Score de 1 a 5)
        // 1 = ~24%, 3 = ~36%, 5 = ~60%
        if (score < 1) score = 1;
        if (score > 5) score = 5;
        
        let margin = 0.24; // Base
        
        if (score >= 1 && score < 2) margin = 0.24 + ((score-1) * 0.05);
        else if (score >= 2 && score < 3) margin = 0.29 + ((score-2) * 0.07);
        else if (score >= 3 && score < 4) margin = 0.36 + ((score-3) * 0.11);
        else if (score >= 4 && score <= 5) margin = 0.47 + ((score-4) * 0.13);
        
        return margin; // Ex: 0.30 para 30%
    }

    // Simulador Principal: Calcula os custos mensais e a precificação final
    calculatePricing(params) {
        const { 
            tipoAtivo, 
            duracaoMeses, 
            sla, 
            modalidade, 
            temPreditivo, 
            custoSensores, 
            margemRisco, 
            margemLucro, 
            aliquotaImposto,
            valorEstimado
        } = params;

        const asset = this.getAssetParams(tipoAtivo);
        if (!asset) throw new Error("Ativo não encontrado na base de dados.");

        const slaParams = this.db.slaMultipliers[sla];
        const globals = this.db.globals;

        // 1. Cálculos Base e Estatísticos
        const mtbfCentral = (asset.mtbfMin + asset.mtbfMax) / 2;
        // Se tem preditivo, o MTBF efetivo cresce 35% e a preventiva cai 25% (conforme manual)
        const mtbfEfetivo = temPreditivo === 'Sim' ? mtbfCentral * 1.35 : mtbfCentral;
        const preventivaEfetivaAnual = temPreditivo === 'Sim' ? asset.custoPreventivaAnual * 0.75 : asset.custoPreventivaAnual;
        
        const falhasAno = 1 / mtbfEfetivo;
        const custoCorretivaMedio = (asset.custoCorretivaMin + asset.custoCorretivaMax) / 2;

        // 2. Componentes Mensais
        // 2.1 Custo de Falha Esperado/Mês
        const custoMaoDeObraFalha = globals.hhMedioCorretiva * globals.custoHoraTecnico * slaParams.fatorMOD;
        const custoTotalFalha = custoCorretivaMedio + custoMaoDeObraFalha + globals.custoDeslocamento;
        const custoFalhaMes = (custoTotalFalha * falhasAno) / 12;

        // 2.2 Depreciação do Sobressalente/Mês
        const poolBase = valorEstimado ? (valorEstimado * 0.01) : asset.custoSobressalentePool;
        const custoSobressalenteMes = poolBase * slaParams.fatorSobressalente;

        // 2.3 Custo Preventiva/Mês
        const custoPreventivaMes = preventivaEfetivaAnual / 12;

        // 2.4 Custo Preditivo/Mês (Amortização em 3 anos + 15% aa de manutenção)
        let custoPreditivoMes = 0;
        if (temPreditivo === 'Sim') {
            const manutencaoAnualSensores = custoSensores * 0.15;
            custoPreditivoMes = (custoSensores / (3*12)) + (manutencaoAnualSensores / 12);
        }

        // 2.5 Variância e Imprevistos
        const subtotal1 = custoFalhaMes + custoSobressalenteMes + custoPreventivaMes + custoPreditivoMes;
        const varianciaRiscoMes = subtotal1 * globals.fatorVarianciaRisco;
        const markupImprevistosMes = subtotal1 * globals.markupImprevistos;

        // Custo Base Mensal
        const custoBaseMes = subtotal1 + varianciaRiscoMes + markupImprevistosMes;

        // 3. Fatores Modificadores
        const fatorPrazo = this.getDurationFactor(duracaoMeses);
        const fatorModalidade = this.db.modalityFactors[modalidade];
        
        const custoAjustado = custoBaseMes * fatorPrazo * fatorModalidade;

        // 4. Margem de Risco da Matriz
        const custoComRisco = custoAjustado * (1 + margemRisco);

        // 5. Precificação Final (Markup e Impostos)
        // Mensalidade Líquida = Custo / (1 - Lucro)
        const mensalidadeLiquida = custoComRisco / (1 - margemLucro);
        // Mensalidade Bruta = Mensalidade Liquida / (1 - Imposto)
        const mensalidadeBruta = mensalidadeLiquida / (1 - aliquotaImposto);

        // 6. Custo de On-Boarding (Vistoria baseada no custo corretivo + adequações proporcionais ao risco + doc fixo)
        const vistoriaBase = Math.min(Math.max(custoCorretivaMedio * 0.15, 680), 1480);
        const adequacoesEstimadas = preventivaEfetivaAnual * 0.60 * (1 + margemRisco);
        const docFixo = 350;
        let onboardingTotal = vistoriaBase + adequacoesEstimadas + docFixo;
        
        // Desconto de atratividade (apenas se risco moderado/baixo, < 40%)
        if (margemRisco < 0.40) {
            onboardingTotal = onboardingTotal * 0.80; // 20% desconto
        }

        return {
            custoBaseMes,
            fatorPrazo,
            fatorModalidade,
            custoComRisco,
            mensalidadeBruta,
            onboardingTotal
        };
    }
}

// Inicializa a instância do calculador para uso global na app
const calculator = new AssetCalculator(DB);
