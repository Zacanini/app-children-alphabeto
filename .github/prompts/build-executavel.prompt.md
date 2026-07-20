---
description: "Gera o executável completo da aplicação Children Alphabeto. Use quando: build do app, gerar executável, empacotar aplicação, criar instalador."
agent: "agent"
tools: ["run_in_terminal", "read_file", "list_dir", "file_search", "get_errors"]
---

# Gerar Executável da Aplicação Children Alphabeto

Execute o processo completo de build para gerar o instalador Windows da aplicação.
O processo tem 3 fases obrigatórias, na ordem abaixo. **Não pule etapas.**

---

## Fase 1 — Compilar o Backend (PyInstaller)

1. Abra um terminal **na raiz do projeto** (`app-children-alphabeto`).
2. Verifique se o venv do backend existe em `BACKEND\venv`. Se não existir, crie:
   ```powershell
   python -m venv BACKEND\venv
   ```
3. Ative o venv:
   ```powershell
   BACKEND\venv\Scripts\Activate.ps1
   ```
4. Instale/atualize dependências:
   ```powershell
   pip install -q -r BACKEND\requirements.txt
   pip install -q pyinstaller
   ```
5. Compile o backend com o spec file existente:
   ```powershell
   pyinstaller alphabeto_backend.spec --clean
   ```
6. Valide que o executável foi gerado:
   ```powershell
   Test-Path dist\alphabeto_backend.exe
   ```
   Se não foi criado, pare e reporte o erro.
7. Remova qualquer banco legado da dist:
   ```powershell
   Remove-Item dist\database.db -Force -ErrorAction SilentlyContinue
   ```

---

## Fase 2 — Copiar o Backend para o Electron

1. Crie a pasta de staging:
   ```powershell
   New-Item -ItemType Directory -Force -Path FRONTEND\electron-app\resources\backend
   ```
2. Limpe artefatos antigos da pasta de staging:
   ```powershell
   Remove-Item FRONTEND\electron-app\resources\backend\database.db -Force -ErrorAction SilentlyContinue
   Remove-Item FRONTEND\electron-app\resources\backend\.env -Force -ErrorAction SilentlyContinue
   ```
3. Copie o executável:
   ```powershell
   Copy-Item dist\alphabeto_backend.exe FRONTEND\electron-app\resources\backend\alphabeto_backend.exe -Force
   ```
4. Se existir `BACKEND\.env`, copie também:
   ```powershell
   if (Test-Path BACKEND\.env) { Copy-Item BACKEND\.env FRONTEND\electron-app\resources\backend\.env -Force }
   ```
5. Confirme que o .exe está no destino:
   ```powershell
   Test-Path FRONTEND\electron-app\resources\backend\alphabeto_backend.exe
   ```

---

## Fase 3 — Build do Electron (Instalador Windows)

1. Entre na pasta do Electron:
   ```powershell
   cd FRONTEND\electron-app
   ```
2. Instale dependências do Node (se necessário):
   ```powershell
   npm install
   ```
3. Execute o build do Electron para Windows:
   ```powershell
   npm run build:win
   ```
4. Verifique se o instalador foi gerado em `FRONTEND\electron-app\dist\`. O arquivo será algo como `electron-app-*-setup.exe`.
5. Volte para a raiz do projeto:
   ```powershell
   cd ..\..
   ```

---

## Validação Final

Confirme que estes arquivos existem:
- `dist\alphabeto_backend.exe` — Backend compilado
- `FRONTEND\electron-app\resources\backend\alphabeto_backend.exe` — Backend no staging
- `FRONTEND\electron-app\dist\*-setup.exe` — Instalador final

Reporte ao usuário o caminho completo do instalador gerado.

---

## Limpeza (Opcional)

Se o usuário pedir, as seguintes pastas podem ser removidas após o build:
- `build\` (raiz) — artefatos intermediários do PyInstaller
- `BACKEND\build\` — artefatos intermediários do PyInstaller
- `FRONTEND\electron-app\dist\win-unpacked\` — app descompactado (não é o instalador)

**NUNCA remova** sem pedir confirmação ao usuário.

---

## Notas Importantes

- O banco SQLite **não é empacotado** dentro do .exe. Ele é criado automaticamente em `AppData\Local\Children Alphabeto\` na primeira execução.
- O schema SQL está embutido no .exe via `BACKEND\database\schema.sql` (configurado no `.spec`).
- O Electron passa `APP_CHILDREN_USER_DATA_DIR` como variável de ambiente para o backend saber onde persistir o banco.
- O backend inicia em `127.0.0.1:8000` e o Electron faz polling no `/health` até obter resposta OK antes de abrir a janela.
- O `console=False` no spec faz o backend rodar sem janela de terminal visível.

---

## Fase 4 — Publicar uma atualização (auto-update)

A partir desta versão, o app instalado no cliente **verifica e instala atualizações sozinho** ao abrir — não é mais necessário reenviar o instalador manualmente a cada versão. Isso usa o `electron-updater` apontando para GitHub Releases do repositório privado `Zacanini/app-children-alphabeto`.

**Antes da primeira publicação, configure uma vez:**

1. Crie um arquivo `FRONTEND\electron-app\.env` (nunca commitado) com o token de leitura embutido no app, a partir de `.env.example`:
   ```
   MAIN_VITE_GH_UPDATE_TOKEN=<token fine-grained, só-leitura, restrito a este repo>
   ```
2. Em uma variável de ambiente `GH_TOKEN` (não em arquivo — só na sessão do terminal), configure um token **com permissão de escrita** (Contents: Read and write) para publicar releases:
   ```powershell
   $env:GH_TOKEN = "<token de publicação>"
   ```

**Para publicar uma nova versão:**

1. Suba o número de versão em `FRONTEND\electron-app\package.json` (`"version"`) — o auto-update só detecta versões maiores que a instalada.
2. Rode as Fases 1 a 3 normalmente para gerar o backend e testar localmente.
3. Publique a release (build + upload do instalador + `latest.yml` para o GitHub Releases):
   ```powershell
   cd FRONTEND\electron-app
   npm run release:win
   ```
4. Confirme em `https://github.com/Zacanini/app-children-alphabeto/releases` que a nova release foi criada com o instalador anexado.

O Felipe não precisa fazer nada: na próxima vez que abrir o app, ele verifica a atualização em segundo plano, baixa e pergunta se quer reiniciar para aplicar. O banco de dados fica em `AppData`, fora da pasta de instalação, e não é afetado pela atualização.

**Importante — mudanças de schema:** como o banco persiste entre versões, qualquer alteração de schema deve ser aditiva e compatível com dados existentes (`ALTER TABLE ... ADD COLUMN`, nunca `DROP`/renomear em produção sem migração), seguindo o padrão já usado nos repositórios (`_ensure_schema`).
