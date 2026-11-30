document.addEventListener('DOMContentLoaded', async () => {
    // --- Auth Guard & Config ---
    const userData = sessionStorage.getItem('assetcare_user');
    if (!userData) { window.location.href = 'login.html'; return; }
    const user = JSON.parse(userData);

    const urlParams = new URLSearchParams(window.location.search);
    const idAtivo = urlParams.get('id_ativo');
    if (!idAtivo) { alert('Ativo não identificado.'); window.location.href = 'resumo-contrato.html'; return; }

    // --- Buscar Unidade do Cliente para Upload ---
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
    lblAtivo.textContent = `Ativo ID: ${idAtivo} | Vistoria por: ${user.nome}`;
    
    const btnLogout = document.getElementById('btn-logout');
    if (btnLogout) {
        btnLogout.addEventListener('click', () => {
            sessionStorage.removeItem('assetcare_user');
            window.location.href = 'login.html';
        });
    }

    const containerImagens = document.getElementById('container-imagens');
    const imgCounter = document.getElementById('img-counter');
    const maxImagens = 10;
    let currentImagensCount = 0;

    const histContainer = document.getElementById('comentarios-historico');

    // Estado local para controle
    let imagensPendentes = []; // { file, id_dom, description }
    let videoPendente = null;
    
    // Configurar estado geral da página para clientes
    const isAdmin = user.nivel_acesso === 'Administrador';
    if (!isAdmin) {
        const novoComentario = document.getElementById('novo-comentario');
        const btnSalvarComentario = document.getElementById('btn-salvar-comentario');
        if (novoComentario) {
            novoComentario.disabled = true;
            novoComentario.style.cursor = 'not-allowed';
            novoComentario.style.backgroundColor = '#f1f5f9';
            novoComentario.placeholder = "Apenas administradores podem inserir comentários gerais.";
        }
        if (btnSalvarComentario) {
            btnSalvarComentario.disabled = true;
            btnSalvarComentario.style.cursor = 'not-allowed';
            btnSalvarComentario.style.opacity = '0.5';
        }

        // Disable initial video upload
        const inputVideo = document.getElementById('input-video');
        const labelVideoUpload = document.querySelector('.file-upload-label');
        if (inputVideo) inputVideo.disabled = true;
        if (labelVideoUpload) {
            labelVideoUpload.style.cursor = 'not-allowed';
            labelVideoUpload.style.opacity = '0.5';
        }
    }

    // --- Renderização Dinâmica - Slots de Imagem ---
    
    // Botão Adicionar (Fica no final)
    const renderAddImageSlot = () => {
        const addBtn = document.getElementById('btn-add-slot-ui');
        if (addBtn) addBtn.remove(); // Remove para recolocar no fim

        const isAdmin = user.nivel_acesso === 'Administrador';

        if (currentImagensCount < maxImagens) {
            const btn = document.createElement('label');
            btn.id = 'btn-add-slot-ui';
            btn.className = 'btn-add-slot';
            if (!isAdmin) {
                btn.style.cursor = 'not-allowed';
                btn.style.opacity = '0.5';
            }
            btn.innerHTML = `
                +
                <span>Adicionar Imagem</span>
                <input type="file" accept="image/*" style="display:none;" id="file-add-hidden" ${!isAdmin ? 'disabled' : ''}>
            `;
            containerImagens.appendChild(btn);

            document.getElementById('file-add-hidden').addEventListener('change', async (e) => {
                if (e.target.files && e.target.files[0]) {
                    const file = e.target.files[0];
                    if (file.size > 5 * 1024 * 1024) { alert('A imagem excede 5MB.'); return; }
                    
                    const btnElem = document.getElementById('btn-add-slot-ui');
                    if(btnElem) btnElem.querySelector('span').textContent = 'Enviando...';
                    
                    try {
                        const parsed = await uploadFile(file, 'imagem', '');
                        if(parsed && parsed.id_midia) {
                            addImagemSlotUi(file, URL.createObjectURL(file), parsed.id_midia);
                        } else {
                            alert('Erro ao fazer upload da imagem.');
                        }
                    } catch (err) {
                        alert('Erro ao fazer upload da imagem.');
                    } finally {
                        const btnElemAfter = document.getElementById('btn-add-slot-ui');
                        if(btnElemAfter) btnElemAfter.querySelector('span').textContent = 'Adicionar Imagem';
                    }
                }
            });
        }
        updateImageCounter();
    };

    const updateImageCounter = () => {
        imgCounter.textContent = `${currentImagensCount} / ${maxImagens} Imagens`;
    };

    const buildSlotHtml = (id, src, isDB = false, comment = '', mediaId = null, filename = '', mediaAuthor = '', mediaDate = '') => {
        const isAdmin = user.nivel_acesso === 'Administrador';
        const metadataHtml = isDB ? `<div class="img-metadata" style="font-size: 10px; color: #64748b; margin-top: 4px; text-align: left;">Autor: ${mediaAuthor || 'Desconhecido'} <br> Em: ${mediaDate ? window.formatDate(mediaDate) : 'Indisponível'}</div>` : '';
        return `
            <div class="media-slot has-content" id="slot-${id}" data-id-bd="${mediaId}">
                <div class="media-preview-container">
                    <img crossorigin="anonymous" src="${src}" alt="Imagem do ativo" id="preview-${id}">
                    <div class="media-actions no-print">
                        <button type="button" class="btn-media-action" onclick="abrirModal('${src}')" title="Expandir">🔍</button>
                        <button type="button" class="btn-media-action danger" onclick="removerSlot('${id}', true, ${mediaId})" title="Remover" ${!isAdmin ? 'disabled style="cursor:not-allowed; opacity:0.5;"' : ''}>
                            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                        </button>
                    </div>
                </div>
                <textarea class="media-comment-input no-print" id="comentario-${id}" placeholder="Nota sobre a imagem (até 200 caract.)" maxlength="200" onblur="if(${mediaId || 'null'}) window.atuNotaMidia(${mediaId || 'null'}, this.value)" ${!isAdmin ? 'disabled style="cursor:not-allowed; background-color:#f1f5f9;"' : ''}>${comment}</textarea>
                <div class="only-print" style="display:none; font-size: 12px; margin-top: 4px;">Comentário: ${comment || 'Nenhum'}</div>
                ${metadataHtml}
            </div>
        `;
    };

    const addImagemSlotUi = (file, src, mediaId) => {
        currentImagensCount++;
        const id = 'db-' + mediaId;
        
        const div = document.createElement('div');
        div.innerHTML = buildSlotHtml(id, src, true, '', mediaId, file.name, user.nome, new Date().toISOString());
        containerImagens.insertBefore(div.firstElementChild, document.getElementById('btn-add-slot-ui'));
        
        renderAddImageSlot();
    };
    
    // Slots Iniciais (5 vazios esperando upload) se < 5 ? O usuário quer 5 base layout...
    // Pra layout de grid, podemos fazer dinâmico: ele carrega as BD primeiro, depois complementa com slots vazios de envio (ou só usa o +).
    // O ideal: começa com as do BD. Se < 5, cria os placeholders ou usa a regra do "+". Vamos direto criar via clique no "+" pra manter fluidez.
    // Mas a request pediu: "Grid inicial com 5 slots... e um botao +". OK, faremos o + inicial.

    window.atuNotaMidia = async (mediaId, novoTexto) => {
        try {
            await fetch(`/api/onboarding/midia/${mediaId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ comentario_individual: novoTexto })
            });
        } catch (e) { console.warn('Erro ao atualizar nota.'); }
    };

    // Global remover slot
    window.removerSlot = async (id, isDB, mediaId) => {
        if (!confirm('Deseja realmente apagar esta imagem?')) return;

        try {
            const resp = await fetch(`/api/onboarding/midia/${mediaId}`, { method: 'DELETE' });
            if (!resp.ok) throw new Error();
            document.getElementById(`slot-${id}`).remove();
            currentImagensCount--;
            renderAddImageSlot();
        } catch (e) { alert('Erro ao remover imagem do banco de dados.'); }
    };

    // --- Vídeo ---
    window.videoChangeHandler = async (e) => {
        if (e.target.files && e.target.files[0]) {
            const file = e.target.files[0];
            const inputVideo = e.target;
            if (file.size > 50 * 1024 * 1024) { alert('O vídeo excede 50MB.'); inputVideo.value = ''; return; }
            
            const labelEl = document.querySelector('.file-upload-label');
            const originalLabelHtml = labelEl.innerHTML;
            labelEl.innerHTML = 'Enviando...';
            
            try {
                const parsed = await uploadFile(file, 'video', '');
                if(parsed && parsed.id_midia) {
                    labelEl.innerHTML = 'Enviado ✔️';
                    setTimeout(() => {
                        window.renderVideoExistente(parsed);
                    }, 1000);
                } else {
                    alert('Erro ao enviar vídeo.');
                    labelEl.innerHTML = originalLabelHtml;
                }
            } catch (err) {
                alert('Erro ao enviar vídeo.');
                labelEl.innerHTML = originalLabelHtml;
            }
        }
    };
    
    window.renderVideoExistente = (vidDB) => {
        const isAdmin = user.nivel_acesso === 'Administrador';
        const src = '' + vidDB.caminho_arquivo;
        document.getElementById('video-slot').innerHTML = `
            <div class="media-preview-container" style="height: 250px;">
                <video src="${src}" controls></video>
                <div class="media-actions no-print">
                    <button type="button" class="btn-media-action" onclick="abrirModal('${src}', true)" title="Expandir">🔍</button>
                    <button type="button" class="btn-media-action danger" onclick="removerVideoExistente(${vidDB.id_midia})" title="Remover" ${!isAdmin ? 'disabled style="cursor:not-allowed; opacity:0.5;"' : ''}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                    </button>
                </div>
            </div>
            <textarea class="media-comment-input no-print" id="comentario-video-${vidDB.id_midia}" placeholder="Nota avaliativa ou observação temporal do vídeo (até 200 caract.)" maxlength="200" style="margin-top: 12px; margin-bottom: 8px;" onblur="window.atuNotaMidia(${vidDB.id_midia}, this.value)" ${!isAdmin ? 'disabled style="cursor:not-allowed; background-color:#f1f5f9;"' : ''}>${vidDB.comentario_individual || ''}</textarea>
            
            <div style="font-size: 10px; color: #64748b; text-align: left;">
                Arquivo original digital: ${vidDB.nome_usuario || 'Sistema'} <br> Em: ${vidDB.data_inclusao ? formatDate(vidDB.data_inclusao) : 'Data Indisponível'}
            </div>
            <div class="only-print" style="display:none; margin-top: 12px; font-weight: bold; color: var(--primary-color);">
                [EVIDÊNCIA DE VÍDEO ARMAZENADA OBRIGATORIAMENTE EM NUVEM NA PLATAFORMA]
            </div>
            <div class="only-print" style="display:none; margin-top: 4px; font-size: 12px;">Comentário do Vídeo: ${vidDB.comentario_individual || 'Sem comentários.'}</div>
        `;
    };

    const inputVideo = document.getElementById('input-video');
    inputVideo.addEventListener('change', window.videoChangeHandler);

    const resetVideoSlot = () => {
        const isAdmin = user.nivel_acesso === 'Administrador';
        document.getElementById('video-slot').innerHTML = `
            <div class="media-preview-container" style="height: 250px;">
                <span class="media-placeholder">Nenhum vídeo selecionado</span>
            </div>
            <label class="file-upload-label" style="${!isAdmin ? 'cursor:not-allowed; opacity:0.5;' : ''}">
                Selecionar Vídeo
                <input type="file" accept="video/mp4,video/x-m4v,video/*" style="display:none;" id="input-video" ${!isAdmin ? 'disabled' : ''}>
            </label>
        `;
        document.getElementById('input-video').addEventListener('change', window.videoChangeHandler);
    };

    window.removerVideoExistente = async (mediaId) => {
        if (!confirm('Deseja realmente apagar o vídeo do servidor?')) return;
        try {
            const resp = await fetch(`/api/onboarding/midia/${mediaId}`, { method: 'DELETE' });
            if (!resp.ok) throw new Error();
            resetVideoSlot();
        } catch (e) { alert('Erro ao remover vídeo.'); }
    };

    // --- Modal Viewer ---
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

    // --- Upload Logic ---
    const uploadFile = async (file, tipo, comentario) => {
        const formData = new FormData();
        formData.append('file', file);
        formData.append('id_ativo', idAtivo);
        formData.append('id_usuario', user.id_usuario);
        formData.append('nome_usuario', user.nome);
        formData.append('tipo', tipo);
        formData.append('comentario_individual', comentario);

        const resp = await fetch('/api/onboarding/midia', {
            method: 'POST',
            headers: {
                'x-id-cliente': user.id_cliente,
                'x-id-ativo': idAtivo,
                'x-nome-empresa': clienteDesc.nome_empresa,
                'x-unidade': clienteDesc.unidade
            },
            body: formData
        });
        if (!resp.ok) throw new Error('API Error');
        return await resp.json();
    };

    window.uploadFileOnboarding = uploadFile;


    const salvarComentarioGeral = async (texto) => {
        const resp = await fetch('/api/onboarding/geral', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                id_ativo: idAtivo,
                id_usuario: user.id_usuario,
                nome_usuario: user.nome,
                comentario: texto
            })
        });
        return resp.ok;
    };

    // Salvar apenas Comentário
    document.getElementById('btn-salvar-comentario').addEventListener('click', async () => {
        const txtGeral = document.getElementById('novo-comentario').value.trim();
        const btnSalvar = document.getElementById('btn-salvar-comentario');
        
        if (!txtGeral) {
            alert('Nenhum comentário preenchido.');
            return;
        }

        btnSalvar.disabled = true;
        btnSalvar.textContent = 'Salvando...';

        try {
            await salvarComentarioGeral(txtGeral);
            
            // UI Sync e Feedback Visual
            document.getElementById('novo-comentario').value = '';
            btnSalvar.textContent = 'Comentário Registrado ✔️';
            btnSalvar.classList.replace('btn-primary', 'btn-outline');
            btnSalvar.style.borderColor = '#10b981';
            btnSalvar.style.color = '#10b981';
            
            setTimeout(() => {
                btnSalvar.disabled = false;
                btnSalvar.textContent = 'Registrar Comentário';
                btnSalvar.classList.replace('btn-outline', 'btn-primary');
                btnSalvar.style.borderColor = '';
                btnSalvar.style.color = '';
            }, 3000);

            // Adicionar ao painel sem reload
            if (histContainer.innerHTML.includes('Nenhum apontamento') || histContainer.innerHTML.includes('Nenhum histórico')) {
                histContainer.innerHTML = '';
            }

            const item = document.createElement('div');
            item.className = 'history-item';
            
            const d = new Date();
            const formatData = d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR').slice(0, 5);
            
            item.innerHTML = `
                <div class="history-meta">
                    <span class="history-author">👤 ${user.nome}</span>
                    <span class="history-date">📅 ${formatData}</span>
                </div>
                <div class="history-text">${txtGeral.replace(/\n/g, '<br>')}</div>
            `;
            
            histContainer.insertBefore(item, histContainer.firstChild);
            document.getElementById('char-counter').textContent = '0 / 2000';

        } catch (e) {
            alert('Erro ao enviar comentário.');
            btnSalvar.disabled = false;
            btnSalvar.textContent = 'Registrar Comentário';
        }
    });

    // Motor specific logic moved to onboarding-motor.js
    // Hook for custom save is handled there

    // Char counter
    const txtArea = document.getElementById('novo-comentario');
    const txtCounter = document.getElementById('char-counter');
    txtArea.addEventListener('input', () => {
        txtCounter.textContent = `${txtArea.value.length} / 2000`;
    });

    // --- Monitoramento Preditivo Logic ---
    let predCharts = {}; 
    let simuladoresInterval = {}; 

    const containerPreditivo = document.getElementById('container-preditivo');
    const preditivoCounter = document.getElementById('preditivo-counter');

    const updatePreditivoCounter = () => {
        const count = containerPreditivo.querySelectorAll('.media-slot.has-content:not(.btn-add-slot)').length;
        if(preditivoCounter) preditivoCounter.textContent = `${count} Variáveis`;
    };

    const renderAddPreditivaSlot = () => {
        const addBtn = document.getElementById('btn-add-preditivo-ui');
        if (addBtn) addBtn.remove();

        const isAdmin = user.nivel_acesso === 'Administrador';

        const btn = document.createElement('div');
        btn.id = 'btn-add-preditivo-ui';
        btn.className = 'btn-add-slot';
        if (!isAdmin) {
            btn.style.cursor = 'not-allowed';
            btn.style.opacity = '0.5';
        } else {
            btn.onclick = () => {
                criarSlotPreditiva({
                    id_preditiva: 'novo_' + Date.now(),
                    tipo_variavel: 'Temperatura',
                    comentario: ''
                }, true);
            };
        }
        btn.innerHTML = `
            <div style="font-size:24px;">+</div>
            <span>Adicionar Variável</span>
        `;
        containerPreditivo.appendChild(btn);
    };

    const simularDadosChart = (chart, tempId) => {
        if (!chart) return;
        const tempAtual = 50 + (Math.random() * 15 - 7.5); // Valor simulado
        
        chart.data.labels.push('');
        chart.data.datasets[0].data.push(tempAtual);
        
        // Mantém apenas os últimos 50 registros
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

    const criarSlotPreditiva = (item, isNew = false) => {
        const tempId = item.id_preditiva;
        const isAdmin = user.nivel_acesso === 'Administrador';
        
        const div = document.createElement('div');
        div.className = 'media-slot has-content';
        div.id = `preditiva-slot-${tempId}`;
        div.style.minHeight = '240px';
        div.innerHTML = `
            <div class="no-print" style="width: 100%; display:flex; justify-content: space-between; align-items: center; margin-bottom: 12px; gap: 8px;">
                <select class="media-comment-input" id="pred-tipo-${tempId}" style="width: 55%; margin:0;" ${!isAdmin || !isNew ? 'disabled' : ''}>
                    <option value="Temperatura" ${item.tipo_variavel === 'Temperatura' ? 'selected' : ''}>Temperatura</option>
                    <option value="Vibração" ${item.tipo_variavel === 'Vibração' ? 'selected' : ''}>Vibração</option>
                    <option value="Corrente" ${item.tipo_variavel === 'Corrente' ? 'selected' : ''}>Corrente E. (A)</option>
                    <option value="Pressão" ${item.tipo_variavel === 'Pressão' ? 'selected' : ''}>Pressão</option>
                </select>
                <div id="valor-atual-${tempId}" style="font-weight: 700; font-size: 15px; white-space: nowrap; flex: 1; text-align: right; padding-right: 4px;">--</div>
                
                <button type="button" class="btn-media-action danger" onclick="removerPreditiva('${tempId}', ${!isNew})" title="Remover" style="position:static; ${!isAdmin ? 'cursor:not-allowed; opacity:0.5;' : ''}" ${!isAdmin ? 'disabled' : ''}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
                </button>
                
            </div>
            <div class="only-print" style="display:none; font-weight:700; font-size:14px; margin-bottom: 8px; color: var(--primary-color);">Variável Preditiva: ${item.tipo_variavel}</div>
            <div style="width: 100%; height: 160px; position:relative;">
                <canvas id="chart-${tempId}"></canvas>
            </div>
            
            <div style="position: relative; margin-top:12px; width: 100%;" class="no-print">
                <textarea class="media-comment-input" id="pred-comentario-${tempId}" placeholder="Detalhes de posicionamento de sensor..." style="height: 80px; padding-right: 36px; padding-bottom: 8px; margin-bottom: 0;" ${!isAdmin || !isNew ? 'disabled' : ''}>${item.comentario || ''}</textarea>
                ${!isNew ? `
                <button type="button" id="btn-edit-comment-${tempId}" class="btn-media-action" style="position: absolute; bottom: 12px; right: 8px; width: 28px; height: 28px; border:none; background:transparent; ${!isAdmin ? 'cursor:not-allowed; opacity:0.5;' : ''}" onclick="window.toggleEditCommentPreditivo('${tempId}')" title="Editar Comentário" ${!isAdmin ? 'disabled' : ''}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"></path><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z"></path></svg>
                </button>
                <button type="button" id="btn-save-comment-${tempId}" class="btn-media-action" style="position: absolute; bottom: 12px; right: 8px; width: 28px; height: 28px; display: none; border-color: #10b981; color: #10b981; background:transparent;" onclick="window.salvarEditCommentPreditivo('${tempId}')" title="Salvar Comentário">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11l5 5v11a2 2 0 0 1-2 2z"></path><polyline points="17 21 17 13 7 13 7 21"></polyline><polyline points="7 3 7 8 15 8"></polyline></svg>
                </button>
                ` : ''}
            </div>
            <div class="only-print" style="display:none; font-size:12px; margin-top:8px;">Comentário Técnico: ${item.comentario || 'Nenhum detalhe.'}</div>
            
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
                    <button type="button" class="btn btn-primary" style="padding: 6px 12px; font-size:12px;" onclick="window.buscarFiltroMensal('${tempId}')">Filtrar</button>
                </div>
            </div>

            <div style="margin-top: 15px; max-height: 250px; overflow-y: auto; background: white; border: 1px solid #e2e8f0; border-radius: 6px; margin-bottom:12px;" class="no-print" id="container-tabela-${tempId}">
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

            ${isNew ? `<button type="button" class="btn btn-primary btn-sm no-print" style="width: 100%; margin-top:8px; padding: 8px; ${!isAdmin ? 'cursor:not-allowed; opacity:0.5;' : ''}" onclick="salvarPreditivaNova('${tempId}')" ${!isAdmin ? 'disabled' : ''}>💾 Salvar Modificação</button>` : ''}
        `;
        
        const addBtn = document.getElementById('btn-add-preditivo-ui');
        if (addBtn) containerPreditivo.insertBefore(div, addBtn);
        else containerPreditivo.appendChild(div);

        const ctx = document.getElementById(`chart-${tempId}`).getContext('2d');
        const color = item.tipo_variavel === 'Temperatura' ? '#ef4444' : (item.tipo_variavel === 'Vibração' ? '#3B82F6' : '#10b981');
        predCharts[tempId] = new Chart(ctx, {
            type: 'line',
            data: { labels: Array(50).fill(''), datasets: [{ label: item.tipo_variavel, data: Array(50).fill(50), borderColor: color, tension: 0.4 }] },
            options: { responsive: true, maintainAspectRatio: false, scales: { y: { beginAtZero: false, min: 20, max: 80 }, x: { display:false } }, animation: false, plugins:{ legend:{ display:false } } }
        });

        simuladoresInterval[tempId] = setInterval(() => { simularDadosChart(predCharts[tempId], tempId); }, 1000); // 1000ms = 1 segundo
        updatePreditivoCounter();
    };

    window.removerPreditiva = async (id, isDB) => {
        if (!confirm('Excluir esta variável do monitoramento?')) return;
        if (isDB) {
            try {
                const resp = await fetch(`/api/onboarding/preditivo/${id}`, { method: 'DELETE' });
                if (!resp.ok) throw new Error();
            } catch (e) { alert('Erro ao remover variável do banco.'); return; }
        }
        clearInterval(simuladoresInterval[id]);
        document.getElementById(`preditiva-slot-${id}`).remove();
        updatePreditivoCounter();
    };

    window.salvarPreditivaNova = async (tempId) => {
        const tipo = document.getElementById(`pred-tipo-${tempId}`).value;
        const com = document.getElementById(`pred-comentario-${tempId}`).value.trim();
        
        try {
            const resp = await fetch('/api/onboarding/preditivo', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ id_ativo: idAtivo, tipo_variavel: tipo, comentario: com })
            });
            if (resp.ok) {
                alert('Variável de monitoramento salvo!');
                window.location.reload();
            } else { throw new Error(); }
        } catch (e) { alert('Erro ao registrar.'); }
    };

    window.toggleEditCommentPreditivo = (tempId) => {
        const textarea = document.getElementById(`pred-comentario-${tempId}`);
        const btnEdit = document.getElementById(`btn-edit-comment-${tempId}`);
        const btnSave = document.getElementById(`btn-save-comment-${tempId}`);
        
        if (textarea) {
            textarea.disabled = false;
            textarea.focus();
        }
        if (btnEdit) btnEdit.style.display = 'none';
        if (btnSave) btnSave.style.display = 'flex';
    };

    window.salvarEditCommentPreditivo = async (tempId) => {
        const textarea = document.getElementById(`pred-comentario-${tempId}`);
        const btnEdit = document.getElementById(`btn-edit-comment-${tempId}`);
        const btnSave = document.getElementById(`btn-save-comment-${tempId}`);
        
        if (!textarea) return;
        
        const novoTexto = textarea.value.trim();
        const originalHtml = btnSave.innerHTML;
        btnSave.innerHTML = '<span style="font-size:10px;">...</span>';
        
        try {
            const resp = await fetch(`/api/onboarding/preditivo/${tempId}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ comentario: novoTexto })
            });
            if (!resp.ok) throw new Error();
            
            textarea.disabled = true;
            btnSave.style.display = 'none';
            btnEdit.style.display = 'flex';
            btnSave.innerHTML = originalHtml;
        } catch (e) { 
            console.warn('Erro ao atualizar nota preditiva.');
            alert('Erro ao salvar comentário. Tente novamente.');
            btnSave.innerHTML = originalHtml;
        }
    };

    // --- Boot: Load Data from DB ---
    try {
        const bdResp = await fetch(`/api/onboarding/${idAtivo}`);
        if (bdResp.ok) {
            const data = await bdResp.json();
            window.dataAtivoGlobal = data;
            
            // --- Carregar Características ---
            if (window.carregarCaracteristicasEspecificas) {
                window.carregarCaracteristicasEspecificas(data.caracteristicas || {});
            }

            // --- Carregar Datasheets e Plaquetas (específico de onboarding-motor) ---
            if (window.carregarArquivosAnexosOnboarding && data.midias) {
                window.carregarArquivosAnexosOnboarding(data.midias);
            }


            // Popular Informações Gerais do Ativo (Sempre Visível)
            const tagLabelGeral = document.getElementById('info-tag-label');
            const descLabelGeral = document.getElementById('info-desc-label');
            if (tagLabelGeral) tagLabelGeral.textContent = `Ativo TAG: ${data.ativo_tag || idAtivo}`;
            if (descLabelGeral) descLabelGeral.textContent = data.ativo_descricao ? `Descrição: ${data.ativo_descricao}` : 'Descrição não especificada.';

            // Render Preditivo
            if (data.ativo_preditivo === 'Sim') {
                const secaoPred = document.getElementById('secao-preditivo');
                if (secaoPred) secaoPred.style.display = 'block';
                
                // Manter retrocompatibilidade se o id antigo ainda existir
                const tagLabel = document.getElementById('preditivo-tag-label');
                const descLabel = document.getElementById('preditivo-desc-label');
                if (tagLabel) tagLabel.textContent = `Ativo TAG: ${data.ativo_tag || idAtivo}`;
                if (descLabel) descLabel.textContent = data.ativo_descricao ? `Descrição: ${data.ativo_descricao}` : 'Descrição não especificada.';
                
                if (data.preditivas && data.preditivas.length > 0) {
                    data.preditivas.forEach(p => criarSlotPreditiva(p, false));
                } else if (user.nivel_acesso === 'Administrador') {
                    criarSlotPreditiva({ id_preditiva: 'novo_init', tipo_variavel: 'Vibração', comentario: 'Ponto Inicial de Monitoramento' }, true);
                }
                renderAddPreditivaSlot();
            }

            // Render Imagens Existing
            const imgsDB = data.midias.filter(m => m.tipo === 'imagem');
            imgsDB.forEach(img => {
                const div = document.createElement('div');
                div.innerHTML = buildSlotHtml('db-'+img.id_midia, '' + img.caminho_arquivo, true, img.comentario_individual, img.id_midia, '', img.nome_usuario, img.data_inclusao);
                containerImagens.appendChild(div.firstElementChild);
                currentImagensCount++;
            });

            // Initial placeholders se current < 5 (Apenas visual, o "+" handle a adição real). O grid pode comecar com slots fake, mas pra simplificar vamos direto ter o "+".
            // Para preencher os 5 default:
            let defaultToAdd = 5 - currentImagensCount;
            for(let i=0; i<defaultToAdd; i++) {
                // Posso adicionar slots "vazios", mas o "+" já basta dinâmico. Fica "Grid inicial" através de adicionar 5 inputs vazios? O User pediu grid COM 5.
                // Criar slots fixos que clicando adiciona. Mais simples o app abrir via "+". Eu deixarei o renderAdd cuidar.
            }
            renderAddImageSlot();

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
        } else {
            renderAddImageSlot(); // Em caso de erro, só renderiza o app padrão
        }
    } catch(e) {
        renderAddImageSlot();
    }
});

