const XLSX = require('xlsx');
try {
    const workbook = XLSX.readFile('C:/Users/Administrador/Downloads/HardwareConfig_P12305_Codipsa.xlsx');
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    const rows = XLSX.utils.sheet_to_json(sheet);
    console.log(JSON.stringify(rows, null, 2));
} catch(e) {
    console.error("Error reading file:", e.message);
}
