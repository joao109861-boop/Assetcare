// assets/js/onboarding-motor.js

// assets/js/onboarding-motor.js

document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const idAtivo = urlParams.get('id_ativo');
    if (!idAtivo) return;

    if (window.travarCamposCaracteristicas) {
        window.travarCamposCaracteristicas(false);
    }

    const btnEditarCaracteristicas = document.getElementById('btn-editar-caracteristicas');
    if (btnEditarCaracteristicas) {
        btnEditarCaracteristicas.addEventListener('click', () => {
            if (window.travarCamposCaracteristicas) window.travarCamposCaracteristicas(false);
        });
    }

    // --- Lógica de Seleção de Fabricante/Modelo ---
    const selectFab = document.getElementById('carac-fabricante');
    const selectMod = document.getElementById('carac-modelo');
    const inputFabCustom = document.getElementById('carac-fabricante-custom');
    const inputModCustom = document.getElementById('carac-modelo-custom');
    const lblAplicacao = document.getElementById('lbl-aplicacao');
    const lblCategoria = document.getElementById('lbl-categoria');
    const inputAppCustom = document.getElementById('carac-aplicacao-custom');
    const inputCatCustom = document.getElementById('carac-categoria-custom');
    const inputCarcaca = document.getElementById('carac-carcaca');

    let catalogosProntos = false;
    let dadosPendentesCarregamento = null;

    const popularFabricantes = () => {
        if (!selectFab) return;
        selectFab.innerHTML = '<option value="" disabled selected>Selecione...</option>';
        const fabricantes = [...new Set((window.motorModelosPadrao || []).map(item => item.fabricante))];
        fabricantes.forEach(fab => {
            const opt = document.createElement('option');
            opt.value = fab;
            opt.textContent = fab;
            selectFab.appendChild(opt);
        });
        const optOutra = document.createElement('option');
        optOutra.value = "Outra";
        optOutra.textContent = "+ Novo Item (Outro)";
        selectFab.appendChild(optOutra);
    };

    const carregarModelosCatalogo = async () => {
        try {
            const resp = await fetch('/api/onboarding/motor-modelos');
            if (resp.ok) {
                window.motorModelosPadrao = await resp.json();
            } else {
                window.motorModelosPadrao = [];
            }
        } catch (e) {
            console.error("Erro ao carregar catálogo:", e);
            window.motorModelosPadrao = [];
        }
        
        popularFabricantes();
        catalogosProntos = true;
        
        if (dadosPendentesCarregamento) {
            window.carregarCaracteristicasEspecificas(dadosPendentesCarregamento);
            dadosPendentesCarregamento = null;
        }
    };

    if (selectFab) {
        selectFab.addEventListener('change', () => {
            const val = selectFab.value;
            if (val === 'Outra') {
                inputFabCustom.style.display = 'block';
                inputFabCustom.required = true;
                
                selectMod.style.display = 'none';
                selectMod.required = false;
                inputModCustom.style.display = 'block';
                inputModCustom.required = true;
                
                lblAplicacao.style.display = 'none';
                inputAppCustom.style.display = 'block';
                inputAppCustom.required = true;
                inputAppCustom.value = '';
                
                lblCategoria.style.display = 'none';
                inputCatCustom.style.display = 'block';
                inputCatCustom.required = true;
                inputCatCustom.value = '';
                
                inputCarcaca.readOnly = false;
                inputCarcaca.value = '';
                document.getElementById('carac-material-condutor').value = '';
                document.getElementById('carac-bitola-fio').value = '';
                document.getElementById('carac-classe-termica').value = '';
                document.getElementById('carac-tipo-fio').value = '';
                document.getElementById('carac-verniz-impregnacao').value = '';
                document.getElementById('carac-quantidade-bobinas').value = '';
                document.getElementById('carac-voltas-por-bobina').value = '';
                document.getElementById('carac-quantidade-estimada').value = '';
            } else {
                inputFabCustom.style.display = 'none';
                inputFabCustom.required = false;
                inputFabCustom.value = '';
                
                selectMod.style.display = 'block';
                selectMod.required = true;
                selectMod.disabled = false;
                inputModCustom.style.display = 'none';
                inputModCustom.required = false;
                inputModCustom.value = '';
                
                lblAplicacao.style.display = 'inline';
                lblAplicacao.textContent = '--';
                inputAppCustom.style.display = 'none';
                inputAppCustom.required = false;
                inputAppCustom.value = '';
                
                lblCategoria.style.display = 'inline';
                lblCategoria.textContent = '--';
                inputCatCustom.style.display = 'none';
                inputCatCustom.required = false;
                inputCatCustom.value = '';
                
                inputCarcaca.readOnly = false;
                
                selectMod.innerHTML = '<option value="" disabled selected>Selecione...</option>';
                const modelos = (window.motorModelosPadrao || []).filter(item => item.fabricante === val);
                modelos.forEach(item => {
                    const opt = document.createElement('option');
                    opt.value = item.modelo;
                    opt.textContent = item.modelo;
                    selectMod.appendChild(opt);
                });
                const optOutra = document.createElement('option');
                optOutra.value = "Outra";
                optOutra.textContent = "+ Novo Item (Outro)";
                selectMod.appendChild(optOutra);
            }
        });
    }

    if (selectMod) {
        selectMod.addEventListener('change', () => {
            const fabVal = selectFab.value;
            const modVal = selectMod.value;
            if (modVal === 'Outra') {
                inputModCustom.style.display = 'block';
                inputModCustom.required = true;
                
                lblAplicacao.style.display = 'none';
                inputAppCustom.style.display = 'block';
                inputAppCustom.required = true;
                inputAppCustom.value = '';
                
                lblCategoria.style.display = 'none';
                inputCatCustom.style.display = 'block';
                inputCatCustom.required = true;
                inputCatCustom.value = '';
                
                inputCarcaca.readOnly = false;
                inputCarcaca.value = '';
                document.getElementById('carac-material-condutor').value = '';
                document.getElementById('carac-bitola-fio').value = '';
                document.getElementById('carac-classe-termica').value = '';
                document.getElementById('carac-tipo-fio').value = '';
                document.getElementById('carac-verniz-impregnacao').value = '';
                document.getElementById('carac-quantidade-bobinas').value = '';
                document.getElementById('carac-voltas-por-bobina').value = '';
                document.getElementById('carac-quantidade-estimada').value = '';
            } else {
                inputModCustom.style.display = 'none';
                inputModCustom.required = false;
                inputModCustom.value = '';
                
                lblAplicacao.style.display = 'inline';
                inputAppCustom.style.display = 'none';
                inputAppCustom.required = false;
                inputAppCustom.value = '';
                
                lblCategoria.style.display = 'inline';
                inputCatCustom.style.display = 'none';
                inputCatCustom.required = false;
                inputCatCustom.value = '';
                
                const match = (window.motorModelosPadrao || []).find(item => item.fabricante === fabVal && item.modelo === modVal);
                if (match) {
                    lblAplicacao.textContent = match.aplicacao;
                    lblCategoria.textContent = match.categoria_mercado;
                    inputCarcaca.value = match.carcaca;
                    inputCarcaca.readOnly = true;
                    document.getElementById('carac-material-condutor').value = match.material_condutor || '';
                    document.getElementById('carac-bitola-fio').value = match.bitola_fio_awg || '';
                    document.getElementById('carac-classe-termica').value = match.classe_termica || '';
                    document.getElementById('carac-tipo-fio').value = match.tipo_fio || '';
                    document.getElementById('carac-verniz-impregnacao').value = match.verniz_impregnacao || '';
                    document.getElementById('carac-quantidade-bobinas').value = match.quantidade_bobinas || '';
                    document.getElementById('carac-voltas-por-bobina').value = match.voltas_por_bobina || '';
                    document.getElementById('carac-quantidade-estimada').value = match.quantidade_estimada_kg || '';
                }
            }
        });
    }

    // --- Lógica de Equipamento Movido e Inversor de Frequência ---
    const selectEquip = document.getElementById('carac-equipamento-movido');
    const inputEquipCustom = document.getElementById('carac-equipamento-movido-custom');
    if (selectEquip && inputEquipCustom) {
        selectEquip.addEventListener('change', () => {
            if (selectEquip.value === 'Outra') {
                inputEquipCustom.style.display = 'block';
                inputEquipCustom.required = true;
            } else {
                inputEquipCustom.style.display = 'none';
                inputEquipCustom.required = false;
                inputEquipCustom.value = '';
            }
        });
    }

    const modelMapInversor = {
        'WEG': ['CFW-08', 'CFW-09', 'CFW-09 Shark', 'CFW100', 'CFW300', 'CFW500', 'CFW700', 'CFW-11', 'CFW900', 'CFW501', 'MW500', 'ADV200'],
        'Siemens': ['Sinamics G120', 'Sinamics V20', 'Micromaster 440'],
        'ABB': ['ACS355', 'ACS580', 'ACS880'],
        'Schneider': ['Altivar 12', 'Altivar 320', 'Altivar 630'],
        'Danfoss': ['VLT Micro Drive FC 51', 'VLT HVAC Drive FC 102'],
        'Lenze': ['i510', 'i550'],
        'Delta': ['VFD-M', 'VFD-E', 'VFD-MS300']
    };

    const selectInvFab = document.getElementById('carac-inversor-fabricante');
    const selectInvMod = document.getElementById('carac-inversor-modelo');
    const inputInvFabCustom = document.getElementById('carac-inversor-fabricante-custom');
    const inputInvModCustom = document.getElementById('carac-inversor-modelo-custom');

    if (selectInvFab && selectInvMod) {
        selectInvFab.addEventListener('change', () => {
            const fab = selectInvFab.value;
            if (fab === 'Outra') {
                inputInvFabCustom.style.display = 'block';
                inputInvFabCustom.required = true;
                
                selectInvMod.style.display = 'none';
                selectInvMod.required = false;
                inputInvModCustom.style.display = 'block';
                inputInvModCustom.required = true;
            } else {
                inputInvFabCustom.style.display = 'none';
                inputInvFabCustom.required = false;
                inputInvFabCustom.value = '';
                
                selectInvMod.style.display = 'block';
                selectInvMod.required = true;
                selectInvMod.disabled = false;
                inputInvModCustom.style.display = 'none';
                inputInvModCustom.required = false;
                inputInvModCustom.value = '';

                selectInvMod.innerHTML = '<option value="" disabled selected>Selecione...</option>';
                const models = modelMapInversor[fab] || [];
                models.forEach(mod => {
                    const opt = document.createElement('option');
                    opt.value = mod;
                    opt.textContent = mod;
                    selectInvMod.appendChild(opt);
                });
                const optOutra = document.createElement('option');
                optOutra.value = "Outra";
                optOutra.textContent = "+ Criar Novo";
                selectInvMod.appendChild(optOutra);
            }
        });

        selectInvMod.addEventListener('change', () => {
            if (selectInvMod.value === 'Outra') {
                inputInvModCustom.style.display = 'block';
                inputInvModCustom.required = true;
            } else {
                inputInvModCustom.style.display = 'none';
                inputInvModCustom.required = false;
                inputInvModCustom.value = '';
            }
        });
    }

    const selectInvCom = document.getElementById('carac-inversor-comunicacao');
    const inputInvComCustom = document.getElementById('carac-inversor-comunicacao-custom');
    if (selectInvCom && inputInvComCustom) {
        selectInvCom.addEventListener('change', () => {
            if (selectInvCom.value === 'Outra') {
                inputInvComCustom.style.display = 'block';
                inputInvComCustom.required = true;
            } else {
                inputInvComCustom.style.display = 'none';
                inputInvComCustom.required = false;
                inputInvComCustom.value = '';
            }
        });
    }

    const selectPartida = document.getElementById('carac-partida');
    const containerInversor = document.getElementById('container-inversor-campos');
    if (selectPartida && containerInversor) {
        selectPartida.addEventListener('change', () => {
            if (selectPartida.value === 'Inversor de frequência') {
                containerInversor.style.display = 'block';
                document.getElementById('carac-inversor-fabricante').required = true;
                if (document.getElementById('carac-inversor-fabricante').value !== 'Outra') {
                    document.getElementById('carac-inversor-modelo').required = true;
                }
                document.getElementById('carac-inversor-comunicacao').required = true;
            } else {
                containerInversor.style.display = 'none';
                const fields = [
                    'carac-inversor-fabricante', 'carac-inversor-fabricante-custom',
                    'carac-inversor-modelo', 'carac-inversor-modelo-custom',
                    'carac-inversor-comunicacao', 'carac-inversor-comunicacao-custom'
                ];
                fields.forEach(id => {
                    const el = document.getElementById(id);
                    if (el) {
                        el.required = false;
                        el.value = '';
                        if (el.tagName === 'SELECT' && id !== 'carac-inversor-modelo') {
                            el.selectedIndex = 0;
                        }
                    }
                });
                const selectInvModEl = document.getElementById('carac-inversor-modelo');
                if (selectInvModEl) {
                    selectInvModEl.innerHTML = '<option value="" disabled selected>Selecione o fabricante...</option>';
                    selectInvModEl.disabled = true;
                    selectInvModEl.style.display = 'block';
                }
                document.getElementById('carac-inversor-fabricante-custom').style.display = 'none';
                document.getElementById('carac-inversor-modelo-custom').style.display = 'none';
                document.getElementById('carac-inversor-comunicacao-custom').style.display = 'none';
            }
        });
    }

    carregarModelosCatalogo();

    // --- Salvar Características ---
    const btnSalvarCaracteristicas = document.getElementById('btn-salvar-caracteristicas');
    if (btnSalvarCaracteristicas) {
        btnSalvarCaracteristicas.addEventListener('click', async () => {
            const getVal = id => document.getElementById(id).value;
            
            const selectedFab = getVal('carac-fabricante');
            const selectedMod = selectMod.style.display !== 'none' ? getVal('carac-modelo') : 'Outra';
            
            let finalFab = selectedFab;
            let finalMod = selectedMod;
            
            if (selectedFab === 'Outra') {
                finalFab = getVal('carac-fabricante-custom').trim();
            }
            if (selectedMod === 'Outra') {
                finalMod = getVal('carac-modelo-custom').trim();
            }
            
            const appVal = inputAppCustom.style.display !== 'none' ? getVal('carac-aplicacao-custom').trim() : lblAplicacao.textContent;
            const catVal = inputCatCustom.style.display !== 'none' ? getVal('carac-categoria-custom').trim() : lblCategoria.textContent;

            const selectedEquip = getVal('carac-equipamento-movido');
            let finalEquip = selectedEquip;
            if (selectedEquip === 'Outra') {
                finalEquip = getVal('carac-equipamento-movido-custom').trim();
            }

            let finalInvFab = null;
            let finalInvMod = null;
            let finalInvCom = null;

            if (getVal('carac-partida') === 'Inversor de frequência') {
                const selectedInvFab = getVal('carac-inversor-fabricante');
                finalInvFab = selectedInvFab;
                if (selectedInvFab === 'Outra') {
                    finalInvFab = getVal('carac-inversor-fabricante-custom').trim();
                }

                const selectedInvMod = getVal('carac-inversor-modelo');
                finalInvMod = selectedInvMod;
                if (selectedInvFab === 'Outra' || selectedInvMod === 'Outra') {
                    finalInvMod = getVal('carac-inversor-modelo-custom').trim();
                }

                const selectedInvCom = getVal('carac-inversor-comunicacao');
                finalInvCom = selectedInvCom;
                if (selectedInvCom === 'Outra') {
                    finalInvCom = getVal('carac-inversor-comunicacao-custom').trim();
                }
            }

            const payload = {
                id_ativo: idAtivo,
                fabricante: finalFab,
                modelo: finalMod,
                aplicacao: appVal,
                categoria_mercado: catVal,
                potencia_nominal: getVal('carac-potencia'),
                potencia_unidade: getVal('carac-potencia-unid'),
                velocidade_nominal: getVal('carac-velocidade'),
                frequencia: getVal('carac-frequencia'),
                tensao: getVal('carac-tensao'),
                corrente_nominal: getVal('carac-corrente'),
                fator_potencia: getVal('carac-fator'),
                classe_isolamento: getVal('carac-classe'),
                grau_protecao: getVal('carac-ip'),
                tipo_partida: getVal('carac-partida'),
                cabo_vias: getVal('carac-cabo-vias'),
                cabo_bitola: getVal('carac-cabo-bitola'),
                cabo_malha: getVal('carac-cabo-malha'),
                carcaca: getVal('carac-carcaca'),
                pes_dimensoes: getVal('carac-pes'),
                furos_axial: getVal('carac-furos-axial'),
                furos_radial: getVal('carac-furos-radial'),
                eixo_diametro: getVal('carac-eixo-diametro'),
                eixo_comprimento: getVal('carac-eixo-comprimento'),
                rolamento_dianteiro: getVal('carac-rolamento-dianteiro'),
                rolamento_traseiro: getVal('carac-rolamento-traseiro'),
                tipo_conexao: getVal('carac-conexao'),
                sentido_rotacao: getVal('carac-rotacao'),
                tipo_montagem: getVal('carac-montagem'),
                fixacao: getVal('carac-fixacao'),
                posicao: getVal('carac-posicao'),
                caixa_ligacao_largura: getVal('carac-caixa-largura'),
                caixa_ligacao_altura: getVal('carac-caixa-altura'),
                caixa_ligacao_profundidade: getVal('carac-caixa-profundidade'),
                caixa_ligacao_posicao: getVal('carac-caixa-posicao'),
                caixa_ligacao_terminais: getVal('carac-caixa-terminais'),
                caixa_ligacao_medida_terminal: getVal('carac-caixa-medida-terminal'),
                material_condutor: getVal('carac-material-condutor'),
                bitola_fio_awg: getVal('carac-bitola-fio'),
                classe_termica: getVal('carac-classe-termica'),
                tipo_fio: getVal('carac-tipo-fio'),
                verniz_impregnacao: getVal('carac-verniz-impregnacao'),
                quantidade_bobinas: getVal('carac-quantidade-bobinas'),
                voltas_por_bobina: getVal('carac-voltas-por-bobina'),
                quantidade_estimada_kg: getVal('carac-quantidade-estimada') || null,
                equipamento_movido: finalEquip,
                inversor_fabricante: finalInvFab,
                inversor_modelo: finalInvMod,
                inversor_comunicacao: finalInvCom
            };

            // Validação
            const resetBorders = () => {
                const els = document.querySelectorAll('#secao-caracteristicas input, #secao-caracteristicas select');
                els.forEach(el => el.style.borderColor = 'var(--border-color)');
            };
            resetBorders();

            let missingFields = [];
            const requiredVisibleFields = [
                { id: 'carac-fabricante', name: 'Fabricante' },
                { id: 'carac-fabricante-custom', name: 'Novo Fabricante', cond: () => getVal('carac-fabricante') === 'Outra' },
                { id: 'carac-modelo', name: 'Modelo', cond: () => getVal('carac-fabricante') !== 'Outra' },
                { id: 'carac-modelo-custom', name: 'Novo Modelo', cond: () => getVal('carac-fabricante') === 'Outra' || getVal('carac-modelo') === 'Outra' },
                { id: 'carac-aplicacao-custom', name: 'Aplicação Customizada', cond: () => inputAppCustom.style.display !== 'none' },
                { id: 'carac-categoria-custom', name: 'Categoria de Mercado Customizada', cond: () => inputCatCustom.style.display !== 'none' },
                { id: 'carac-potencia', name: 'Potência nominal' },
                { id: 'carac-velocidade', name: 'Velocidade nominal' },
                { id: 'carac-frequencia', name: 'Frequência' },
                { id: 'carac-tensao', name: 'Tensão de alimentação' },
                { id: 'carac-corrente', name: 'Corrente nominal' },
                { id: 'carac-fator', name: 'Fator de potência' },
                { id: 'carac-classe', name: 'Classe de isolamento' },
                { id: 'carac-ip', name: 'Grau de proteção (IP)', cond: () => document.getElementById('carac-grau-protecao-sn').value === 'Sim' },
                { id: 'carac-partida', name: 'Tipo de partida' },
                { id: 'carac-cabo-vias', name: 'Cabo de alimentação (Vias)' },
                { id: 'carac-cabo-bitola', name: 'Cabo de alimentação (Bitola)' },
                { id: 'carac-cabo-malha', name: 'Cabo de alimentação (Malha)' },
                { id: 'carac-carcaca', name: 'Carcaça' },
                { id: 'carac-pes', name: 'Dimensões dos pés' },
                { id: 'carac-furos-axial', name: 'Distância furos (Axial)' },
                { id: 'carac-furos-radial', name: 'Distância furos (Radial)' },
                { id: 'carac-eixo-diametro', name: 'Diâmetro do Eixo' },
                { id: 'carac-eixo-comprimento', name: 'Comprimento do Eixo' },
                { id: 'carac-rolamento-dianteiro', name: 'Rolamento Dianteiro' },
                { id: 'carac-rolamento-traseiro', name: 'Rolamento Traseiro' },
                { id: 'carac-conexao', name: 'Tipo de conexão' },
                { id: 'carac-rotacao', name: 'Sentido de rotação' },
                { id: 'carac-montagem', name: 'Tipo de montagem' },
                { id: 'carac-fixacao', name: 'Fixação' },
                { id: 'carac-posicao', name: 'Posição' },
                { id: 'carac-equipamento-movido', name: 'Equipamento Movido' },
                { id: 'carac-equipamento-movido-custom', name: 'Novo Equipamento Movido', cond: () => getVal('carac-equipamento-movido') === 'Outra' },
                { id: 'carac-inversor-fabricante', name: 'Fabricante do Inversor', cond: () => getVal('carac-partida') === 'Inversor de frequência' },
                { id: 'carac-inversor-fabricante-custom', name: 'Novo Fabricante do Inversor', cond: () => getVal('carac-partida') === 'Inversor de frequência' && getVal('carac-inversor-fabricante') === 'Outra' },
                { id: 'carac-inversor-modelo', name: 'Modelo do Inversor', cond: () => getVal('carac-partida') === 'Inversor de frequência' && getVal('carac-inversor-fabricante') !== 'Outra' },
                { id: 'carac-inversor-modelo-custom', name: 'Novo Modelo do Inversor', cond: () => getVal('carac-partida') === 'Inversor de frequência' && (getVal('carac-inversor-fabricante') === 'Outra' || getVal('carac-inversor-modelo') === 'Outra') },
                { id: 'carac-inversor-comunicacao', name: 'Tipo de Comunicação do Inversor', cond: () => getVal('carac-partida') === 'Inversor de frequência' },
                { id: 'carac-inversor-comunicacao-custom', name: 'Novo Tipo de Comunicação do Inversor', cond: () => getVal('carac-partida') === 'Inversor de frequência' && getVal('carac-inversor-comunicacao') === 'Outra' },
                { id: 'carac-caixa-posicao', name: 'Posição da Caixa de Ligação' },
                { id: 'carac-caixa-largura', name: 'Largura da Caixa de Ligação' },
                { id: 'carac-caixa-altura', name: 'Altura da Caixa de Ligação' },
                { id: 'carac-caixa-profundidade', name: 'Profundidade da Caixa de Ligação' },
                { id: 'carac-caixa-terminais', name: 'Quantidade de Terminais' },
                { id: 'carac-caixa-medida-terminal', name: 'Medida do terminal' },
                { id: 'carac-material-condutor', name: 'Material Condutor' },
                { id: 'carac-bitola-fio', name: 'Bitola do Fio (AWG)' },
                { id: 'carac-classe-termica', name: 'Classe Térmica' },
                { id: 'carac-tipo-fio', name: 'Tipo de Fio (Isolamento)' },
                { id: 'carac-verniz-impregnacao', name: 'Verniz de Impregnação' },
                { id: 'carac-quantidade-bobinas', name: 'Quantidade de Bobinas' },
                { id: 'carac-voltas-por-bobina', name: 'Número de Voltas por Bobina' },
                { id: 'carac-quantidade-estimada', name: 'Quantidade Estimada' }
            ];

            for (let f of requiredVisibleFields) {
                if (f.cond && !f.cond()) continue;
                const el = document.getElementById(f.id);
                if (el && (!el.value || String(el.value).trim() === '')) {
                    missingFields.push(f.name);
                    el.style.borderColor = 'red';
                }
            }

            if (missingFields.length > 0) {
                alert('Por favor, preencha todos os campos mecânicos e elétricos antes de salvar.\n\nCampos pendentes ou inválidos:\n- ' + missingFields.join('\n- '));
                return;
            }

            btnSalvarCaracteristicas.disabled = true;
            btnSalvarCaracteristicas.textContent = 'Salvando...';

            try {
                // Se for customizado, cria no catálogo padrão do sistema e alerta o superadmin
                if (selectedFab === 'Outra' || selectedMod === 'Outra') {
                    const uData = sessionStorage.getItem('assetcare_user');
                    const u = uData ? JSON.parse(uData) : {};
                    try {
                        await fetch('/api/onboarding/motor-modelos', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                                fabricante: finalFab,
                                modelo: finalMod,
                                aplicacao: appVal,
                                categoria_mercado: catVal,
                                carcaca: getVal('carac-carcaca'),
                                usuario_nome: u.nome || 'Técnico'
                            })
                        });
                    } catch (errCustom) {
                        console.warn("Erro ao registrar no catálogo:", errCustom);
                    }
                }

                const resp = await fetch('/api/onboarding/carac-motor', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                if (resp.ok) {
                    alert('Características do Motor salvas com sucesso!');
                    window.location.reload(); // Recarrega para recarregar o catálogo com o novo item se necessário
                } else {
                    const errData = await resp.json().catch(() => ({}));
                    throw new Error(errData.error || errData.details || `HTTP ${resp.status}`);
                }
            } catch (err) {
                alert(`Erro ao salvar características. Detalhe: ${err.message}`);
                btnSalvarCaracteristicas.disabled = false;
                btnSalvarCaracteristicas.textContent = 'Salvar Características';
            }
        });
    }
});

