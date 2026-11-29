# AssetCare — Associar Contratos a Clientes

Atualmente a tabela `CONTRATOS` não tem vínculo com `CLIENTES`, o login não valida contra o banco, e os ativos do simulador ficam apenas em memória. Esta implementação cria a associação completa: cliente → contratos → ativos.

## User Review Required

> [!IMPORTANT]
> **Configurações confirmadas**
> - `data_renovacao`: calculada automaticamente como `data_inicio + duração em meses` do simulador
> - Código do contrato: gerado automaticamente no formato `CTR-{id_cliente}-{ano}-{seq} - {nome_cliente} {DD_MM_AAAA}`
>   - Exemplo: `CTR-2-2026-001 - BIOX 07_04_2026`
>   - Sequencial reinicia a cada ano por cliente
> - Login valida `contato_email` na tabela `CLIENTES` (qualquer senha é aceita neste momento)

> [!WARNING]
> **Impacto nos dados existentes**
> A tabela `CONTRATOS` será alterada — os 2 contratos de teste inseridos automaticamente **não terão** `id_cliente` e serão removidos do seed para evitar inconsistência. Se quiser mantê-los, informe.

---

## Proposed Changes

### Banco de Dados e API

#### [MODIFY] [server.js](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/server.js)

- **Tabela `CONTRATOS`**: Adicionar colunas `id_cliente` (FK), `codigo_contrato` (ex: CTR-2026-001), `data_renovacao`, e mudar status para: `Em Simulação` / `Gerado` / `Ativo`
- **Nova tabela `ATIVOS_CONTRATO`**: Armazena cada ativo vinculado a um contrato com os campos: `id_ativo`, `id_contrato`, `tag`, `duracao_meses`, `tipo_ativo`, `modalidade`, `sla`, `preditivo`, `mensalidade_bruta`, `onboarding`
- **Novos endpoints**:
  | Método | Rota | Descrição |
  |--------|------|-----------|
  | `POST` | `/api/login` | Valida e-mail na tabela CLIENTES, retorna dados do cliente |
  | `POST` | `/api/contratos` | Cria novo contrato com status "Em Simulação", vinculado ao `id_cliente` |
  | `GET` | `/api/contratos?id_cliente=X` | Lista contratos de um cliente específico |
  | `PATCH` | `/api/contratos/:id` | Atualiza status do contrato |
  | `POST` | `/api/ativos-contrato` | Adiciona ativo a um contrato |
  | `GET` | `/api/ativos-contrato?id_contrato=X` | Lista ativos de um contrato |

---

### Login

#### [MODIFY] [login-clientes.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/login-clientes.html)
- Sem mudanças visuais — só o script de submit.

#### [MODIFY] [assets/js/app.js](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/assets/js/app.js)
- Substituir [loginUser()](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/assets/js/app.js#13-20) mock por chamada `POST /api/login` com o e-mail digitado
- Ao sucesso: salvar `{ id_cliente, nome_empresa, contato_email }` no `localStorage`
- Redirecionar para [contratos.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/contratos.html) (não mais [resumo-contrato.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/resumo-contrato.html))

---

### Contratos

#### [MODIFY] [contratos.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/contratos.html)
- Ler `id_cliente` do `localStorage` e buscar `GET /api/contratos?id_cliente=X`
- Exibir cabeçalho com nome da empresa do cliente logado
- Colunas da tabela: **Código** | **Data Início** | **Data Renovação** | **Nº Ativos** | **Valor Mensal** | **Status**
- Badge colorido por status: 🔵 Em Simulação | 🟡 Gerado | 🟢 Ativo
- Botão **"Novo Contrato"** → [simulador.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/simulador.html)

---

### Simulador

#### [MODIFY] [simulador.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/simulador.html)
- Adicionar botão **"Resumo do Contrato"** na área de Resultados da Precificação (acima do botão "Adicionar ao Contrato") → redireciona para [resumo-contrato.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/resumo-contrato.html)

#### [MODIFY] [assets/js/app.js](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/assets/js/app.js)
- Ao carregar o simulador: verificar se há `id_contrato_ativo` no `localStorage`. Se não houver, criar um novo contrato via `POST /api/contratos` com status "Em Simulação" e salvar o `id_contrato` retornado no `localStorage`
- Botão **"Adicionar ao Contrato"**: em vez de só adicionar em memória, chamar `POST /api/ativos-contrato` com todos os 8 campos
- Manter também a exibição em memória para feedback imediato na tela

---

### Resumo do Contrato

#### [MODIFY] [resumo-contrato.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/resumo-contrato.html)
- Carregar ativos via `GET /api/ativos-contrato?id_contrato=X` (usando `localStorage`)
- Exibir nome da empresa do cliente logado no topo
- Adicionar botão **"Executar Contrato"** (canto inferior direito, mesmo estilo do "Novo Ativo")
  - Ao clicar: `PATCH /api/contratos/:id` com `{ status: "Gerado" }` → redireciona para [contratos.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/contratos.html)
  - Limpa `id_contrato_ativo` do `localStorage`

---

## Verification Plan

### Testes Manuais (via browser em `http://localhost:3000`)

1. **Login com cliente existente**
   - Acessar `http://localhost:3000/login-clientes.html`
   - Digitar o e-mail `alexandre@biox.com.py` (cliente BIOX já existe no banco)
   - Verificar redirecionamento para [contratos.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/contratos.html) mostrando "BIOX" no topo

2. **Login com e-mail inválido**
   - Digitar e-mail que não existe no banco
   - Verificar exibição de mensagem de erro (não redirecionar)

3. **Criar e simular contrato**
   - Após login, clicar "Novo Contrato" em [contratos.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/contratos.html)
   - Preencher campos no simulador com Tag "B-101", Tipo e outros parâmetros
   - Clicar "Adicionar ao Contrato"
   - Verificar que o ativo aparece na tabela de [resumo-contrato.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/resumo-contrato.html)

4. **Executar contrato**
   - Em [resumo-contrato.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/resumo-contrato.html), clicar "Executar Contrato"
   - Verificar que volta para [contratos.html](file:///d:/ANTIGRAVITY-PROJETOS/AssetCare/contratos.html) e o contrato aparece com status "Gerado"

5. **Isolamento por cliente**
   - Fazer logout e logar com um e-mail de cliente diferente
   - Verificar que os contratos do BIOX **não aparecem** para o outro cliente
