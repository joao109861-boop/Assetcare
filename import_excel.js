const sqlite3 = require('sqlite3').verbose();
const XLSX = require('xlsx');
const path = require('path');

const dbPath = path.resolve(__dirname, 'database.sqlite');
const db = new sqlite3.Database(dbPath);
const excelPath = path.resolve(__dirname, 'DATA/Tabela Motores.xlsx');

console.log("DB Path:", dbPath);
console.log("Excel Path:", excelPath);

try {
    const workbook = XLSX.readFile(excelPath);
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet);
    console.log("Found rows in excel:", rows.length);

    db.serialize(() => {
        db.run("DELETE FROM MOTOR_MODELOS_PADRAO", (err) => {
            if (err) {
                console.error("Error clearing table:", err);
                return;
            }
            console.log("Cleared MOTOR_MODELOS_PADRAO table.");

            const stmt = db.prepare(`
                INSERT INTO MOTOR_MODELOS_PADRAO 
                (fabricante, modelo, aplicacao, categoria_mercado, carcaca, material_condutor, bitola_fio_awg, classe_termica, tipo_fio, verniz_impregnacao, quantidade_estimada_kg, quantidade_bobinas, voltas_por_bobina) 
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            `);

            rows.forEach((row, index) => {
                const fab = row['Fabricante'] ? String(row['Fabricante']).trim() : '';
                const mod = row['Modelo'] ? String(row['Modelo']).trim() : '';
                const apl = row['Aplicação'] || row['Aplicacao'] || '';
                const cat = row['Categoria de Mercado'] || '';
                const car = row['Carcaça (frame) IEC ou NEMA'] || row['Carcaca (frame) IEC ou NEMA'] || '';
                const mat = row['Material Condutor'] || '';
                const bit = row['Bitola do Fio (AWG)'] || '';
                const cls = row['Classe Térmica'] || row['Classe Termica'] || '';
                const tf  = row['Tipo de Fio (Isolamento)'] || '';
                const vr  = row['Verniz de Impregnação'] || row['Verniz de Impregnacao'] || '';
                const qty = row['Quantidade Estimada (kg)'] || '';
                const qb  = row['Quantidade de Bobinas'] || '';
                const vb  = row['Número de Voltas por Bobina'] || row['Numero de Voltas por Bobina'] || '';

                stmt.run(fab, mod, apl, cat, car, mat, bit, cls, tf, vr, qty, qb, vb, (err2) => {
                    if (err2) {
                        console.error(`Error inserting row ${index}:`, err2);
                    }
                });
            });

            stmt.finalize(() => {
                console.log("Finalized import statements.");
                db.all("SELECT COUNT(*) as total FROM MOTOR_MODELOS_PADRAO", [], (err3, countRows) => {
                    if (err3) {
                        console.error("Error reading final count:", err3);
                    } else {
                        console.log("Total rows in DB now:", countRows[0].total);
                    }
                    db.close();
                });
            });
        });
    });
} catch (e) {
    console.error("Error running import:", e);
}