window.travarCamposCaracteristicas = function(travar) {
    const secao = document.getElementById('secao-caracteristicas');
    if (!secao) return;
    const inputs = secao.querySelectorAll('input, select');
    
    const btnSalvar = document.getElementById('btn-salvar-caracteristicas');
    const btnEditar = document.getElementById('btn-editar-caracteristicas');
    
    const userData = JSON.parse(sessionStorage.getItem('assetcare_user') || '{}');
    const isAdmin = userData.nivel_acesso === 'Administrador';
    
    if (!isAdmin) {
        if (btnSalvar) btnSalvar.style.display = 'none';
        if (btnEditar) btnEditar.style.display = 'none';
        inputs.forEach(el => el.disabled = true);
        return;
    }
    
    inputs.forEach(el => el.disabled = travar);
    
    if (travar) {
        if (btnSalvar) {
            btnSalvar.disabled = true;
            btnSalvar.style.backgroundColor = '#94a3b8';
            btnSalvar.style.borderColor = '#94a3b8';
            btnSalvar.style.cursor = 'not-allowed';
        }
        if (btnEditar) btnEditar.style.display = 'inline-block';
    } else {
        if (btnSalvar) {
            btnSalvar.disabled = false;
            btnSalvar.style.backgroundColor = '';
            btnSalvar.style.borderColor = '';
            btnSalvar.style.cursor = 'pointer';
        }
        if (btnEditar) btnEditar.style.display = 'none';
    }
};

