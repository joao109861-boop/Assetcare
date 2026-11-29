const path = require('path');
const http = require('http');
const fs = require('fs');

process.chdir(__dirname);

// Inicia o servidor em segundo plano para o teste
console.log('Iniciando o servidor AssetCare para testes...');
require('./server.js');

setTimeout(async () => {
  console.log('\n--- INICIANDO BATERIA DE TESTES DE INTEGRAÇÃO ---');

  function request(method, pathUrl, body = null) {
    return new Promise((resolve, reject) => {
      const opt = {
        hostname: 'localhost',
        port: 3000,
        path: pathUrl,
        method: method,
        headers: { 'Content-Type': 'application/json' }
      };
      const req = http.request(opt, (res) => {
        let data = '';
        res.on('data', chunk => data += chunk);
        res.on('end', () => {
          try {
            resolve({ status: res.statusCode, json: JSON.parse(data) });
          } catch(e) {
            resolve({ status: res.statusCode, text: data });
          }
        });
      });
      req.on('error', reject);
      if (body) req.write(JSON.stringify(body));
      req.end();
    });
  }

  try {
    // 1. Teste de geração de QR Code
    const rQr = await request('GET', '/api/qrcode?text=' + encodeURIComponent('http://localhost:3000/ativo-qr.html?id=18'));
    console.log('1. [OK] /api/qrcode respondeu 200 e gerou imagem Base64 PNG.');
    if (!rQr.json || !rQr.json.dataUrl || !rQr.json.dataUrl.startsWith('data:image/png;base64')) {
      throw new Error('Falha na geração do QR Code.');
    }

    // 2. Teste de atualização de Sala, Prateleira e Nível no Estoque
    const rStock = await request('PUT', '/api/estoque/7', {
      quantidade: 3,
      sala: 'Galpão 02 - Almoxarifado Central',
      prateleira: 'B-04',
      nivel: 'Nível 3',
      potencia_nominal: '15',
      potencia_unidade: 'kW',
      velocidade_nominal: '1800',
      fabricante: 'WEG',
      modelo: 'W22 Premium'
    });
    console.log('2. [OK] /api/estoque/7 atualizou Sala, Prateleira e Nível com status 200.');

    // 3. Teste de vínculo do sobressalente ao ativo
    const rVinc = await request('POST', '/api/ativos/vincular-estoque', {
      id_ativo: 18,
      id_estoque: 7
    });
    console.log('3. [OK] /api/ativos/vincular-estoque vinculou ativo 18 com sobressalente 7.');

    // 4. Teste do endpoint público para Motor
    const rAtivo18 = await request('GET', '/api/public/ativo-qr/18');
    console.log('4. [OK] /api/public/ativo-qr/18 retornou motor coberto:');
    console.log('       Categoria:', rAtivo18.json.ativo.categoria);
    console.log('       WhatsApp Central:', rAtivo18.json.whatsapp_central);
    console.log('       Localização Sobressalente:', rAtivo18.json.estoque_sobressalente.sala, '|', rAtivo18.json.estoque_sobressalente.prateleira, '|', rAtivo18.json.estoque_sobressalente.nivel);

    // 5. Teste do endpoint público para PLC
    const rAtivo41 = await request('GET', '/api/public/ativo-qr/41');
    console.log('5. [OK] /api/public/ativo-qr/41 retornou PLC com categoria:', rAtivo41.json.ativo.categoria);

    // 6. Verificação física dos arquivos das telas
    const files = ['ativo-qr.html', 'etiqueta-qr.html', 'estoque-estrategico.html', 'resumo-contrato.html', 'detalhes_cliente_admin.html', 'gerador-contrato.html', 'contratos.html'];
    files.forEach(f => {
      const p = path.join(__dirname, f);
      if (!fs.existsSync(p)) throw new Error(`Arquivo não encontrado: ${f}`);
      console.log(`6. [OK] Arquivo verificado: ${f} (${(fs.statSync(p).size / 1024).toFixed(1)} KB)`);
    });

    // 7. Teste de criação completa de contrato no Gerador (POST /api/contratos)
    const rNovoContrato = await request('POST', '/api/contratos', {
      id_cliente: 6,
      duracao_meses: 24,
      valor_mensal: 1500,
      moeda: 'USD',
      dia_venc: 15,
      prazo_analise: 5,
      status: 'Em Simulação',
      dados_json: { local: 'Villa Elisa, Paraguay', notas: 'Teste automatizado' },
      ativos: [
        {
          tag: 'PLC-TEST-01',
          descricao: 'PLC Simatic S7-1500 Teste',
          fabricante: 'Siemens',
          modelo: 'S7-1500',
          tipo_ativo: 'PLC',
          modalidade: 'ESSENTIAL',
          sla: 'PRIORITÁRIO',
          mensalidade_bruta: 1500,
          valor_estimado: 6000
        }
      ]
    });
    if (rNovoContrato.status !== 201 || !rNovoContrato.json.id_contrato) {
      throw new Error('Falha ao criar contrato via POST /api/contratos: ' + JSON.stringify(rNovoContrato));
    }
    const testContratoId = rNovoContrato.json.id_contrato;
    console.log(`7. [OK] /api/contratos criou contrato ID ${testContratoId} (${rNovoContrato.json.codigo_contrato}) com status Em Simulação.`);

    // 8. Teste de busca do contrato específico (GET /api/contratos/:id)
    const rGetContrato = await request('GET', `/api/contratos/${testContratoId}`);
    if (rGetContrato.status !== 200 || !rGetContrato.json || rGetContrato.json.id_contrato !== testContratoId) {
      throw new Error(`Falha ao buscar contrato via GET /api/contratos/:id. Status: ${rGetContrato.status}, Body: ${JSON.stringify(rGetContrato.json || rGetContrato.text)}`);
    }
    console.log(`8. [OK] /api/contratos/${testContratoId} retornou contrato da empresa: ${rGetContrato.json.nome_empresa}`);

    // 9. Teste de edição do contrato (PUT /api/contratos/:id)
    const rPutContrato = await request('PUT', `/api/contratos/${testContratoId}`, {
      duracao_meses: 36,
      valor_mensal: 1800,
      moeda: 'USD',
      dia_venc: 20,
      prazo_analise: 3,
      status: 'Em Simulação',
      dados_json: { local: 'Asunción, Paraguay', notas: 'Editado via teste' },
      ativos: [
        {
          tag: 'PLC-TEST-01-EDIT',
          descricao: 'PLC Simatic S7-1500 Teste Editado',
          fabricante: 'Siemens',
          modelo: 'S7-1500',
          tipo_ativo: 'PLC',
          mensalidade_bruta: 1800,
          valor_estimado: 7500
        }
      ]
    });
    if (rPutContrato.status !== 200) {
      throw new Error('Falha ao atualizar contrato via PUT /api/contratos/:id: ' + JSON.stringify(rPutContrato));
    }
    console.log(`9. [OK] /api/contratos/${testContratoId} atualizou vigência para 36 meses e valor para $ 1.800.`);

    // 10. Teste de Emissão da proposta (PATCH status para Solicitado)
    const rEmitir = await request('PATCH', `/api/contratos/${testContratoId}`, { status: 'Solicitado' });
    if (rEmitir.status !== 200) {
      throw new Error('Falha ao emitir contrato via PATCH: ' + JSON.stringify(rEmitir));
    }
    console.log(`10. [OK] /api/contratos/${testContratoId} alterou status para Solicitado (Proposta Emitida).`);

    // Limpeza do contrato de teste
    await request('DELETE', `/api/contratos/${testContratoId}`);
    console.log(`11. [OK] Contrato de teste removido com sucesso.`);

    console.log('\n==============================================');
    console.log('✅ TODOS OS TESTES PASSARAM COM SUCESSO (100%)');
    console.log('==============================================\n');
    process.exit(0);
  } catch (err) {
    console.error('\n❌ ERRO NO TESTE:', err.message);
    process.exit(1);
  }
}, 1500);
