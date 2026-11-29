const fs = require('fs');
const path = require('path');

const filePath = 'd:\\ANTIGRAVITY-PROJETOS\\AssetCare\\estoque-estrategico.html';
const content = fs.readFileSync(filePath, 'utf8');
const lines = content.split('\n');

for (let i = 1049; i < 1250; i++) {
    console.log(`${i + 1}: ${lines[i]}`);
}