window.carregarCaracteristicasEspecificas = function(c) {
    if (!c) return;
    
    // Defer loading if catalog data is not ready yet
    if (!window.motorModelosPadrao) {
        window.dadosPendentesCarregamento = c;
        return;
    }

    const setVal = (id, val) => {
        const el = document.getElementById(id);
        if (el) el.value = val || '';
    };

    const selectFab = document.getElementById('carac-fabricante');
    const selectMod = document.getElementById('carac-modelo');
    const inputFabCustom = document.getElementById('carac-fabricante-custom');
    const inputModCustom = document.getElementById('carac-modelo-custom');
    const lblAplicacao = document.getElementById('lbl-aplicacao');
    const lblCategoria = document.getElementById('lbl-categoria');
    const inputAppCustom = document.getElementById('carac-aplicacao-custom');
    const inputCatCustom = document.getElementById('carac-categoria-custom');
    const inputCarcaca = document.getElementById('carac-carcaca');

    // Populate Fabricante and Modelo selections
    if (c.fabricante && selectFab) {
        const existeFab = (window.motorModelosPadrao || []).some(item => item.fabricante === c.fabricante);
        if (existeFab) {
            selectFab.value = c.fabricante;
            selectFab.dispatchEvent(new Event('change'));
            
            if (c.modelo && selectMod) {
                const existeMod = (window.motorModelosPadrao || []).some(item => item.fabricante === c.fabricante && item.modelo === c.modelo);
                if (existeMod) {
                    selectMod.value = c.modelo;
                    selectMod.dispatchEvent(new Event('change'));
                } else {
                    selectMod.value = "Outra";
                    selectMod.dispatchEvent(new Event('change'));
                    if (inputModCustom) inputModCustom.value = c.modelo;
                    
                    if (lblAplicacao) lblAplicacao.style.display = 'none';
                    if (inputAppCustom) {
                        inputAppCustom.style.display = 'block';
                        inputAppCustom.value = c.aplicacao || '';
                    }
                    if (lblCategoria) lblCategoria.style.display = 'none';
                    if (inputCatCustom) {
                        inputCatCustom.style.display = 'block';
                        inputCatCustom.value = c.categoria_mercado || '';
                    }
                }
            }
        } else {
            selectFab.value = "Outra";
            selectFab.dispatchEvent(new Event('change'));
            if (inputFabCustom) inputFabCustom.value = c.fabricante;
            if (inputModCustom) inputModCustom.value = c.modelo || '';
            
            if (lblAplicacao) lblAplicacao.style.display = 'none';
            if (inputAppCustom) {
                inputAppCustom.style.display = 'block';
                inputAppCustom.value = c.aplicacao || '';
            }
            if (lblCategoria) lblCategoria.style.display = 'none';
            if (inputCatCustom) {
                inputCatCustom.style.display = 'block';
                inputCatCustom.value = c.categoria_mercado || '';
            }
        }
    } else {
        if (lblAplicacao) lblAplicacao.textContent = c.aplicacao || '--';
        if (lblCategoria) lblCategoria.textContent = c.categoria_mercado || '--';
    }

    setVal('carac-potencia', c.potencia_nominal);
    setVal('carac-potencia-unid', c.potencia_unidade || 'kW');
    setVal('carac-velocidade', c.velocidade_nominal);
    setVal('carac-frequencia', c.frequencia);
    setVal('carac-tensao', c.tensao);
    setVal('carac-corrente', c.corrente_nominal);
    setVal('carac-fator', c.fator_potencia);
    setVal('carac-classe', c.classe_isolamento);
    setVal('carac-ip', c.grau_protecao);
    setVal('carac-partida', c.tipo_partida);
    setVal('carac-cabo-vias', c.cabo_vias);
    setVal('carac-cabo-bitola', c.cabo_bitola);
    setVal('carac-cabo-malha', c.cabo_malha);
    setVal('carac-carcaca', c.carcaca);
    setVal('carac-pes', c.pes_dimensoes);
    setVal('carac-furos-axial', c.furos_axial);
    setVal('carac-furos-radial', c.furos_radial);
    setVal('carac-eixo-diametro', c.eixo_diametro);
    setVal('carac-eixo-comprimento', c.eixo_comprimento);
    setVal('carac-rolamento-dianteiro', c.rolamento_dianteiro);
    setVal('carac-rolamento-traseiro', c.rolamento_traseiro);
    setVal('carac-conexao', c.tipo_conexao);
    setVal('carac-rotacao', c.sentido_rotacao);
    setVal('carac-montagem', c.tipo_montagem);
    setVal('carac-fixacao', c.fixacao);
    setVal('carac-posicao', c.posicao);

    // Equipamento Movido
    const selectEquip = document.getElementById('carac-equipamento-movido');
    const inputEquipCustom = document.getElementById('carac-equipamento-movido-custom');
    if (c.equipamento_movido) {
        const defaultOptions = ["Bomba", "Compressor", "Ventilador", "Esteira", "Rosca", "Elevador", "Misturador", "Moinho", "Redutor", "Centrífuga"];
        if (defaultOptions.includes(c.equipamento_movido)) {
            setVal('carac-equipamento-movido', c.equipamento_movido);
            if (inputEquipCustom) inputEquipCustom.style.display = 'none';
        } else {
            setVal('carac-equipamento-movido', 'Outra');
            if (inputEquipCustom) {
                inputEquipCustom.style.display = 'block';
                inputEquipCustom.value = c.equipamento_movido;
            }
        }
    }

    // Tipo de partida & Inversor
    setVal('carac-partida', c.tipo_partida);
    const selectPartida = document.getElementById('carac-partida');
    if (selectPartida) selectPartida.dispatchEvent(new Event('change'));

    if (c.tipo_partida === 'Inversor de frequência') {
        const selectInvFab = document.getElementById('carac-inversor-fabricante');
        const inputInvFabCustom = document.getElementById('carac-inversor-fabricante-custom');
        const selectInvMod = document.getElementById('carac-inversor-modelo');
        const inputInvModCustom = document.getElementById('carac-inversor-modelo-custom');
        
        // Fabricante Inversor
        if (c.inversor_fabricante) {
            const defaultFabs = ["WEG", "Siemens", "ABB", "Schneider", "Danfoss", "Lenze", "Delta"];
            if (defaultFabs.includes(c.inversor_fabricante)) {
                setVal('carac-inversor-fabricante', c.inversor_fabricante);
                if (selectInvFab) selectInvFab.dispatchEvent(new Event('change'));
                
                // Modelo Inversor
                if (c.inversor_modelo) {
                    const defaultModels = modelMapInversor[c.inversor_fabricante] || [];
                    if (defaultModels.includes(c.inversor_modelo)) {
                        setVal('carac-inversor-modelo', c.inversor_modelo);
                    } else {
                        setVal('carac-inversor-modelo', 'Outra');
                        if (inputInvModCustom) {
                            inputInvModCustom.style.display = 'block';
                            inputInvModCustom.value = c.inversor_modelo;
                        }
                    }
                }
            } else {
                setVal('carac-inversor-fabricante', 'Outra');
                if (selectInvFab) selectInvFab.dispatchEvent(new Event('change'));
                if (inputInvFabCustom) inputInvFabCustom.value = c.inversor_fabricante;
                if (inputInvModCustom) inputInvModCustom.value = c.inversor_modelo || '';
            }
        }

        // Comunicação
        const selectInvCom = document.getElementById('carac-inversor-comunicacao');
        const inputInvComCustom = document.getElementById('carac-inversor-comunicacao-custom');
        if (c.inversor_comunicacao) {
            const defaultComs = ["Analógico", "Potenciômetro", "Profibus", "Profinet", "Modbus"];
            if (defaultComs.includes(c.inversor_comunicacao)) {
                setVal('carac-inversor-comunicacao', c.inversor_comunicacao);
            } else {
                setVal('carac-inversor-comunicacao', 'Outra');
                if (inputInvComCustom) {
                    inputInvComCustom.style.display = 'block';
                    inputInvComCustom.value = c.inversor_comunicacao;
                }
            }
        }
    }

    setVal('carac-caixa-largura', c.caixa_ligacao_largura);
    setVal('carac-caixa-altura', c.caixa_ligacao_altura);
    setVal('carac-caixa-profundidade', c.caixa_ligacao_profundidade);
    setVal('carac-caixa-posicao', c.caixa_ligacao_posicao);
    setVal('carac-caixa-terminais', c.caixa_ligacao_terminais);
    setVal('carac-caixa-medida-terminal', c.caixa_ligacao_medida_terminal);
    setVal('carac-material-condutor', c.material_condutor);
    setVal('carac-bitola-fio', c.bitola_fio_awg);
    setVal('carac-classe-termica', c.classe_termica);
    setVal('carac-tipo-fio', c.tipo_fio);
    setVal('carac-verniz-impregnacao', c.verniz_impregnacao);
    setVal('carac-quantidade-bobinas', c.quantidade_bobinas);
    setVal('carac-voltas-por-bobina', c.voltas_por_bobina);
    setVal('carac-quantidade-estimada', c.quantidade_estimada_kg);
    
    if (window.travarCamposCaracteristicas) window.travarCamposCaracteristicas(true);

    if (window.buscarEExibirAtivosCompativeis) {
        window.buscarEExibirAtivosCompativeis(c);
    }
};

