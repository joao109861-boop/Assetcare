/**
 * app-descobertos.js - Lógica Dedicada do Simulador de Ativos Descobertos
 */

document.addEventListener('DOMContentLoaded', () => {
    
    // --- Lógica Visual Global e Memória de Alvo (Administrador) ---
    const userGlobalData = sessionStorage.getItem('assetcare_user');
    if (!userGlobalData) {
        window.location.href = 'login.html';
        return;
    }

    const uGlobal = JSON.parse(userGlobalData);
    let targetId = uGlobal.id_cliente;
    let targetNome = uGlobal.nome_empresa;

    if (uGlobal.nivel_acesso === 'Administrador') {
        const urlParams = new URLSearchParams(window.location.search);
        const queryId = urlParams.get('id_cliente');
        const queryNome = urlParams.get('nome');
        
        if (queryId) {
            sessionStorage.setItem('admin_target_id', queryId);
            sessionStorage.setItem('admin_target_nome', queryNome || '');
            targetId = queryId;
            targetNome = queryNome || '';
        } else {
            targetId = sessionStorage.getItem('admin_target_id');
            targetNome = sessionStorage.getItem('admin_target_nome');
        }
    }

    // Busca global dos custos fixos e localização do cliente
    if (targetId) {
        fetch(`/api/viabilidade/${targetId}`)
            .then(res => res.json())
            .then(data => {
                if (data && data.salario_tecnico !== undefined) {
                    window.clientFixedCosts = data;
                    if (typeof updateDashboard === 'function') updateDashboard();
                    if (typeof updateSimulator === 'function') updateSimulator();
                }
            })
            .catch(e => console.error("Erro ao puxar viabilidade global", e));

        fetch(`/api/clientes/${targetId}`)
            .then(res => res.json())
            .then(cliente => {
                if (cliente && cliente.tempo_viagem_horas !== undefined) {
                    window.clientLocationInfo = cliente;
                    validarSlaComTempoViagem(cliente.tempo_viagem_horas);
                }
            })
            .catch(e => console.error("Erro ao puxar localização do cliente", e));
    }

    function validarSlaComTempoViagem(tempoViagem) {
        const selectSla = document.getElementById('sim-sla');
        if (!selectSla) return;

        let warningBanner = document.getElementById('sla-viabilidade-warning');
        if (!warningBanner) {
            warningBanner = document.createElement('div');
            warningBanner.id = 'sla-viabilidade-warning';
            warningBanner.style.fontSize = '12px';
            warningBanner.style.fontWeight = '600';
            warningBanner.style.padding = '8px 12px';
            warningBanner.style.borderRadius = '6px';
            warningBanner.style.marginTop = '6px';
            warningBanner.style.display = 'none';
            selectSla.parentNode.appendChild(warningBanner);
        }

        const slaLimits = {
            'CRÍTICO': 4.0,
            'PRIORITÁRIO': 12.0,
            'PADRÃO': 48.0,
            'NORMAL': 120.0
        };

        let algumBloqueado = false;
        let opcaoInvalidaSelecionada = false;

        for (let i = 0; i < selectSla.options.length; i++) {
            const opt = selectSla.options[i];
            const maxHoras = slaLimits[opt.value] || 999;
            const nomeBase = opt.textContent.replace(/\s*🔒\s*\(Incompatível:.*?\)/, '');
            
            if (tempoViagem > maxHoras) {
                opt.disabled = true;
                opt.textContent = `${nomeBase} 🔒 (Incompatível: Viagem ${tempoViagem}h)`;
                algumBloqueado = true;
                if (opt.selected) {
                    opcaoInvalidaSelecionada = true;
                }
            } else {
                opt.disabled = false;
                opt.textContent = nomeBase;
            }
        }

        if (opcaoInvalidaSelecionada) {
            for (let i = 0; i < selectSla.options.length; i++) {
                if (!selectSla.options[i].disabled) {
                    selectSla.selectedIndex = i;
                    break;
                }
            }
        }

        const valSla = selectSla.value;
        const limitSelected = slaLimits[valSla] || 999;

        if (tempoViagem > limitSelected) {
            warningBanner.style.display = 'block';
            warningBanner.style.background = '#fee2e2';
            warningBanner.style.color = '#991b1b';
            warningBanner.style.border = '1px solid #fca5a5';
            warningBanner.innerHTML = `⚠️ <strong>SLA Bloqueado:</strong> O tempo de viagem para esta unidade (${tempoViagem}h) excede a janela máxima de resposta de ${valSla}.`;
        } else if (algumBloqueado) {
            warningBanner.style.display = 'block';
            warningBanner.style.background = '#fffbeb';
            warningBanner.style.color = '#92400e';
            warningBanner.style.border = '1px solid #fcd34d';
            warningBanner.innerHTML = `🔒 <strong>Alguns SLAs foram bloqueados:</strong> Tempo de viagem de ${tempoViagem}h para esta unidade impede opções com resposta inferior a este prazo.`;
        } else {
            warningBanner.style.display = 'none';
        }
    }

    const selectSlaElem = document.getElementById('sim-sla');
    if (selectSlaElem) {
        selectSlaElem.addEventListener('change', () => {
            if (window.clientLocationInfo && window.clientLocationInfo.tempo_viagem_horas) {
                validarSlaComTempoViagem(window.clientLocationInfo.tempo_viagem_horas);
            }
        });
    }

    const simLabel = document.getElementById('label-simulador-cliente');
    if (simLabel) {
        simLabel.textContent = targetNome ? `Cliente: ${targetNome}` : 'Nenhum Cliente Selecionado';
    }

    const btnVoltarSim = document.getElementById('btn-voltar-simulador');
    if (btnVoltarSim) {
        btnVoltarSim.addEventListener('click', () => {
            let backUrl = uGlobal.nivel_acesso === 'Administrador' ? 'detalhes_cliente_admin.html' : 'contratos.html';
            if (uGlobal.nivel_acesso === 'Administrador' && targetId) {
                backUrl += `?id_cliente=${targetId}&nome=${encodeURIComponent(targetNome || '')}`;
            }
            window.location.href = backUrl;
        });
    }

    // --- Logout ---
    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
        btnLogout.addEventListener('click', () => {
            sessionStorage.removeItem('assetcare_user');
            window.location.href = 'login.html';
        });
    }

    // --- 2. Inicialização do Simulador ---
    const selectType = document.getElementById('sim-type');
    const selectFab = document.getElementById('sim-fabricante');
    const selectMod = document.getElementById('sim-modelo');

    let motorModelosPadrao = [];
    let inversorModelosPadrao = [];

    async function carregarCatálogosSimulador() {
        try {
            const r1 = await fetch('/api/onboarding/motor-modelos');
            if (r1.ok) motorModelosPadrao = await r1.json();
        } catch (e) { console.error(e); }

        try {
            const r2 = await fetch('/api/onboarding/inversor-modelos');
            if (r2.ok) inversorModelosPadrao = await r2.json();
        } catch (e) { console.error(e); }
        
        populateFabricantesSimulador();
        // Inicializar dropdown de importação de ativos descobertos
        await carregarAtivosDescobertosImportacao();
    }

    function populateFabricantesSimulador() {
        if (!selectFab) return;
        const tipo = selectType.value;

        selectFab.innerHTML = '<option value="" disabled selected>Selecione...</option>';
        selectMod.innerHTML = '<option value="" disabled selected>Selecione o fabricante primeiro...</option>';
        selectMod.disabled = true;
        selectMod.style.display = 'block';

        let catalog = [];
        if (tipo === 'Inversor de Frequencia' || tipo.startsWith('Painel')) {
            catalog = inversorModelosPadrao;
        } else if (tipo.startsWith('Motor Elétrico')) {
            catalog = motorModelosPadrao;
        }

        if (catalog.length > 0) {
            const fabricantes = [...new Set(catalog.map(item => item.fabricante))];
            fabricantes.forEach(fab => {
                const opt = document.createElement('option');
                opt.value = fab;
                opt.textContent = fab;
                selectFab.appendChild(opt);
            });
            selectFab.disabled = false;
        } else {
            selectFab.disabled = true;
        }
    }

    if (selectType) {
        DB.assets.forEach(asset => {
            const opt = document.createElement('option');
            opt.value = asset.tipo;
            opt.textContent = asset.tipo;
            selectType.appendChild(opt);
        });
        selectType.addEventListener('change', populateFabricantesSimulador);
    }

    if (selectFab) {
        selectFab.addEventListener('change', () => {
            const val = selectFab.value;
            const tipo = selectType.value;

            selectMod.style.display = 'block';
            selectMod.required = true;
            selectMod.disabled = false;
            
            selectMod.innerHTML = '<option value="" disabled selected>Selecione...</option>';
            let catalog = [];
            if (tipo === 'Inversor de Frequencia' || tipo.startsWith('Painel')) {
                catalog = inversorModelosPadrao;
            } else if (tipo.startsWith('Motor Elétrico')) {
                catalog = motorModelosPadrao;
            }
            const modelos = catalog.filter(item => item.fabricante === val);
            modelos.forEach(item => {
                const opt = document.createElement('option');
                opt.value = item.modelo;
                opt.textContent = item.modelo;
                selectMod.appendChild(opt);
            });
        });
    }

    // Toggle Preditivo
    const selectPreditivo = document.getElementById('sim-predictive');
    const groupSensors = document.getElementById('group-sensors');
    
    if (selectPreditivo && groupSensors) {
        selectPreditivo.addEventListener('change', (e) => {
            if (e.target.value === 'Sim') {
                groupSensors.style.display = 'flex';
            } else {
                groupSensors.style.display = 'none';
                document.getElementById('sim-sensors-cost').value = 0;
            }
            updateSimulator();
        });
    }

    // Event Listeners para recálculo automático
    const simInputs = document.querySelectorAll('#form-simulator input, #form-simulator select');
    simInputs.forEach(input => {
        input.addEventListener('input', updateSimulator);
    });

    function formatCurrency(value) {
        return '$ ' + Number(value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    // --- 3. Lógica do Calculador e Update da UI ---
    function updateSimulator() {
        try {
            const params = {
                tipoAtivo: document.getElementById('sim-type').value,
                duracaoMeses: parseInt(document.getElementById('sim-duration').value) || 24,
                sla: document.getElementById('sim-sla').value,
                modalidade: document.getElementById('sim-modality').value,
                temPreditivo: document.getElementById('sim-predictive').value,
                custoSensores: parseFloat(document.getElementById('sim-sensors-cost').value) || 0,
                margemRisco: (parseFloat(document.getElementById('sim-risk-margin').value) || 30) / 100,
                margemLucro: (parseFloat(document.getElementById('sim-profit-margin').value) || 20) / 100,
                aliquotaImposto: (parseFloat(document.getElementById('sim-tax-rate').value) || 16.5) / 100,
                valorEstimado: parseFloat(document.getElementById('sim-valor-estimado').value) || 0
            };

            const result = calculator.calculatePricing(params);

            // Update UI Interface
            document.getElementById('res-base-cost').textContent = formatCurrency(result.custoBaseMes);
            document.getElementById('res-factors').textContent = `${result.fatorPrazo.toFixed(2)}x / ${result.fatorModalidade.toFixed(2)}x`;
            document.getElementById('res-risk-cost').textContent = formatCurrency(result.custoComRisco);
            document.getElementById('res-final-monthly').textContent = formatCurrency(result.mensalidadeBruta);
            document.getElementById('res-onboarding').textContent = formatCurrency(result.onboardingTotal);

        } catch (e) {
            console.error("Erro no cálculo:", e);
        }
    }

    // --- Hard-Reset Anti-Cache de Navegador ---
    const simTagElem = document.getElementById('sim-tag');
    if (simTagElem) {
        simTagElem.value = '';
        const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val; }
        setVal('sim-description', '');
        setVal('sim-duration', '24');
        setVal('sim-modality', 'ESSENTIAL');
        setVal('sim-sla', 'PRIORITÁRIO');
        setVal('sim-predictive', 'Não');
        setVal('sim-risk-margin', '30');
        setVal('sim-profit-margin', '20');
        setVal('sim-tax-rate', '16.5');
        setVal('sim-valor-estimado', '');
        
        if (groupSensors) groupSensors.style.display = 'none';
        setVal('sim-sensors-cost', '0');
    }

    updateSimulator();

    // --- 4. Modal de Matriz de Risco ---
    const modalMatrix = document.getElementById('modal-matrix');
    const btnOpenMatrix = document.getElementById('btn-open-matrix');
    const btnCloseMatrix = document.getElementById('btn-close-matrix');
    const btnCancelMatrix = document.getElementById('btn-cancel-matrix');
    const btnApplyMatrix = document.getElementById('btn-apply-matrix');
    const matrixForm = document.getElementById('matrix-form');

    if (matrixForm) {
        DB.riskCriteria.forEach((crit, index) => {
            const row = document.createElement('div');
            row.className = 'matrix-row';
            row.innerHTML = `
                <label>${crit.nome} (Peso: ${crit.peso * 100}%)</label>
                <input type="number" min="1" max="5" value="3" class="form-control matrix-input" data-peso="${crit.peso}">
            `;
            matrixForm.appendChild(row);
        });

        const matrixInputs = document.querySelectorAll('.matrix-input');
        matrixInputs.forEach(input => {
            input.addEventListener('input', calculateMatrixScore);
        });
    }

    let calculatedMargin = 0;

    function calculateMatrixScore() {
        const inputs = document.querySelectorAll('.matrix-input');
        let totalScore = 0;
        
        inputs.forEach(input => {
            let val = parseFloat(input.value) || 3;
            if (val < 1) val = 1;
            if (val > 5) val = 5;
            const peso = parseFloat(input.getAttribute('data-peso'));
            totalScore += (val * peso);
        });

        document.getElementById('matrix-score-display').textContent = totalScore.toFixed(1);
        
        calculatedMargin = calculator.calculateRiskMarginFromScore(totalScore);
        document.getElementById('matrix-margin-display').textContent = (calculatedMargin * 100).toFixed(1) + '%';
    }

    if (btnOpenMatrix) {
        btnOpenMatrix.addEventListener('click', () => {
            modalMatrix.classList.add('active');
            calculateMatrixScore();
        });
    }

    const closeModal = () => modalMatrix.classList.remove('active');
    
    if (btnCloseMatrix) btnCloseMatrix.addEventListener('click', closeModal);
    if (btnCancelMatrix) btnCancelMatrix.addEventListener('click', closeModal);
    
    if (btnApplyMatrix) {
        btnApplyMatrix.addEventListener('click', () => {
            const marginPercent = (calculatedMargin * 100).toFixed(1);
            document.getElementById('sim-risk-margin').value = marginPercent;
            updateSimulator();
            closeModal();
        });
    }

    window.addEventListener('click', (e) => {
        if (e.target === modalMatrix) closeModal();
    });

    // --- 5. LÓGICA EXCLUSIVA DE ATIVOS DESCOBERTOS ---
    let ativosDescobertosGlobal = [];
    const selectImport = document.getElementById('sim-import-select');

    async function carregarAtivosDescobertosImportacao() {
        if (!selectImport || !targetId) return;

        try {
            // Puxa todos os ativos instalados da planta do cliente
            const resp = await fetch(`/api/clientes/${targetId}/ativos-instalados`);
            if (resp.ok) {
                const todosAtivos = await resp.json();
                
                // Filtra apenas os descobertos (coberto = 0)
                ativosDescobertosGlobal = todosAtivos.filter(a => a.coberto === 0);
                
                renderDropdownImportacao();
            }
        } catch (e) {
            console.error("Erro ao carregar ativos descobertos para importação:", e);
        }
    }

    function renderDropdownImportacao(ativosSalvosSimulacao = []) {
        if (!selectImport) return;

        // Limpa o select, mantém apenas a opção padrão
        selectImport.innerHTML = '';
        
        // Ativos já salvos no contrato de simulação atual (excluir do dropdown)
        const idsSalvos = ativosSalvosSimulacao.map(a => a.id_instalado).filter(id => id !== null);
        const disponiveis = ativosDescobertosGlobal.filter(a => !idsSalvos.includes(a.id_instalado));

        if (disponiveis.length === 0) {
            selectImport.disabled = true;
            const opt = document.createElement('option');
            opt.value = "";
            opt.textContent = "Nenhum ativo descoberto para este cliente";
            selectImport.appendChild(opt);
        } else {
            selectImport.disabled = false;
            const optPlaceholder = document.createElement('option');
            optPlaceholder.value = "";
            optPlaceholder.textContent = "Selecione para importar...";
            selectImport.appendChild(optPlaceholder);

            disponiveis.forEach(a => {
                const opt = document.createElement('option');
                opt.value = a.id_instalado;
                
                // Formato: "Ativo #[id_instalado] - [Fabricante] [Resumo]"
                const modelo = a.resumo || 'Sem Modelo';
                opt.textContent = `Ativo #${a.id_instalado} - ${a.fabricante || 'Fabricante N/D'} ${modelo}`;
                selectImport.appendChild(opt);
            });
        }
    }

    // Expõe a função de atualização do dropdown baseada nos ativos da simulação atual
    window.atualizarFiltroAtivosDropdown = function(ativosSimulados) {
        renderDropdownImportacao(ativosSimulados);
    };

    if (selectImport) {
        selectImport.addEventListener('change', async () => {
            const idInstalado = selectImport.value;

            // Se selecionou vazio (limpar)
            if (!idInstalado) {
                desbloquearCamposFormulario();
                limparCamposBasicos();
                updateSimulator();
                return;
            }

            const ativo = ativosDescobertosGlobal.find(a => String(a.id_instalado) === String(idInstalado));
            if (!ativo) return;

            // 1. Limpar TAG (para forçar digitação manual de tag exclusivo)
            document.getElementById('sim-tag').value = '';

            // 2. Preencher a descrição (campo mantém-se editável)
            document.getElementById('sim-description').value = ativo.descricao || '';

            // 3. Mapear e travar o Tipo de Ativo
            let tipoMapeado = '';
            if (ativo.grupo === 'Motor') {
                // Tenta verificar com base no custo de parada ou telemetria, ou se possui nominal_power
                // Se a potência não está direta, verificamos se a potência nominal está em ONBOARDING_CARAC_MOTOR
                let potencia = 0;
                try {
                    const rMot = await fetch(`/api/ativos-contrato`); // para encontrar a estrutura, mas na verdade vamos ver a tabela direta
                    // Podemos verificar via busca na tabela ou assumir até 30 kW se potência nominal não foi achada.
                    // Buscaremos potência nominal do motor diretamente se disponível na API ou via suposição se não registrada.
                    // Como não temos endpoint direto de características do motor instalado por id_instalado, mas podemos ter no banco.
                    // Vamos tentar puxar do backend ou inferir pelo resumo
                    const resumoLower = (ativo.resumo || '').toLowerCase();
                    if (resumoLower.includes('kw') || resumoLower.includes('cv') || resumoLower.includes('hp')) {
                        const match = resumoLower.match(/(\d+(?:\.\d+)?)\s*(?:kw|cv|hp)/);
                        if (match) {
                            let valor = parseFloat(match[1]);
                            if (resumoLower.includes('cv') || resumoLower.includes('hp')) {
                                valor = valor * 0.7355; // Converte para kW
                            }
                            potencia = valor;
                        }
                    }
                } catch(e) {}
                
                if (potencia > 30) {
                    tipoMapeado = "Motor Elétrico 31 a 150 kW";
                } else {
                    tipoMapeado = "Motor Elétrico até 30 kW";
                }
            } else if (ativo.grupo === 'Inversor') {
                tipoMapeado = "Inversor de Frequencia";
            } else if (ativo.grupo === 'PLC') {
                tipoMapeado = "PLC";
            } else if (ativo.grupo === 'CARTÃO') {
                tipoMapeado = "CARTÃO";
            } else if (ativo.grupo === 'INTERFACE') {
                tipoMapeado = "INTERFACE";
            } else {
                // Default fallback
                tipoMapeado = "Motor Elétrico até 30 kW";
            }

            // Atribuir tipo mapeado
            selectType.value = tipoMapeado;

            // Popular fabricantes para o tipo selecionado
            populateFabricantesSimulador();

            // Setar Fabricante
            if (ativo.fabricante) {
                let optionExists = false;
                for (let i = 0; i < selectFab.options.length; i++) {
                    if (selectFab.options[i].value === ativo.fabricante) {
                        optionExists = true;
                        break;
                    }
                }

                if (!optionExists) {
                    const opt = document.createElement('option');
                    opt.value = ativo.fabricante;
                    opt.textContent = ativo.fabricante;
                    selectFab.appendChild(opt);
                }

                selectFab.value = ativo.fabricante;
                
                // Dispara evento para popular modelos
                const event = new Event('change');
                selectFab.dispatchEvent(event);
                
                // Setar Modelo
                if (ativo.resumo) {
                    let modelExists = false;
                    for (let i = 0; i < selectMod.options.length; i++) {
                        if (selectMod.options[i].value === ativo.resumo) {
                            modelExists = true;
                            break;
                        }
                    }
                    if (!modelExists) {
                        const opt = document.createElement('option');
                        opt.value = ativo.resumo;
                        opt.textContent = ativo.resumo;
                        selectMod.appendChild(opt);
                    }
                    selectMod.value = ativo.resumo;
                    const modEvent = new Event('change');
                    selectMod.dispatchEvent(modEvent);
                }
            }

            // 4. Preencher o Valor Estimado
            document.getElementById('sim-valor-estimado').value = ativo.valor_estimado || '';

            // 5. Bloquear campos
            bloquearCamposFormulario();

            updateSimulator();
        });
    }

    function bloquearCamposFormulario() {
        selectType.disabled = true;
        selectFab.disabled = true;
        selectMod.disabled = true;
        document.getElementById('sim-valor-estimado').disabled = true;
    }

    function desbloquearCamposFormulario() {
        selectType.disabled = false;
        selectFab.disabled = false;
        selectMod.disabled = false;
        document.getElementById('sim-valor-estimado').disabled = false;
    }

    function limparCamposBasicos() {
        document.getElementById('sim-tag').value = '';
        document.getElementById('sim-description').value = '';
        selectType.selectedIndex = 0;
        populateFabricantesSimulador();
        document.getElementById('sim-valor-estimado').value = '';
    }

    // --- 6. Lógica de Portfólio / Salvar no Contrato ---
    const portfolio = [];
    const btnSaveAsset = document.getElementById('btn-save-asset');
    const tableAssetsBody = document.querySelector('#table-assets tbody');
    
    function updateDashboard() {
        const kpiAtivos = document.getElementById('kpi-ativos');
        const kpiReceita = document.getElementById('kpi-receita');
        const kpiCusto = document.getElementById('kpi-custo');
        const kpiStatus = document.getElementById('kpi-status');
        
        const totalAtivos = portfolio.length;
        const receitaTotal = portfolio.reduce((sum, item) => sum + item.mensalidadeBruta, 0);
        
        let cf = window.clientFixedCosts || DB.fixedCosts;
        if (cf.salario_tecnico !== undefined) {
            cf = {
                salarioTecnicoCampo: cf.salario_tecnico,
                qtdTecnicos: cf.qtd_tecnicos,
                salarioAnalista: cf.salario_analista,
                softwareGestao: cf.software_gestao,
                veiculoLogistica: cf.veiculo_logistica,
                ferramental: cf.ferramental,
                reservaFalhaCatastrofica: cf.reserva_falha,
                overheadMaoDeObra: cf.overhead_mo
            };
        }
        
        const totalMaoDeObra = cf.salarioTecnicoCampo * cf.qtdTecnicos + cf.salarioAnalista;
        const custoFixoTotal = totalMaoDeObra * (1 + cf.overheadMaoDeObra) + cf.softwareGestao + cf.veiculoLogistica + cf.ferramental + cf.reservaFalhaCatastrofica;

        if (kpiAtivos) kpiAtivos.textContent = totalAtivos;
        if (kpiReceita) kpiReceita.textContent = formatCurrency(receitaTotal);
        if (kpiCusto) kpiCusto.textContent = formatCurrency(custoFixoTotal);
        
        if (kpiStatus) {
            if (totalAtivos === 0) {
                kpiStatus.textContent = "---";
                kpiStatus.style.color = "var(--text-muted)";
            } else if (receitaTotal > (custoFixoTotal * 1.2)) {
                kpiStatus.textContent = "✓ VIÁVEL";
                kpiStatus.style.color = "#10B981";
            } else {
                kpiStatus.textContent = "✗ ABAIXO DO MÍNIMO";
                kpiStatus.style.color = "#EF4444";
            }
        }

        if (tableAssetsBody) {
            tableAssetsBody.innerHTML = '';
            if (portfolio.length === 0) {
                tableAssetsBody.innerHTML = `<tr><td colspan="7" class="text-center text-muted py-4">Nenhum ativo adicionado ao contrato.</td></tr>`;
            } else {
                portfolio.forEach((item, index) => {
                    const tr = document.createElement('tr');
                    tr.innerHTML = `
                        <td><strong>${item.tag}</strong></td>
                        <td>${item.tipo}</td>
                        <td><span class="badge badge-outline">${item.modalidade}</span></td>
                        <td>${item.sla}</td>
                        <td>${formatCurrency(item.onboardingTotal)}</td>
                        <td class="text-primary font-weight-bold">${formatCurrency(item.mensalidadeBruta)}</td>
                        <td>
                            <button class="btn btn-outline btn-sm" onclick="removeAsset(${index})" style="padding: 4px 8px; font-size: 12px; color: #EF4444; border-color: #EF4444;">Remover</button>
                        </td>
                    `;
                    tableAssetsBody.appendChild(tr);
                });
            }
        }
    }

    window.removeAsset = function(index) {
        portfolio.splice(index, 1);
        updateDashboard();
    };

    if (btnSaveAsset) {
        const tagInput = document.getElementById('sim-tag');
        if (tagInput) {
            const toggleSaveBtn = () => {
                const isEmpty = tagInput.value.trim() === '';
                btnSaveAsset.disabled = isEmpty;
                btnSaveAsset.style.opacity = isEmpty ? '0.5' : '1';
                btnSaveAsset.style.cursor = isEmpty ? 'not-allowed' : 'pointer';
            };
            tagInput.addEventListener('input', toggleSaveBtn);
            toggleSaveBtn();
        }

        btnSaveAsset.addEventListener('click', async () => {
            if (!tagInput || !tagInput.value.trim()) {
                alert('Por favor, informe o TAG do ativo antes de adicionar.');
                tagInput.focus();
                return;
            }

            const fabricante = document.getElementById('sim-fabricante').value;
            const modelo = document.getElementById('sim-modelo').value;

            const valorEstimado = parseFloat(document.getElementById('sim-valor-estimado').value) || 0;

            const params = {
                descricao: document.getElementById('sim-description') ? document.getElementById('sim-description').value : '',
                tipoAtivo: document.getElementById('sim-type').value,
                duracaoMeses: parseInt(document.getElementById('sim-duration').value) || 24,
                sla: document.getElementById('sim-sla').value,
                modalidade: document.getElementById('sim-modality').value,
                temPreditivo: document.getElementById('sim-predictive').value,
                custoSensores: parseFloat(document.getElementById('sim-sensors-cost').value) || 0,
                margemRisco: (parseFloat(document.getElementById('sim-risk-margin').value) || 30) / 100,
                margemLucro: (parseFloat(document.getElementById('sim-profit-margin').value) || 20) / 100,
                aliquotaImposto: (parseFloat(document.getElementById('sim-tax-rate').value) || 16.5) / 100,
                valorEstimado: valorEstimado
            };

            const result = calculator.calculatePricing(params);

            // --- Garantir que existe um contrato Em Simulação ---
            let idContrato = sessionStorage.getItem('id_contrato_ativo');
            let contratoDuracao = null;

            if (idContrato) {
                try {
                    const cResp = await fetch(`/api/contratos`);
                    if (cResp.ok) {
                        const contratos = await cResp.json();
                        const contratoInfo = contratos.find(c => String(c.id_contrato) === String(idContrato));
                        if (contratoInfo) {
                            contratoDuracao = contratoInfo.duracao_meses || 24;
                        }
                    }
                } catch(e) {
                    console.warn("Erro ao buscar a duração do contrato ativo:", e);
                }
            }

            // Validar divergência de duração
            if (idContrato && contratoDuracao && contratoDuracao !== params.duracaoMeses) {
                const confirmou = confirm(`Deseja gerar um novo contrato com outro período de duração (${params.duracaoMeses} meses)?\n\n(Se clicar em "Cancelar", a duração deste ativo será convertida automaticamente para ${contratoDuracao} meses para adequar-se ao contrato atual).`);
                if (confirmou) {
                    sessionStorage.removeItem('id_contrato_ativo');
                    idContrato = null;
                } else {
                    params.duracaoMeses = contratoDuracao;
                    const recalculatedResult = calculator.calculatePricing(params);
                    result.mensalidadeBruta = recalculatedResult.mensalidadeBruta;
                    result.onboardingTotal = recalculatedResult.onboardingTotal;
                    
                    const simDurationInput = document.getElementById('sim-duration');
                    if (simDurationInput) {
                        simDurationInput.value = contratoDuracao;
                    }
                    updateSimulator();
                }
            }

            if (!idContrato) {
                const user = JSON.parse(sessionStorage.getItem('assetcare_user') || '{}');
                const urlParams = new URLSearchParams(window.location.search);
                const queryId = urlParams.get('id_cliente');
                const targetIdCliente = (user.nivel_acesso === 'Administrador' && queryId) ? queryId : user.id_cliente;

                if (!targetIdCliente) {
                    alert('Erro: Não foi possível identificar o cliente para criar este contrato.');
                    return;
                }

                try {
                    const resp = await fetch('/api/contratos', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id_cliente: targetIdCliente, duracao_meses: params.duracaoMeses })
                    });
                    if (resp.ok) {
                        const contrato = await resp.json();
                        idContrato = contrato.id_contrato;
                        sessionStorage.setItem('id_contrato_ativo', idContrato);
                    } else {
                        alert('Erro ao criar contrato. Verifique se está logado e se o cliente é válido.');
                        return;
                    }
                } catch (e) {
                    alert('Erro de conexão ao criar contrato.');
                    return;
                }
            }

            // Identificar o id_instalado selecionado no dropdown de importação
            const idInstaladoSelecionado = selectImport.value ? parseInt(selectImport.value) : null;

            // --- Salvar ativo no banco ---
            try {
                await fetch('/api/ativos-contrato', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        id_contrato: idContrato,
                        tag: tagInput.value,
                        descricao: params.descricao,
                        duracao_meses: params.duracaoMeses,
                        tipo_ativo: params.tipoAtivo,
                        modalidade: params.modalidade,
                        sla: params.sla,
                        preditivo: params.temPreditivo,
                        mensalidade_bruta: result.mensalidadeBruta,
                        onboarding: result.onboardingTotal,
                        fabricante: fabricante,
                        modelo: modelo,
                        valor_estimado: valorEstimado,
                        id_instalado: idInstaladoSelecionado
                    })
                });
            } catch (e) {
                console.error('Erro ao salvar ativo:', e);
            }

            // --- Manter portfólio em memória para feedback imediato ---
            portfolio.push({
                id: Date.now(),
                tag: tagInput.value,
                tipo: params.tipoAtivo,
                modalidade: params.modalidade,
                sla: params.sla,
                mensalidadeBruta: result.mensalidadeBruta,
                onboardingTotal: result.onboardingTotal,
                id_instalado: idInstaladoSelecionado
            });

            // Reseta formulário e desbloqueia inputs
            desbloquearCamposFormulario();
            limparCamposBasicos();
            if (selectImport) selectImport.value = '';
            
            // Re-render continuous summary
            if (typeof window.carregarResumoContrato === 'function') {
                window.carregarResumoContrato();
            } else {
                updateDashboard();
            }
        });
    }

    // Carregar dados na inicialização
    carregarCatálogosSimulador();
});
