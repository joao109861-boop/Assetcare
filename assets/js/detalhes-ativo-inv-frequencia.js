document.addEventListener('DOMContentLoaded', async () => {
    // --- Auth Guard & Config ---
    const userData = sessionStorage.getItem('assetcare_user');
    if (!userData) { window.location.href = 'login.html'; return; }
    const user = JSON.parse(userData);

    const urlParams = new URLSearchParams(window.location.search);
    const idAtivo = urlParams.get('id_ativo');
    if (!idAtivo) { alert('Ativo não identificado.'); window.location.href = 'resumo-contrato.html'; return; }

    let clienteDesc = { nome_empresa: user.nome_empresa || 'Cliente', unidade: 'Sede' };
    try {
        const cResp = await fetch('/api/clientes');
        if (cResp.ok) {
            const clientes = await cResp.json();
            const clienteAtual = clientes.find(c => c.id_cliente === user.id_cliente);
            if (clienteAtual) {
                clienteDesc.unidade = clienteAtual.unidade || 'Sede';
                clienteDesc.nome_empresa = clienteAtual.nome_empresa || 'Cliente';
            }
        }
    } catch (e) { console.warn('Não foi possível carregar as propriedades do cliente.'); }

    window.formatDate = (isoString) => {
        const d = new Date(isoString);
        return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR').slice(0, 5);
    };

    // --- Elementos UI ---
    const lblAtivo = document.getElementById('ativo-info');
    lblAtivo.textContent = `Ativo ID: ${idAtivo} | Visualização por: ${user.nome}`;
    
    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
        btnLogout.addEventListener('click', () => {
            sessionStorage.removeItem('assetcare_user');
            window.location.href = 'login.html';
        });
    }

    const containerImagens = document.getElementById('container-imagens');
    const imgCounter = document.getElementById('img-counter');
    const histContainer = document.getElementById('comentarios-historico');

    // --- Renderização Dinâmica - Slots de Imagem ---
    const buildSlotHtml = (id, src, comment = '', mediaAuthor = '', mediaDate = '') => {
        const metadataHtml = `<div class="img-metadata" style="font-size: 10px; color: #64748b; margin-top: 4px; text-align: left;">Autor: ${mediaAuthor || 'Desconhecido'} <br> Em: ${mediaDate ? window.formatDate(mediaDate) : 'Indisponível'}</div>`;
        return `
            <div class="media-slot has-content" id="slot-${id}">
                <div class="media-preview-container">
                    <img crossorigin="anonymous" src="${src}" alt="Imagem do ativo" id="preview-${id}">
                    <div class="media-actions no-print">
                        <button type="button" class="btn-media-action" onclick="abrirModal('${src}')" title="Expandir">🔍</button>
                    </div>
                </div>
                <div class="media-comment-readonly">${comment || 'Nenhuma observação.'}</div>
                ${metadataHtml}
            </div>
        `;
    };

    // --- Vídeo ---
    window.renderVideoExistente = (vidDB) => {
        const src = '' + vidDB.caminho_arquivo;
        document.getElementById('video-slot').innerHTML = `
            <div class="media-preview-container" style="height: 250px;">
                <video src="${src}" controls></video>
                <div class="media-actions no-print">
                    <button type="button" class="btn-media-action" onclick="abrirModal('${src}', true)" title="Expandir">🔍</button>
                </div>
            </div>
            <div class="media-comment-readonly" style="margin-top: 12px; margin-bottom: 8px;">${vidDB.comentario_individual || 'Nenhuma observação.'}</div>
            
            <div style="font-size: 10px; color: #64748b; text-align: left;">
                Arquivo original digital: ${vidDB.nome_usuario || 'Sistema'} <br> Em: ${vidDB.data_inclusao ? formatDate(vidDB.data_inclusao) : 'Data Indisponível'}
            </div>
        `;
    };

    // --- Modal Viewer (Lightbox) ---
    const modal = document.getElementById('media-modal');
    const modalBody = document.getElementById('modal-viewer-body');
    
    window.abrirModal = (src, isVideo = false) => {
        modalBody.innerHTML = isVideo ? `<video src="${src}" controls autoplay style="width:100%;"></video>` : `<img src="${src}">`;
        modal.classList.add('active');
    };
    document.getElementById('btn-close-modal').addEventListener('click', () => {
        modal.classList.remove('active');
        const video = modalBody.querySelector('video');
        if (video) video.pause();
    });

    // --- Monitoramento Preditivo Logic ---
    let predCharts = {}; 
    let simuladoresInterval = {}; 

    const containerPreditivo = document.getElementById('container-preditivo');
    const preditivoCounter = document.getElementById('preditivo-counter');

    const updatePreditivoCounter = () => {
        const count = containerPreditivo.querySelectorAll('.media-slot').length;
        if(preditivoCounter) preditivoCounter.textContent = `${count} Variáveis`;
    };

    const simularDadosChart = (chart, tempId) => {
        if (!chart) return;
        const tempAtual = 50 + (Math.random() * 15 - 7.5);
        
        chart.data.labels.push('');
        chart.data.datasets[0].data.push(tempAtual);
        
        if (chart.data.labels.length > 50) {
            chart.data.labels.shift();
            chart.data.datasets[0].data.shift();
        }
        chart.update('none');

        const valEl = document.getElementById(`valor-atual-${tempId}`);
        if (valEl) {
            const tipoVar = chart.data.datasets[0].label;
            const color = chart.data.datasets[0].borderColor;
            let sufixo = '';
            if (tipoVar === 'Temperatura') sufixo = '°C';
            else if (tipoVar === 'Vibração') sufixo = 'mm/s';
            else if (tipoVar === 'Corrente') sufixo = 'A';
            else if (tipoVar === 'Pressão') sufixo = 'bar';
            
            valEl.textContent = `${tempAtual.toFixed(2)} ${sufixo}`;
            valEl.style.color = color;
        }
    };

    const criarSlotPreditiva = (item) => {
        const tempId = item.id_preditiva;
        
        const div = document.createElement('div');
        div.className = 'media-slot has-content';
        div.id = `preditiva-slot-${tempId}`;
        div.style.minHeight = '240px';
        div.innerHTML = `
            <div style="width: 100%; display:flex; justify-content: space-between; align-items: center; margin-bottom: 12px; gap: 8px;">
                <strong style="font-size: 13px; color: var(--primary-color);">${item.tipo_variavel}</strong>
                <div id="valor-atual-${tempId}" style="font-weight: 700; font-size: 15px; white-space: nowrap; text-align: right;">--</div>
            </div>
            <div style="width: 100%; height: 160px; position:relative;">
                <canvas id="chart-${tempId}"></canvas>
            </div>
            
            <div style="position: relative; margin-top:12px; width: 100%;">
                <div class="media-comment-readonly" style="min-height: 40px; margin-bottom: 0;">${item.comentario || 'Nenhum detalhe de posicionamento de sensor.'}</div>
            </div>
            
            <div class="no-print" style="margin-top: 15px; padding: 12px; background: #f8fafc; border-radius: 6px; border: 1px solid #e2e8f0; display:flex; gap: 10px; align-items:flex-end; flex-wrap:wrap;">
                <div style="flex:1; min-width: 140px;">
                    <label style="font-size: 11px; font-weight: 600; color: #475569;">Início (Data/Hora)</label>
                    <input type="datetime-local" id="filtro-inicio-${tempId}" class="form-input" style="width: 100%; font-size: 12px; padding: 5px;">
                </div>
                <div style="flex:1; min-width: 140px;">
                    <label style="font-size: 11px; font-weight: 600; color: #475569;">Fim (Data/Hora)</label>
                    <input type="datetime-local" id="filtro-fim-${tempId}" class="form-input" style="width: 100%; font-size: 12px; padding: 5px;">
                </div>
                <div>
                    <button type="button" class="btn btn-primary" style="padding: 6px 12px; font-size:12px;" onclick="window.buscarFiltroMensal('${tempId}', '${item.tipo_variavel}')">Filtrar</button>
                </div>
            </div>

            <div style="margin-top: 15px; max-height: 250px; overflow-y: auto; background: white; border: 1px solid #e2e8f0; border-radius: 6px; margin-bottom:12px; width: 100%;" class="no-print" id="container-tabela-${tempId}">
                <table id="tabela-hist-${tempId}" style="width: 100%; text-align: left; border-collapse: collapse; font-size: 12px; font-family: monospace;">
                     <thead style="position: sticky; top: 0; background: #f1f5f9; z-index: 10;">
                          <tr style="border-bottom: 2px solid #cbd5e1;">
                              <th style="padding: 8px; width: 60%;">DATA/HORA</th>
                              <th style="padding: 8px;">VALOR</th>
                          </tr>
                     </thead>
                     <tbody>
                          <tr><td colspan="2" style="padding: 10px; text-align:center; color: #94a3b8;">Nenhum filtro aplicado.</td></tr>
                     </tbody>
                </table>
            </div>
        `;
        
        containerPreditivo.appendChild(div);

        const ctx = document.getElementById(`chart-${tempId}`).getContext('2d');
        const color = item.tipo_variavel === 'Temperatura' ? '#ef4444' : (item.tipo_variavel === 'Vibração' ? '#3B82F6' : '#10b981');
        predCharts[tempId] = new Chart(ctx, {
            type: 'line',
            data: { labels: Array(50).fill(''), datasets: [{ label: item.tipo_variavel, data: Array(50).fill(50), borderColor: color, tension: 0.4 }] },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: false, min: 20, max: 80 }, x: { display:false } }, animation: false, plugins:{ legend:{ display:false } } }
        });

        simuladoresInterval[tempId] = setInterval(() => { simularDadosChart(predCharts[tempId], tempId); }, 1000);
        updatePreditivoCounter();
    };

    window.buscarFiltroMensal = (tempId, tipoVar) => {
        const inputInicio = document.getElementById(`filtro-inicio-${tempId}`).value;
        const inputFim = document.getElementById(`filtro-fim-${tempId}`).value;
        
        if (!inputInicio || !inputFim) {
            alert('Confirme as duas datas do cenário.');
            return;
        }

        const dIni = new Date(inputInicio);
        const dFim = new Date(inputFim);
        let diffSecs = Math.floor((dFim - dIni) / 1000);

        if (diffSecs < 0) return alert('Data de fim inválida.');
        if (diffSecs > 10000) {
            if(!confirm(`Esta busca abrangerá ${diffSecs} segundos (registros). Pode ser grande para PDF. Continuar?`)) return;
        }

        let baseVal = 50; 
        if (tipoVar === 'Pressão') baseVal = 10;
        else if (tipoVar === 'Corrente') baseVal = 15;
        
        const tbody = document.querySelector(`#tabela-hist-${tempId} tbody`);
        tbody.innerHTML = '<tr><td colspan="2" style="text-align:center;">Carregando simulação da base...</td></tr>';
        
        setTimeout(() => {
            tbody.innerHTML = '';
            const frag = document.createDocumentFragment();

            for(let i=0; i<=diffSecs; i++) {
                const rowDate = new Date(dIni.getTime() + i * 1000);
                
                const dd = String(rowDate.getDate()).padStart(2, '0');
                const mm = String(rowDate.getMonth() + 1).padStart(2, '0');
                const yyyy = rowDate.getFullYear();
                const hh = String(rowDate.getHours()).padStart(2, '0');
                const mnt = String(rowDate.getMinutes()).padStart(2, '0');
                const ss = String(rowDate.getSeconds()).padStart(2, '0');
                const dtLog = `${dd}/${mm}/${yyyy} ${hh}:${mnt}:${ss}`;
                
                baseVal += (Math.random() * 2 - 1) * (tipoVar === 'Pressão' ? 0.4 : 0.5);
                if(baseVal < 0) baseVal = 5;

                let sufixo = '';
                if (tipoVar === 'Temperatura') sufixo = '°C';
                else if (tipoVar === 'Vibração') sufixo = 'mm/s';
                else if (tipoVar === 'Corrente') sufixo = 'A';
                else if (tipoVar === 'Pressão') sufixo = 'bar';

                const strValor = `${baseVal.toFixed(2)} ${sufixo}`;

                const tr = document.createElement('tr');
                tr.innerHTML = `<td style="padding:4px; border-bottom:1px solid #e2e8f0;">${dtLog}</td><td style="padding:4px; border-bottom:1px solid #e2e8f0; font-weight:600;">${strValor}</td>`;
                frag.appendChild(tr);
            }
            
            tbody.appendChild(frag);
        }, 100);
    };

    // --- Boot: Load Data from DB ---
    try {
        const bdResp = await fetch(`/api/onboarding/${idAtivo}`);
        if (bdResp.ok) {
            const data = await bdResp.json();
            window.dataAtivoGlobal = data;
            
            // Popular Informações Gerais
            const tagLabelGeral = document.getElementById('info-tag-label');
            const descLabelGeral = document.getElementById('info-desc-label');
            if (tagLabelGeral) tagLabelGeral.textContent = `Ativo TAG: ${data.ativo_tag || idAtivo}`;
            if (descLabelGeral) descLabelGeral.textContent = data.ativo_descricao ? `Descrição: ${data.ativo_descricao}` : 'Descrição não especificada.';

            // Render Preditivo
            if (data.ativo_preditivo === 'Sim') {
                const secaoPred = document.getElementById('secao-preditivo');
                if (secaoPred) secaoPred.style.display = 'block';
                
                if (data.preditivas && data.preditivas.length > 0) {
                    data.preditivas.forEach(p => criarSlotPreditiva(p));
                }
            }

            // Render Imagens Existing
            const imgsDB = data.midias.filter(m => m.tipo === 'imagem');
            if (imgCounter) imgCounter.textContent = `${imgsDB.length} Imagens`;
            imgsDB.forEach(img => {
                const div = document.createElement('div');
                div.innerHTML = buildSlotHtml('db-'+img.id_midia, '' + img.caminho_arquivo, img.comentario_individual, img.nome_usuario, img.data_inclusao);
                containerImagens.appendChild(div.firstElementChild);
            });

            // Render Video Existing
            const vidDB = data.midias.find(m => m.tipo === 'video');
            if (vidDB) {
                window.renderVideoExistente(vidDB);
            }

            // Render Comentarios Gerais
            if (data.comentarios.length > 0) {
                histContainer.innerHTML = '';
                data.comentarios.forEach(c => {
                    const item = document.createElement('div');
                    item.className = 'history-item';
                    item.innerHTML = `
                        <div class="history-meta">
                            <span class="history-author">${c.nome_usuario}</span>
                            <span>${formatDate(c.data_inclusao)}</span>
                        </div>
                        <div class="history-text">${c.comentario}</div>
                    `;
                    histContainer.appendChild(item);
                });
            }
        }
    } catch(e) {
        console.error("Erro ao carregar detalhes do ativo:", e);
    }
});

