const sqlite3 = require('sqlite3').verbose();
const XLSX = require('xlsx');
const path = require('path');

const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);
const excelPath = path.resolve(__dirname, 'DATA', 'Inversores_Modelos_Completo.xlsx');

console.log("DB Path:", dbPath);
console.log("Excel Path:", excelPath);

const parseFloatOrNull = v => {
    if (v === undefined || v === null) return null;
    const cleanStr = String(v).replace(/\s+/g, '').replace(',', '.');
    const parsed = parseFloat(cleanStr);
    return isNaN(parsed) ? null : parsed;
};

function parseHpKw(val) {
    if (val === undefined || val === null) return { hp: null, kw: null };
    if (typeof val === 'number') return { hp: val, kw: null };
    const str = String(val).trim();
    if (str.includes('/')) {
        const parts = str.split('/');
        const hp = parseFloat(parts[0].replace(',', '.')) || null;
        const kw = parseFloat(parts[1].replace(',', '.')) || null;
        return { hp, kw };
    }
    const num = parseFloat(str.replace(',', '.'));
    return { hp: num, kw: null };
}

try {
    const workbook = XLSX.readFile(excelPath);
    
    // 1. CFW-08
    const cfw08ModelsSheet = workbook.Sheets['CFW-08 - Modelos'];
    const cfw08ModelsRows = XLSX.utils.sheet_to_json(cfw08ModelsSheet, { header: 1 });
    const cfw08Models = [];
    for (let i = 4; i < cfw08ModelsRows.length; i++) {
        const row = cfw08ModelsRows[i];
        if (row && row[2]) {
            cfw08Models.push({
                alimentacao: row[0] ? String(row[0]).trim() : '',
                fases: row[1] ? String(row[1]).trim() : '',
                modelo: String(row[2]).trim(),
                corrente_saida: parseFloatOrNull(row[3]),
                potencia_kw: parseFloatOrNull(row[4]),
                potencia_hp: parseFloatOrNull(row[5])
            });
        }
    }

    const cfw08DimsSheet = workbook.Sheets['CFW-08 - Dimensões'];
    const cfw08DimsRows = XLSX.utils.sheet_to_json(cfw08DimsSheet, { header: 1 });
    const cfw08Dims = [];
    for (let i = 4; i < cfw08DimsRows.length; i++) {
        const row = cfw08DimsRows[i];
        if (row && row[0]) {
            cfw08Dims.push({
                modelos_str: String(row[0]).trim(),
                tamanho_ip20: row[1] ? String(row[1]).trim() : null,
                alto_ip20: parseFloatOrNull(row[2]),
                ancho_ip20: parseFloatOrNull(row[3]),
                prof_ip20: parseFloatOrNull(row[4]),
                peso_ip20: parseFloatOrNull(row[5]),
                tamanho_ip56: row[6] ? String(row[6]).trim() : null,
                alto_ip56: parseFloatOrNull(row[7]),
                ancho_ip56: parseFloatOrNull(row[8]),
                prof_ip56: parseFloatOrNull(row[9]),
                peso_ip56: parseFloatOrNull(row[10]),
                frenado: row[11] ? String(row[11]).trim() : ''
            });
        }
    }

    // 2. CFW-09
    const cfw09ModelsSheet = workbook.Sheets['CFW-09 - Modelos'];
    const cfw09ModelsRows = XLSX.utils.sheet_to_json(cfw09ModelsSheet, { header: 1 });
    const cfw09Models = [];
    for (let i = 4; i < cfw09ModelsRows.length; i++) {
        const row = cfw09ModelsRows[i];
        if (row && row[1]) {
            cfw09Models.push({
                classe_tensao: row[0] ? String(row[0]).trim() : '',
                modelo: String(row[1]).trim(),
                corrente_ct: parseFloatOrNull(row[2]),
                kw_ct: parseFloatOrNull(row[3]),
                hp_ct: parseFloatOrNull(row[4]),
                corrente_vt: parseFloatOrNull(row[5]),
                kw_vt: parseFloatOrNull(row[6]),
                hp_vt: parseFloatOrNull(row[7])
            });
        }
    }

    const cfw09DimsSheet = workbook.Sheets['CFW-09 - Dimensões'];
    const cfw09DimsRows = XLSX.utils.sheet_to_json(cfw09DimsSheet, { header: 1 });
    const cfw09Dims = [];
    for (let i = 4; i < cfw09DimsRows.length; i++) {
        const row = cfw09DimsRows[i];
        if (row && row[0]) {
            cfw09Dims.push({
                modelos_str: String(row[0]).trim(),
                tamanho: row[1] ? String(row[1]).trim() : null,
                alto: parseFloatOrNull(row[2]),
                ancho: parseFloatOrNull(row[3]),
                prof: parseFloatOrNull(row[4]),
                peso: parseFloatOrNull(row[5]),
                frenado: row[6] ? String(row[6]).trim() : ''
            });
        }
    }

    // 3. CFW-09 Shark
    const cfw09SharkSheet = workbook.Sheets['CFW-09 Shark - Modelos'];
    const cfw09SharkRows = XLSX.utils.sheet_to_json(cfw09SharkSheet, { header: 1 });
    const cfw09Shark = [];
    for (let i = 4; i < cfw09SharkRows.length; i++) {
        const row = cfw09SharkRows[i];
        if (row && row[1]) {
            cfw09Shark.push({
                tensao_rede: row[0] ? String(row[0]).trim() : '',
                modelo_raw: String(row[1]).trim(),
                corrente_ct: parseFloatOrNull(row[2]),
                corrente_vt: parseFloatOrNull(row[3]),
                tamanho: row[4] ? String(row[4]).trim() : null,
                motor_max_hp: parseFloatOrNull(row[5]),
                motor_max_kw: parseFloatOrNull(row[6])
            });
        }
    }

    // 4. CFW100
    const cfw100ModelsSheet = workbook.Sheets['CFW100 - Modelos'];
    const cfw100ModelsRows = XLSX.utils.sheet_to_json(cfw100ModelsSheet, { header: 1 });
    const cfw100Models = [];
    for (let i = 4; i < cfw100ModelsRows.length; i++) {
        const row = cfw100ModelsRows[i];
        if (row && row[2]) {
            cfw100Models.push({
                alimentacao: row[0] ? String(row[0]).trim() + ' V' : '',
                tamanho: row[1] ? String(row[1]).trim() : '',
                modelo: String(row[2]).trim(),
                corrente_saida: parseFloatOrNull(row[3]),
                potencia_kw: parseFloatOrNull(row[5]),
                potencia_hp: parseFloatOrNull(row[6])
            });
        }
    }

    const cfw100DimsSheet = workbook.Sheets['CFW100 - Dimensões'];
    const cfw100DimsRows = XLSX.utils.sheet_to_json(cfw100DimsSheet, { header: 1 });
    const cfw100Dims = [];
    for (let i = 4; i < cfw100DimsRows.length; i++) {
        const row = cfw100DimsRows[i];
        if (row && row[0] && row[0] !== 'Fonte:') {
            cfw100Dims.push({
                tamanho: String(row[0]).trim(),
                alto: parseFloatOrNull(row[2]) || parseFloatOrNull(row[1]),
                ancho: parseFloatOrNull(row[3]),
                prof: parseFloatOrNull(row[4]),
                peso: parseFloatOrNull(row[5])
            });
        }
    }

    // 5. CFW300
    const cfw300CaModelsSheet = workbook.Sheets['CFW300 - Modelos (CA)'];
    const cfw300CaModelsRows = XLSX.utils.sheet_to_json(cfw300CaModelsSheet, { header: 1 });
    const cfw300CaModels = [];
    for (let i = 4; i < cfw300CaModelsRows.length; i++) {
        const row = cfw300CaModelsRows[i];
        if (row && row[4]) {
            cfw300CaModels.push({
                alimentacao: row[0] ? String(row[0]).trim() : '',
                fases: row[1] ? String(row[1]).trim() : '',
                tamanho: row[2] ? String(row[2]).trim() : '',
                frenado: row[3] ? String(row[3]).trim() : '',
                modelo: String(row[4]).trim(),
                corrente_saida: parseFloatOrNull(row[5]),
                potencia_hp: parseFloatOrNull(row[7]),
                potencia_kw: parseFloatOrNull(row[8])
            });
        }
    }

    const cfw300CcModelsSheet = workbook.Sheets['CFW300 - Modelos (CC)'];
    const cfw300CcModelsRows = XLSX.utils.sheet_to_json(cfw300CcModelsSheet, { header: 1 });
    const cfw300CcModels = [];
    for (let i = 4; i < cfw300CcModelsRows.length; i++) {
        const row = cfw300CcModelsRows[i];
        if (row && row[3]) {
            cfw300CcModels.push({
                alimentacao: row[0] ? String(row[0]).trim() : '',
                fases: 'CC',
                tamanho: row[1] ? String(row[1]).trim() : '',
                frenado: row[2] ? String(row[2]).trim() : '',
                modelo: String(row[3]).trim(),
                corrente_saida: parseFloatOrNull(row[4]),
                potencia_hp: parseFloatOrNull(row[6]),
                potencia_kw: parseFloatOrNull(row[7])
            });
        }
    }

    const cfw300DimsSheet = workbook.Sheets['CFW300 - Dimensões'];
    const cfw300DimsRows = XLSX.utils.sheet_to_json(cfw300DimsSheet, { header: 1 });
    const cfw300Dims = [];
    for (let i = 4; i <= 6; i++) {
        const row = cfw300DimsRows[i];
        if (row && row[0]) {
            cfw300Dims.push({
                tamanho: String(row[0]).trim(),
                alto: parseFloatOrNull(row[1]),
                ancho: parseFloatOrNull(row[2]),
                prof: parseFloatOrNull(row[3]),
                peso: parseFloatOrNull(row[4])
            });
        }
    }

    // 6. CFW500
    const cfw500_200ModelsSheet = workbook.Sheets['CFW500 - Modelos 200-240V'];
    const cfw500_200ModelsRows = XLSX.utils.sheet_to_json(cfw500_200ModelsSheet, { header: 1 });
    const cfw500_200Models = [];
    for (let i = 4; i < cfw500_200ModelsRows.length; i++) {
        const row = cfw500_200ModelsRows[i];
        if (row && row[0]) {
            cfw500_200Models.push({
                modelo: String(row[0]).trim(),
                fases: row[1] ? String(row[1]).trim() : '',
                alimentacao: row[2] ? String(row[2]).trim() + ' V' : '',
                tamanho: row[3] ? String(row[3]).trim() : '',
                corrente_vt: parseFloatOrNull(row[4]),
                corrente_ct: parseFloatOrNull(row[5]),
                potencia_hp_vt: parseFloatOrNull(row[8]) || parseFloatOrNull(row[6]),
                potencia_kw_vt: parseFloatOrNull(row[7])
            });
        }
    }

    const cfw500_380ModelsSheet = workbook.Sheets['CFW500 - Modelos 380-480V'];
    const cfw500_380ModelsRows = XLSX.utils.sheet_to_json(cfw500_380ModelsSheet, { header: 1 });
    const cfw500_380Models = [];
    for (let i = 4; i < cfw500_380ModelsRows.length; i++) {
        const row = cfw500_380ModelsRows[i];
        if (row && row[0]) {
            cfw500_380Models.push({
                modelo: String(row[0]).trim(),
                tamanho: row[1] ? String(row[1]).trim() : '',
                corrente_vt: parseFloatOrNull(row[2]),
                corrente_ct: parseFloatOrNull(row[3]),
                potencia_hp_vt: parseFloatOrNull(row[4]),
                potencia_kw_vt: parseFloatOrNull(row[5]),
                potencia_hp_ct: parseFloatOrNull(row[8]) || parseFloatOrNull(row[6]),
                potencia_kw_ct: parseFloatOrNull(row[7])
            });
        }
    }

    const cfw500_500ModelsSheet = workbook.Sheets['CFW500 - Modelos 500-600V'];
    const cfw500_500ModelsRows = XLSX.utils.sheet_to_json(cfw500_500ModelsSheet, { header: 1 });
    const cfw500_500Models = [];
    for (let i = 4; i < cfw500_500ModelsRows.length; i++) {
        const row = cfw500_500ModelsRows[i];
        if (row && row[0] && row[0] !== 'Fonte:') {
            cfw500_500Models.push({
                modelo: String(row[0]).trim(),
                tamanho: row[1] ? String(row[1]).trim() : '',
                corrente_ct: parseFloatOrNull(row[2]),
                potencia_hp_ct: parseFloatOrNull(row[5]) || parseFloatOrNull(row[3]),
                potencia_kw_ct: parseFloatOrNull(row[4])
            });
        }
    }

    const cfw500DimsSheet = workbook.Sheets['CFW500 - Dimensões'];
    const cfw500DimsRows = XLSX.utils.sheet_to_json(cfw500DimsSheet, { header: 1 });
    const cfw500Dims = [];
    for (let i = 4; i < cfw500DimsRows.length; i++) {
        const row = cfw500DimsRows[i];
        if (row && row[0]) {
            cfw500Dims.push({
                tamanho: String(row[0]).trim(),
                alto: parseFloatOrNull(row[5]),
                ancho: parseFloatOrNull(row[6]),
                prof: parseFloatOrNull(row[7]),
                peso: parseFloatOrNull(row[8])
            });
        }
    }

    // 7. ADV200
    const adv200ModelsSheet = workbook.Sheets['ADV200 - Modelos (ADV200-4)'];
    const adv200ModelsRows = XLSX.utils.sheet_to_json(adv200ModelsSheet, { header: 1 });
    const adv200Models = [];
    for (let i = 4; i < adv200ModelsRows.length; i++) {
        const row = adv200ModelsRows[i];
        if (row && row[0] && row[0] !== 'Fonte:') {
            adv200Models.push({
                modelo: "ADV200-" + String(row[0]).trim(),
                tamanho: "Tamanho " + String(row[0]).trim().substring(0, 1),
                potencia_kw_ct: parseFloatOrNull(row[5]),
                potencia_kw_vt: parseFloatOrNull(row[6]),
                potencia_hp_ct: parseFloatOrNull(row[7]),
                potencia_hp_vt: parseFloatOrNull(row[8])
            });
        }
    }

    // 8. CFW11
    const cfw11_200ModelsSheet = workbook.Sheets['CFW11 - Modelos 200-240V'];
    const cfw11_200ModelsRows = XLSX.utils.sheet_to_json(cfw11_200ModelsSheet, { header: 1 });
    const cfw11_200Models = [];
    for (let i = 4; i < cfw11_200ModelsRows.length; i++) {
        const row = cfw11_200ModelsRows[i];
        if (row && row[0]) {
            cfw11_200Models.push({
                modelo: String(row[0]).trim(),
                alimentacao: "200-240 V",
                fases: row[1] ? String(row[1]).trim() : '',
                tamanho: row[2] ? String(row[2]).trim() : '',
                frenado: row[3] ? String(row[3]).trim() : '',
                corrente_vt: parseFloatOrNull(row[4]),
                corrente_ct: parseFloatOrNull(row[5]),
                potencia_kw_vt: parseFloatOrNull(row[7]),
                potencia_kw_ct: parseFloatOrNull(row[10]),
                potencia_hp_vt: parseFloatOrNull(row[8]) || parseFloatOrNull(row[6]),
                potencia_hp_ct: parseFloatOrNull(row[11]) || parseFloatOrNull(row[9])
            });
        }
    }

    const cfw11_380ModelsSheet = workbook.Sheets['CFW11 - Modelos 380-480V'];
    const cfw11_380ModelsRows = XLSX.utils.sheet_to_json(cfw11_380ModelsSheet, { header: 1 });
    const cfw11_380Models = [];
    for (let i = 4; i < cfw11_380ModelsRows.length; i++) {
        const row = cfw11_380ModelsRows[i];
        if (row && row[0]) {
            cfw11_380Models.push({
                modelo: String(row[0]).trim(),
                alimentacao: "380-480 V",
                fases: "3Ø",
                tamanho: row[1] ? String(row[1]).trim() : '',
                frenado: row[2] ? String(row[2]).trim() : '',
                corrente_vt: parseFloatOrNull(row[3]),
                corrente_ct: parseFloatOrNull(row[4]),
                potencia_kw_vt: parseFloatOrNull(row[5]),
                potencia_kw_ct: parseFloatOrNull(row[8]),
                potencia_hp_vt: parseFloatOrNull(row[7]) || parseFloatOrNull(row[6]),
                potencia_hp_ct: parseFloatOrNull(row[10]) || parseFloatOrNull(row[9])
            });
        }
    }

    const cfw11_500ModelsSheet = workbook.Sheets['CFW11 - Modelos 500-600V'];
    const cfw11_500ModelsRows = XLSX.utils.sheet_to_json(cfw11_500ModelsSheet, { header: 1 });
    const cfw11_500Models = [];
    for (let i = 4; i < cfw11_500ModelsRows.length; i++) {
        const row = cfw11_500ModelsRows[i];
        if (row && row[0]) {
            cfw11_500Models.push({
                modelo: String(row[0]).trim(),
                alimentacao: "500-600 V",
                fases: "3Ø",
                tamanho: row[1] ? String(row[1]).trim() : '',
                frenado: row[2] ? String(row[2]).trim() : '',
                corrente_vt: parseFloatOrNull(row[3]),
                corrente_ct: parseFloatOrNull(row[4]),
                potencia_kw_vt: parseFloatOrNull(row[6]),
                potencia_kw_ct: parseFloatOrNull(row[9]),
                potencia_hp_vt: parseFloatOrNull(row[7]) || parseFloatOrNull(row[5]),
                potencia_hp_ct: parseFloatOrNull(row[10]) || parseFloatOrNull(row[8])
            });
        }
    }

    const cfw11_690ModelsSheet = workbook.Sheets['CFW11 - Modelos 500-690V'];
    const cfw11_690ModelsRows = XLSX.utils.sheet_to_json(cfw11_690ModelsSheet, { header: 1 });
    const cfw11_690Models = [];
    for (let i = 4; i < cfw11_690ModelsRows.length; i++) {
        const row = cfw11_690ModelsRows[i];
        if (row && row[0]) {
            cfw11_690Models.push({
                modelo: String(row[0]).trim(),
                alimentacao: "500-690 V",
                fases: "3Ø",
                tamanho: row[1] ? String(row[1]).trim() : '',
                frenado: 'Não disponível',
                corrente_vt: parseFloatOrNull(row[2]),
                corrente_ct: parseFloatOrNull(row[3]),
                potencia_kw_vt: parseFloatOrNull(row[5]),
                potencia_kw_ct: parseFloatOrNull(row[8]),
                potencia_hp_vt: parseFloatOrNull(row[6]) || parseFloatOrNull(row[4]),
                potencia_hp_ct: parseFloatOrNull(row[9]) || parseFloatOrNull(row[7])
            });
        }
    }

    const cfw11_ip55ModelsSheet = workbook.Sheets['CFW11 - Modelos IP55'];
    const cfw11_ip55ModelsRows = XLSX.utils.sheet_to_json(cfw11_ip55ModelsSheet, { header: 1 });
    const cfw11_ip55Models = [];
    for (let i = 4; i < cfw11_ip55ModelsRows.length; i++) {
        const row = cfw11_ip55ModelsRows[i];
        if (row && row[0]) {
            cfw11_ip55Models.push({
                modelo: String(row[0]).trim(),
                alimentacao: row[1] ? String(row[1]).trim() + ' V' : '',
                fases: row[2] ? String(row[2]).trim() : '',
                tamanho: row[3] ? String(row[3]).trim() : '',
                frenado: 'Não disponível',
                isIP55: true,
                corrente_vt: parseFloatOrNull(row[4]),
                corrente_ct: parseFloatOrNull(row[5]),
                potencia_kw_vt: parseFloatOrNull(row[7]),
                potencia_hp_vt: parseFloatOrNull(row[8]) || parseFloatOrNull(row[6])
            });
        }
    }

    const cfw11_ip20DimsSheet = workbook.Sheets['CFW11 - Dimensões (IP20)'];
    const cfw11_ip20DimsRows = XLSX.utils.sheet_to_json(cfw11_ip20DimsSheet, { header: 1 });
    const cfw11_ip20Dims = [];
    for (let i = 4; i < cfw11_ip20DimsRows.length; i++) {
        const row = cfw11_ip20DimsRows[i];
        if (row && row[0]) {
            cfw11_ip20Dims.push({
                tamanho: String(row[0]).trim(),
                alto: parseFloatOrNull(row[1]),
                ancho: parseFloatOrNull(row[2]),
                prof: parseFloatOrNull(row[3]),
                peso_200: parseFloatOrNull(row[4]),
                peso_380: parseFloatOrNull(row[5]),
                peso_500: parseFloatOrNull(row[6])
            });
        }
    }

    const cfw11_ip55DimsSheet = workbook.Sheets['CFW11 - Dimensões (IP55)'];
    const cfw11_ip55DimsRows = XLSX.utils.sheet_to_json(cfw11_ip55DimsSheet, { header: 1 });
    const cfw11_ip55Dims = [];
    for (let i = 4; i < cfw11_ip55DimsRows.length; i++) {
        const row = cfw11_ip55DimsRows[i];
        if (row && row[0] && row[0] !== 'Fonte:') {
            cfw11_ip55Dims.push({
                tamanho: String(row[0]).trim(),
                alto: parseFloatOrNull(row[1]),
                ancho: parseFloatOrNull(row[2]),
                prof: parseFloatOrNull(row[3]) || parseFloatOrNull(row[4]),
                peso: parseFloatOrNull(row[5])
            });
        }
    }

    // 9. CFW900
    const cfw900_200ModelsSheet = workbook.Sheets['CFW900 - Modelos 200-240V'];
    const cfw900_200ModelsRows = XLSX.utils.sheet_to_json(cfw900_200ModelsSheet, { header: 1 });
    const cfw900_200Models = [];
    for (let i = 4; i < cfw900_200ModelsRows.length; i++) {
        const row = cfw900_200ModelsRows[i];
        if (row && row[0]) {
            cfw900_200Models.push({
                modelo: String(row[0]).trim(),
                alimentacao: "200-240 V",
                fases: row[1] ? String(row[1]).trim() : '',
                tamanho: row[2] ? String(row[2]).trim() : '',
                frenado: row[3] ? String(row[3]).trim() : '',
                corrente_vt: parseFloatOrNull(row[4]),
                corrente_ct: parseFloatOrNull(row[5]),
                potencia_kw_vt: parseFloatOrNull(row[7]),
                potencia_kw_ct: parseFloatOrNull(row[10]),
                potencia_hp_vt: parseFloatOrNull(row[8]) || parseFloatOrNull(row[6]),
                potencia_hp_ct: parseFloatOrNull(row[11]) || parseFloatOrNull(row[9])
            });
        }
    }

    const cfw900_380ModelsSheet = workbook.Sheets['CFW900 - Modelos 380-480V'];
    const cfw900_380ModelsRows = XLSX.utils.sheet_to_json(cfw900_380ModelsSheet, { header: 1 });
    const cfw900_380Models = [];
    for (let i = 4; i < cfw900_380ModelsRows.length; i++) {
        const row = cfw900_380ModelsRows[i];
        if (row && row[0]) {
            cfw900_380Models.push({
                modelo: String(row[0]).trim(),
                alimentacao: "380-480 V",
                fases: "3Ø",
                tamanho: row[1] ? String(row[1]).trim() : '',
                frenado: row[2] ? String(row[2]).trim() : '',
                corrente_vt: parseFloatOrNull(row[3]),
                corrente_ct: parseFloatOrNull(row[4]),
                potencia_kw_vt: parseFloatOrNull(row[6]),
                potencia_kw_ct: parseFloatOrNull(row[10]),
                potencia_hp_vt: parseFloatOrNull(row[7]) || parseFloatOrNull(row[8]) || parseFloatOrNull(row[5]),
                potencia_hp_ct: parseFloatOrNull(row[11]) || parseFloatOrNull(row[9])
            });
        }
    }

    const cfw900_500ModelsSheet = workbook.Sheets['CFW900 - Modelos 500-600V'];
    const cfw900_500ModelsRows = XLSX.utils.sheet_to_json(cfw900_500ModelsSheet, { header: 1 });
    const cfw900_500Models = [];
    for (let i = 4; i < cfw900_500ModelsRows.length; i++) {
        const row = cfw900_500ModelsRows[i];
        if (row && row[0]) {
            const ndHPKW = parseHpKw(row[5]);
            const hdHPKW = parseHpKw(row[9]);
            cfw900_500Models.push({
                modelo: String(row[0]).trim(),
                alimentacao: "500-600 V",
                fases: "3Ø",
                tamanho: row[1] ? String(row[1]).trim() : '',
                frenado: 'DB',
                corrente_vt: parseFloatOrNull(row[2]),
                corrente_ct: parseFloatOrNull(row[3]),
                potencia_hp_vt: ndHPKW.hp,
                potencia_kw_vt: ndHPKW.kw,
                potencia_hp_ct: hdHPKW.hp,
                potencia_kw_ct: hdHPKW.kw
            });
        }
    }

    const cfw900DimsSheet = workbook.Sheets['CFW900 - Dimensões'];
    const cfw900DimsRows = XLSX.utils.sheet_to_json(cfw900DimsSheet, { header: 1 });
    const cfw900Dims = [];
    for (let i = 4; i < cfw900DimsRows.length; i++) {
        const row = cfw900DimsRows[i];
        if (row && row[0]) {
            cfw900Dims.push({
                tamanho: String(row[0]).trim(),
                alto: parseFloatOrNull(row[1]),
                ancho: parseFloatOrNull(row[2]),
                prof: parseFloatOrNull(row[3]),
                peso: parseFloatOrNull(row[4])
            });
        }
    }

    // 10. CFW501
    const cfw501_200ModelsSheet = workbook.Sheets['CFW501 - Modelos 200-240V'];
    const cfw501_200ModelsRows = XLSX.utils.sheet_to_json(cfw501_200ModelsSheet, { header: 1 });
    const cfw501_200Models = [];
    for (let i = 4; i < cfw501_200ModelsRows.length; i++) {
        const row = cfw501_200ModelsRows[i];
        if (row && row[0]) {
            cfw501_200Models.push({
                modelo: String(row[0]).trim(),
                alimentacao: row[4] ? String(row[4]).trim() + ' V' : '',
                fases: "3Ø",
                tamanho: row[1] ? String(row[1]).trim() : '',
                frenado: row[2] ? String(row[2]).trim() : '',
                corrente_saida: parseFloatOrNull(row[3]),
                potencia_hp: parseFloatOrNull(row[5]),
                potencia_kw: parseFloatOrNull(row[6])
            });
        }
    }

    const cfw501_380ModelsSheet = workbook.Sheets['CFW501 - Modelos 380-480V'];
    const cfw501_380ModelsRows = XLSX.utils.sheet_to_json(cfw501_380ModelsSheet, { header: 1 });
    const cfw501_380Models = [];
    for (let i = 4; i < cfw501_380ModelsRows.length; i++) {
        const row = cfw501_380ModelsRows[i];
        if (row && row[0]) {
            cfw501_380Models.push({
                modelo: String(row[0]).trim(),
                alimentacao: row[4] ? String(row[4]).trim() + ' V' : '',
                fases: "3Ø",
                tamanho: row[1] ? String(row[1]).trim() : '',
                frenado: row[2] ? String(row[2]).trim() : '',
                corrente_saida: parseFloatOrNull(row[3]),
                potencia_hp: parseFloatOrNull(row[5]),
                potencia_kw: parseFloatOrNull(row[6])
            });
        }
    }

    const cfw501DimsSheet = workbook.Sheets['CFW501 - Dimensões'];
    const cfw501DimsRows = XLSX.utils.sheet_to_json(cfw501DimsSheet, { header: 1 });
    const cfw501Dims = [];
    for (let i = 4; i < cfw501DimsRows.length; i++) {
        const row = cfw501DimsRows[i];
        if (row && row[0]) {
            cfw501Dims.push({
                tamanho: String(row[0]).trim(),
                alto: parseFloatOrNull(row[1]),
                ancho: parseFloatOrNull(row[2]),
                prof: parseFloatOrNull(row[3]),
                peso: parseFloatOrNull(row[4])
            });
        }
    }

    // 11. MW500
    const mw500ModelsSheet = workbook.Sheets['MW500 - Modelos'];
    const mw500ModelsRows = XLSX.utils.sheet_to_json(mw500ModelsSheet, { header: 1 });
    const mw500Models = [];
    for (let i = 4; i < mw500ModelsRows.length; i++) {
        const row = mw500ModelsRows[i];
        if (row && row[0]) {
            mw500Models.push({
                modelo: String(row[0]).trim(),
                variante: row[1] ? String(row[1]).trim() : '',
                alimentacao: row[2] ? String(row[2]).trim() + ' V' : '',
                fases: row[3] ? String(row[3]).trim() : '',
                tamanho: row[4] ? String(row[4]).trim() : '',
                frenado: row[5] ? String(row[5]).trim() : '',
                corrente_saida: parseFloatOrNull(row[6]),
                potencia_hp: parseFloatOrNull(row[8]),
                potencia_kw: parseFloatOrNull(row[9])
            });
        }
    }

    const mw500DimsSheet = workbook.Sheets['MW500 - Dimensões'];
    const mw500DimsRows = XLSX.utils.sheet_to_json(mw500DimsSheet, { header: 1 });
    const mw500Dims = [];
    for (let i = 4; i < mw500DimsRows.length; i++) {
        const row = mw500DimsRows[i];
        if (row && row[0] && row[0] !== 'Fonte:') {
            mw500Dims.push({
                tamanho: String(row[0]).trim(),
                alto: parseFloatOrNull(row[1]),
                ancho: parseFloatOrNull(row[2]),
                prof: parseFloatOrNull(row[3]),
                peso: parseFloatOrNull(row[5])
            });
        }
    }

    db.serialize(() => {
        // Create table INVERSOR_MODELOS_PADRAO
        db.run(`
            CREATE TABLE IF NOT EXISTS INVERSOR_MODELOS_PADRAO (
                id_modelo INTEGER PRIMARY KEY AUTOINCREMENT,
                fabricante TEXT NOT NULL,
                modelo TEXT NOT NULL,
                familia TEXT NOT NULL,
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
                tamanho_ip20 TEXT,
                alto_ip20 REAL,
                ancho_ip20 REAL,
                prof_ip20 REAL,
                peso_ip20 REAL,
                tamanho_ip56 TEXT,
                alto_ip56 REAL,
                ancho_ip56 REAL,
                prof_ip56 REAL,
                peso_ip56 REAL,
                transistor_frenado TEXT
            )
        `, (err) => {
            if (err) {
                console.error("Error creating table INVERSOR_MODELOS_PADRAO:", err);
                return;
            }
            console.log("Table INVERSOR_MODELOS_PADRAO is ready.");

            db.run("DELETE FROM INVERSOR_MODELOS_PADRAO", (err2) => {
                if (err2) {
                    console.error("Error clearing table:", err2);
                    return;
                }
                console.log("Cleared INVERSOR_MODELOS_PADRAO table.");

                const stmt = db.prepare(`
                    INSERT INTO INVERSOR_MODELOS_PADRAO 
                    (fabricante, modelo, familia, alimentacao, fases, corrente_saida, corrente_ct, corrente_vt, potencia_kw, potencia_kw_ct, potencia_kw_vt, potencia_hp, potencia_hp_ct, potencia_hp_vt, tamanho_ip20, alto_ip20, ancho_ip20, prof_ip20, peso_ip20, tamanho_ip56, alto_ip56, ancho_ip56, prof_ip56, peso_ip56, transistor_frenado) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                `);

                // Helper to insert a standard IP20 models + dims logic
                const insertStandardIP20Model = (m, familyName, dimsArray) => {
                    const dim = dimsArray.find(d => d.tamanho.toLowerCase() === m.tamanho.toLowerCase());
                    const t_ip20 = dim ? dim.tamanho : m.tamanho;
                    const h_ip20 = dim ? dim.alto : null;
                    const w_ip20 = dim ? dim.ancho : null;
                    const d_ip20 = dim ? dim.prof : null;
                    const p_ip20 = dim ? dim.peso : null;

                    stmt.run(
                        "WEG", m.modelo, familyName, m.alimentacao, m.fases || "3Ø",
                        m.corrente_saida || null, m.corrente_ct || null, m.corrente_vt || null,
                        m.potencia_kw || null, m.potencia_kw_ct || null, m.potencia_kw_vt || null,
                        m.potencia_hp || null, m.potencia_hp_ct || null, m.potencia_hp_vt || null,
                        t_ip20, h_ip20, w_ip20, d_ip20, p_ip20,
                        null, null, null, null, null,
                        m.frenado || "Não disponível"
                    );
                };

                // Insert CFW-08
                cfw08Models.forEach(m => {
                    const dim = cfw08Dims.find(d => {
                        const list = d.modelos_str.split(',').map(s => s.trim().toLowerCase());
                        return list.includes(m.modelo.toLowerCase());
                    });
                    
                    const t_ip20 = dim ? dim.tamanho_ip20 : null;
                    const h_ip20 = dim ? dim.alto_ip20 : null;
                    const w_ip20 = dim ? dim.ancho_ip20 : null;
                    const d_ip20 = dim ? dim.prof_ip20 : null;
                    const p_ip20 = dim ? dim.peso_ip20 : null;

                    const t_ip56 = dim && dim.tamanho_ip56 !== '-' ? dim.tamanho_ip56 : null;
                    const h_ip56 = dim && dim.alto_ip56 !== '-' && !isNaN(dim.alto_ip56) ? dim.alto_ip56 : null;
                    const w_ip56 = dim && dim.ancho_ip56 !== '-' && !isNaN(dim.ancho_ip56) ? dim.ancho_ip56 : null;
                    const d_ip56 = dim && dim.prof_ip56 !== '-' && !isNaN(dim.prof_ip56) ? dim.prof_ip56 : null;
                    const p_ip56 = dim && dim.peso_ip56 !== '-' && !isNaN(dim.peso_ip56) ? dim.peso_ip56 : null;

                    const frenado = dim ? dim.frenado : 'No';

                    stmt.run(
                        "WEG", m.modelo, "CFW-08", m.alimentacao, m.fases,
                        m.corrente_saida, null, null,
                        m.potencia_kw, null, null,
                        m.potencia_hp, null, null,
                        t_ip20, h_ip20, w_ip20, d_ip20, p_ip20,
                        t_ip56, h_ip56, w_ip56, d_ip56, p_ip56,
                        frenado
                    );
                });

                // Insert CFW-09
                cfw09Models.forEach(m => {
                    const dim = cfw09Dims.find(d => {
                        const list = d.modelos_str.split(',').map(s => s.trim().toLowerCase());
                        return list.includes(m.modelo.toLowerCase());
                    });

                    const t_ip20 = dim ? dim.tamanho : null;
                    const h_ip20 = dim ? dim.alto : null;
                    const w_ip20 = dim ? dim.ancho : null;
                    const d_ip20 = dim ? dim.prof : null;
                    const p_ip20 = dim ? dim.peso : null;

                    const frenado = dim ? dim.frenado : 'Opcional';

                    stmt.run(
                        "WEG", m.modelo, "CFW-09", m.classe_tensao, "3Ø",
                        null, m.corrente_ct, m.corrente_vt,
                        null, m.kw_ct, m.kw_vt,
                        null, m.hp_ct, m.hp_vt,
                        t_ip20, h_ip20, w_ip20, d_ip20, p_ip20,
                        null, null, null, null, null,
                        frenado
                    );
                });

                // Insert CFW-09 Shark
                cfw09Shark.forEach(m => {
                    const cleanCode = m.modelo_raw.replace(/\s+/g, '');
                    const searchStr = cleanCode.substring(0, 10);
                    
                    const dim = cfw09Dims.find(d => {
                        const list = d.modelos_str.split(',').map(s => s.trim().toLowerCase());
                        return list.some(s => s.includes(searchStr.toLowerCase()));
                    });

                    const t_ip56 = m.tamanho;
                    const h_ip56 = dim ? dim.alto : null;
                    const w_ip56 = dim ? dim.ancho : null;
                    const d_ip56 = dim ? dim.prof : null;
                    const p_ip56 = dim ? dim.peso : null;

                    const frenado = dim ? dim.frenado : 'Opcional';
                    const fullModelName = "CFW09 " + m.modelo_raw;

                    stmt.run(
                        "WEG", fullModelName, "CFW-09 Shark", m.tensao_rede, "3Ø",
                        null, m.corrente_ct, m.corrente_vt,
                        null, m.motor_max_kw, null,
                        null, m.motor_max_hp, null,
                        null, null, null, null, null,
                        t_ip56, h_ip56, w_ip56, d_ip56, p_ip56,
                        frenado
                    );
                });

                // Insert CFW100
                cfw100Models.forEach(m => {
                    insertStandardIP20Model(m, "CFW100", cfw100Dims);
                });

                // Insert CFW300 CA
                cfw300CaModels.forEach(m => {
                    insertStandardIP20Model(m, "CFW300", cfw300Dims);
                });

                // Insert CFW300 CC
                cfw300CcModels.forEach(m => {
                    insertStandardIP20Model(m, "CFW300", cfw300Dims);
                });

                // Insert CFW500 200-240V
                cfw500_200Models.forEach(m => {
                    insertStandardIP20Model(m, "CFW500", cfw500Dims);
                });

                // Insert CFW500 380-480V
                cfw500_380Models.forEach(m => {
                    insertStandardIP20Model(m, "CFW500", cfw500Dims);
                });

                // Insert CFW500 500-600V
                cfw500_500Models.forEach(m => {
                    insertStandardIP20Model(m, "CFW500", cfw500Dims);
                });

                // Insert ADV200 (WEG brand distributes it, Gefran manufactured)
                adv200Models.forEach(m => {
                    stmt.run(
                        "WEG", m.modelo, "ADV200", "380-480 V", "3Ø",
                        null, m.potencia_kw_ct ? 0 : null, null, // ADV doesn't have standard currents listed, map powers
                        null, m.potencia_kw_ct, m.potencia_kw_vt,
                        null, m.potencia_hp_ct, m.potencia_hp_vt,
                        m.tamanho, null, null, null, null, // no dimensions details in table
                        null, null, null, null, null,
                        "Não disponível"
                    );
                });

                // Insert CFW11 200-240V
                cfw11_200Models.forEach(m => {
                    const dim = cfw11_ip20Dims.find(d => d.tamanho.toLowerCase() === m.tamanho.toLowerCase());
                    const t_ip20 = dim ? dim.tamanho : m.tamanho;
                    const h_ip20 = dim ? dim.alto : null;
                    const w_ip20 = dim ? dim.ancho : null;
                    const d_ip20 = dim ? dim.prof : null;
                    const p_ip20 = dim ? dim.peso_200 : null;

                    stmt.run(
                        "WEG", m.modelo, "CFW-11", m.alimentacao, m.fases || "3Ø",
                        null, m.corrente_ct, m.corrente_vt,
                        null, m.potencia_kw_ct, m.potencia_kw_vt,
                        null, m.potencia_hp_ct, m.potencia_hp_vt,
                        t_ip20, h_ip20, w_ip20, d_ip20, p_ip20,
                        null, null, null, null, null,
                        m.frenado || "Incorporado interno"
                    );
                });

                // Insert CFW11 380-480V
                cfw11_380Models.forEach(m => {
                    const dim = cfw11_ip20Dims.find(d => d.tamanho.toLowerCase() === m.tamanho.toLowerCase());
                    const t_ip20 = dim ? dim.tamanho : m.tamanho;
                    const h_ip20 = dim ? dim.alto : null;
                    const w_ip20 = dim ? dim.ancho : null;
                    const d_ip20 = dim ? dim.prof : null;
                    const p_ip20 = dim ? dim.peso_380 : null;

                    stmt.run(
                        "WEG", m.modelo, "CFW-11", m.alimentacao, m.fases || "3Ø",
                        null, m.corrente_ct, m.corrente_vt,
                        null, m.potencia_kw_ct, m.potencia_kw_vt,
                        null, m.potencia_hp_ct, m.potencia_hp_vt,
                        t_ip20, h_ip20, w_ip20, d_ip20, p_ip20,
                        null, null, null, null, null,
                        m.frenado || "Incorporado interno"
                    );
                });

                // Insert CFW11 500-600V
                cfw11_500Models.forEach(m => {
                    const dim = cfw11_ip20Dims.find(d => d.tamanho.toLowerCase() === m.tamanho.toLowerCase());
                    const t_ip20 = dim ? dim.tamanho : m.tamanho;
                    const h_ip20 = dim ? dim.alto : null;
                    const w_ip20 = dim ? dim.ancho : null;
                    const d_ip20 = dim ? dim.prof : null;
                    const p_ip20 = dim ? dim.peso_500 : null;

                    stmt.run(
                        "WEG", m.modelo, "CFW-11", m.alimentacao, m.fases || "3Ø",
                        null, m.corrente_ct, m.corrente_vt,
                        null, m.potencia_kw_ct, m.potencia_kw_vt,
                        null, m.potencia_hp_ct, m.potencia_hp_vt,
                        t_ip20, h_ip20, w_ip20, d_ip20, p_ip20,
                        null, null, null, null, null,
                        m.frenado || "Incorporado interno"
                    );
                });

                // Insert CFW11 500-690V
                cfw11_690Models.forEach(m => {
                    const dim = cfw11_ip20Dims.find(d => d.tamanho.toLowerCase() === m.tamanho.toLowerCase());
                    const t_ip20 = dim ? dim.tamanho : m.tamanho;
                    const h_ip20 = dim ? dim.alto : null;
                    const w_ip20 = dim ? dim.ancho : null;
                    const d_ip20 = dim ? dim.prof : null;
                    const p_ip20 = dim ? dim.peso_500 : null;

                    stmt.run(
                        "WEG", m.modelo, "CFW-11", m.alimentacao, m.fases || "3Ø",
                        null, m.corrente_ct, m.corrente_vt,
                        null, m.potencia_kw_ct, m.potencia_kw_vt,
                        null, m.potencia_hp_ct, m.potencia_hp_vt,
                        t_ip20, h_ip20, w_ip20, d_ip20, p_ip20,
                        null, null, null, null, null,
                        m.frenado || "Não disponível"
                    );
                });

                // Insert CFW11 IP55
                cfw11_ip55Models.forEach(m => {
                    const dim = cfw11_ip55Dims.find(d => d.tamanho.toLowerCase() === m.tamanho.toLowerCase());
                    const t_ip56 = dim ? dim.tamanho : m.tamanho;
                    const h_ip56 = dim ? dim.alto : null;
                    const w_ip56 = dim ? dim.ancho : null;
                    const d_ip56 = dim ? dim.prof : null;
                    const p_ip56 = dim ? dim.peso : null;

                    stmt.run(
                        "WEG", m.modelo, "CFW-11", m.alimentacao, m.fases || "3Ø",
                        null, m.corrente_ct, m.corrente_vt,
                        null, null, m.potencia_kw_vt, // IP55 sheet has limited power info
                        null, null, m.potencia_hp_vt,
                        null, null, null, null, null,
                        t_ip56, h_ip56, w_ip56, d_ip56, p_ip56,
                        m.frenado || "Não disponível"
                    );
                });

                // Insert CFW900 200-240V
                cfw900_200Models.forEach(m => {
                    const dim = cfw900Dims.find(d => d.tamanho.toLowerCase() === m.tamanho.toLowerCase());
                    const t_ip20 = dim ? dim.tamanho : m.tamanho;
                    const h_ip20 = dim ? dim.alto : null;
                    const w_ip20 = dim ? dim.ancho : null;
                    const d_ip20 = dim ? dim.prof : null;
                    const p_ip20 = dim ? dim.peso : null;

                    stmt.run(
                        "WEG", m.modelo, "CFW900", m.alimentacao, m.fases || "3Ø",
                        null, m.corrente_ct, m.corrente_vt,
                        null, m.potencia_kw_ct, m.potencia_kw_vt,
                        null, m.potencia_hp_ct, m.potencia_hp_vt,
                        t_ip20, h_ip20, w_ip20, d_ip20, p_ip20,
                        null, null, null, null, null,
                        m.frenado || "DB"
                    );
                });

                // Insert CFW900 380-480V
                cfw900_380Models.forEach(m => {
                    const dim = cfw900Dims.find(d => d.tamanho.toLowerCase() === m.tamanho.toLowerCase());
                    const t_ip20 = dim ? dim.tamanho : m.tamanho;
                    const h_ip20 = dim ? dim.alto : null;
                    const w_ip20 = dim ? dim.ancho : null;
                    const d_ip20 = dim ? dim.prof : null;
                    const p_ip20 = dim ? dim.peso : null;

                    stmt.run(
                        "WEG", m.modelo, "CFW900", m.alimentacao, m.fases || "3Ø",
                        null, m.corrente_ct, m.corrente_vt,
                        null, m.potencia_kw_ct, m.potencia_kw_vt,
                        null, m.potencia_hp_ct, m.potencia_hp_vt,
                        t_ip20, h_ip20, w_ip20, d_ip20, p_ip20,
                        null, null, null, null, null,
                        m.frenado || "DB"
                    );
                });

                // Insert CFW900 500-600V
                cfw900_500Models.forEach(m => {
                    const dim = cfw900Dims.find(d => d.tamanho.toLowerCase() === m.tamanho.toLowerCase());
                    const t_ip20 = dim ? dim.tamanho : m.tamanho;
                    const h_ip20 = dim ? dim.alto : null;
                    const w_ip20 = dim ? dim.ancho : null;
                    const d_ip20 = dim ? dim.prof : null;
                    const p_ip20 = dim ? dim.peso : null;

                    stmt.run(
                        "WEG", m.modelo, "CFW900", m.alimentacao, m.fases || "3Ø",
                        null, m.corrente_ct, m.corrente_vt,
                        null, m.potencia_kw_ct, m.potencia_kw_vt,
                        null, m.potencia_hp_ct, m.potencia_hp_vt,
                        t_ip20, h_ip20, w_ip20, d_ip20, p_ip20,
                        null, null, null, null, null,
                        m.frenado || "DB"
                    );
                });

                // Insert CFW501 200-240V
                cfw501_200Models.forEach(m => {
                    insertStandardIP20Model(m, "CFW501", cfw501Dims);
                });

                // Insert CFW501 380-480V
                cfw501_380Models.forEach(m => {
                    insertStandardIP20Model(m, "CFW501", cfw501Dims);
                });

                // Insert MW500 (IP66/NEMA4X mapped to IP56 columns)
                mw500Models.forEach(m => {
                    const dim = mw500Dims.find(d => d.tamanho.toLowerCase() === m.tamanho.toLowerCase());
                    const t_ip56 = dim ? dim.tamanho : m.tamanho;
                    const h_ip56 = dim ? dim.alto : null;
                    const w_ip56 = dim ? dim.ancho : null;
                    const d_ip56 = dim ? dim.prof : null;
                    const p_ip56 = dim ? dim.peso : null;

                    stmt.run(
                        "WEG", m.modelo, "MW500", m.alimentacao, m.fases || "3Ø",
                        m.corrente_saida || null, null, null,
                        m.potencia_kw || null, null, null,
                        m.potencia_hp || null, null, null,
                        null, null, null, null, null,
                        t_ip56, h_ip56, w_ip56, d_ip56, p_ip56,
                        m.frenado || "Interno incluso"
                    );
                });

                stmt.finalize(() => {
                    console.log("Import of frequency inverters complete.");
                    db.all("SELECT COUNT(*) as total FROM INVERSOR_MODELOS_PADRAO", [], (err3, countRows) => {
                        if (err3) {
                            console.error("Error reading count:", err3);
                        } else {
                            console.log("Total rows in INVERSOR_MODELOS_PADRAO:", countRows[0].total);
                        }
                        db.close();
                    });
                });
            });
        });
    });
} catch (e) {
    console.error("Error running import:", e);
}
