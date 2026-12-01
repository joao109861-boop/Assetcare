// Módulo compartilhado para Aprovação por E-mail, SMTP Exclusivo de Contratos,
// Rastreio Imutável (REV00, REV01...) e Cancelamento Administrativo.

(function () {
    const LABELS_ACAO = {
        SOLICITACAO_ENVIADA: 'Solicitação Enviada',
        APROVADO: 'Aprovado pelo Cliente',
        ASSINADO: 'Assinado e Ativado',
        REVISAO_SOLICITADA: 'Revisão Solicitada',
        CANCELADO: 'Contrato Cancelado (Admin)'
    };

    const COR_ACAO = {
        SOLICITACAO_ENVIADA: '#2563eb',
        APROVADO: '#0284c7',
        ASSINADO: '#059669',
        REVISAO_SOLICITADA: '#d97706',
        CANCELADO: '#64748b'
    };

    function formatDateTime(iso) {
        if (!iso) return '—';
        try { return new Date(iso).toLocaleString('pt-BR'); } catch (_) { return iso; }
    }

    function escapeHtml(str) {
        return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    }

    function getUsuarioLogado() {
        try { return JSON.parse(sessionStorage.getItem('assetcare_user') || sessionStorage.getItem('user_assetcare') || '{}'); } catch (_) { return {}; }
    }

    function injetarEstilosEModais() {
        if (document.getElementById('ac-contratos-aprovacao-styles')) return;

        const style = document.createElement('style');
        style.id = 'ac-contratos-aprovacao-styles';
        style.textContent = `
            .badge-aprovado { background-color: #0284c7; }
            .badge-cancelado { background-color: #64748b; }
            .badge-rev-chip {
                display: inline-block;
                background: #e0f2fe;
                color: #0369a1;
                font-size: 11px;
                font-weight: 700;
                padding: 2px 8px;
                border-radius: 999px;
                margin-left: 6px;
                vertical-align: middle;
            }
            .tr-historico-contrato td {
                background: #f8fafc !important;
                padding: 0 !important;
                border-bottom: 2px solid #e2e8f0 !important;
            }
            .historico-box {
                padding: 14px 20px;
                border-top: 1px dashed #cbd5e1;
            }
            .historico-header {
                display: flex;
                justify-content: space-between;
                align-items: center;
                flex-wrap: wrap;
                gap: 8px;
                margin-bottom: 10px;
            }
            .historico-item {
                background: #ffffff;
                border: 1px solid #e2e8f0;
                border-left: 4px solid #cbd5e1;
                border-radius: 6px;
                padding: 10px 14px;
                margin-bottom: 8px;
                font-size: 12.5px;
            }
            .historico-links {
                display: flex;
                gap: 8px;
                flex-wrap: wrap;
                margin-top: 6px;
            }
            .historico-link-pill {
                display: inline-flex;
                align-items: center;
                gap: 4px;
                font-size: 11.5px;
                font-weight: 600;
                color: #0369a1;
                background: #f0f9ff;
                border: 1px solid #bae6fd;
                padding: 3px 9px;
                border-radius: 6px;
                text-decoration: none;
            }
            .historico-link-pill:hover { background: #e0f2fe; }
            .ac-modal-overlay {
                position: fixed;
                inset: 0;
                background: rgba(15, 23, 42, 0.55);
                display: none;
                align-items: center;
                justify-content: center;
                z-index: 9999;
                padding: 16px;
            }
            .ac-modal-overlay.open { display: flex; }
            .ac-modal {
                background: #fff;
                border-radius: 12px;
                width: 100%;
                max-width: 580px;
                max-height: 90vh;
                overflow-y: auto;
                box-shadow: 0 20px 45px rgba(15, 23, 42, 0.25);
                border: 1px solid #e2e8f0;
            }
            .ac-modal-header {
                padding: 16px 20px;
                border-bottom: 1px solid #e2e8f0;
                display: flex;
                justify-content: space-between;
                align-items: center;
            }
            .ac-modal-header h3 { margin: 0; font-size: 16px; color: #0f172a; }
            .ac-modal-body { padding: 18px 20px; }
            .ac-modal-footer {
                padding: 14px 20px;
                border-top: 1px solid #e2e8f0;
                display: flex;
                justify-content: flex-end;
                gap: 10px;
                background: #f8fafc;
            }
            .ac-field { margin-bottom: 14px; }
            .ac-field label { display: block; font-size: 12.5px; font-weight: 600; color: #334155; margin-bottom: 5px; }
            .ac-field input, .ac-field textarea, .ac-field select {
                width: 100%;
                padding: 9px 11px;
                border: 1px solid #cbd5e1;
                border-radius: 7px;
                font-size: 13.5px;
                font-family: inherit;
                box-sizing: border-box;
            }
            .ac-field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
            .btn-toggle-hist {
                background: #f1f5f9;
                border: 1px solid #cbd5e1;
                color: #334155;
                font-size: 11px;
                font-weight: 600;
                padding: 3px 8px;
                border-radius: 6px;
                cursor: pointer;
                margin-top: 4px;
                display: inline-flex;
                align-items: center;
                gap: 4px;
            }
            .btn-toggle-hist:hover { background: #e2e8f0; }
        `;
        document.head.appendChild(style);

        const container = document.createElement('div');
        container.innerHTML = `
            <!-- Modal 1: Solicitar Aprovação ao Cliente -->
            <div class="ac-modal-overlay" id="modal-solicitar-aprovacao">
                <div class="ac-modal">
                    <div class="ac-modal-header">
                        <h3>✉ Solicitar Aprovação ao Cliente</h3>
                        <button type="button" onclick="window.fecharModalAprovacao()" style="background:none;border:none;font-size:20px;cursor:pointer;color:#64748b;">&times;</button>
                    </div>
                    <div class="ac-modal-body">
                        <input type="hidden" id="aprov-id-contrato">
                        <input type="hidden" id="aprov-next-rev">
                        <div style="background:#f0f9ff;border:1px solid #bae6fd;border-radius:8px;padding:12px 14px;margin-bottom:14px;font-size:13px;color:#0c4a6e;">
                            <div><strong>Contrato:</strong> <span id="aprov-codigo-label">—</span></div>
                            <div style="margin-top:4px;"><strong>Revisão a gerar:</strong> <span id="aprov-rev-label" class="badge-rev-chip">REV00</span></div>
                            <div style="margin-top:4px;font-size:12px;color:#0369a1;">O PDF desta revisão será gerado automaticamente, congelado no histórico imutável e enviado em anexo no e-mail junto ao link exclusivo de resposta (Aprovar, Assinar ou Solicitar Revisão).</div>
                        </div>
                        <div class="ac-field">
                            <label>E-mail do Cliente (Destinatário) *</label>
                            <input type="email" id="aprov-email-destino" placeholder="cliente@empresa.com.br" required>
                        </div>
                        <div class="ac-field">
                            <label>Mensagem adicional no e-mail (opcional)</label>
                            <textarea id="aprov-mensagem" rows="3" placeholder="Ex: Segue proposta revisada conforme alinhado..."></textarea>
                        </div>
                        <div id="aprov-resultado-box" style="display:none;margin-top:12px;padding:12px 14px;border-radius:8px;background:#ecfdf5;border:1px solid #a7f3d0;font-size:13px;color:#065f46;"></div>
                    </div>
                    <div class="ac-modal-footer">
                        <button type="button" class="btn btn-outline" onclick="window.fecharModalAprovacao()">Fechar</button>
                        <button type="button" class="btn btn-primary" id="btn-confirmar-envio-aprovacao" onclick="window.confirmarEnvioAprovacao()">Gerar PDF e Enviar E-mail</button>
                    </div>
                </div>
            </div>

            <!-- Modal 2: Configuração SMTP Exclusiva de Contratos -->
            <div class="ac-modal-overlay" id="modal-smtp-contratos">
                <div class="ac-modal">
                    <div class="ac-modal-header">
                        <h3>⚙ Configuração SMTP Exclusiva — Contratos</h3>
                        <button type="button" onclick="window.fecharModalSmtpContratos()" style="background:none;border:none;font-size:20px;cursor:pointer;color:#64748b;">&times;</button>
                    </div>
                    <div class="ac-modal-body">
                        <p style="margin-top:0;font-size:12.5px;color:#64748b;">Esta configuração é independente do módulo de Cotações e é usada exclusivamente para envio de propostas e aprovações de contratos.</p>
                        <div class="ac-field">
                            <label>Modo de Envio</label>
                            <select id="csmtp-modo-simulado">
                                <option value="1">Modo Simulado (salva PDF + HTML do e-mail e gera link sem disparar SMTP real)</option>
                                <option value="0">Modo Real (disparo real via servidor SMTP abaixo)</option>
                            </select>
                        </div>
                        <div class="ac-field-row">
                            <div class="ac-field">
                                <label>Nome do Remetente</label>
                                <input type="text" id="csmtp-rem-nome" placeholder="AssetCare Contratos">
                            </div>
                            <div class="ac-field">
                                <label>E-mail do Remetente</label>
                                <input type="email" id="csmtp-rem-email" placeholder="contratos@empresa.com">
                            </div>
                        </div>
                        <div class="ac-field-row">
                            <div class="ac-field">
                                <label>Servidor SMTP (Host)</label>
                                <input type="text" id="csmtp-host" placeholder="smtp.gmail.com">
                            </div>
                            <div class="ac-field">
                                <label>Porta</label>
                                <input type="number" id="csmtp-port" placeholder="587">
                            </div>
                        </div>
                        <div class="ac-field-row">
                            <div class="ac-field">
                                <label>Usuário SMTP</label>
                                <input type="text" id="csmtp-user" placeholder="seu.email@empresa.com">
                            </div>
                            <div class="ac-field">
                                <label>Senha / App Password</label>
                                <input type="password" id="csmtp-pass" placeholder="••••••••••••">
                            </div>
                        </div>
                        <div class="ac-field-row">
                            <div class="ac-field">
                                <label>Segurança SSL/TLS</label>
                                <select id="csmtp-secure">
                                    <option value="0">STARTTLS (porta 587)</option>
                                    <option value="1">SSL/TLS (porta 465)</option>
                                </select>
                            </div>
                            <div class="ac-field">
                                <label>Redirecionar Testes para (opcional)</label>
                                <input type="email" id="csmtp-redirect" placeholder="opcional@teste.com">
                            </div>
                        </div>
                        <div class="ac-field">
                            <label>URL Base Pública para Links (opcional)</label>
                            <input type="text" id="csmtp-url-base" placeholder="Ex: https://assetcare.seudominio.com (vazio = usa host atual)">
                        </div>
                        <div class="ac-field" style="background:#f8fafc;padding:12px;border-radius:8px;border:1px solid #e2e8f0;">
                            <label>Testar Conexão SMTP (opcional: informe e-mail para receber teste)</label>
                            <div style="display:flex;gap:8px;">
                                <input type="email" id="csmtp-email-teste" placeholder="destinatario.teste@empresa.com">
                                <button type="button" class="btn btn-outline" id="btn-testar-csmtp" onclick="window.testarSmtpContratos()" style="white-space:nowrap;">Testar SMTP</button>
                            </div>
                        </div>
                    </div>
                    <div class="ac-modal-footer">
                        <button type="button" class="btn btn-outline" onclick="window.fecharModalSmtpContratos()">Cancelar</button>
                        <button type="button" class="btn btn-primary" id="btn-salvar-csmtp" onclick="window.salvarSmtpContratos()">Salvar Configurações</button>
                    </div>
                </div>
            </div>
        `;
        document.body.appendChild(container);
    }

    // Cache dos contratos carregados na tabela atual
    window.__contratosCacheMap = window.__contratosCacheMap || {};

    window.registrarContratoNoCache = function (c) {
        window.__contratosCacheMap[String(c.id_contrato)] = c;
    };

    window.abrirModalSolicitarAprovacao = function (id_contrato) {
        injetarEstilosEModais();
        const c = window.__contratosCacheMap[String(id_contrato)] || { id_contrato };
        const nextNum = (c.revisao_atual !== null && c.revisao_atual !== undefined && Number(c.revisao_atual) >= 0)
            ? Number(c.revisao_atual) + 1
            : 0;
        const nextRev = `REV${String(nextNum).padStart(2, '0')}`;

        document.getElementById('aprov-id-contrato').value = id_contrato;
        document.getElementById('aprov-next-rev').value = nextRev;
        document.getElementById('aprov-codigo-label').textContent = c.codigo_contrato || `#${id_contrato}`;
        document.getElementById('aprov-rev-label').textContent = nextRev;
        document.getElementById('aprov-email-destino').value = c.contato_email || '';
        document.getElementById('aprov-mensagem').value = '';
        const boxRes = document.getElementById('aprov-resultado-box');
        boxRes.style.display = 'none';
        boxRes.innerHTML = '';

        const btnEnviar = document.getElementById('btn-confirmar-envio-aprovacao');
        btnEnviar.style.display = 'inline-flex';
        btnEnviar.disabled = false;
        btnEnviar.textContent = 'Gerar PDF e Enviar E-mail';

        document.getElementById('modal-solicitar-aprovacao').classList.add('open');
    };

    window.fecharModalAprovacao = function () {
        const el = document.getElementById('modal-solicitar-aprovacao');
        if (el) el.classList.remove('open');
        if (window.__recarregarAposFecharAprovacao) {
            window.__recarregarAposFecharAprovacao = false;
            window.location.reload();
        }
    };

    window.confirmarEnvioAprovacao = async function () {
        const idContrato = document.getElementById('aprov-id-contrato').value;
        const nextRev = document.getElementById('aprov-next-rev').value;
        const emailDestino = document.getElementById('aprov-email-destino').value.trim();
        const mensagem = document.getElementById('aprov-mensagem').value.trim();
        const user = getUsuarioLogado();

        if (!emailDestino) {
            alert('Informe o e-mail do cliente antes de enviar.');
            return;
        }

        const btn = document.getElementById('btn-confirmar-envio-aprovacao');
        btn.disabled = true;
        btn.textContent = `Gerando PDF (${nextRev}) e enviando...`;

        try {
            const { blob, filename } = await window.gerarContratoPdfBlob(idContrato, nextRev);
            const fd = new FormData();
            fd.append('pdf', blob, filename);
            fd.append('email_destinatario', emailDestino);
            fd.append('mensagem_envio', mensagem);
            fd.append('solicitado_por', user.nome ? `${user.nome} (${user.email || 'Admin'})` : (user.email || 'Administrador'));

            const resp = await fetch(`/api/contratos/${idContrato}/solicitar-aprovacao`, {
                method: 'POST',
                body: fd
            });
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || 'Erro ao solicitar aprovação.');

            const boxRes = document.getElementById('aprov-resultado-box');
            boxRes.style.display = 'block';
            boxRes.innerHTML = `
                <strong>✓ ${escapeHtml(data.message)}</strong>
                <div style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;">
                    <a href="${data.link_aprovacao}" target="_blank" class="historico-link-pill">🔗 Abrir Página do Cliente (${escapeHtml(data.codigo_revisao)})</a>
                    ${data.pdf_url ? `<a href="${data.pdf_url}" target="_blank" class="historico-link-pill">📄 Ver PDF Congelado</a>` : ''}
                    ${data.email_html_url ? `<a href="${data.email_html_url}" target="_blank" class="historico-link-pill">✉ Prévia do E-mail (Simulado)</a>` : ''}
                </div>
            `;
            btn.style.display = 'none';
            window.__recarregarAposFecharAprovacao = true;
        } catch (err) {
            alert(err.message);
            btn.disabled = false;
            btn.textContent = 'Gerar PDF e Enviar E-mail';
        }
    };

    // --- Modal SMTP Exclusivo de Contratos ---
    window.abrirModalSmtpContratos = async function () {
        injetarEstilosEModais();
        document.getElementById('modal-smtp-contratos').classList.add('open');
        try {
            const resp = await fetch('/api/contratos/config-smtp');
            if (resp.ok) {
                const cfg = await resp.json();
                document.getElementById('csmtp-modo-simulado').value = cfg.contratos_modo_simulado === '0' ? '0' : '1';
                document.getElementById('csmtp-rem-nome').value = cfg.contratos_remetente_nome || 'AssetCare Contratos';
                document.getElementById('csmtp-rem-email').value = cfg.contratos_remetente_email || '';
                document.getElementById('csmtp-host').value = cfg.contratos_smtp_host || '';
                document.getElementById('csmtp-port').value = cfg.contratos_smtp_port || '587';
                document.getElementById('csmtp-user').value = cfg.contratos_smtp_user || '';
                document.getElementById('csmtp-pass').value = cfg.contratos_smtp_pass || '';
                document.getElementById('csmtp-secure').value = cfg.contratos_smtp_secure === '1' ? '1' : '0';
                document.getElementById('csmtp-redirect').value = cfg.contratos_email_redirecionamento || '';
                document.getElementById('csmtp-url-base').value = cfg.contratos_url_base || '';
            }
        } catch (e) {
            console.error('Erro ao carregar SMTP de contratos:', e);
        }
    };

    window.fecharModalSmtpContratos = function () {
        const el = document.getElementById('modal-smtp-contratos');
        if (el) el.classList.remove('open');
    };

    function coletarPayloadSmtpContratos() {
        return {
            contratos_modo_simulado: document.getElementById('csmtp-modo-simulado').value,
            contratos_remetente_nome: document.getElementById('csmtp-rem-nome').value.trim(),
            contratos_remetente_email: document.getElementById('csmtp-rem-email').value.trim(),
            contratos_smtp_host: document.getElementById('csmtp-host').value.trim(),
            contratos_smtp_port: document.getElementById('csmtp-port').value.trim() || '587',
            contratos_smtp_user: document.getElementById('csmtp-user').value.trim(),
            contratos_smtp_pass: document.getElementById('csmtp-pass').value,
            contratos_smtp_secure: document.getElementById('csmtp-secure').value,
            contratos_email_redirecionamento: document.getElementById('csmtp-redirect').value.trim(),
            contratos_url_base: document.getElementById('csmtp-url-base').value.trim()
        };
    }

    window.salvarSmtpContratos = async function () {
        const btn = document.getElementById('btn-salvar-csmtp');
        btn.disabled = true; btn.textContent = 'Salvando...';
        try {
            const resp = await fetch('/api/contratos/config-smtp', {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(coletarPayloadSmtpContratos())
            });
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || 'Erro ao salvar.');
            alert(data.message);
            window.fecharModalSmtpContratos();
        } catch (err) {
            alert(err.message);
        } finally {
            btn.disabled = false; btn.textContent = 'Salvar Configurações';
        }
    };

    window.testarSmtpContratos = async function () {
        const btn = document.getElementById('btn-testar-csmtp');
        btn.disabled = true; btn.textContent = 'Testando...';
        try {
            const payload = coletarPayloadSmtpContratos();
            payload.destino_teste = document.getElementById('csmtp-email-teste').value.trim();
            const resp = await fetch('/api/contratos/config-smtp/testar', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(payload)
            });
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || 'Falha no teste SMTP.');
            alert(data.message);
        } catch (err) {
            alert(err.message);
        } finally {
            btn.disabled = false; btn.textContent = 'Testar SMTP';
        }
    };

    // --- Cancelamento Administrativo (sem exclusão física) ---
    window.cancelarContratoAdmin = async function (id_contrato) {
        const user = getUsuarioLogado();
        if (user.nivel_acesso !== 'Administrador') {
            alert('Apenas Administradores podem arquivar/cancelar um contrato.');
            return;
        }
        const motivo = prompt('Deseja arquivar/cancelar este contrato? Todo o histórico de revisões será mantido no banco para rastreio.\n\nInforme o motivo do cancelamento:');
        if (motivo === null) return;

        try {
            const resp = await fetch(`/api/contratos/${id_contrato}/cancelar`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    nivel_acesso: user.nivel_acesso,
                    realizado_por: user.nome ? `${user.nome} (${user.email || 'Admin'})` : (user.email || 'Administrador'),
                    motivo: motivo.trim() || 'Cancelado pelo administrador.'
                })
            });
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || 'Erro ao cancelar contrato.');
            alert(data.message);
            window.location.reload();
        } catch (err) {
            alert(err.message);
        }
    };

    // --- Painel de Histórico / Rastreio Abaixo da Linha do Contrato ---
    window.toggleHistoricoContrato = async function (id_contrato) {
        injetarEstilosEModais();
        const trHist = document.getElementById(`hist-row-${id_contrato}`);
        if (!trHist) return;

        const aberto = trHist.style.display !== 'none';
        if (aberto) {
            trHist.style.display = 'none';
            return;
        }

        trHist.style.display = 'table-row';
        const container = document.getElementById(`hist-box-${id_contrato}`);
        container.innerHTML = '<div style="font-size:12.5px;color:#64748b;">Carregando rastreio de revisões...</div>';

        try {
            const resp = await fetch(`/api/contratos/${id_contrato}/historico`);
            const data = await resp.json();
            if (!resp.ok) throw new Error(data.error || 'Erro ao carregar histórico.');

            const revisoesMap = {};
            (data.revisoes || []).forEach(r => { revisoesMap[r.id_revisao] = r; });
            const acoes = data.acoes || [];

            if (acoes.length === 0) {
                container.innerHTML = '<div style="font-size:12.5px;color:#64748b;">Nenhuma solicitação ou ação registrada ainda para este contrato.</div>';
                return;
            }

            const htmlAcoes = acoes.map(a => {
                const rev = a.id_revisao ? revisoesMap[a.id_revisao] : null;
                const cor = COR_ACAO[a.tipo_acao] || '#64748b';
                const label = LABELS_ACAO[a.tipo_acao] || a.tipo_acao;
                const linkCliente = rev && rev.token_acesso ? `aprovacao-contrato.html?token=${encodeURIComponent(rev.token_acesso)}` : null;

                return `
                    <div class="historico-item" style="border-left-color:${cor};">
                        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;">
                            <div>
                                <span class="badge-rev-chip" style="margin-left:0;margin-right:6px;">${escapeHtml(a.codigo_revisao || '—')}</span>
                                <strong style="color:#0f172a;">${escapeHtml(label)}</strong>
                            </div>
                            <span style="color:#64748b;font-size:11.5px;">${formatDateTime(a.data_hora)}</span>
                        </div>
                        <div style="color:#475569;margin-top:4px;">
                            <strong>${a.tipo_acao === 'SOLICITACAO_ENVIADA' ? 'Solicitado por:' : 'Realizado por:'}</strong>
                            ${escapeHtml(a.realizado_por || '—')}${a.cargo_documento ? ` (${escapeHtml(a.cargo_documento)})` : ''}
                        </div>
                        ${a.observacoes ? `<div style="margin-top:5px;color:#334155;white-space:pre-wrap;background:#f8fafc;padding:6px 10px;border-radius:5px;border:1px solid #e2e8f0;">${escapeHtml(a.observacoes)}</div>` : ''}
                        <div class="historico-links">
                            ${rev && rev.pdf_url && a.tipo_acao === 'SOLICITACAO_ENVIADA' ? `<a href="${rev.pdf_url}" target="_blank" class="historico-link-pill">📄 PDF ${escapeHtml(a.codigo_revisao)}</a>` : ''}
                            ${linkCliente && a.tipo_acao === 'SOLICITACAO_ENVIADA' ? `<a href="${linkCliente}" target="_blank" class="historico-link-pill">🔗 Link do Cliente</a>` : ''}
                            ${rev && rev.email_html_url && a.tipo_acao === 'SOLICITACAO_ENVIADA' ? `<a href="${rev.email_html_url}" target="_blank" class="historico-link-pill">✉ E-mail (Simulado)</a>` : ''}
                            ${a.arquivo_assinado_url ? `<a href="${a.arquivo_assinado_url}" target="_blank" class="historico-link-pill" style="color:#065f46;background:#ecfdf5;border-color:#a7f3d0;">📎 Documento Assinado Digitalizado</a>` : ''}
                        </div>
                    </div>
                `;
            }).join('');

            container.innerHTML = `
                <div class="historico-header">
                    <strong style="font-size:13px;color:#0f172a;">📋 Histórico e Rastreio do Contrato (Imutável — ${acoes.length} registro${acoes.length > 1 ? 's' : ''})</strong>
                    <span style="font-size:11.5px;color:#64748b;">Registros protegidos contra exclusão</span>
                </div>
                ${htmlAcoes}
            `;
        } catch (err) {
            container.innerHTML = `<div style="color:#ef4444;font-size:12.5px;">${escapeHtml(err.message)}</div>`;
        }
    };

    document.addEventListener('DOMContentLoaded', injetarEstilosEModais);
})();
