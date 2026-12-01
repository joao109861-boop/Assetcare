/**
 * App.js - Lógica de Interface
 */

document.addEventListener('DOMContentLoaded', () => {
    
    // Elementos de Autenticação
    const formLogin = document.getElementById('form-login');
    const formRegister = document.getElementById('form-register');
    const btnLogout = document.getElementById('btn-logout');
    const authNavLinks = ['nav-dashboard', 'nav-simulator', 'nav-viability'];

    function loginUser(clienteData) {
        // Desempacota o obejto cado ele venha envelopado na propriedade 'cliente'
        const actualUser = clienteData.cliente ? clienteData.cliente : clienteData;

        sessionStorage.setItem('assetcare_user', JSON.stringify(actualUser));
        // Limpa contrato em aberto ao fazer novo login
        sessionStorage.removeItem('id_contrato_ativo');
        
        if (actualUser.nivel_acesso === 'Administrador') {
            window.location.href = 'dashboard-admin.html';
        } else {
            window.location.href = 'dashboard-cliente.html';
        }
    }

    // Função de Logout
    if (btnLogout) {
        btnLogout.addEventListener('click', () => {
            sessionStorage.removeItem('assetcare_user');
            window.location.href = 'login.html';
        });
    }

    // --- Lógica Visual Global e Memória de Alvo (Administrador) ---
    const userGlobalData = sessionStorage.getItem('assetcare_user');
    if (userGlobalData) {
        const uGlobal = JSON.parse(userGlobalData);
        
        let targetId = uGlobal.id_cliente;
        let targetNome = uGlobal.nome_empresa;

        if (uGlobal.nivel_acesso === 'Administrador') {
            const urlParams = new URLSearchParams(window.location.search);
            const queryId = urlParams.get('id_cliente');
            const queryNome = urlParams.get('nome');
            
            if (queryId) {
                // Guarda na memória a empresa foco atual!
                sessionStorage.setItem('admin_target_id', queryId);
                sessionStorage.setItem('admin_target_nome', queryNome || '');
                targetId = queryId;
                targetNome = queryNome || '';
            } else {
                // Se não vier na URL, tenta puxar da memória da sessão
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
            if (!targetNome && uGlobal.nivel_acesso === 'Administrador') {
                simLabel.style.color = '#EF4444'; 
                simLabel.style.backgroundColor = '#FEE2E2';
            }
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
    }

    // Submit do Login — valida contra a API
    if (formLogin) {
        formLogin.addEventListener('submit', async (e) => {
            e.preventDefault();
            const email = document.getElementById('login-email').value;
            const senha = document.getElementById('login-password').value;
            const btnSubmit = formLogin.querySelector('button[type="submit"]');
            btnSubmit.disabled = true;
            btnSubmit.textContent = 'Verificando...';

            try {
                const response = await fetch('/api/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, senha })
                });

                if (response.ok) {
                    const cliente = await response.json();
                    loginUser(cliente);
                } else {
                    const err = await response.json();
                    alert(err.error || 'Erro ao autenticar. Verifique seu e-mail.');
                    btnSubmit.disabled = false;
                    btnSubmit.textContent = 'Entrar na Plataforma';
                }
            } catch (error) {
                alert('Erro de conexão com o servidor.');
                btnSubmit.disabled = false;
                btnSubmit.textContent = 'Entrar na Plataforma';
            }
        });
    }

    // --- 3. Lógica de Localização (Cascata de Cadastro) ---
    const regCountry = document.getElementById('reg-country');
    const regState = document.getElementById('reg-state');
    const regCity = document.getElementById('reg-city');

    const geoData = {
        "Brasil": {
            "São Paulo": ["São Paulo", "Campinas", "Santos", "São Bernardo do Campo", "Ribeirão Preto"],
            "Rio de Janeiro": ["Rio de Janeiro", "Niterói", "Duque de Caxias", "Macaé"],
            "Minas Gerais": ["Belo Horizonte", "Uberlândia", "Contagem", "Betim"],
            "Paraná": ["Curitiba", "Londrina", "Maringá", "Cascavel"],
            "Bahia": ["Salvador", "Camaçari", "Feira de Santana"],
            "Rio Grande do Sul": ["Porto Alegre", "Caxias do Sul", "Canoas"]
        },
        "Paraguai": {
            "Alto Paraguay": ["Fuerte Olimpo"],
            "Alto Paraná": ["Ciudad del Este", "Hernandarias", "Presidente Franco", "Minga Guazú"],
            "Amambay": ["Pedro Juan Caballero"],
            "Boquerón": ["Filadelfia"],
            "Caaguazú": ["Coronel Oviedo", "Caaguazú"],
            "Caazapá": ["Caazapá"],
            "Canindeyú": ["Salto del Guairá"],
            "Central": ["San Lorenzo", "Luque", "Capiatá", "Fernando de la Mora", "Lambaré", "Limpio"],
            "Concepción": ["Concepción"],
            "Cordillera": ["Caacupé"],
            "Guairá": ["Villarrica"],
            "Itapúa": ["Encarnación", "Hohenau"],
            "Misiones": ["San Juan Bautista"],
            "Ñeembucú": ["Pilar"],
            "Paraguarí": ["Paraguarí"],
            "Presidente Hayes": ["Villa Hayes"],
            "San Pedro": ["San Pedro"]
        }
    };

    if (regCountry && regState && regCity) {
        regCountry.addEventListener('change', (e) => {
            const country = e.target.value;
            // Reseta ambos os selects dependentes
            regState.innerHTML = '<option value="" disabled selected>Selecione o Estado/Dep.</option>';
            regCity.innerHTML = '<option value="" disabled selected>Aguardando Estado...</option>';
            regCity.disabled = true;

            if (country && geoData[country]) {
                const states = Object.keys(geoData[country]).sort();
                states.forEach(state => {
                    const opt = document.createElement('option');
                    opt.value = state;
                    opt.textContent = state;
                    regState.appendChild(opt);
                });
                regState.disabled = false;
            } else {
                regState.disabled = true;
            }
        });

        regState.addEventListener('change', (e) => {
            const country = regCountry.value;
            const state = e.target.value;
            // Reseta o select de cidade
            regCity.innerHTML = '<option value="" disabled selected>Selecione a Cidade</option>';
            
            if (country && state && geoData[country][state]) {
                const cities = geoData[country][state].sort();
                cities.forEach(city => {
                    const opt = document.createElement('option');
                    opt.value = city;
                    opt.textContent = city;
                    regCity.appendChild(opt);
                });
                regCity.disabled = false;
            } else {
                regCity.disabled = true;
            }
        });
    }

    // Submit do Cadastro
    if (formRegister) {
        formRegister.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const payload = {
                nome_empresa: document.getElementById('reg-company').value,
                cnpj: document.getElementById('reg-cnpj').value,
                unidade: document.getElementById('reg-unity').value,
                contato_nome: document.getElementById('reg-name').value,
                contato_email: document.getElementById('reg-email').value,
                contato_telefone: document.getElementById('reg-phone').value
            };

            try {
                const response = await fetch('/api/clientes', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });
                
                if (response.ok) {
                    const result = await response.json();
                    alert('Cadastro realizado com sucesso! Bem-vindo ao AssetCare.');
                    // Busca os dados completos do cliente recém-criado
                    const loginResp = await fetch('/api/login', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ email: payload.contato_email })
                    });
                    if (loginResp.ok) {
                        const cliente = await loginResp.json();
                        loginUser(cliente);
                    } else {
                        window.location.href = 'login.html';
                    }
                } else {
                    const err = await response.json();
                    alert('Erro ao cadastrar: ' + (err.error || 'Erro desconhecido.'));
                }
            } catch (error) {
                console.error('Erro na requisição:', error);
                alert('Erro de conexão com o servidor. Verifique se o Node.js está rodando (node server.js).');
            }
        });
    }



    // --- 2. Inicialização do Simulador ---
    const selectType = document.getElementById('sim-type');
    const selectFab = document.getElementById('sim-fabricante');
    const selectMod = document.getElementById('sim-modelo');
    const inputFabCustom = document.getElementById('sim-fabricante-custom');
    const inputModCustom = document.getElementById('sim-modelo-custom');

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
    }

    function populateFabricantesSimulador() {
        if (!selectFab) return;
        const tipo = selectType.value;

        selectFab.innerHTML = '<option value="" disabled selected>Selecione...</option>';
        selectMod.innerHTML = '<option value="" disabled selected>Selecione o fabricante primeiro...</option>';
        selectMod.disabled = true;
        selectMod.style.display = 'block';

        inputFabCustom.style.display = 'none';
        inputFabCustom.value = '';
        inputFabCustom.required = false;

        inputModCustom.style.display = 'none';
        inputModCustom.value = '';
        inputModCustom.required = false;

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
            const optOutra = document.createElement('option');
            optOutra.value = "Outra";
            optOutra.textContent = "+ Novo Item (Outro)";
            selectFab.appendChild(optOutra);
            selectFab.disabled = false;
        } else {
            const optOutra = document.createElement('option');
            optOutra.value = "Outra";
            optOutra.textContent = "+ Novo Item (Outro)";
            selectFab.appendChild(optOutra);
            selectFab.value = "Outra";
            
            inputFabCustom.style.display = 'block';
            inputFabCustom.required = true;
            
            selectMod.style.display = 'none';
            inputModCustom.style.display = 'block';
            inputModCustom.required = true;
        }
    }

    if (selectType) {
        // Preenche com os tipos de ativos do DB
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

            if (val === 'Outra') {
                inputFabCustom.style.display = 'block';
                inputFabCustom.required = true;
                
                selectMod.style.display = 'none';
                selectMod.required = false;
                inputModCustom.style.display = 'block';
                inputModCustom.required = true;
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
                const optOutra = document.createElement('option');
                optOutra.value = "Outra";
                optOutra.textContent = "+ Novo Item (Outro)";
                selectMod.appendChild(optOutra);
            }
        });
    }

    if (selectMod) {
        selectMod.addEventListener('change', () => {
            if (selectMod.value === 'Outra') {
                inputModCustom.style.display = 'block';
                inputModCustom.required = true;
            } else {
                inputModCustom.style.display = 'none';
                inputModCustom.required = false;
                inputModCustom.value = '';
            }
        });
    }

    // Carregar catálogos do simulador na inicialização
    carregarCatálogosSimulador();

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

    // Função de formatação de moeda
    function formatCurrency(value) {
        return '$ ' + Number(value || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    }

    // --- 3. Lógica do Calculador e Update da UI ---
    function updateSimulator() {
        const simTypeElem = document.getElementById('sim-type');
        if (!simTypeElem) return;
        try {
            const params = {
                tipoAtivo: simTypeElem.value,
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
        setVal('sim-fabricante-custom', '');
        setVal('sim-modelo-custom', '');
        
        // Hide predictive sensors layout correctly
        if (groupSensors) groupSensors.style.display = 'none';
        setVal('sim-sensors-cost', '0');
    }

    // Chama uma vez para preencher valores iniciais
    updateSimulator();

    // --- 4. Modal de Matriz de Risco ---
    const modalMatrix = document.getElementById('modal-matrix');
    const btnOpenMatrix = document.getElementById('btn-open-matrix');
    const btnCloseMatrix = document.getElementById('btn-close-matrix');
    const btnCancelMatrix = document.getElementById('btn-cancel-matrix');
    const btnApplyMatrix = document.getElementById('btn-apply-matrix');
    const matrixForm = document.getElementById('matrix-form');

    // Build the matrix fields based on DB logic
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

    // Fechar modal ao clicar fora
    window.addEventListener('click', (e) => {
        if (e.target === modalMatrix) closeModal();
    });
    // --- 5. Lógica de Portfólio (Dashboard) ---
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
        
        // Calcula Custo Fixo (usando DB ou cliente específico)
        let cf = window.clientFixedCosts || DB.fixedCosts;
        // Se veio da API, mapear para os nomes esperados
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
        
        // Status da Viabilidade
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

        // Atualiza Tabela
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

    // Expor função global de remover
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

            const fabricanteSelect = document.getElementById('sim-fabricante').value;
            const fabricante = fabricanteSelect === 'Outra' ? document.getElementById('sim-fabricante-custom').value : fabricanteSelect;

            const modeloSelect = document.getElementById('sim-modelo').value;
            const modelo = (modeloSelect === 'Outra' || document.getElementById('sim-modelo').style.display === 'none') 
                ? document.getElementById('sim-modelo-custom').value 
                : modeloSelect;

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
                    // Ajustar duração e recalcular preços
                    params.duracaoMeses = contratoDuracao;
                    const recalculatedResult = calculator.calculatePricing(params);
                    result.mensalidadeBruta = recalculatedResult.mensalidadeBruta;
                    result.onboardingTotal = recalculatedResult.onboardingTotal;
                    
                    const simDurationInput = document.getElementById('sim-duration');
                    if (simDurationInput) {
                        simDurationInput.value = contratoDuracao;
                    }
                    updateSimulator(); // Atualiza cálculos na tela
                }
            }

            if (!idContrato) {
                const user = JSON.parse(sessionStorage.getItem('assetcare_user') || '{}');
                
                // Allow Admin to spoof another client ID via URL params when creating contract
                const urlParams = new URLSearchParams(window.location.search);
                const queryId = urlParams.get('id_cliente');
                const targetId = (user.nivel_acesso === 'Administrador' && queryId) ? queryId : user.id_cliente;

                if (!targetId) {
                    alert('Erro: Não foi possível identificar o cliente para criar este contrato.');
                    return;
                }

                try {
                    const resp = await fetch('/api/contratos', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ id_cliente: targetId, duracao_meses: params.duracaoMeses })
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
                        valor_estimado: valorEstimado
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
                onboardingTotal: result.onboardingTotal
            });

            tagInput.value = '';
            document.getElementById('sim-description').value = '';
            document.getElementById('sim-valor-estimado').value = '';
            if (document.getElementById('sim-fabricante')) document.getElementById('sim-fabricante').selectedIndex = 0;
            if (document.getElementById('sim-modelo')) {
                document.getElementById('sim-modelo').innerHTML = '<option value="" disabled selected>Selecione o fabricante primeiro...</option>';
                document.getElementById('sim-modelo').disabled = true;
            }
            document.getElementById('sim-fabricante-custom').value = '';
            document.getElementById('sim-fabricante-custom').style.display = 'none';
            document.getElementById('sim-modelo-custom').value = '';
            document.getElementById('sim-modelo-custom').style.display = 'none';
            
            // Re-render continuous summary
            if (typeof window.carregarResumoContrato === 'function') {
                window.carregarResumoContrato();
            } else {
                updateDashboard();
            }
        });
    }

    // Initialize info on dashboard
    updateDashboard();

    // --- 6. Lógica de Viabilidade ---
    // A lógica de updateViability foi movida para detalhes_cliente_admin.html

    // --- Check Auth Status on Load ---
    const user = JSON.parse(sessionStorage.getItem('assetcare_user'));
    const currentPage = window.location.pathname.toLowerCase();
    
    if (user && user.nivel_acesso !== 'Administrador') {
        // Bloqueia e redireciona (Clientes)
        if (currentPage.includes('clientes.html') || currentPage.includes('detalhes_cliente_admin.html') || currentPage.includes('usuarios.html')) {
            alert('Acesso Negado: Esta página é reservada para Administradores da IHTECH.');
            window.location.href = 'home.html';
            return;
        }
        
        // Esconde links que não são para clientes na barra
        const restLinks = document.querySelectorAll('a[href="clientes.html"], a[href="usuarios.html"]');
        restLinks.forEach(link => link.style.display = 'none');
    }

    // Controle do menu de login/logout baseado na sessão (Opção Adicional de UX)
    if (user) {
        const loginLink = document.querySelector('a[href="login.html"]');
        if (loginLink) loginLink.textContent = 'Sair (' + user.nome + ')';
        if (loginLink) loginLink.href = '#';
        if (loginLink) loginLink.addEventListener('click', (e) => {
            e.preventDefault();
            sessionStorage.removeItem('assetcare_user');
            window.location.href = 'login.html';
        });
    }

});

