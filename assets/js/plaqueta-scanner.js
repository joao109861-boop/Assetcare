/**
 * plaqueta-scanner.js
 * Módulo de leitura de plaqueta de motor elétrico por câmera + IA (Google Gemini Vision).
 * Integrado ao onboarding-motor.html
 *
 * CONFIGURAÇÃO: Substitua GEMINI_API_KEY pela sua chave do Google AI Studio.
 * Obtenha em: https://aistudio.google.com/app/apikey
 */

(function () {
    'use strict';

    // ═══════════════════════════════════════════════════════════════
    // ⚙️ CONFIGURAÇÃO — Substitua pela sua API Key do Google Gemini
    // ═══════════════════════════════════════════════════════════════
    const GEMINI_API_KEY = 'SUA_API_KEY_AQUI';
    const GEMINI_MODEL   = 'gemini-2.0-flash';
    const GEMINI_API_URL = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent?key=${GEMINI_API_KEY}`;

    // ═══════════════════════════════════════════════════════════════
    // Mapeamento de campos: { chaveJSON → label display }
    // ═══════════════════════════════════════════════════════════════
    const CAMPO_LABELS = {
        fabricante:         'Fabricante',
        modelo:             'Modelo',
        potencia_nominal:   'Potência',
        potencia_unidade:   'Unidade Pot.',
        velocidade_nominal: 'Velocidade (rpm)',
        frequencia:         'Frequência',
        tensao:             'Tensão',
        corrente_nominal:   'Corrente (A)',
        fator_potencia:     'Fator de Pot.',
        classe_isolamento:  'Classe Isol.',
        grau_protecao:      'Grau Prot. (IP)',
        carcaca:            'Carcaça (Frame)',
        rolamento_dianteiro:'Rolamento Diant.',
        rolamento_traseiro: 'Rolamento Tras.',
    };

    // ═══════════════════════════════════════════════════════════════
    // Prompt especializado para leitura de plaqueta de motor
    // ═══════════════════════════════════════════════════════════════
    const PROMPT_PLAQUETA = `Você é um especialista em leitura de plaquetas de motores elétricos industriais.
Analise cuidadosamente a imagem desta plaqueta de motor elétrico e extraia todos os dados técnicos visíveis.

RETORNE SOMENTE um objeto JSON válido, sem markdown, sem código, sem explicações, apenas o JSON puro:

{
  "fabricante": "nome do fabricante (ex: WEG, Siemens, ABB, Toshiba, Nidec, Weg, Voith) ou null",
  "modelo": "código ou número do modelo/série ou null",
  "potencia_nominal": "apenas o valor numérico da potência (ex: 15, 7.5, 0.75) ou null",
  "potencia_unidade": "kW ou HP ou cv ou null",
  "velocidade_nominal": "apenas o valor numérico em rpm (ex: 1750, 3500, 1160) ou null",
  "frequencia": "valor com Hz (ex: 60Hz ou 50Hz) ou null",
  "tensao": "valor da tensão como escrito (ex: 220V, 380V, 220/380V, 440V) ou null",
  "corrente_nominal": "apenas o valor numérico em A (ex: 10.5, 28.3) ou null",
  "fator_potencia": "valor decimal do cosseno phi (ex: 0.85, 0.87, 0.82) ou null",
  "classe_isolamento": "apenas a letra da classe (ex: F, B, H, E) ou null",
  "grau_protecao": "IP seguido do número (ex: IP55, IP54, IP65) — use null se não estiver legível",
  "carcaca": "frame IEC ou NEMA como escrito na plaqueta (ex: 160M, 180L, 132S, 56C, 145T) ou null",
  "rolamento_dianteiro": "código completo do rolamento dianteiro/DE (ex: 6308-ZZ, 6205-2RS) ou null",
  "rolamento_traseiro": "código completo do rolamento traseiro/NDE (ex: 6206-ZZ, 6204-2RS) ou null"
}

REGRAS IMPORTANTES:
- Se um dado não estiver visível, ilegível ou ausente, use null (não invente valores)
- Para potência_nominal: extraia APENAS o número (sem unidade) — a unidade vai no campo potencia_unidade
- Para corrente_nominal: extraia apenas o número (sem "A")
- Para velocidade_nominal: extraia apenas o número (sem "rpm")
- Fator de potência pode aparecer como "cos φ", "FP", "PF" ou "cosφ"
- Rolamentos podem aparecer como "DE:" e "NDE:", "FE" e "OE", "Bearing D" e "Bearing ND"
- Se houver múltiplos valores de corrente (estrela/triângulo), anote o maior valor
- Se houver múltiplos valores de tensão (220/380V), anote exatamente como está escrito`;

    // ═══════════════════════════════════════════════════════════════
    // Estado interno do scanner
    // ═══════════════════════════════════════════════════════════════
    let _stream = null;
    let _imagemBase64 = null; // Imagem capturada (sem prefixo data:)
    let _dadosDetectados = null;

    // ═══════════════════════════════════════════════════════════════
    // Helpers UI
    // ═══════════════════════════════════════════════════════════════
    const $ = (id) => document.getElementById(id);

    function setStatus(msg, visible = true) {
        const el = $('plaqueta-status');
        const msgEl = $('plaqueta-status-msg');
        if (msgEl) msgEl.textContent = msg;
        if (el) el.classList.toggle('active', visible);
    }

    function mostrarErro(msg) {
        setStatus(msg, false);
        const statusEl = $('plaqueta-status');
        if (statusEl) {
            statusEl.style.background = 'rgba(239,68,68,0.1)';
            statusEl.style.borderColor = 'rgba(239,68,68,0.3)';
            statusEl.style.color = '#fca5a5';
            statusEl.classList.add('active');
            const spin = statusEl.querySelector('.spinner-ring');
            if (spin) spin.style.display = 'none';
            const msgEl = $('plaqueta-status-msg');
            if (msgEl) msgEl.textContent = '⚠️ ' + msg;
        }
    }

    function resetarStatusVisual() {
        const statusEl = $('plaqueta-status');
        if (statusEl) {
            statusEl.style.background = '';
            statusEl.style.borderColor = '';
            statusEl.style.color = '';
            const spin = statusEl.querySelector('.spinner-ring');
            if (spin) spin.style.display = '';
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // Abertura / Fechamento do Modal
    // ═══════════════════════════════════════════════════════════════
    function abrirModal() {
        const modal = $('modal-plaqueta-scanner');
        if (!modal) return;
        modal.style.display = 'flex';
        // force reflow para transição CSS
        modal.offsetHeight;
        modal.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function fecharModal() {
        const modal = $('modal-plaqueta-scanner');
        if (!modal) return;
        modal.classList.remove('active');
        document.body.style.overflow = '';
        pararCamera();
        resetarTudo();
        setTimeout(() => { modal.style.display = 'none'; }, 300);
    }

    // ═══════════════════════════════════════════════════════════════
    // Câmera
    // ═══════════════════════════════════════════════════════════════
    async function iniciarCamera() {
        const video = $('plaqueta-video');
        const btnIniciar = $('btn-iniciar-camera');
        const btnCapturar = $('btn-capturar-foto');
        const placeholder = $('plaqueta-placeholder');
        const frameGuide = $('plaqueta-frame-guide');

        if (!video) return;

        if (btnIniciar) {
            btnIniciar.disabled = true;
            btnIniciar.textContent = 'Iniciando...';
        }

        try {
            _stream = await navigator.mediaDevices.getUserMedia({
                video: {
                    facingMode: { ideal: 'environment' }, // câmera traseira em mobile
                    width: { ideal: 1280 },
                    height: { ideal: 720 }
                },
                audio: false
            });

            video.srcObject = _stream;
            video.style.display = 'block';
            if (placeholder) placeholder.style.display = 'none';
            if (frameGuide) frameGuide.classList.add('active');
            if (btnCapturar) btnCapturar.disabled = false;

            if (btnIniciar) {
                btnIniciar.textContent = '🔄 Trocar Câmera';
                btnIniciar.disabled = false;
                btnIniciar.onclick = trocarCamera;
            }
        } catch (err) {
            if (btnIniciar) {
                btnIniciar.textContent = 'Abrir Câmera';
                btnIniciar.disabled = false;
            }

            let msgErro = 'Não foi possível acessar a câmera.';
            if (err.name === 'NotAllowedError') {
                msgErro = 'Permissão de câmera negada. Use o upload de arquivo.';
            } else if (err.name === 'NotFoundError') {
                msgErro = 'Nenhuma câmera encontrada. Use o upload de arquivo.';
            }
            mostrarErro(msgErro);
        }
    }

    async function trocarCamera() {
        pararCamera();
        await iniciarCamera();
    }

    function pararCamera() {
        if (_stream) {
            _stream.getTracks().forEach(t => t.stop());
            _stream = null;
        }
        const video = $('plaqueta-video');
        if (video) {
            video.srcObject = null;
            video.style.display = 'none';
        }
        const frameGuide = $('plaqueta-frame-guide');
        if (frameGuide) frameGuide.classList.remove('active');
    }

    // ═══════════════════════════════════════════════════════════════
    // Captura de foto
    // ═══════════════════════════════════════════════════════════════
    function capturarFoto() {
        const video = $('plaqueta-video');
        const canvas = $('plaqueta-canvas');
        if (!video || !canvas || !video.srcObject) return;

        canvas.width = video.videoWidth || 1280;
        canvas.height = video.videoHeight || 720;

        const ctx = canvas.getContext('2d');
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        // Converte para base64 (JPEG para economizar tokens da API)
        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        _imagemBase64 = dataUrl.split(',')[1];

        // Mostra preview da imagem capturada
        mostrarPreviewImagem(dataUrl);

        // Para a câmera após captura
        pararCamera();
    }

    function carregarImagem(input) {
        if (!input.files || !input.files[0]) return;
        const file = input.files[0];

        // Valida tamanho (máx 8MB para API)
        if (file.size > 8 * 1024 * 1024) {
            mostrarErro('Imagem muito grande. Use uma foto com até 8MB.');
            return;
        }

        const reader = new FileReader();
        reader.onload = (e) => {
            const dataUrl = e.target.result;
            _imagemBase64 = dataUrl.split(',')[1];
            mostrarPreviewImagem(dataUrl);
            // Para câmera se estiver ativa
            pararCamera();
        };
        reader.readAsDataURL(file);
    }

    function mostrarPreviewImagem(dataUrl) {
        const imgPreview = $('plaqueta-img-preview');
        const placeholder = $('plaqueta-placeholder');
        const videoEl = $('plaqueta-video');
        const ctrlMain = $('plaqueta-controls-main');
        const ctrlAnalisar = $('plaqueta-controls-analisar');

        if (imgPreview) {
            imgPreview.src = dataUrl;
            imgPreview.style.display = 'block';
        }
        if (placeholder) placeholder.style.display = 'none';
        if (videoEl) videoEl.style.display = 'none';
        if (ctrlMain) ctrlMain.style.display = 'none';
        if (ctrlAnalisar) ctrlAnalisar.style.display = 'flex';

        // Esconde resultados anteriores
        const results = $('plaqueta-results');
        const actionRow = $('plaqueta-action-row');
        if (results) results.classList.remove('active');
        if (actionRow) actionRow.classList.remove('active');
        setStatus('', false);
        resetarStatusVisual();
    }

    // ═══════════════════════════════════════════════════════════════
    // Análise com IA (Google Gemini Vision)
    // ═══════════════════════════════════════════════════════════════
    async function analisarPlaqueta() {
        if (!_imagemBase64) {
            mostrarErro('Nenhuma imagem disponível para análise.');
            return;
        }

        if (GEMINI_API_KEY === 'SUA_API_KEY_AQUI' || !GEMINI_API_KEY) {
            mostrarErro('API Key do Gemini não configurada. Edite o arquivo plaqueta-scanner.js e insira sua chave.');
            return;
        }

        // UI: estado de loading
        resetarStatusVisual();
        setStatus('Enviando imagem para análise com IA...', true);

        const scanLine = $('plaqueta-scan-line');
        if (scanLine) scanLine.classList.add('active');

        const btnAnalisar = $('btn-analisar-plaqueta');
        if (btnAnalisar) {
            btnAnalisar.disabled = true;
            btnAnalisar.textContent = 'Analisando...';
        }

        const results = $('plaqueta-results');
        const actionRow = $('plaqueta-action-row');
        if (results) results.classList.remove('active');
        if (actionRow) actionRow.classList.remove('active');

        try {
            setStatus('Processando dados da plaqueta com IA...', true);

            const payload = {
                contents: [{
                    parts: [
                        {
                            text: PROMPT_PLAQUETA
                        },
                        {
                            inline_data: {
                                mime_type: 'image/jpeg',
                                data: _imagemBase64
                            }
                        }
                    ]
                }],
                generationConfig: {
                    temperature: 0.1,
                    maxOutputTokens: 1024,
                    responseMimeType: 'application/json'
                }
            };

            const response = await fetch(GEMINI_API_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });

            if (!response.ok) {
                const errBody = await response.json().catch(() => ({}));
                const errMsg = errBody?.error?.message || `Erro HTTP ${response.status}`;
                throw new Error(errMsg);
            }

            const data = await response.json();

            // Extrai o texto da resposta
            const textRaw = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';

            // Tenta parsear o JSON da resposta
            let dadosPlaqueta = null;
            try {
                // Remove possíveis backticks ou prefixo "json" se o modelo errar
                const cleaned = textRaw.replace(/^```json?\s*/i, '').replace(/```$/i, '').trim();
                dadosPlaqueta = JSON.parse(cleaned);
            } catch (parseErr) {
                throw new Error('A IA não retornou um JSON válido. Tente com uma foto mais nítida.');
            }

            _dadosDetectados = dadosPlaqueta;
            setStatus('', false);
            if (scanLine) scanLine.classList.remove('active');

            renderizarResultados(dadosPlaqueta);

        } catch (err) {
            if (scanLine) scanLine.classList.remove('active');
            console.error('[PlaquetaScanner] Erro na análise:', err);
            mostrarErro(err.message || 'Erro ao comunicar com a IA. Verifique sua conexão e a API Key.');
        } finally {
            if (btnAnalisar) {
                btnAnalisar.disabled = false;
                btnAnalisar.innerHTML = `
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
                    Analisar com IA`;
            }
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // Renderização dos resultados detectados
    // ═══════════════════════════════════════════════════════════════
    function renderizarResultados(dados) {
        const lista = $('plaqueta-field-list');
        const results = $('plaqueta-results');
        const actionRow = $('plaqueta-action-row');
        if (!lista || !results) return;

        lista.innerHTML = '';

        let totalDetectados = 0;
        const campos = Object.entries(CAMPO_LABELS);

        campos.forEach(([chave, label]) => {
            const valor = dados[chave];
            const found = valor !== null && valor !== undefined && String(valor).trim() !== '';

            if (found) totalDetectados++;

            const item = document.createElement('div');
            item.className = 'plaqueta-field-item ' + (found ? 'found' : 'not-found');
            item.innerHTML = `
                <span class="plaqueta-field-icon">${found ? '✅' : '⚪'}</span>
                <span class="plaqueta-field-name">${label}</span>
                <span class="plaqueta-field-value ${found ? '' : 'muted'}">
                    ${found ? formatarValorCampo(chave, valor) : 'Não detectado'}
                </span>
            `;
            lista.appendChild(item);
        });

        results.classList.add('active');

        // Atualiza título com contador
        const titulo = results.querySelector('.plaqueta-results-title');
        if (titulo) {
            titulo.textContent = `${totalDetectados} de ${campos.length} campos detectados na plaqueta`;
        }

        // Mostra botões de ação
        if (actionRow) actionRow.classList.add('active');

        // Se nenhum campo detectado, mostra aviso
        if (totalDetectados === 0) {
            mostrarErro('Nenhum dado reconhecido. Tente com uma foto mais próxima e bem iluminada.');
        }
    }

    function formatarValorCampo(chave, valor) {
        if (!valor) return '—';
        const v = String(valor);
        switch (chave) {
            case 'potencia_nominal':     return v + ' ' + (_dadosDetectados?.potencia_unidade || 'kW');
            case 'potencia_unidade':     return v;
            case 'velocidade_nominal':   return v + ' rpm';
            case 'corrente_nominal':     return v + ' A';
            case 'fator_potencia':       return 'cos φ = ' + v;
            case 'classe_isolamento':    return 'Classe ' + v;
            default: return v;
        }
    }

    // ═══════════════════════════════════════════════════════════════
    // Confirmar e preencher o formulário
    // ═══════════════════════════════════════════════════════════════
    function confirmarPreenchimento() {
        if (!_dadosDetectados) return;

        const d = _dadosDetectados;

        const setVal = (id, val) => {
            if (val === null || val === undefined || String(val).trim() === '') return;
            const el = document.getElementById(id);
            if (!el) return;
            el.value = String(val).trim();
            // Dispara evento change para gatilhar lógicas dependentes
            el.dispatchEvent(new Event('change', { bubbles: true }));
            // Animação visual de preenchimento
            el.style.transition = 'background-color 0.5s ease';
            el.style.backgroundColor = 'rgba(99, 102, 241, 0.08)';
            setTimeout(() => { el.style.backgroundColor = ''; }, 2000);
        };

        const setSelect = (id, val) => {
            if (val === null || val === undefined) return;
            const el = document.getElementById(id);
            if (!el || el.tagName !== 'SELECT') return;
            const v = String(val).trim();
            // Tenta encontrar uma opção compatível
            for (let opt of el.options) {
                if (opt.value === v || opt.value.toLowerCase().includes(v.toLowerCase()) || v.toLowerCase().includes(opt.value.toLowerCase())) {
                    el.value = opt.value;
                    el.dispatchEvent(new Event('change', { bubbles: true }));
                    el.style.transition = 'background-color 0.5s ease';
                    el.style.backgroundColor = 'rgba(99, 102, 241, 0.08)';
                    setTimeout(() => { el.style.backgroundColor = ''; }, 2000);
                    return true;
                }
            }
            return false; // não encontrou match
        };

        // ── Fabricante: tenta selecionar ou cria custom ──
        if (d.fabricante) {
            const selectFab = document.getElementById('carac-fabricante');
            const inputFabCustom = document.getElementById('carac-fabricante-custom');
            if (selectFab) {
                const matched = setSelect('carac-fabricante', d.fabricante);
                if (!matched && inputFabCustom) {
                    // Seleciona "Outra" e preenche o custom
                    selectFab.value = 'Outra';
                    selectFab.dispatchEvent(new Event('change', { bubbles: true }));
                    setTimeout(() => setVal('carac-fabricante-custom', d.fabricante), 50);
                }
            }
        }

        // ── Modelo: tenta selecionar ou cria custom ──
        if (d.modelo) {
            setTimeout(() => {
                const selectMod = document.getElementById('carac-modelo');
                const inputModCustom = document.getElementById('carac-modelo-custom');
                if (selectMod && selectMod.style.display !== 'none') {
                    const matched = setSelect('carac-modelo', d.modelo);
                    if (!matched && inputModCustom) {
                        selectMod.value = 'Outra';
                        selectMod.dispatchEvent(new Event('change', { bubbles: true }));
                        setTimeout(() => setVal('carac-modelo-custom', d.modelo), 50);
                    }
                } else if (inputModCustom) {
                    setVal('carac-modelo-custom', d.modelo);
                }
            }, 300);
        }

        // ── Campos elétricos ──
        setVal('carac-potencia', d.potencia_nominal);

        // Unidade de potência
        if (d.potencia_unidade) {
            const unid = String(d.potencia_unidade).toLowerCase();
            const selectUnid = document.getElementById('carac-potencia-unid');
            if (selectUnid) {
                if (unid.includes('kw')) selectUnid.value = 'kW';
                else if (unid.includes('cv') || unid.includes('hp')) selectUnid.value = 'cv';
                selectUnid.dispatchEvent(new Event('change', { bubbles: true }));
            }
        }

        // Velocidade nominal — seleciona opção mais próxima
        if (d.velocidade_nominal) {
            const rpm = parseInt(String(d.velocidade_nominal).replace(/\D/g, ''), 10);
            const selectVel = document.getElementById('carac-velocidade');
            if (selectVel && !isNaN(rpm)) {
                // Mapeamento de polos para rpm
                const rpmOptions = [
                    { val: '3600', rpm: 3600 },
                    { val: '1800', rpm: 1800 },
                    { val: '1200', rpm: 1200 }
                ];
                let closest = rpmOptions.reduce((prev, curr) =>
                    Math.abs(curr.rpm - rpm) < Math.abs(prev.rpm - rpm) ? curr : prev
                );
                selectVel.value = closest.val;
                selectVel.dispatchEvent(new Event('change', { bubbles: true }));
                selectVel.style.transition = 'background-color 0.5s ease';
                selectVel.style.backgroundColor = 'rgba(99, 102, 241, 0.08)';
                setTimeout(() => { selectVel.style.backgroundColor = ''; }, 2000);
            }
        }

        // Frequência
        if (d.frequencia) {
            const freq = String(d.frequencia).toLowerCase();
            const selectFreq = document.getElementById('carac-frequencia');
            if (selectFreq) {
                if (freq.includes('50')) selectFreq.value = '50Hz';
                else if (freq.includes('60')) selectFreq.value = '60Hz';
                selectFreq.dispatchEvent(new Event('change', { bubbles: true }));
                selectFreq.style.transition = 'background-color 0.5s ease';
                selectFreq.style.backgroundColor = 'rgba(99, 102, 241, 0.08)';
                setTimeout(() => { selectFreq.style.backgroundColor = ''; }, 2000);
            }
        }

        // Tensão
        if (d.tensao) {
            const tensao = String(d.tensao).toUpperCase().replace(/\s/g, '');
            const selectTensao = document.getElementById('carac-tensao');
            if (selectTensao) {
                const matched = setSelect('carac-tensao', tensao);
                if (!matched) {
                    // Tenta extrair o valor base
                    const vals = ['220V', '380V', '440V'];
                    for (const v of vals) {
                        if (tensao.includes(v.replace('V', ''))) {
                            selectTensao.value = v;
                            selectTensao.dispatchEvent(new Event('change', { bubbles: true }));
                            break;
                        }
                    }
                }
            }
        }

        setVal('carac-corrente', d.corrente_nominal);
        setVal('carac-fator', d.fator_potencia);

        // Classe de isolamento
        if (d.classe_isolamento) {
            const cls = String(d.classe_isolamento).trim().toUpperCase();
            const selectClasse = document.getElementById('carac-classe');
            if (selectClasse) {
                for (let opt of selectClasse.options) {
                    if (opt.value.startsWith(cls)) {
                        selectClasse.value = opt.value;
                        selectClasse.dispatchEvent(new Event('change', { bubbles: true }));
                        break;
                    }
                }
            }
        }

        // Grau de proteção (IP)
        if (d.grau_protecao) {
            const ip = String(d.grau_protecao).toUpperCase().replace(/\s/g, '');
            // Ativa o seletor Sim/Não
            const selectGrauSN = document.getElementById('carac-grau-protecao-sn');
            if (selectGrauSN) {
                selectGrauSN.value = 'Sim';
                selectGrauSN.dispatchEvent(new Event('change', { bubbles: true }));
                // Aguarda o container aparecer
                setTimeout(() => {
                    const selectIP = document.getElementById('carac-ip');
                    if (selectIP) {
                        setSelect('carac-ip', ip);
                        selectIP.style.transition = 'background-color 0.5s ease';
                        selectIP.style.backgroundColor = 'rgba(99, 102, 241, 0.08)';
                        setTimeout(() => { selectIP.style.backgroundColor = ''; }, 2000);
                    }
                }, 100);
            }
        }

        // ── Campos mecânicos ──
        setVal('carac-carcaca', d.carcaca);
        setVal('carac-rolamento-dianteiro', d.rolamento_dianteiro);
        setVal('carac-rolamento-traseiro', d.rolamento_traseiro);

        // Fecha o modal
        fecharModal();

        // Feedback visual no formulário
        setTimeout(() => {
            const secao = document.getElementById('secao-caracteristicas');
            if (secao) {
                secao.scrollIntoView({ behavior: 'smooth', block: 'start' });
                secao.style.transition = 'box-shadow 0.5s ease';
                secao.style.boxShadow = '0 0 0 3px rgba(99,102,241,0.3)';
                setTimeout(() => { secao.style.boxShadow = ''; }, 2500);
            }
        }, 400);

        // Toast de confirmação
        mostrarToast(`✅ ${Object.values(_dadosDetectados).filter(v => v !== null).length} campos preenchidos pela IA! Revise os dados antes de salvar.`);
    }

    // ═══════════════════════════════════════════════════════════════
    // Reset do estado
    // ═══════════════════════════════════════════════════════════════
    function resetarFoto() {
        _imagemBase64 = null;
        _dadosDetectados = null;

        const imgPreview = $('plaqueta-img-preview');
        const placeholder = $('plaqueta-placeholder');
        const ctrlMain = $('plaqueta-controls-main');
        const ctrlAnalisar = $('plaqueta-controls-analisar');
        const results = $('plaqueta-results');
        const actionRow = $('plaqueta-action-row');
        const fileInput = $('plaqueta-file-input');
        const btnCapturar = $('btn-capturar-foto');
        const btnIniciar = $('btn-iniciar-camera');
        const scanLine = $('plaqueta-scan-line');

        if (imgPreview) { imgPreview.src = ''; imgPreview.style.display = 'none'; }
        if (placeholder) placeholder.style.display = 'flex';
        if (ctrlMain) ctrlMain.style.display = 'flex';
        if (ctrlAnalisar) ctrlAnalisar.style.display = 'none';
        if (results) results.classList.remove('active');
        if (actionRow) actionRow.classList.remove('active');
        if (fileInput) fileInput.value = '';
        if (btnCapturar) btnCapturar.disabled = true;
        if (scanLine) scanLine.classList.remove('active');
        if (btnIniciar) {
            btnIniciar.textContent = 'Abrir Câmera';
            btnIniciar.disabled = false;
            btnIniciar.onclick = iniciarCamera;
        }

        setStatus('', false);
        resetarStatusVisual();
    }

    function resetarTudo() {
        resetarFoto();
        pararCamera();
    }

    // ═══════════════════════════════════════════════════════════════
    // Toast notification
    // ═══════════════════════════════════════════════════════════════
    function mostrarToast(msg) {
        // Remove toast anterior se existir
        const existingToast = document.getElementById('plaqueta-toast');
        if (existingToast) existingToast.remove();

        const toast = document.createElement('div');
        toast.id = 'plaqueta-toast';
        toast.style.cssText = `
            position: fixed;
            bottom: 24px;
            left: 50%;
            transform: translateX(-50%) translateY(80px);
            background: linear-gradient(135deg, #1e293b, #0f172a);
            color: #e2e8f0;
            padding: 14px 20px;
            border-radius: 10px;
            font-size: 13px;
            font-weight: 600;
            font-family: 'Montserrat', sans-serif;
            box-shadow: 0 10px 30px rgba(0,0,0,0.5);
            border: 1px solid rgba(99,102,241,0.3);
            z-index: 9999;
            transition: transform 0.4s cubic-bezier(0.34, 1.56, 0.64, 1), opacity 0.4s ease;
            opacity: 0;
            max-width: 90vw;
            text-align: center;
        `;
        toast.textContent = msg;
        document.body.appendChild(toast);

        requestAnimationFrame(() => {
            toast.style.transform = 'translateX(-50%) translateY(0)';
            toast.style.opacity = '1';
        });

        setTimeout(() => {
            toast.style.transform = 'translateX(-50%) translateY(80px)';
            toast.style.opacity = '0';
            setTimeout(() => toast.remove(), 400);
        }, 5000);
    }

    // ═══════════════════════════════════════════════════════════════
    // Inicialização e exposição pública
    // ═══════════════════════════════════════════════════════════════
    function init() {
        // Botão fechar modal
        const btnFechar = $('btn-fechar-plaqueta');
        if (btnFechar) btnFechar.addEventListener('click', fecharModal);

        // Fechar clicando fora da caixa do modal
        const modal = $('modal-plaqueta-scanner');
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) fecharModal();
            });
        }

        // Fechar com ESC
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') {
                const modalEl = $('modal-plaqueta-scanner');
                if (modalEl && modalEl.classList.contains('active')) fecharModal();
            }
        });
    }

    // API pública exposta no window
    window.plaquetaScanner = {
        iniciarCamera,
        capturarFoto,
        carregarImagem,
        analisarPlaqueta,
        confirmarPreenchimento,
        resetarFoto,
        fecharModal
    };

    // Função de abertura chamada pelo botão no HTML
    window.abrirPlaquetaScanner = function () {
        abrirModal();
    };

    // Inicializa quando o DOM estiver pronto
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }

})();