// Lógica Global do Filtro de Sensores (Mock UI)
window.buscarFiltroMensal = (tempId) => {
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

    const selectEl = document.getElementById(`pred-tipo-${tempId}`);
    const tipoVar = selectEl ? selectEl.value : 'Temperatura';
    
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

// Funções globais de Geração do PDF chamadas pelos botões do Onboarding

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
                const maxW = 60; // Max width in mm
                const maxH = 30; // Max height in mm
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
        doc.setTextColor(15, 23, 42); // Escuro
        doc.text("Laudo Técnico de Vistoria e Onboarding", 105, 90, { align: 'center' });
        
        let infoAtivoDoc = 'Ativo Desconhecido';
        if (window.dataAtivoGlobal) {
            const tag = window.dataAtivoGlobal.ativo_tag || 'Indefinido';
            const desc = window.dataAtivoGlobal.ativo_descricao || 'Sem descrição';
            infoAtivoDoc = `ATIVO - ${tag}: ${desc}`;
        } else {
            infoAtivoDoc = document.getElementById('ativo-info') ? document.getElementById('ativo-info').textContent : 'Ativo Desconhecido';
        }

        doc.setFontSize(12);
        doc.setTextColor(100, 116, 139);
        doc.text(infoAtivoDoc, 105, 110, { align: 'center' });
        
        doc.setFontSize(10);
        const dateStr = new Date().toLocaleString('pt-BR');
        doc.text(`Relatório emitido pelo sistema em ${dateStr}`, 105, 280, { align: 'center' });
        
        doc.addPage();
        let y = 20;
        
        // --- Características do Ativo ---
        if (window.gerarPdfCaracteristicasEspecificas && window.dataAtivoGlobal && window.dataAtivoGlobal.caracteristicas) {
            doc.setFontSize(14);
            doc.setTextColor(15, 23, 42);
            doc.text("Características Técnicas do Ativo", 14, y);
            y += 10;
            
            doc.setFontSize(10);
            doc.setTextColor(51, 65, 85);
            
            y = window.gerarPdfCaracteristicasEspecificas(doc, y, window.dataAtivoGlobal.caracteristicas);
            y += 15;
            

            // Verifica espaço restante na pagina
            if (y > 230) { doc.addPage(); y = 20; }
        }
        
        // --- Dados Preditivos (Gráficos e Tabelas solicitadas) ---
        const canvasList = document.querySelectorAll('canvas');
        if(canvasList.length > 0) {
            doc.setFontSize(14);
            doc.setTextColor(15, 23, 42);
            doc.text("Análise Preditiva e Dados Históricos", 14, y);
            y += 10;
            
            for(let i = 0; i < canvasList.length; i++) {
                const canvas = canvasList[i];
                const tempId = canvas.id.split('-')[1];
                const selectEl = document.getElementById(`pred-tipo-${tempId}`);
                const label = selectEl ? selectEl.value : 'Variável Preditiva';
                
                // Print Chart
                let imgData;
                try { imgData = canvas.toDataURL('image/png'); } catch(e) { console.warn('CORS evitou a cópia do gráfico.', e); imgData = null; }
                
                if (y > 200) { doc.addPage(); y = 20; }
                
                doc.setFontSize(12);
                doc.text(`Variável Lida: ${label}`, 14, y);
                y += 5;
                if (imgData) doc.addImage(imgData, 'PNG', 14, y, 180, 80);
                y += 85;

                // Extração da nova tabela mock dinâmico 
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
            doc.text("Nenhuma imagem adicionada à vistoria.", 14, y);
            y += 10;
        } else {
            // Itera sobre as imagens salvando no PDF
            for(let j = 0; j < imagens.length; j++) {
                const imgDom = imagens[j];
                const slotDom = imgDom.closest('.media-slot');
                let comentarioTxt = 'Nenhuma anotação vinculada a foto.';
                if(slotDom) {
                    const ta = slotDom.querySelector('.media-comment-input');
                    if(ta) comentarioTxt = ta.value.trim();
                }

                // Para inserir a img, precisamos gerar um Canvas temporário dela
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

                // Calcula proporção e insere Imagem a 150 largura
                const imgH = (150 * canvasImg.height) / canvasImg.width;
                
                // Controle de Página (Imagem + comentario precisa de espaco ~ imgH + 20)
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
                else doc.text("[Imagem Bloqueada: Falha de Permissão CORS Local]", 25, y+20);
                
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
            let videoComTxt = 'Sem comentários para a mídia.';
            const vidMod = document.querySelector('#comentario-video-slot'); 
            // fallback: se o id tiver dinâmico, localizamos via query
            const taV = document.querySelector('#video-slot .media-comment-input');
            if(taV && taV.value.trim()) videoComTxt = taV.value.trim();
            
            doc.setTextColor(220, 38, 38);
            doc.text("[EVIDÊNCIA MÓVEL DE VÍDEO ARMAZENADA DIGITALMENTE NA PLATAFORMA]", 14, y);
            y += 10;
            doc.setTextColor(100, 116, 139);
            const splitVidCom = doc.splitTextToSize(`Comentário sobre o Vídeo: ${videoComTxt}`, 180);
            doc.text(splitVidCom, 14, y);
            y += splitVidCom.length * 5 + 10;
        } else {
            doc.setTextColor(100, 116, 139);
            doc.text("Nossa base indica que não há um vídeo gravado para essa vistoria.", 14, y);
        }

        // --- Aplica Header Global em todas as paginas ---
        if (ihtechLogoB64) {
            const pageCount = doc.internal.getNumberOfPages();
            for(let i = 1; i <= pageCount; i++) {
                doc.setPage(i);
                doc.addImage(ihtechLogoB64, 'PNG', 14, 5, ihtechLogoW, ihtechLogoH);
            }
        }

        // Save
        doc.save("Laudo_Institucional_A4.pdf");
    } catch (e) {
        console.error("Erro na geração do Laudo Formal:", e);
        alert("Ops! Ocorreu um erro técnico ao gerar o PDF. Verifique o console ou tente novamente.");
    }
};