window.gerarPdfCaracteristicasEspecificas = function(doc, startY, c) {
    if (!c) return startY;
    let y = startY;

    // Tabela 1: Elétrica
    doc.text("Características Elétricas (Motor Elétrico)", 14, y);
    y += 4;
    const linhasEletricas = [
        ["Potência nominal", `${c.potencia_nominal} ${c.potencia_unidade}`],
        ["Velocidade nominal (rpm)", c.velocidade_nominal],
        ["Frequência", c.frequencia],
        ["Tensão de alimentação", c.tensao],
        ["Corrente nominal (In)", `${c.corrente_nominal} A`],
        ["Fator de potência", c.fator_potencia],
        ["Classe de isolamento", c.classe_isolamento],
        ["Grau de proteção (IP)", c.grau_protecao],
        ["Cabo de alimentação", `${c.cabo_vias} vias, ${c.cabo_bitola} mm², Malha: ${c.cabo_malha}`],
        ["Material Condutor", c.material_condutor || '—'],
        ["Bitola do Fio (AWG)", c.bitola_fio_awg ? c.bitola_fio_awg + ' AWG' : '—'],
        ["Classe Térmica", c.classe_termica || '—'],
        ["Tipo de Fio", c.tipo_fio || '—'],
        ["Verniz de Impregnação", c.verniz_impregnacao || '—'],
        ["Quantidade de Bobinas", c.quantidade_bobinas || '—'],
        ["Voltas por Bobina", c.voltas_por_bobina || '—'],
        ["Quantidade Estimada (kg)", c.quantidade_estimada_kg ? c.quantidade_estimada_kg + ' kg' : '—']
    ];
    doc.autoTable({
        startY: y,
        body: linhasEletricas,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2 },
        columnStyles: { 0: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        margin: { left: 14 }
    });
    y = doc.lastAutoTable.finalY + 10;

    // Tabela 2: Mecânica
    doc.text("Características Mecânicas", 14, y);
    y += 4;
    const linhasMecanicas = [
        ["Fabricante", c.fabricante || 'N/D'],
        ["Modelo", c.modelo || 'N/D'],
        ["Aplicação", c.aplicacao || 'N/D'],
        ["Categoria de Mercado", c.categoria_mercado || 'N/D'],
        ["Carcaça (frame) IEC ou NEMA", c.carcaca],
        ["Dimensões dos pés", c.pes_dimensoes],
        ["Distância furos (Axial)", `${c.furos_axial} mm`],
        ["Distância furos (Radial)", `${c.furos_radial} mm`],
        ["Eixo", `${c.eixo_diametro} mm (D) x ${c.eixo_comprimento} mm (C)`],
        ["Rolamento Dianteiro", c.rolamento_dianteiro],
        ["Rolamento Traseiro", c.rolamento_traseiro],
        ["Caixa de Ligação", `${c.caixa_ligacao_largura} x ${c.caixa_ligacao_altura} x ${c.caixa_ligacao_profundidade} mm`],
        ["Posição da Caixa de Ligação", c.caixa_ligacao_posicao],
        ["Quantidade de Terminais", c.caixa_ligacao_terminais],
        ["Medida do terminal", c.caixa_ligacao_medida_terminal]
    ];
    doc.autoTable({
        startY: y,
        body: linhasMecanicas,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2 },
        columnStyles: { 0: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        margin: { left: 14 }
    });
    y = doc.lastAutoTable.finalY + 10;

    // Tabela 3: Processo
    if(y > 250) { doc.addPage(); y = 20; }
    doc.text("Características do Processo", 14, y);
    y += 4;
    const linhasProcesso = [
        ["Tipo de conexão", c.tipo_conexao],
        ["Sentido de rotação", c.sentido_rotacao],
        ["Tipo de montagem", c.tipo_montagem],
        ["Fixação", c.fixacao],
        ["Posição", c.posicao],
        ["Equipamento Movido", c.equipamento_movido || '—'],
        ["Tipo de partida", c.tipo_partida || '—']
    ];
    if (c.tipo_partida === 'Inversor de frequência') {
        linhasProcesso.push(["Fabricante Inversor", c.inversor_fabricante || '—']);
        linhasProcesso.push(["Modelo Inversor", c.inversor_modelo || '—']);
        linhasProcesso.push(["Tipo Comunicação Inversor", c.inversor_comunicacao || '—']);
    }
    doc.autoTable({
        startY: y,
        body: linhasProcesso,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 2 },
        columnStyles: { 0: { fontStyle: 'bold', fillColor: [241, 245, 249] } },
        margin: { left: 14 }
    });
    y = doc.lastAutoTable.finalY + 10;

    return y;
};