// --- Função Global: Gerar Documento PDF do Contrato (Blob + jsPDF) ---
window.gerarContratoPdfBlob = async (id_contrato, codigoRevisao = '') => {
    if (!window.jspdf || !window.jspdf.jsPDF) {
        throw new Error('Biblioteca PDF (jsPDF) não carregada nesta página.');
    }

    // Buscar dados do contrato
    const resContratos = await fetch(`/api/contratos`);
    const contratos = await resContratos.json();
    const contrato = contratos.find(c => String(c.id_contrato) === String(id_contrato));
    if (!contrato) throw new Error("Contrato não encontrado.");

    // Buscar dados do cliente
    const resClientes = await fetch(`/api/clientes`);
    const clientes = await resClientes.json();
    const cliente = clientes.find(c => String(c.id_cliente) === String(contrato.id_cliente));
    if (!cliente) throw new Error("Cliente não encontrado.");

    // Buscar ativos
    const resAtivos = await fetch(`/api/ativos-contrato?id_contrato=${id_contrato}`);
    const ativos = await resAtivos.json();

    // Referência do jsPDF
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF('p', 'mm', 'a4');

    const safeNomeCliente = (cliente.nome_empresa || 'cliente').replace(/[^a-z0-9]/gi, '_').toLowerCase();

    // Função auxiliar para carregar imagem
    const carregarImagem = (url) => new Promise((resolve) => {
        const img = new Image();
        img.crossOrigin = 'Anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = url;
    });

    // Carregar logos
    const logoIhtech = await carregarImagem(`/assets/img/logo_ihtech.svg?v=${Date.now()}`);
    let logoCliente = await carregarImagem(`/DATA/clientes/${safeNomeCliente}/logo.png?v=${Date.now()}`);
    if (!logoCliente) {
        logoCliente = await carregarImagem(`/DATA/clientes/${safeNomeCliente}/logo.jpg?v=${Date.now()}`);
    }

    // --- PÁGINA 1: CAPA ---
    if (logoIhtech) {
        const canvasIhtech = document.createElement('canvas');
        canvasIhtech.width = logoIhtech.naturalWidth || logoIhtech.width || 1962;
        canvasIhtech.height = logoIhtech.naturalHeight || logoIhtech.height || 458;
        const ctxI = canvasIhtech.getContext('2d');
        ctxI.drawImage(logoIhtech, 0, 0, canvasIhtech.width, canvasIhtech.height);
        doc.addImage(canvasIhtech.toDataURL('image/png'), 'PNG', 10, 10, 40, (40 * canvasIhtech.height) / canvasIhtech.width);
    }

    if (logoCliente) {
        const canvasL = document.createElement('canvas');
        canvasL.width = logoCliente.naturalWidth; canvasL.height = logoCliente.naturalHeight;
        const ctxL = canvasL.getContext('2d');
        ctxL.drawImage(logoCliente, 0, 0);

        const maxW = 60, maxH = 30;
        let w = maxW, h = (w * canvasL.height) / canvasL.width;
        if (h > maxH) { h = maxH; w = (h * canvasL.width) / canvasL.height; }
        doc.addImage(canvasL.toDataURL('image/png'), 'PNG', 105 - (w / 2), 70, w, h);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(3, 105, 161);
    const nomeEmpresaUnidade = cliente.unidade ? `${cliente.nome_empresa} - ${cliente.unidade}` : cliente.nome_empresa;
    doc.text(nomeEmpresaUnidade, 105, 130, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(16);
    doc.setTextColor(51, 65, 85);
    const codContratoCurto = (contrato.codigo_contrato || `CTR-${contrato.id_contrato}`).split(' ')[0] || `CTR-${contrato.id_contrato}`;
    doc.text(`Contrato ${codContratoCurto}`, 105, 145, { align: 'center' });

    if (codigoRevisao) {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(13);
        doc.setTextColor(217, 119, 6);
        doc.text(`Revisão: ${codigoRevisao}`, 105, 156, { align: 'center' });
    }

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);
    doc.setTextColor(100, 116, 139);
    const dataHoje = new Date().toLocaleDateString('pt-BR');
    doc.text(`Data de Emissão: ${dataHoje}`, 105, 270, { align: 'center' });

    // --- PÁGINA 2: PREMISSAS ---
    doc.addPage();

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(3, 105, 161);
    doc.text('1 - PREMISSAS DO CONTRATO', 14, 20);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(51, 65, 85);
    doc.text('1.1 - XXXXXXX', 14, 30);
    doc.text('1.2 - XXXXXXX', 14, 38);
    doc.text('1.3 - XXXXXXX', 14, 46);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(3, 105, 161);
    doc.text('2 - CLÁUSULAS E RESPONSABILIDADES', 14, 66);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(51, 65, 85);
    doc.text('2.1 - XXXXXXX', 14, 76);
    doc.text('2.2 - XXXXXXX', 14, 84);
    doc.text('2.3 - XXXXXXX', 14, 92);

    // --- PÁGINA 3: INFORMAÇÕES E ESCOPO ---
    doc.addPage();

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(3, 105, 161);
    doc.text('3 - RESUMO COMERCIAL', 14, 20);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11);
    doc.setTextColor(51, 65, 85);
    const formatCurrency = (val) => '$ ' + Number(val || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const formatDate = (str) => str ? str.split('-').reverse().join('/') : '—';

    doc.text(`Início da Vigência: ${formatDate(contrato.data_inicio)}`, 14, 32);
    doc.text(`Renovação Prevista: ${formatDate(contrato.data_renovacao)}`, 14, 40);
    doc.text(`Duração do Contrato: ${contrato.duracao_meses || 24} meses`, 14, 48);
    doc.text(`Valor Mensal Bruto: ${formatCurrency(contrato.valor_mensal)}`, 14, 56);
    doc.text(`Número de Ativos Contratados: ${contrato.numero_ativos}`, 14, 64);

    doc.setFont('helvetica', 'bold');
    doc.text('Desenvolvido por:', 14, 72);
    doc.setFont('helvetica', 'normal');
    doc.text('Equipe de Engenharia IHTECH', 14, 80);

    doc.setFont('helvetica', 'bold');
    doc.text('Aprovado por:', 105, 72);
    doc.setFont('helvetica', 'normal');
    doc.text(`${cliente.nome_empresa} - Representante Legal`, 105, 80);

    // Tabela de Ativos
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(3, 105, 161);
    doc.text('4 - ESCOPO DE SERVIÇOS (ATIVOS)', 14, 100);

    if (ativos.length > 0) {
        const tableData = ativos.map(a => [
            a.tag,
            a.descricao || 'N/A',
            a.sla,
            a.preditivo === 'Sim' ? 'Sim' : 'Não',
            formatCurrency(a.mensalidade_bruta)
        ]);

        doc.autoTable({
            startY: 110,
            head: [['TAG', 'Descrição', 'Criticidade (SLA)', 'Preditivo', 'Mensalidade']],
            body: tableData,
            styles: { fontSize: 9 },
            headStyles: { fillColor: [3, 105, 161] },
            alternateRowStyles: { fillColor: [241, 245, 249] }
        });
    } else {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(11);
        doc.setTextColor(100, 116, 139);
        doc.text('Nenhum ativo vinculado a este contrato.', 14, 110);
    }

    const sufixoRev = codigoRevisao ? `_${codigoRevisao}` : '';
    const filename = `Contrato_${codContratoCurto}${sufixoRev}.pdf`;
    const blob = doc.output('blob');
    return { doc, blob, filename };
};

// --- Função Global: Download do Contrato em PDF ---
window.baixarContratoPdf = async (id_contrato, codigoRevisao = '') => {
    try {
        const { doc, filename } = await window.gerarContratoPdfBlob(id_contrato, codigoRevisao);
        doc.save(filename);
    } catch (e) {
        console.error("Erro ao gerar PDF:", e);
        alert(e.message || 'Não foi possível gerar o documento do contrato. Erro de comunicação com o servidor.');
    }
};