// --- Lógica de Geração de PDF Simplificado ---
window.gerarPdfFormal = async () => {
    try {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF('p', 'mm', 'a4');
        
        // --- Capa Corporativa ---
        const promessaLogoCliente = () => {
            return new Promise((resolve) => {
                const nomeEmpresa = window.dataAtivoGlobal?.nome_empresa;
                if (!nomeEmpresa) return resolve(null);
                
                const safeNome = nomeEmpresa.replace(/[^a-z0-9]/gi, '_').toLowerCase();
                const img = new Image();
                img.crossOrigin = 'Anonymous';
                
                img.onload = () => resolve(img);
                img.onerror = () => {
                    const imgJpg = new Image();
                    imgJpg.crossOrigin = 'Anonymous';
                    imgJpg.onload = () => resolve(imgJpg);
                    imgJpg.onerror = () => resolve(null);
                    imgJpg.src = `/DATA/clientes/${safeNome}/logo.jpg?v=${Date.now()}`;
                };
                img.src = `/DATA/clientes/${safeNome}/logo.png?v=${Date.now()}`;
            });
        };

        const promessaHeaderIhtech = () => {
            return new Promise((resolve) => {
                const img = new Image();
                img.crossOrigin = 'Anonymous';
                img.onload = () => resolve(img);
                img.onerror = () => resolve(null);
                img.src = `/assets/img/logo_ihtech.svg?v=${Date.now()}`;
            });
        };

        const [clienteLogo, ihtechLogo] = await Promise.all([promessaLogoCliente(), promessaHeaderIhtech()]);

        let ihtechLogoB64 = null;
        let ihtechLogoH = 0;
        const ihtechLogoW = 40;

        if (ihtechLogo) {
            const tCanvas = document.createElement('canvas');
            tCanvas.width = ihtechLogo.naturalWidth || ihtechLogo.width || 1962;
            tCanvas.height = ihtechLogo.naturalHeight || ihtechLogo.height || 458;
            const tCtx = tCanvas.getContext('2d');
            tCtx.drawImage(ihtechLogo, 0, 0, tCanvas.width, tCanvas.height);
            try {
                ihtechLogoB64 = tCanvas.toDataURL('image/png', 1.0);
                ihtechLogoH = (ihtechLogoW * tCanvas.height) / tCanvas.width;
            } catch (e) {
                console.warn('Erro ao processar logo da IHTECH', e);
            }
        }

        if (clienteLogo) {
            const canvasL = document.createElement('canvas');
            canvasL.width = clienteLogo.naturalWidth || clienteLogo.width || 200;
            canvasL.height = clienteLogo.naturalHeight || clienteLogo.height || 100;
            const ctxL = canvasL.getContext('2d');
            ctxL.drawImage(clienteLogo, 0, 0, canvasL.width, canvasL.height);
            try {
                const b64 = canvasL.toDataURL('image/png', 1.0);
                const maxW = 60; 
                const maxH = 30; 
                let w = maxW;
                let h = (w * canvasL.height) / canvasL.width;
                if (h > maxH) {
                    h = maxH;
                    w = (h * canvasL.width) / canvasL.height;
                }
                doc.addImage(b64, 'PNG', 105 - (w / 2), 30, w, h);
            } catch (err) {
                console.warn('Erro na conversão da logo do cliente no Canvas:', err);
            }
        }
        
        doc.setFontSize(18);
        doc.setTextColor(15, 23, 42); 
        doc.text("Laudo Técnico de Acompanhamento", 105, 90, { align: 'center' });
        
        let infoAtivoDoc = 'Ativo Desconhecido';
        if (window.dataAtivoGlobal) {
            const tag = window.dataAtivoGlobal.ativo_tag || 'Indefinido';
            const desc = window.dataAtivoGlobal.ativo_descricao || 'Sem descrição';
            infoAtivoDoc = `ATIVO - ${tag}: ${desc}`;
        }
        
        doc.setFontSize(12);
        doc.setTextColor(100, 116, 139);
        doc.text(infoAtivoDoc, 105, 110, { align: 'center' });
        
        doc.setFontSize(10);
        const dateStr = new Date().toLocaleString('pt-BR');
        doc.text(`Relatório emitido pelo cliente em ${dateStr}`, 105, 280, { align: 'center' });
        
        doc.addPage();
        let y = 20;

        // --- Características Técnicas (Inversor) ---
        if (window.dataAtivoGlobal && window.dataAtivoGlobal.caracteristicas) {
            const c = window.dataAtivoGlobal.caracteristicas;
            doc.setFontSize(14);
            doc.setTextColor(15, 23, 42);
            doc.text("Características Técnicas - Inversor de Frequência", 14, y);
            y += 6;

            const formatVal = (val, suffix = '') => val !== null && val !== undefined && val !== '' ? val + suffix : '—';
            const linhasInversor = [
                ["Fabricante / Família / Modelo", `${formatVal(c.fabricante)} / ${formatVal(c.familia)} / ${formatVal(c.modelo)}`],
                ["Tensão de Entrada (V) / Fases", `${formatVal(c.alimentacao)} / ${formatVal(c.fases)}`],
                ["Correntes (Geral / CT / VT)", `${formatVal(c.corrente_saida, ' A')} / ${formatVal(c.corrente_ct, ' A')} / ${formatVal(c.corrente_vt, ' A')}`],
                ["Potência Geral (kW / HP)", `${formatVal(c.potencia_kw, ' kW')} / ${formatVal(c.potencia_hp, ' HP')}`],
                ["Potência CT (kW / HP)", `${formatVal(c.potencia_kw_ct, ' kW')} / ${formatVal(c.potencia_hp_ct, ' HP')}`],
                ["Potência VT (kW / HP)", `${formatVal(c.potencia_kw_vt, ' kW')} / ${formatVal(c.potencia_hp_vt, ' HP')}`],
                ["Tamanho / Grau Proteção", `${formatVal(c.tamanho)} / ${formatVal(c.grau_protecao)}`],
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
            y = doc.lastAutoTable.finalY + 15;
        }
        
        // --- Dados Preditivos (Gráficos e Tabelas) ---
        const canvasList = document.querySelectorAll('canvas');
        if(canvasList.length > 0) {
            doc.setFontSize(14);
            doc.setTextColor(15, 23, 42);
            doc.text("Análise Preditiva e Dados Históricos", 14, y);
            y += 10;
            
            for(let i = 0; i < canvasList.length; i++) {
                const canvas = canvasList[i];
                const slotDom = canvas.closest('.media-slot');
                const label = slotDom ? slotDom.querySelector('strong').textContent : 'Variável Preditiva';
                
                let imgData;
                try { imgData = canvas.toDataURL('image/png'); } catch(e) { console.warn('CORS evitou a cópia do gráfico.', e); imgData = null; }
                
                if (y > 200) { doc.addPage(); y = 20; }
                
                doc.setFontSize(12);
                doc.text(`Variável Lida: ${label}`, 14, y);
                y += 5;
                if (imgData) doc.addImage(imgData, 'PNG', 14, y, 180, 80);
                y += 85;

                const tempId = canvas.id.split('-')[1];
                const tbodyRows = document.querySelectorAll(`#tabela-hist-${tempId} tbody tr`);
                if(tbodyRows.length > 0 && tbodyRows[0].textContent.indexOf('Nenhum filtro') === -1) {
                    const linhas = [];
                    tbodyRows.forEach(tr => {
                        const cols = tr.querySelectorAll('td');
                        if (cols.length === 2) {
                            linhas.push([cols[0].textContent, cols[1].textContent]);
                        }
                    });
                    
                    doc.autoTable({
                        startY: y,
                        head: [['DATA/HORA', 'VALOR']],
                        body: linhas,
                        theme: 'grid',
                        styles: { fontSize: 8, halign: 'left', cellPadding: 2, fillColor: [255, 255, 255], textColor: [51, 65, 85] },
                        headStyles: { fillColor: [59, 130, 246], textColor: [255, 255, 255], fontStyle: 'bold' },
                        margin: { left: 14 }
                    });
                    y = doc.lastAutoTable.finalY + 15;
                }
            }
        }
        
        // --- Apontamentos Gerais ---
        if(y > 250) { doc.addPage(); y = 20; }
        doc.setFontSize(14);
        doc.setTextColor(15, 23, 42);
        doc.text("Apontamentos Gerais", 14, y);
        y += 10;
        
        const historicos = document.querySelectorAll('.history-item');
        if(historicos.length === 0) {
            doc.setFontSize(10);
            doc.text("Nenhum apontamento registrado.", 14, y);
            y += 10;
        } else {
            historicos.forEach(h => {
                const histText = h.querySelector('.history-text').textContent;
                const authorText = h.querySelector('.history-meta').textContent.replace(/\n| /g, ' ').trim();
                if(y > 270) { doc.addPage(); y = 20; }
                doc.setFontSize(9);
                doc.setTextColor(100, 116, 139);
                doc.text(authorText, 14, y);
                y += 5;
                doc.setFontSize(11);
                doc.setTextColor(15, 23, 42);
                const splitTxt = doc.splitTextToSize(histText, 180);
                doc.text(splitTxt, 14, y);
                y += splitTxt.length * 5 + 10;
            });
        }

        // --- Evidências Multimídia ---
        if(y > 20) { doc.addPage(); y = 20; }
        doc.setFontSize(14);
        doc.setTextColor(15, 23, 42);
        doc.text("Evidências Fotográficas do Ativo", 14, y);
        y += 10;
        
        const imagens = document.querySelectorAll('#container-imagens .media-slot img');
        if (imagens.length === 0) {
            doc.setFontSize(10);
            doc.setTextColor(100, 116, 139);
            doc.text("Nenhuma imagem vinculada.", 14, y);
            y += 10;
        } else {
            for(let j = 0; j < imagens.length; j++) {
                const imgDom = imagens[j];
                const slotDom = imgDom.closest('.media-slot');
                let comentarioTxt = 'Nenhuma anotação vinculada à foto.';
                if(slotDom) {
                    const ta = slotDom.querySelector('.media-comment-readonly');
                    if(ta) comentarioTxt = ta.textContent.trim();
                }

                const canvasImg = document.createElement('canvas');
                canvasImg.width = imgDom.naturalWidth || imgDom.width || 800;
                canvasImg.height = imgDom.naturalHeight || imgDom.height || 600;
                const ctxImg = canvasImg.getContext('2d');
                ctxImg.drawImage(imgDom, 0, 0, canvasImg.width, canvasImg.height);
                
                let b64 = null;
                try {
                    b64 = canvasImg.toDataURL('image/jpeg', 0.8);
                } catch(err) {
                    console.warn("CORS bloqueou captura da imagem: ", err);
                }

                const imgH = (150 * canvasImg.height) / canvasImg.width;
                
                if(y + imgH + 20 > 280) { doc.addPage(); y = 20; }
                
                doc.setFontSize(10);
                doc.setTextColor(51, 65, 85);
                doc.text(`Evidência Fotográfica #${j+1}`, 14, y);
                y += 5;

                let metaTxt = '';
                if(slotDom) {
                    const metaEl = slotDom.querySelector('.img-metadata');
                    if(metaEl) {
                        metaTxt = metaEl.innerText;
                    }
                }
                if (metaTxt) {
                    doc.setFontSize(8);
                    doc.setTextColor(100, 116, 139);
                    const metaLines = doc.splitTextToSize(metaTxt.replace(/<br\s*[\/]?>/gi, '\n'), 180);
                    doc.text(metaLines, 14, y);
                    y += metaLines.length * 4 + 2;
                }
                
                if (b64) doc.addImage(b64, 'JPEG', 25, y, 150, imgH);
                else doc.text("[Imagem não pôde ser carregada localmente]", 25, y+20);
                
                y += imgH + 5;
                
                doc.setFontSize(9);
                doc.setTextColor(51, 65, 85);
                const splitCom = doc.splitTextToSize(`Observação da Foto: ${comentarioTxt || 'Nenhuma'}`, 180);
                doc.text(splitCom, 14, y);
                y += splitCom.length * 5 + 10;
            }
        }
        
        if(y > 240) { doc.addPage(); y = 20; }
        doc.setFontSize(14);
        doc.setTextColor(15, 23, 42);
        doc.text("Evidência em Vídeo Remoto", 14, y);
        y += 10;
        
        doc.setFontSize(10);
        const videoSlot = document.querySelector('#video-slot video');
        if(videoSlot) {
            let videoComTxt = 'Sem observações vinculadas ao vídeo.';
            const taV = document.querySelector('#video-slot .media-comment-readonly');
            if(taV && taV.textContent.trim()) videoComTxt = taV.textContent.trim();
            
            doc.setTextColor(220, 38, 38);
            doc.text("[EVIDÊNCIA MÓVEL DE VÍDEO ARMAZENADA DIGITALMENTE NA PLATAFORMA]", 14, y);
            y += 10;
            doc.setTextColor(100, 116, 139);
            const splitVidCom = doc.splitTextToSize(`Comentário sobre o Vídeo: ${videoComTxt}`, 180);
            doc.text(splitVidCom, 14, y);
            y += splitVidCom.length * 5 + 10;
        } else {
            doc.setTextColor(100, 116, 139);
            doc.text("Não há vídeo registrado para essa vistoria.", 14, y);
        }

        // --- Aplica Header Global em todas as páginas ---
        if (ihtechLogoB64) {
            const pageCount = doc.internal.getNumberOfPages();
            for(let i = 1; i <= pageCount; i++) {
                doc.setPage(i);
                doc.addImage(ihtechLogoB64, 'PNG', 14, 5, ihtechLogoW, ihtechLogoH);
            }
        }

        // Save
        doc.save("Laudo_Acompanhamento_Ativo.pdf");
    } catch (e) {
        console.error("Erro na geração do PDF:", e);
        alert("Ocorreu um erro ao gerar o PDF.");
    }
};
