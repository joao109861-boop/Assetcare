// assets/js/onboarding-inv-frequencia.js

document.addEventListener('DOMContentLoaded', () => {
    const urlParams = new URLSearchParams(window.location.search);
    const idAtivo = urlParams.get('id_ativo');
    if (!idAtivo) return;

    // --- Auth check for Admin role ---
    const userData = sessionStorage.getItem('assetcare_user');
    const user = userData ? JSON.parse(userData) : {};
    const isAdmin = user.nivel_acesso === 'Administrador';

    const formatCurrency = (v) => '$ ' + Number(v || 0).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

    // Show Valor Estimado container if Administrator
    const containerVal = document.getElementById('container-valor-estimado');
    if (isAdmin && containerVal) {
        containerVal.style.display = 'block';
    }

    // --- DOM Elements ---
    const selectFab = document.getElementById('carac-fabricante');
    const selectFam = document.getElementById('carac-familia');
    const selectMod = document.getElementById('carac-modelo');
    
    const inputFabCustom = document.getElementById('carac-fabricante-custom');
    const inputFamCustom = document.getElementById('carac-familia-custom');
    const inputModCustom = document.getElementById('carac-modelo-custom');

    const lblAplicacao = document.getElementById('lbl-aplicacao');
    const lblCategoria = document.getElementById('lbl-categoria');
    const inputAppCustom = document.getElementById('carac-aplicacao-custom');
    const inputCatCustom = document.getElementById('carac-categoria-custom');

    const btnEditarCaracteristicas = document.getElementById('btn-editar-caracteristicas');
    const btnSalvarCaracteristicas = document.getElementById('btn-salvar-caracteristicas');

    let catalogosProntos = false;
    let dadosPendentesCarregamento = null;

    // --- Adjust visibility of electrical currents and powers based on family ---
    const adjustFieldVisibility = (familia) => {
        const contCorrenteGeral = document.getElementById('container-corrente-saida');
        const contCorrenteCt = document.getElementById('container-corrente-ct');
        const contCorrenteVt = document.getElementById('container-corrente-vt');
        
        const contPotenciaGeral = document.getElementById('container-potencia-geral');
        const contPotenciaCt = document.getElementById('container-potencia-ct');
        const contPotenciaVt = document.getElementById('container-potencia-vt');

        const generalFamilies = ['CFW-08', 'CFW100', 'CFW300', 'CFW501', 'MW500'];
        const dualFamilies = ['CFW-09', 'CFW-09 Shark', 'CFW-11', 'CFW900', 'CFW500', 'ADV200'];

        if (generalFamilies.includes(familia)) {
            if (contCorrenteGeral) contCorrenteGeral.style.display = 'block';
            if (contCorrenteCt) contCorrenteCt.style.display = 'none';
            if (contCorrenteVt) contCorrenteVt.style.display = 'none';

            if (contPotenciaGeral) contPotenciaGeral.style.display = 'grid';
            if (contPotenciaCt) contPotenciaCt.style.display = 'none';
            if (contPotenciaVt) contPotenciaVt.style.display = 'none';
        } else if (dualFamilies.includes(familia)) {
            if (contCorrenteGeral) contCorrenteGeral.style.display = 'none';
            if (contCorrenteCt) contCorrenteCt.style.display = 'block';
            if (contCorrenteVt) contCorrenteVt.style.display = 'block';

            if (contPotenciaGeral) contPotenciaGeral.style.display = 'none';
            if (contPotenciaCt) contPotenciaCt.style.display = 'grid';
            if (contPotenciaVt) contPotenciaVt.style.display = 'grid';
        } else {
            // Show all for other/custom families
            if (contCorrenteGeral) contCorrenteGeral.style.display = 'block';
            if (contCorrenteCt) contCorrenteCt.style.display = 'block';
            if (contCorrenteVt) contCorrenteVt.style.display = 'block';

            if (contPotenciaGeral) contPotenciaGeral.style.display = 'grid';
            if (contPotenciaCt) contPotenciaCt.style.display = 'grid';
            if (contPotenciaVt) contPotenciaVt.style.display = 'grid';
        }
    };

    // --- Locking/Unlocking Form Inputs ---
    window.travarCamposCaracteristicas = function(travar) {
        const ids = [
            'carac-alimentacao', 'carac-fases',
            'carac-corrente-saida', 'carac-corrente-ct', 'carac-corrente-vt',
            'carac-potencia-kw', 'carac-potencia-kw-ct', 'carac-potencia-kw-vt',
            'carac-potencia-hp', 'carac-potencia-hp-ct', 'carac-potencia-hp-vt',
            'carac-tamanho', 'carac-grau-protecao', 'carac-alto', 'carac-ancho', 'carac-prof', 'carac-peso',
            'carac-transistor-frenado', 'carac-comunicacao', 'carac-equipamento-movido',
            'carac-valor-estimado'
        ];
        ids.forEach(id => {
            const el = document.getElementById(id);
            if (el) {
                el.disabled = travar;
                el.style.backgroundColor = travar ? '#f1f5f9' : '';
            }
        });

        const containerValInfo = document.getElementById('valor-estimado-info-estoque');
        const isLockedByStock = containerValInfo && containerValInfo.style.display === 'block';

        if (isAdmin) {
            const lblVal = document.getElementById('lbl-valor-estimado');
            const inputVal = document.getElementById('carac-valor-estimado');
            const btnQueryGemini = document.getElementById('btn-consultar-gemini');

            if (lblVal && inputVal) {
                lblVal.textContent = inputVal.value ? formatCurrency(parseFloat(inputVal.value)) : '—';
                lblVal.style.display = travar ? 'inline' : 'none';
                inputVal.style.display = travar ? 'none' : 'block';
            }

            if (btnQueryGemini) {
                btnQueryGemini.style.display = (travar || isLockedByStock) ? 'none' : 'inline-block';
            }

            if (isLockedByStock && inputVal) {
                inputVal.disabled = true;
                inputVal.style.backgroundColor = '#f1f5f9';
            }
        }

        if (btnEditarCaracteristicas) {
            btnEditarCaracteristicas.style.display = travar ? 'inline-block' : 'none';
        }
    };

    if (btnEditarCaracteristicas) {
        btnEditarCaracteristicas.addEventListener('click', () => {
            window.travarCamposCaracteristicas(false);
        });
    }

    // --- Populate dropdowns and handle changes ---
    const popularFabricantes = () => {
        if (!selectFab) return;
        selectFab.innerHTML = '<option value="" disabled selected>Selecione...</option>';
        
        const fabricantes = [...new Set((window.inversorModelosPadrao || []).map(item => item.fabricante))];
        fabricantes.forEach(fab => {
            const opt = document.createElement('option');
            opt.value = fab;
            opt.textContent = fab;
            selectFab.appendChild(opt);
        });

        const optOutra = document.createElement('option');
        optOutra.value = "Outra";
        optOutra.textContent = "+ Criar Novo (Outro)";
        selectFab.appendChild(optOutra);
    };

    const carregarModelosCatalogo = async () => {
        try {
            const resp = await fetch('/api/onboarding/inversor-modelos');
            if (resp.ok) {
                window.inversorModelosPadrao = await resp.json();
            } else {
                window.inversorModelosPadrao = [];
            }
        } catch (e) {
            console.error("Erro ao carregar catálogo:", e);
            window.inversorModelosPadrao = [];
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
            const fab = selectFab.value;
            if (fab === 'Outra') {
                inputFabCustom.style.display = 'block';
                inputFabCustom.required = true;
                
                selectFam.innerHTML = '<option value="Outra" selected>Outra</option>';
                selectFam.disabled = true;
                inputFamCustom.style.display = 'block';
                inputFamCustom.required = true;
                
                selectMod.innerHTML = '<option value="Outra" selected>Outra</option>';
                selectMod.disabled = true;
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

                adjustFieldVisibility('Outra');
                window.travarCamposCaracteristicas(false);
            } else {
                inputFabCustom.style.display = 'none';
                inputFabCustom.required = false;
                inputFabCustom.value = '';

                selectFam.disabled = false;
                selectFam.innerHTML = '<option value="" disabled selected>Selecione...</option>';
                
                const fams = [...new Set((window.inversorModelosPadrao || []).filter(x => x.fabricante === fab).map(x => x.familia))];
                fams.forEach(f => {
                    const opt = document.createElement('option');
                    opt.value = f;
                    opt.textContent = f;
                    selectFam.appendChild(opt);
                });

                const optOutraFam = document.createElement('option');
                optOutraFam.value = "Outra";
                optOutraFam.textContent = "+ Criar Novo (Outro)";
                selectFam.appendChild(optOutraFam);

                selectMod.innerHTML = '<option value="" disabled selected>Selecione a família...</option>';
                selectMod.disabled = true;

                inputFamCustom.style.display = 'none';
                inputFamCustom.required = false;
                inputFamCustom.value = '';

                inputModCustom.style.display = 'none';
                inputModCustom.required = false;
                inputModCustom.value = '';

                lblAplicacao.style.display = 'inline';
                lblAplicacao.textContent = '--';
                inputAppCustom.style.display = 'none';
                inputAppCustom.required = false;

                lblCategoria.style.display = 'inline';
                lblCategoria.textContent = '--';
                inputCatCustom.style.display = 'none';
                inputCatCustom.required = false;
            }
        });
    }

    if (selectFam) {
        selectFam.addEventListener('change', () => {
            const fab = selectFab.value;
            const fam = selectFam.value;

            if (fam === 'Outra') {
                inputFamCustom.style.display = 'block';
                inputFamCustom.required = true;

                selectMod.innerHTML = '<option value="Outra" selected>Outra</option>';
                selectMod.disabled = true;
                inputModCustom.style.display = 'block';
                inputModCustom.required = true;

                lblAplicacao.style.display = 'none';
                inputAppCustom.style.display = 'block';
                inputAppCustom.required = true;

                lblCategoria.style.display = 'none';
                inputCatCustom.style.display = 'block';
                inputCatCustom.required = true;

                adjustFieldVisibility('Outra');
                window.travarCamposCaracteristicas(false);
            } else {
                inputFamCustom.style.display = 'none';
                inputFamCustom.required = false;
                inputFamCustom.value = '';

                selectMod.disabled = false;
                selectMod.innerHTML = '<option value="" disabled selected>Selecione...</option>';

                const models = (window.inversorModelosPadrao || []).filter(x => x.fabricante === fab && x.familia === fam);
                models.forEach(m => {
                    const opt = document.createElement('option');
                    opt.value = m.modelo;
                    opt.textContent = m.modelo;
                    selectMod.appendChild(opt);
                });

                const optOutraMod = document.createElement('option');
                optOutraMod.value = "Outra";
                optOutraMod.textContent = "+ Criar Novo (Outro)";
                selectMod.appendChild(optOutraMod);

                inputModCustom.style.display = 'none';
                inputModCustom.required = false;
                inputModCustom.value = '';

                lblAplicacao.style.display = 'inline';
                lblAplicacao.textContent = '--';
                inputAppCustom.style.display = 'none';

                lblCategoria.style.display = 'inline';
                lblCategoria.textContent = '--';
                inputCatCustom.style.display = 'none';

                adjustFieldVisibility(fam);
            }
        });
    }

    if (selectMod) {
        selectMod.addEventListener('change', () => {
            const fab = selectFab.value;
            const fam = selectFam.value;
            const mod = selectMod.value;

            if (mod === 'Outra') {
                inputModCustom.style.display = 'block';
                inputModCustom.required = true;

                lblAplicacao.style.display = 'none';
                inputAppCustom.style.display = 'block';
                inputAppCustom.required = true;

                lblCategoria.style.display = 'none';
                inputCatCustom.style.display = 'block';
                inputCatCustom.required = true;

                window.travarCamposCaracteristicas(false);
            } else {
                inputModCustom.style.display = 'none';
                inputModCustom.required = false;
                inputModCustom.value = '';

                lblAplicacao.style.display = 'inline';
                inputAppCustom.style.display = 'none';

                lblCategoria.style.display = 'inline';
                inputCatCustom.style.display = 'none';

                const match = (window.inversorModelosPadrao || []).find(x => x.fabricante === fab && x.familia === fam && x.modelo === mod);
                if (match) {
                    lblAplicacao.textContent = "Industrial / Inversor de Frequência";
                    lblCategoria.textContent = "Inversores de Frequência";

                    // Preencher características elétricas
                    document.getElementById('carac-alimentacao').value = match.alimentacao || '';
                    document.getElementById('carac-fases').value = match.fases || '';

                    const generalFamilies = ['CFW-08', 'CFW100', 'CFW300', 'CFW501', 'MW500'];
                    if (generalFamilies.includes(fam)) {
                        document.getElementById('carac-corrente-saida').value = match.corrente_saida || '';
                        document.getElementById('carac-potencia-kw').value = match.potencia_kw || '';
                        document.getElementById('carac-potencia-hp').value = match.potencia_hp || '';
                    } else {
                        document.getElementById('carac-corrente-ct').value = match.corrente_ct || '';
                        document.getElementById('carac-corrente-vt').value = match.corrente_vt || '';
                        document.getElementById('carac-potencia-kw-ct').value = match.potencia_kw_ct || '';
                        document.getElementById('carac-potencia-kw-vt').value = match.potencia_kw_vt || '';
                        document.getElementById('carac-potencia-hp-ct').value = match.potencia_hp_ct || '';
                        document.getElementById('carac-potencia-hp-vt').value = match.potencia_hp_vt || '';
                    }

                    // Frenagem
                    document.getElementById('carac-transistor-frenado').value = match.transistor_frenado || 'Não';

                    // Lógica de tamanho e IP
                    const selectIP = document.getElementById('carac-grau-protecao');
                    if (match.tamanho_ip20 && match.tamanho_ip56) {
                        // Tem ambos, deixa selecionar
                        selectIP.disabled = false;
                        selectIP.innerHTML = `
                            <option value="" disabled selected>Selecione o Grau de Proteção...</option>
                            <option value="IP20">IP20</option>
                            <option value="IP56">IP56</option>
                        `;
                        // Limpa campos mecânicos até selecionar
                        document.getElementById('carac-tamanho').value = '';
                        document.getElementById('carac-alto').value = '';
                        document.getElementById('carac-ancho').value = '';
                        document.getElementById('carac-prof').value = '';
                        document.getElementById('carac-peso').value = '';

                        // Listener para atualização mecânica quando o IP muda
                        const ipChangeListener = () => {
                            const selectedIpVal = selectIP.value;
                            if (selectedIpVal === 'IP20') {
                                document.getElementById('carac-tamanho').value = match.tamanho_ip20 || '';
                                document.getElementById('carac-alto').value = match.alto_ip20 || '';
                                document.getElementById('carac-ancho').value = match.ancho_ip20 || '';
                                document.getElementById('carac-prof').value = match.prof_ip20 || '';
                                document.getElementById('carac-peso').value = match.peso_ip20 || '';
                            } else if (selectedIpVal === 'IP56') {
                                document.getElementById('carac-tamanho').value = match.tamanho_ip56 || '';
                                document.getElementById('carac-alto').value = match.alto_ip56 || '';
                                document.getElementById('carac-ancho').value = match.ancho_ip56 || '';
                                document.getElementById('carac-prof').value = match.prof_ip56 || '';
                                document.getElementById('carac-peso').value = match.peso_ip56 || '';
                            }
                        };
                        selectIP.removeEventListener('change', selectIP._handler);
                        selectIP.addEventListener('change', ipChangeListener);
                        selectIP._handler = ipChangeListener;
                    } else if (match.tamanho_ip56) {
                        // Só tem IP56 (Ex: Shark)
                        selectIP.innerHTML = '<option value="IP56" selected>IP56</option>';
                        selectIP.disabled = true;
                        document.getElementById('carac-tamanho').value = match.tamanho_ip56 || '';
                        document.getElementById('carac-alto').value = match.alto_ip56 || '';
                        document.getElementById('carac-ancho').value = match.ancho_ip56 || '';
                        document.getElementById('carac-prof').value = match.prof_ip56 || '';
                        document.getElementById('carac-peso').value = match.peso_ip56 || '';
                    } else {
                        // Só tem IP20
                        selectIP.innerHTML = '<option value="IP20" selected>IP20</option>';
                        selectIP.disabled = true;
                        document.getElementById('carac-tamanho').value = match.tamanho_ip20 || '';
                        document.getElementById('carac-alto').value = match.alto_ip20 || '';
                        document.getElementById('carac-ancho').value = match.ancho_ip20 || '';
                        document.getElementById('carac-prof').value = match.prof_ip20 || '';
                        document.getElementById('carac-peso').value = match.peso_ip20 || '';
                    }

                    // Comunicação e Equipamento devem ser preenchidos manualmente
                    document.getElementById('carac-comunicacao').value = '';
                    document.getElementById('carac-equipamento-movido').value = '';

                    window.travarCamposCaracteristicas(true);
                    
                    // Manter comunicação e equipamento desbloqueados pois são específicos da instalação
                    document.getElementById('carac-comunicacao').disabled = false;
                    document.getElementById('carac-equipamento-movido').disabled = false;
                }
            }
        });
    }

    // Comunicação customizada
    const selectCom = document.getElementById('carac-comunicacao');
    const inputComCustom = document.getElementById('carac-comunicacao-custom');
    if (selectCom && inputComCustom) {
        selectCom.addEventListener('change', () => {
            if (selectCom.value === 'Outra') {
                inputComCustom.style.display = 'block';
                inputComCustom.required = true;
            } else {
                inputComCustom.style.display = 'none';
                inputComCustom.required = false;
                inputComCustom.value = '';
            }
        });
    }

    // Equipamento customizado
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

    carregarModelosCatalogo();

    // --- Salvar Características ---
    if (btnSalvarCaracteristicas) {
        btnSalvarCaracteristicas.addEventListener('click', async () => {
            const getVal = id => {
                const el = document.getElementById(id);
                return el ? el.value : '';
            };
            
            const selectedFab = getVal('carac-fabricante');
            const selectedFam = selectFam.style.display !== 'none' ? getVal('carac-familia') : 'Outra';
            const selectedMod = selectMod.style.display !== 'none' ? getVal('carac-modelo') : 'Outra';
            
            let finalFab = selectedFab;
            let finalFam = selectedFam;
            let finalMod = selectedMod;
            
            if (selectedFab === 'Outra') {
                finalFab = getVal('carac-fabricante-custom').trim();
            }
            if (selectedFam === 'Outra') {
                finalFam = getVal('carac-familia-custom').trim();
            }
            if (selectedMod === 'Outra') {
                finalMod = getVal('carac-modelo-custom').trim();
            }
            
            if (!finalFab || !finalMod) {
                alert('Fabricante e Modelo são obrigatórios.');
                return;
            }

            const finalCom = getVal('carac-comunicacao') === 'Outra' ? getVal('carac-comunicacao-custom').trim() : getVal('carac-comunicacao');
            const finalEquip = getVal('carac-equipamento-movido') === 'Outra' ? getVal('carac-equipamento-movido-custom').trim() : getVal('carac-equipamento-movido');

            const payload = {
                id_ativo: idAtivo,
                fabricante: finalFab,
                modelo: finalMod,
                familia: finalFam,
                alimentacao: getVal('carac-alimentacao'),
                fases: getVal('carac-fases'),
                corrente_saida: getVal('carac-corrente-saida') ? parseFloat(getVal('carac-corrente-saida')) : null,
                corrente_ct: getVal('carac-corrente-ct') ? parseFloat(getVal('carac-corrente-ct')) : null,
                corrente_vt: getVal('carac-corrente-vt') ? parseFloat(getVal('carac-corrente-vt')) : null,
                potencia_kw: getVal('carac-potencia-kw') ? parseFloat(getVal('carac-potencia-kw')) : null,
                potencia_kw_ct: getVal('carac-potencia-kw-ct') ? parseFloat(getVal('carac-potencia-kw-ct')) : null,
                potencia_kw_vt: getVal('carac-potencia-kw-vt') ? parseFloat(getVal('carac-potencia-kw-vt')) : null,
                potencia_hp: getVal('carac-potencia-hp') ? parseFloat(getVal('carac-potencia-hp')) : null,
                potencia_hp_ct: getVal('carac-potencia-hp-ct') ? parseFloat(getVal('carac-potencia-hp-ct')) : null,
                potencia_hp_vt: getVal('carac-potencia-hp-vt') ? parseFloat(getVal('carac-potencia-hp-vt')) : null,
                tamanho: getVal('carac-tamanho'),
                grau_protecao: getVal('carac-grau-protecao'),
                alto_mm: getVal('carac-alto') ? parseFloat(getVal('carac-alto')) : null,
                ancho_mm: getVal('carac-ancho') ? parseFloat(getVal('carac-ancho')) : null,
                prof_mm: getVal('carac-prof') ? parseFloat(getVal('carac-prof')) : null,
                peso_kg: getVal('carac-peso') ? parseFloat(getVal('carac-peso')) : null,
                transistor_frenado: getVal('carac-transistor-frenado'),
                comunicacao: finalCom,
                equipamento_movido: finalEquip,
                valor_estimado: isAdmin && getVal('carac-valor-estimado') ? parseFloat(getVal('carac-valor-estimado')) : null
            };

            btnSalvarCaracteristicas.disabled = true;
            btnSalvarCaracteristicas.textContent = 'Salvando...';

            try {
                // Se for um modelo criado pelo usuário, envia para a tabela de modelos padrão
                if (selectedMod === 'Outra') {
                    const userStr = sessionStorage.getItem('assetcare_user');
                    const user = userStr ? JSON.parse(userStr) : {};
                    
                    await fetch('/api/onboarding/inversor-modelos', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            fabricante: finalFab,
                            modelo: finalMod,
                            familia: finalFam,
                            alimentacao: payload.alimentacao,
                            fases: payload.fases,
                            corrente_saida: payload.corrente_saida,
                            corrente_ct: payload.corrente_ct,
                            corrente_vt: payload.corrente_vt,
                            potencia_kw: payload.potencia_kw,
                            potencia_kw_ct: payload.potencia_kw_ct,
                            potencia_kw_vt: payload.potencia_kw_vt,
                            potencia_hp: payload.potencia_hp,
                            potencia_hp_ct: payload.potencia_hp_ct,
                            potencia_hp_vt: payload.potencia_hp_vt,
                            tamanho_ip20: payload.grau_protecao === 'IP20' ? payload.tamanho : null,
                            alto_ip20: payload.grau_protecao === 'IP20' ? payload.alto_mm : null,
                            ancho_ip20: payload.grau_protecao === 'IP20' ? payload.ancho_mm : null,
                            prof_ip20: payload.grau_protecao === 'IP20' ? payload.prof_mm : null,
                            peso_ip20: payload.grau_protecao === 'IP20' ? payload.peso_kg : null,
                            tamanho_ip56: payload.grau_protecao === 'IP56' ? payload.tamanho : null,
                            alto_ip56: payload.grau_protecao === 'IP56' ? payload.alto_mm : null,
                            ancho_ip56: payload.grau_protecao === 'IP56' ? payload.ancho_mm : null,
                            prof_ip56: payload.grau_protecao === 'IP56' ? payload.prof_mm : null,
                            peso_ip56: payload.grau_protecao === 'IP56' ? payload.peso_kg : null,
                            transistor_frenado: payload.transistor_frenado,
                            usuario_nome: user.nome || 'Técnico'
                        })
                    });
                }

                // Salva características do ativo
                const resp = await fetch('/api/onboarding/carac-inversor', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(payload)
                });

                if (resp.ok) {
                    alert('Características salvas com sucesso!');
                    if (payload.valor_estimado !== undefined && payload.valor_estimado !== null) {
                        if (!window.dataAtivoGlobal) window.dataAtivoGlobal = {};
                        window.dataAtivoGlobal.ativo_valor_estimado = payload.valor_estimado;
                    }
                    window.travarCamposCaracteristicas(true);
                    
                    // Render compatible items block
                    if (window.buscarEExibirAtivosCompativeis) {
                        window.buscarEExibirAtivosCompativeis(payload);
                    }
                } else {
                    const errData = await resp.json();
                    alert(errData.error || 'Erro ao salvar características.');
                }
            } catch (err) {
                console.error(err);
                alert('Erro de conexão ao salvar características.');
            } finally {
                btnSalvarCaracteristicas.disabled = false;
                btnSalvarCaracteristicas.textContent = 'Salvar Características';
            }
        });
    }

    // --- Loading specs from Database (Called from onboarding.js boot) ---
    window.carregarCaracteristicasEspecificas = function(c) {
        if (!catalogosProntos) {
            dadosPendentesCarregamento = c;
            return;
        }

        const setVal = (id, val) => {
            const el = document.getElementById(id);
            if (el) el.value = val !== null && val !== undefined ? val : '';
        };

        // Carrega fabricante
        if (c.fabricante) {
            const manufacturers = [...new Set((window.inversorModelosPadrao || []).map(x => x.fabricante))];
            if (manufacturers.includes(c.fabricante)) {
                selectFab.value = c.fabricante;
                selectFab.dispatchEvent(new Event('change'));

                // Carrega família
                if (c.familia) {
                    selectFam.value = c.familia;
                    selectFam.dispatchEvent(new Event('change'));

                    // Carrega modelo
                    if (c.modelo) {
                        const models = (window.inversorModelosPadrao || []).filter(x => x.fabricante === c.fabricante && x.familia === c.familia).map(x => x.modelo);
                        if (models.includes(c.modelo)) {
                            selectMod.value = c.modelo;
                            selectMod.dispatchEvent(new Event('change'));
                        } else {
                            selectMod.value = "Outra";
                            selectMod.dispatchEvent(new Event('change'));
                            if (inputModCustom) inputModCustom.value = c.modelo;
                            
                            lblAplicacao.style.display = 'none';
                            inputAppCustom.style.display = 'block';
                            inputAppCustom.value = "Industrial / Inversor de Frequência";
                            
                            lblCategoria.style.display = 'none';
                            inputCatCustom.style.display = 'block';
                            inputCatCustom.value = "Inversores de Frequência";
                        }
                    }
                }
            } else {
                selectFab.value = "Outra";
                selectFab.dispatchEvent(new Event('change'));
                if (inputFabCustom) inputFabCustom.value = c.fabricante;
                if (inputFamCustom) inputFamCustom.value = c.familia || '';
                if (inputModCustom) inputModCustom.value = c.modelo || '';
                
                lblAplicacao.style.display = 'none';
                inputAppCustom.style.display = 'block';
                inputAppCustom.value = "Industrial / Inversor de Frequência";
                
                lblCategoria.style.display = 'none';
                inputCatCustom.style.display = 'block';
                inputCatCustom.value = "Inversores de Frequência";
            }
        }

        // Preenche demais campos
        setVal('carac-alimentacao', c.alimentacao);
        setVal('carac-fases', c.fases);
        setVal('carac-corrente-saida', c.corrente_saida);
        setVal('carac-corrente-ct', c.corrente_ct);
        setVal('carac-corrente-vt', c.corrente_vt);
        setVal('carac-potencia-kw', c.potencia_kw);
        setVal('carac-potencia-kw-ct', c.potencia_kw_ct);
        setVal('carac-potencia-kw-vt', c.potencia_kw_vt);
        setVal('carac-potencia-hp', c.potencia_hp);
        setVal('carac-potencia-hp-ct', c.potencia_hp_ct);
        setVal('carac-potencia-hp-vt', c.potencia_hp_vt);
        
        // Grau de Proteção pode precisar ser atualizado
        const selectIP = document.getElementById('carac-grau-protecao');
        if (c.grau_protecao) {
            selectIP.value = c.grau_protecao;
        }

        setVal('carac-tamanho', c.tamanho);
        setVal('carac-alto', c.alto_mm);
        setVal('carac-ancho', c.ancho_mm);
        setVal('carac-prof', c.prof_mm);
        setVal('carac-peso', c.peso_kg);
        setVal('carac-transistor-frenado', c.transistor_frenado);

        // Comunicação
        if (c.comunicacao) {
            const defaultComs = ["Analógico", "Modbus RTU", "Modbus TCP", "Profibus DP", "Profinet", "CANopen", "DeviceNet"];
            if (defaultComs.includes(c.comunicacao)) {
                setVal('carac-comunicacao', c.comunicacao);
            } else {
                setVal('carac-comunicacao', 'Outra');
                if (inputComCustom) {
                    inputComCustom.style.display = 'block';
                    inputComCustom.value = c.comunicacao;
                }
            }
        }

        // Equipamento
        if (c.equipamento_movido) {
            const defaultEquips = ["Bomba", "Compressor", "Ventilador", "Esteira", "Rosca", "Elevador", "Misturador", "Moinho", "Redutor", "Centrífuga"];
            if (defaultEquips.includes(c.equipamento_movido)) {
                setVal('carac-equipamento-movido', c.equipamento_movido);
            } else {
                setVal('carac-equipamento-movido', 'Outra');
                if (inputEquipCustom) {
                    inputEquipCustom.style.display = 'block';
                    inputEquipCustom.value = c.equipamento_movido;
                }
            }
        }

        // Valor Estimado
        const valEstimado = window.dataAtivoGlobal && window.dataAtivoGlobal.ativo_valor_estimado !== undefined && window.dataAtivoGlobal.ativo_valor_estimado !== null
            ? window.dataAtivoGlobal.ativo_valor_estimado 
            : null;
        setVal('carac-valor-estimado', valEstimado);
        const lblVal = document.getElementById('lbl-valor-estimado');
        if (lblVal) {
            lblVal.textContent = valEstimado ? formatCurrency(valEstimado) : '—';
        }

        adjustFieldVisibility(c.familia || 'Outra');
        window.travarCamposCaracteristicas(true);

        if (window.buscarEExibirAtivosCompativeis) {
            window.buscarEExibirAtivosCompativeis(c);
        }
    };

    // --- Search strategic stock for compatible inverters ---
    window.buscarEExibirAtivosCompativeis = async function(c) {
        if (!c) return;
        const secao = document.getElementById('secao-ativos-compativeis');
        const lista = document.getElementById('ativos-compativeis-lista');
        if (!secao || !lista) return;

        try {
            const r = await fetch('/api/estoque');
            if (!r.ok) throw new Error();
            const estoque = await r.json();

            // Match based on: type (inversor/painel), brand, power (kW/HP CT or VT or General)
            const compativeis = estoque.filter(item => {
                if (!item.tipo_ativo || !(item.tipo_ativo.toLowerCase().includes('inversor') || item.tipo_ativo.toLowerCase().includes('painel'))) return false;

                const norm = val => String(val || '').replace(/\s+/g, '').toLowerCase();

                // Match fabricante
                const fabMatch = norm(c.fabricante) === norm(item.fabricante);

                // Match power (kw or hp)
                const activePowerVal = c.potencia_kw || c.potencia_kw_ct || c.potencia_kw_vt || c.potencia_hp || c.potencia_hp_ct || c.potencia_hp_vt || '';
                const potMatch = activePowerVal ? norm(activePowerVal) === norm(item.potencia_nominal) : true;

                return fabMatch && potMatch;
            });

            secao.style.display = 'block';

            // Check if any compatible stock item has a pre-filled estimated value
            const itemComValor = compativeis.find(item => item.valor_estimado !== null && item.valor_estimado > 0);
            
            const inputVal = document.getElementById('carac-valor-estimado');
            const lblVal = document.getElementById('lbl-valor-estimado');
            const containerValInfo = document.getElementById('valor-estimado-info-estoque');

            if (itemComValor) {
                if (inputVal) {
                    inputVal.value = itemComValor.valor_estimado;
                    inputVal.disabled = true;
                    inputVal.style.backgroundColor = '#f1f5f9';
                    inputVal.title = "Preço travado pelo estoque estratégico";
                }
                if (lblVal) {
                    lblVal.textContent = formatCurrency(itemComValor.valor_estimado);
                }
                if (containerValInfo) {
                    containerValInfo.textContent = `💡 Preço de referência travado pelo estoque (${itemComValor.codigo_estoque})`;
                    containerValInfo.style.display = 'block';
                }
                
                const btnQueryGemini = document.getElementById('btn-consultar-gemini');
                if (btnQueryGemini) btnQueryGemini.style.display = 'none';
            } else {
                if (containerValInfo) {
                    containerValInfo.style.display = 'none';
                }
                const btnEditar = document.getElementById('btn-editar-caracteristicas');
                const isFormLocked = btnEditar && btnEditar.style.display !== 'none';
                const btnQueryGemini = document.getElementById('btn-consultar-gemini');
                if (btnQueryGemini) btnQueryGemini.style.display = (isAdmin && !isFormLocked) ? 'inline-block' : 'none';
            }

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
                                <tr><td class="label-det">Potência Sobressalente</td><td>${item.potencia_nominal} ${item.potencia_unidade || ''}</td></tr>
                                <tr><td class="label-det">Tensão / Freq.</td><td>${item.tensao ? item.tensao + ' · ' : ''}${item.frequencia || '—'}</td></tr>
                                <tr><td class="label-det">Corrente nominal</td><td>${item.corrente_nominal ? item.corrente_nominal + ' A' : '—'}</td></tr>
                                <tr><td class="label-det">Grau de Proteção (IP)</td><td>${item.grau_protecao || '—'}</td></tr>
                                <tr><td class="label-det">Tamanho (Carcaça)</td><td>${item.carcaca || '—'}</td></tr>
                                <tr><td class="label-det">Cadastrado em</td><td>${dataCadastro}</td></tr>
                            </table>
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

    // --- Generate Specific PDF Characteristics Tables ---
    window.gerarPdfCaracteristicasEspecificas = function(doc, startY, c) {
        if (!c) return startY;
        let y = startY;

        doc.setFontSize(12);
        doc.setTextColor(15, 23, 42);
        doc.text("Características Técnicas - Inversor de Frequência", 14, y);
        y += 4;
        
        const formatVal = (val, suffix = '') => val !== null && val !== undefined && val !== '' ? val + suffix : '—';

        const linhasInversor = [
            ["Fabricante / Família / Modelo", `${formatVal(c.fabricante)} / ${formatVal(c.familia)} / ${formatVal(c.modelo)}`],
            ["Tensão de Entrada (V) / Fases", `${formatVal(c.alimentacao)} / ${formatVal(c.fases)}`],
            ["Corrente de Saída Geral", formatVal(c.corrente_saida, ' A')],
            ["Corrente CT (Par Constante)", formatVal(c.corrente_ct, ' A')],
            ["Corrente VT (Par Variável)", formatVal(c.corrente_vt, ' A')],
            ["Potência Geral (kW / HP)", `${formatVal(c.potencia_kw, ' kW')} / ${formatVal(c.potencia_hp, ' HP')}`],
            ["Potência CT (kW / HP)", `${formatVal(c.potencia_kw_ct, ' kW')} / ${formatVal(c.potencia_hp_ct, ' HP')}`],
            ["Potência VT (kW / HP)", `${formatVal(c.potencia_kw_vt, ' kW')} / ${formatVal(c.potencia_hp_vt, ' HP')}`],
            ["Tamanho (Carcaça) / Grau Proteção", `${formatVal(c.tamanho)} / ${formatVal(c.grau_protecao)}`],
            ["Dimensões (Alto x Ancho x Prof)", `${formatVal(c.alto_mm, ' mm')} x ${formatVal(c.ancho_mm, ' mm')} x ${formatVal(c.prof_mm, ' mm')}`],
            ["Peso", formatVal(c.peso_kg, ' kg')],
            ["Transistor de Frenagem", formatVal(c.transistor_frenado)],
            ["Tipo de Comunicação", formatVal(c.comunicacao)],
            ["Equipamento Acionado", formatVal(c.equipamento_movido)]
        ];

        doc.autoTable({
            startY: y,
            body: linhasInversor,
            theme: 'grid',
            styles: { fontSize: 8, cellPadding: 2 },
            columnStyles: { 0: { fontStyle: 'bold', fillColor: [241, 245, 249], width: 60 } },
            margin: { left: 14 }
        });
        
        y = doc.lastAutoTable.finalY + 10;
        return y;
    };

    // --- Consultar Preço no Gemini / Web Search Fallback ---
    const btnQueryGemini = document.getElementById('btn-consultar-gemini');
    if (btnQueryGemini) {
        btnQueryGemini.addEventListener('click', async () => {
            const getVal = id => {
                const el = document.getElementById(id);
                return el ? el.value : '';
            };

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

            if (!finalFab || !finalMod) {
                alert('Por favor, selecione ou digite o Fabricante e o Modelo antes de consultar o preço.');
                return;
            }

            const originalText = btnQueryGemini.textContent;
            btnQueryGemini.disabled = true;
            btnQueryGemini.textContent = '🔍 Consultando...';

            try {
                const url = `/api/consultar-preco-gemini?fabricante=${encodeURIComponent(finalFab)}&modelo=${encodeURIComponent(finalMod)}`;
                const r = await fetch(url);
                if (!r.ok) throw new Error();
                const data = await r.json();

                if (data.status === 'success') {
                    const confirmText = `${data.resposta}\n\nDeseja preencher o campo de valor estimado com as informações encontradas?`;
                    
                    const matches = data.resposta.match(/R\$\s*([\d\.,]+)/i) || data.resposta.match(/([\d\.,]+)\s*reais/i);
                    let prefillVal = '';
                    if (matches && matches[1]) {
                        prefillVal = matches[1].replace(/\./g, '').replace(',', '.');
                    }

                    if (confirm(`Consulta realizada com sucesso pelo Gemini!\n\n${confirmText}`)) {
                        const inputVal = document.getElementById('carac-valor-estimado');
                        if (inputVal) {
                            if (prefillVal && !isNaN(parseFloat(prefillVal))) {
                                inputVal.value = parseFloat(prefillVal);
                            } else {
                                const userVal = prompt('Insira o valor obtido na resposta (ex: 15000):', prefillVal);
                                if (userVal && !isNaN(parseFloat(userVal))) {
                                    inputVal.value = parseFloat(userVal);
                                }
                            }
                            inputVal.dispatchEvent(new Event('input'));
                        }
                    }
                } else {
                    const confirmSearch = confirm(
                        `${data.mensagem || 'Gemini não disponível.'}\n\nDeseja abrir as buscas rápidas na web (Google Shopping e Mercado Livre) em novas abas?`
                    );
                    if (confirmSearch) {
                        window.open(data.links.shopping, '_blank');
                        window.open(data.links.mercado_livre, '_blank');
                    }
                }
            } catch (err) {
                console.error(err);
                alert('Erro ao consultar preço do ativo. Verifique a conexão com o servidor.');
            } finally {
                btnQueryGemini.disabled = false;
                btnQueryGemini.textContent = originalText;
            }
        });
    }
});