// ─── Lógica de Documentos do Ativo Instalado (Datasheet e Plaqueta) ─────────
(function() {
    const urlParams = new URLSearchParams(window.location.search);
    const idAtivo = urlParams.get('id_ativo');

    function checkIsAdmin() {
        const userData = sessionStorage.getItem('assetcare_user');
        if (!userData) return false;
        try {
            const user = JSON.parse(userData);
            return user.nivel_acesso === 'Administrador';
        } catch (e) {
            return false;
        }
    }

    window.carregarArquivosAnexosOnboarding = function(midias) {
        if (!midias) return;
        const datasheets = midias.filter(m => m.tipo === 'datasheet');
        const plaquetas = midias.filter(m => m.tipo === 'plaqueta');
        const isAdmin = checkIsAdmin();

        // 1. Datasheets
        const dsLista = document.getElementById('datasheet-lista');
        const dsCounter = document.getElementById('datasheet-counter');
        const dsUploadContainer = document.getElementById('btn-upload-datasheet-container');

        if (dsCounter) dsCounter.textContent = datasheets.length;
        if (dsUploadContainer) {
            if (datasheets.length < 2 && isAdmin) {
                dsUploadContainer.style.display = 'inline-flex';
            } else {
                dsUploadContainer.style.display = 'none';
            }
        }

        if (dsLista) {
            dsLista.innerHTML = datasheets.map(ds => `
                <div class="arquivo-item">
                    <div class="arquivo-info">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.5" style="flex-shrink: 0;"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                        <a href="${ds.caminho_arquivo}" target="_blank" class="arquivo-nome" title="Visualizar PDF em nova aba: ${ds.nome_original || 'datasheet.pdf'}">${ds.nome_original || 'datasheet.pdf'}</a>
                    </div>
                    <div class="arquivo-acoes" style="display:flex; align-items:center; gap:4px;">
                        <a href="${ds.caminho_arquivo}" download="${ds.nome_original || 'datasheet.pdf'}" target="_blank" class="btn-ver-mini" title="Download do PDF" style="text-decoration:none; display:inline-flex; align-items:center; justify-content:center;">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                        </a>
                        ${isAdmin ? `<button type="button" class="btn-arq-delete" onclick="window.removerArquivoAnexo(${ds.id_midia}, '${ds.nome_original || 'datasheet.pdf'}')" title="Excluir arquivo">×</button>` : ''}
                    </div>
                </div>
            `).join('') || '<span style="font-size:11px;color:var(--text-muted);font-style:italic;">Nenhum datasheet anexado.</span>';
        }

        // 2. Plaquetas
        const plLista = document.getElementById('plaqueta-lista');
        const plCounter = document.getElementById('plaqueta-counter');
        const plUploadContainer = document.getElementById('btn-upload-plaqueta-container');

        if (plCounter) plCounter.textContent = plaquetas.length;
        if (plUploadContainer) {
            if (plaquetas.length < 2 && isAdmin) {
                plUploadContainer.style.display = 'inline-flex';
            } else {
                plUploadContainer.style.display = 'none';
            }
        }

        if (plLista) {
            plLista.innerHTML = plaquetas.map(pl => `
                <div class="arquivo-item">
                    <div class="arquivo-info">
                        <img src="${pl.caminho_arquivo}" class="thumbnail-preview" onclick="window.abrirVisualizador('imagem', '${pl.caminho_arquivo}')" title="Visualizar Plaqueta">
                        <a href="${pl.caminho_arquivo}" target="_blank" class="arquivo-nome" title="Visualizar imagem em nova aba: ${pl.nome_original || 'plaqueta.png'}">${pl.nome_original || 'plaqueta.png'}</a>
                    </div>
                    <div class="arquivo-acoes" style="display:flex; align-items:center; gap:4px;">
                        <button type="button" class="btn-ver-mini" onclick="window.abrirVisualizador('imagem', '${pl.caminho_arquivo}')" title="Visualizar imagem (Ampliar)">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                        </button>
                        <a href="${pl.caminho_arquivo}" download="${pl.nome_original || 'plaqueta.png'}" target="_blank" class="btn-ver-mini" title="Download da imagem" style="text-decoration:none; display:inline-flex; align-items:center; justify-content:center;">
                            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                        </a>
                        ${isAdmin ? `<button type="button" class="btn-arq-delete" onclick="window.removerArquivoAnexo(${pl.id_midia}, '${pl.nome_original || 'plaqueta.png'}')" title="Excluir imagem">×</button>` : ''}
                    </div>
                </div>
            `).join('') || '<span style="font-size:11px;color:var(--text-muted);font-style:italic;">Nenhuma imagem anexada.</span>';
        }
    };

    async function recarregarArquivosAnexos() {
        if (!idAtivo) return;
        try {
            const resp = await fetch(`/api/onboarding/${idAtivo}`);
            if (resp.ok) {
                const data = await resp.json();
                window.carregarArquivosAnexosOnboarding(data.midias);
            }
        } catch (e) {
            console.error("Erro ao recarregar arquivos:", e);
        }
    }

    window.removerArquivoAnexo = async function(idMidia, nomeArquivo) {
        if (!confirm(`Deseja realmente remover o arquivo "${nomeArquivo}"?`)) return;
        
        try {
            const r = await fetch(`/api/onboarding/midia/${idMidia}`, {
                method: 'DELETE'
            });

            if (!r.ok) {
                const data = await r.json();
                alert(data.error || 'Erro ao remover arquivo.');
                return;
            }

            alert('Arquivo removido!');
            await recarregarArquivosAnexos();
        } catch {
            alert('Erro de conexão.');
        }
    };

    // Modal visualizer handlers matching visualizer system in estoque-estrategico.html
    window.abrirVisualizador = function(tipo, src) {
        const modal = document.getElementById('modal-visualizador');
        const box = document.getElementById('visualizador-box');
        const img = document.getElementById('visualizador-img');
        const iframe = document.getElementById('visualizador-iframe');

        if (tipo === 'imagem') {
            img.src = src;
            img.style.display = 'block';
            iframe.style.display = 'none';
            iframe.src = '';
        } else if (tipo === 'contrato') {
            img.style.display = 'none';
            img.src = '';
            iframe.src = src;
            iframe.style.display = 'block';
        }

        modal.style.display = 'flex';
        // Force reflow
        modal.offsetHeight;
        modal.classList.add('active');
        modal.style.opacity = '1';
        box.style.transform = 'scale(1)';
    };

    window.fecharVisualizador = function() {
        const modal = document.getElementById('modal-visualizador');
        const box = document.getElementById('visualizador-box');
        const img = document.getElementById('visualizador-img');
        const iframe = document.getElementById('visualizador-iframe');

        modal.classList.remove('active');
        modal.style.opacity = '0';
        box.style.transform = 'scale(0.9)';
        
        setTimeout(() => {
            if (!modal.classList.contains('active')) {
                modal.style.display = 'none';
                img.src = '';
                iframe.src = '';
            }
        }, 300);
    };

    window.buscarEExibirAtivosCompativeis = async function(c) {
        if (!c) return;
        const secao = document.getElementById('secao-ativos-compativeis');
        const lista = document.getElementById('ativos-compativeis-lista');
        if (!secao || !lista) return;

        try {
            const r = await fetch('/api/estoque');
            if (!r.ok) throw new Error();
            const estoque = await r.json();

            // Filtrar itens compatíveis com c
            const compativeis = estoque.filter(item => {
                if (!item.tipo_ativo || !item.tipo_ativo.startsWith('Motor Elétrico')) return false;

                const norm = val => String(val || '').replace(/\s+/g, '').toLowerCase();

                const potMatch = norm(c.potencia_nominal) === norm(item.potencia_nominal);
                const potUnidMatch = norm(c.potencia_unidade) === norm(item.potencia_unidade);
                const velMatch = norm(c.velocidade_nominal) === norm(item.velocidade_nominal);
                const eixoMatch = norm(c.eixo_diametro) === norm(item.eixo_diametro);

                return potMatch && potUnidMatch && velMatch && eixoMatch;
            });

            secao.style.display = 'block';

            if (compativeis.length === 0) {
                lista.innerHTML = `
                    <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: var(--radius-md); padding: 14px 16px; font-size: 13px; color: var(--text-muted); font-style: italic; text-align: center;">
                        Nenhum sobressalente compatível encontrado em estoque estratégico.
                    </div>
                `;
                return;
            }

            lista.innerHTML = compativeis.map(item => {
                const isZero = (item.quantidade || 0) === 0;
                const cardClass = isZero ? 'compativel-card-item estoque-zero' : 'compativel-card-item';
                const badgeEstoque = isZero 
                    ? `<span class="compativel-alerta-zero">SEM ESTOQUE</span>`
                    : `<span style="font-size: 12px; color: var(--text-muted); font-weight: 600;">Disponível: <strong>${item.quantidade} und.</strong></span>`;

                const dataCadastro = item.data_cadastro 
                    ? new Date(item.data_cadastro).toLocaleDateString('pt-BR') 
                    : '—';

                // Anexos do estoque compatível
                let arquivosHtml = '';
                const datasheets = (item.arquivos || []).filter(a => a.tipo === 'datasheet');
                const plaquetas = (item.arquivos || []).filter(a => a.tipo === 'plaqueta');

                if (datasheets.length > 0 || plaquetas.length > 0) {
                    let dsRows = datasheets.map(ds => `
                        <div style="display:flex; align-items:center; justify-content:space-between; padding:4px 6px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; margin-bottom:4px; font-size:11px;">
                            <span style="display:flex; align-items:center; gap:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:80%;">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#ef4444" stroke-width="2.5"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
                                <a href="${ds.caminho_arquivo}" target="_blank" style="color:var(--text-dark); text-decoration:none; font-weight:500;">${ds.nome_original}</a>
                            </span>
                            <a href="${ds.caminho_arquivo}" download="${ds.nome_original}" target="_blank" style="color:var(--primary-color); display:flex; align-items:center;">
                                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                            </a>
                        </div>
                    `).join('');

                    let plRows = plaquetas.map(pl => `
                        <div style="display:flex; align-items:center; justify-content:space-between; padding:4px 6px; background:#f8fafc; border:1px solid #e2e8f0; border-radius:4px; margin-bottom:4px; font-size:11px;">
                            <span style="display:flex; align-items:center; gap:4px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; max-width:80%;">
                                <img src="${pl.caminho_arquivo}" style="width:16px; height:16px; border-radius:2px; object-fit:cover; border:1px solid #cbd5e1; cursor:pointer;" onclick="window.abrirVisualizador('imagem', '${pl.caminho_arquivo}')">
                                <a href="${pl.caminho_arquivo}" target="_blank" style="color:var(--text-dark); text-decoration:none; font-weight:500;">${pl.nome_original}</a>
                            </span>
                            <div style="display:flex; gap:6px;">
                                <button type="button" onclick="window.abrirVisualizador('imagem', '${pl.caminho_arquivo}')" style="background:none; border:none; color:var(--primary-color); padding:0; cursor:pointer; display:flex; align-items:center;">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
                                </button>
                                <a href="${pl.caminho_arquivo}" download="${pl.nome_original}" target="_blank" style="color:var(--primary-color); display:flex; align-items:center;">
                                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
                                </a>
                            </div>
                        </div>
                    `).join('');

                    arquivosHtml = `
                        <div style="margin-top:10px; border-top:1px dashed #cbd5e1; padding-top:10px;">
                            <div style="font-size:10px; font-weight:700; color:var(--text-muted); text-transform:uppercase; margin-bottom:6px;">Anexos do Sobressalente</div>
                            ${dsRows ? `<div style="margin-bottom:6px;"><div style="font-size:10px;color:var(--text-muted);margin-bottom:3px;">Datasheets:</div>${dsRows}</div>` : ''}
                            ${plRows ? `<div><div style="font-size:10px;color:var(--text-muted);margin-bottom:3px;">Imagens da Plaqueta:</div>${plRows}</div>` : ''}
                        </div>
                    `;
                }

                return `
                    <div class="${cardClass}">
                        <div class="compativel-card-header">
                            <div style="display:flex; align-items:center; gap:8px;">
                                <span class="compativel-badge-codigo">${item.codigo_estoque}</span>
                                <span class="compativel-info-basica">${item.fabricante || 'Sem Fabricante'} · ${item.modelo || 'Sem Modelo'}</span>
                                ${isZero ? badgeEstoque : ''}
                            </div>
                            <div style="display:flex; align-items:center; gap:12px;">
                                ${!isZero ? badgeEstoque : ''}
                                <button type="button" class="btn-expand-compativel" onclick="window.toggleExpandCompativel('${item.codigo_estoque}')" id="btn-expand-comp-${item.codigo_estoque}">
                                    Detalhes <span>▼</span>
                                </button>
                            </div>
                        </div>
                        
                        <div class="compativel-detalhes-tabela" id="compat-det-${item.codigo_estoque}">
                            <table class="tbl-detalhes-compativel">
                                <tr><td class="label-det">Tipo de Ativo</td><td>${item.tipo_ativo}</td></tr>
                                <tr><td class="label-det">Potência Nominal</td><td>${item.potencia_nominal} ${item.potencia_unidade}</td></tr>
                                <tr><td class="label-det">Velocidade (rpm)</td><td>${item.velocidade_nominal} rpm</td></tr>
                                <tr><td class="label-det">Diâmetro do Eixo</td><td>${item.eixo_diametro ? item.eixo_diametro + ' mm' : '—'}</td></tr>
                                <tr><td class="label-det">Carcaça (IEC/NEMA)</td><td>${item.carcaca || '—'}</td></tr>
                                <tr><td class="label-det">Tensão / Freq.</td><td>${item.tensao ? item.tensao + ' · ' : ''}${item.frequencia || '—'}</td></tr>
                                <tr><td class="label-det">Corrente nominal</td><td>${item.corrente_nominal ? item.corrente_nominal + ' A' : '—'}</td></tr>
                                <tr><td class="label-det">Fator de potência</td><td>${item.fator_potencia || '—'}</td></tr>
                                <tr><td class="label-det">Classe Isolamento</td><td>${item.classe_isolamento || '—'}</td></tr>
                                <tr><td class="label-det">Grau de Proteção (IP)</td><td>${item.grau_protecao || '—'}</td></tr>
                                <tr><td class="label-det">Rolamento Dianteiro</td><td>${item.rolamento_dianteiro || '—'}</td></tr>
                                <tr><td class="label-det">Rolamento Traseiro</td><td>${item.rolamento_traseiro || '—'}</td></tr>
                                <tr><td class="label-det">Dimensões dos pés</td><td>${item.pes_dimensoes || '—'}</td></tr>
                                <tr><td class="label-det">Caixa de Ligação</td><td>${item.caixa_posicao ? `${item.caixa_posicao} (${item.caixa_altura||'—'}x${item.caixa_largura||'—'}x${item.caixa_profundidade||'—'} mm)` : '—'}</td></tr>
                                <tr><td class="label-det">Terminais da Caixa</td><td>${item.caixa_terminais ? `${item.caixa_terminais} x ${item.caixa_medida_terminal||'—'}` : '—'}</td></tr>
                                <tr><td class="label-det">Material Condutor</td><td>${item.material_condutor || '—'}</td></tr>
                                <tr><td class="label-det">Bitola Fio AWG</td><td>${item.bitola_fio_awg || '—'}</td></tr>
                                <tr><td class="label-det">Classe Térmica</td><td>${item.classe_termica || '—'}</td></tr>
                                <tr><td class="label-det">Tipo / Verniz Fio</td><td>${item.tipo_fio || '—'} · ${item.verniz_impregnacao || '—'}</td></tr>
                                <tr><td class="label-det">Bobinas / Voltas</td><td>${item.quantidade_bobinas ? item.quantidade_bobinas + ' bobinas · ' + (item.voltas_por_bobina || '—') + ' voltas' : '—'}</td></tr>
                                <tr><td class="label-det">Qtd Estimada Fio</td><td>${item.quantidade_estimada_kg ? item.quantidade_estimada_kg + ' kg' : '—'}</td></tr>
                                <tr><td class="label-det">Cadastrado em</td><td>${dataCadastro}</td></tr>
                            </table>
                            ${arquivosHtml}
                        </div>
                    </div>
                `;
            }).join('');

        } catch (e) {
            console.error('Erro ao verificar ativos compatíveis no estoque:', e);
        }
    };

    window.toggleExpandCompativel = function(codigo) {
        const det = document.getElementById(`compat-det-${codigo}`);
        const btn = document.getElementById(`btn-expand-comp-${codigo}`);
        if (!det || !btn) return;

        const isShow = det.classList.toggle('show');
        btn.querySelector('span').textContent = isShow ? '▲' : '▼';
    };

    document.addEventListener('DOMContentLoaded', () => {
        const inputDs = document.getElementById('input-datasheet');
        const inputPl = document.getElementById('input-plaqueta');
        const modalVis = document.getElementById('modal-visualizador');

        if (inputDs) {
            inputDs.addEventListener('change', async (e) => {
                const file = e.target.files[0];
                if (!file) return;

                const limitSize = 20 * 1024 * 1024;
                if (file.size > limitSize) {
                    alert('O arquivo excede o limite máximo de 20MB.');
                    inputDs.value = '';
                    return;
                }

                const ext = file.name.split('.').pop().toLowerCase();
                if (ext !== 'pdf') {
                    alert('O datasheet deve ser um arquivo no formato PDF.');
                    inputDs.value = '';
                    return;
                }

                try {
                    if (window.uploadFileOnboarding) {
                        const res = await window.uploadFileOnboarding(file, 'datasheet', '');
                        if (res && res.id_midia) {
                            alert('Datasheet enviado com sucesso!');
                            await recarregarArquivosAnexos();
                        } else {
                            alert('Erro ao enviar datasheet.');
                        }
                    } else {
                        alert('Erro no carregador de upload.');
                    }
                } catch (err) {
                    console.error(err);
                    alert('Erro de conexão ao enviar arquivo.');
                } finally {
                    inputDs.value = '';
                }
            });
        }

        if (inputPl) {
            inputPl.addEventListener('change', async (e) => {
                const file = e.target.files[0];
                if (!file) return;

                const limitSize = 20 * 1024 * 1024;
                if (file.size > limitSize) {
                    alert('O arquivo excede o limite máximo de 20MB.');
                    inputPl.value = '';
                    return;
                }

                const ext = file.name.split('.').pop().toLowerCase();
                if (!['png', 'jpg', 'jpeg', 'gif', 'webp'].includes(ext)) {
                    alert('A plaqueta deve ser uma imagem (PNG, JPG, JPEG, GIF, WEBP).');
                    inputPl.value = '';
                    return;
                }

                try {
                    if (window.uploadFileOnboarding) {
                        const res = await window.uploadFileOnboarding(file, 'plaqueta', '');
                        if (res && res.id_midia) {
                            alert('Imagem da plaqueta enviada com sucesso!');
                            await recarregarArquivosAnexos();
                        } else {
                            alert('Erro ao enviar imagem da plaqueta.');
                        }
                    } else {
                        alert('Erro no carregador de upload.');
                    }
                } catch (err) {
                    console.error(err);
                    alert('Erro de conexão ao enviar arquivo.');
                } finally {
                    inputPl.value = '';
                }
            });
        }

        if (modalVis) {
            modalVis.addEventListener('click', (e) => {
                if (e.target.id === 'modal-visualizador') {
                    window.fecharVisualizador();
                }
            });
        }
    });
})();
