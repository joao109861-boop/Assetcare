# AssetCare by IHTECH

Plataforma inteligente para gestão, precificação, estoque estratégico, cotações (RFQ) e geração de contratos de ativos industriais.

## Arquitetura

- **Frontend:** HTML5 / CSS3 / JavaScript puro servido pela Edge CDN da Vercel (`/` → `home.html`).
- **Backend:** Express.js (`server.js`) exposto como Serverless Function na Vercel (`/api/*` → `api/index.js`).
- **Banco de Dados:**
  - **Produção (Vercel):** [Turso](https://turso.tech) (libSQL / SQLite na nuvem) via `@libsql/client`.
  - **Local:** SQLite local (`database.sqlite`) automaticamente quando `TURSO_DATABASE_URL` não está definida.
- **Armazenamento de Arquivos:**
  - **Produção (Vercel):** [Vercel Blob](https://vercel.com/docs/storage/vercel-blob) para imagens e PDFs (até 4.5 MB por requisição). *Nota: uploads grandes de backup de PLC (> 4.5 MB) estão temporariamente desabilitados na Vercel.*
  - **Local:** Disco local (`DATA/` e `backups/`).

---

## Como rodar localmente

1. Instale as dependências:
   ```bash
   npm install
   ```
2. Inicie o servidor:
   ```bash
   npm start
   ```
   *(No Windows, você também pode executar `iniciar_servidor.bat`.)*
3. Acesse: `http://localhost:3000`

---

## Deploy no GitHub + Vercel (Passo a Passo)

### 1. Subir para o GitHub
Crie um repositório vazio no GitHub e execute na pasta do projeto:
```bash
git remote add origin https://github.com/SEU_USUARIO/SEU_REPOSITORIO.git
git branch -M main
git push -u origin main
```

### 2. Criar o Banco de Dados no Turso (SQLite na Nuvem)
1. Acesse [turso.tech](https://turso.tech) e crie uma conta gratuita.
2. Crie um novo banco de dados (ex: `assetcare-prod`).
3. Copie a **Database URL** (`libsql://...`) e gere um **Auth Token**.

### 3. Configurar e Hospedar na Vercel
1. Acesse [vercel.com](https://vercel.com) → **Add New Project** → importe o repositório do GitHub.
2. Na aba **Storage** do projeto na Vercel, clique em **Create Database → Blob** (isso injeta automaticamente `BLOB_READ_WRITE_TOKEN`).
3. Em **Settings → Environment Variables**, adicione:
   - `TURSO_DATABASE_URL` = URL `libsql://...` do Turso
   - `TURSO_AUTH_TOKEN` = Token gerado no Turso
4. Clique em **Deploy** (ou **Redeploy** após salvar as variáveis).

As tabelas e o usuário administrador padrão serão inicializados automaticamente na primeira execução.

