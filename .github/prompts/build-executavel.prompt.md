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
