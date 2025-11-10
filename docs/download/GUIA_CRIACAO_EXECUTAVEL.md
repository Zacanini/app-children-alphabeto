# 🚀 Guia Completo: Transformar Backend Python em Executável

## 📋 Pré-requisitos

- Python 3.12 instalado
- Virtual environment (`venv`) configurado
- Todas as dependências instaladas

---

## 🔧 Passo 1: Instalar Dependências

Ative o virtual environment e instale todas as dependências:

```powershell
# Na raiz do projeto
cd C:\Users\CDG\Documents\app-children-alphabeto

# Ativar venv
.\BACKEND\venv\Scripts\Activate.ps1

# Instalar/atualizar todas as dependências
pip install -r BACKEND\requirements.txt

# Instalar PyInstaller (ferramenta para criar executáveis)
pip install pyinstaller
```

**✅ Checkpoint:** Execute `pip list` e confirme que você vê:
- `fastapi`
- `uvicorn`
- `python-dotenv`
- `pyinstaller`

---

## 🏗️ Passo 2: Criar o Executável

Com o venv ainda ativo, execute:

```powershell
# Certifique-se de estar na raiz do projeto
cd C:\Users\CDG\Documents\app-children-alphabeto

# Executar PyInstaller usando o arquivo .spec
pyinstaller alphabeto_backend.spec
```

**O que vai acontecer:**
1. PyInstaller analisará todas as dependências do `main.py`
2. Criará uma pasta `build/` (arquivos temporários)
3. Criará uma pasta `dist/` com o executável final

**Tempo estimado:** 2-5 minutos

**Saída esperada:**
```
INFO: PyInstaller: 6.16.0
INFO: Python: 3.12.10
...
INFO: Building EXE from EXE-00.toc completed successfully.
```

---

## 🧪 Passo 3: Testar o Executável Manualmente

Antes de integrar com o Electron, teste se o backend funciona sozinho:

```powershell
# Navegue até a pasta dist
cd dist

# Execute o backend
.\alphabeto_backend.exe
```

**✅ O que você deve ver:**

Uma janela de console preta aparecerá com:
```
[Backend] Iniciando servidor em 0.0.0.0:8000
INFO:     Started server process [12345]
INFO:     Waiting for application startup.
INFO:     Application startup complete.
INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)
```

**🧪 Teste a API:**

Abra um navegador e acesse:
```
http://localhost:8000
```

Você deve ver:
```json
{"Hello": "World"}
```

**🛑 Para encerrar:** Pressione `Ctrl+C` no console do backend

---

## 📦 Passo 4: Copiar para o Frontend

Se o teste acima funcionou, copie o executável para o Electron:

```powershell
# Volte para a raiz do projeto
cd C:\Users\CDG\Documents\app-children-alphabeto

# Crie a pasta backend se não existir
New-Item -ItemType Directory -Force -Path FRONTEND\electron-app\resources\backend

# Copie o executável
Copy-Item dist\alphabeto_backend.exe FRONTEND\electron-app\resources\backend\alphabeto_backend.exe -Force

# IMPORTANTE: Copie também o arquivo .env
Copy-Item BACKEND\.env FRONTEND\electron-app\resources\backend\.env -Force
```

**✅ Checkpoint:** Verifique se os arquivos foram copiados:

```powershell
Test-Path FRONTEND\electron-app\resources\backend\alphabeto_backend.exe
Test-Path FRONTEND\electron-app\resources\backend\.env
```

Ambos devem retornar `True`

---

## 🖥️ Passo 5: Testar em Modo Desenvolvimento (Electron)

Teste a integração com o Electron antes de fazer o build final:

```powershell
cd FRONTEND\electron-app

# Instalar dependências do Electron (se ainda não instalou)
npm install

# Executar em modo desenvolvimento
npm run dev
```

**O que observar:**

1. **Console do Electron** (pressione `F12` ou `Ctrl+Shift+I`):
   ```
   === INICIANDO BACKEND ===
   app.isPackaged: false
   resourcesPath calculado: C:\...\resources\backend
   backendExe: C:\...\resources\backend\alphabeto_backend.exe
   ✓ Executável encontrado!
   ✓ Processo spawn iniciado com PID: 12345
   ✓ Backend spawned com sucesso!
   [Backend STDOUT]: [Backend] Iniciando servidor em 0.0.0.0:8000
   ```

2. **Console do Backend** (janela preta separada):
   ```
   [Backend] Iniciando servidor em 0.0.0.0:8000
   INFO:     Uvicorn running on http://0.0.0.0:8000
   ```

**🧪 Teste o Login:**
- Usuário: `admin`
- Senha: `admin123`

Se funcionar, você verá logs de requisição no console do backend! 🎉

---

## 🏭 Passo 6: Build de Produção

Se tudo funcionou em desenvolvimento, compile a versão final:

```powershell
cd FRONTEND\electron-app

# Build para Windows
npm run build:win
```

**Tempo estimado:** 2-5 minutos

**Resultado:**
- Instalador: `FRONTEND\electron-app\dist\electron-app-1.0.0-setup.exe`
- Aplicação portátil: `FRONTEND\electron-app\dist\win-unpacked\`

---

## 🎯 Passo 7: Testar o Instalador

1. **Instale a aplicação:**
   ```powershell
   .\FRONTEND\electron-app\dist\electron-app-1.0.0-setup.exe
   ```

2. **Execute a aplicação instalada**

3. **Observe o console do backend** (janela preta)

4. **Teste o login**

---

## 🔒 Passo 8: Desabilitar Console (Opcional - Produção Final)

Quando tudo estiver funcionando perfeitamente, você pode ocultar o console do backend:

### 8.1. Editar o arquivo `.spec`

Abra `alphabeto_backend.spec` e mude a linha:

```python
console=True,  # Mudar para False
```

Para:

```python
console=False,  # Backend rodará em background
```

### 8.2. Recompilar o backend

```powershell
cd C:\Users\CDG\Documents\app-children-alphabeto

# Ativar venv
.\BACKEND\venv\Scripts\Activate.ps1

# Recompilar
pyinstaller alphabeto_backend.spec

# Copiar novo executável
Copy-Item dist\alphabeto_backend.exe FRONTEND\electron-app\resources\backend\alphabeto_backend.exe -Force
```

### 8.3. Rebuild do Electron

```powershell
cd FRONTEND\electron-app
npm run build:win
```

Agora o backend rodará completamente em background! 🎉

---

## 🐛 Troubleshooting

### ❌ Erro: "Module not found"

**Solução:**
```powershell
# Reinstale as dependências
cd C:\Users\CDG\Documents\app-children-alphabeto
.\BACKEND\venv\Scripts\Activate.ps1
pip install -r BACKEND\requirements.txt
pyinstaller alphabeto_backend.spec
```

### ❌ Backend não inicia (sem logs)

**Solução:**
```powershell
# Teste manualmente primeiro
cd dist
.\alphabeto_backend.exe

# Se aparecer erro, verifique:
# 1. Arquivo .env existe na mesma pasta?
dir .env

# 2. Porta 8000 não está ocupada?
netstat -ano | findstr :8000
```

### ❌ Erro: "Failed to execute script"

**Causa comum:** Falta hidden imports

**Solução:** Adicione no `alphabeto_backend.spec`, seção `hiddenimports`:
```python
hiddenimports=[
    'uvicorn.logging',
    'uvicorn.loops.auto',
    'passlib.handlers.bcrypt',
    # Adicione outros módulos que aparecerem no erro
],
```

Depois recompile com `pyinstaller alphabeto_backend.spec`

### ❌ Erro: "Cannot find .env file"

**Solução:**
```powershell
# Verifique se o .env está sendo incluído no .spec
# Procure por esta linha no alphabeto_backend.spec:
# datas=[('BACKEND\\.env', '.')]

# Copie o .env manualmente se necessário
Copy-Item BACKEND\.env dist\.env -Force
Copy-Item BACKEND\.env FRONTEND\electron-app\resources\backend\.env -Force
```

### ❌ Antivírus bloqueia o executável

**Solução:**
1. Adicione exceção no Windows Defender:
   - Configurações → Segurança do Windows → Proteção contra vírus e ameaças
   - Gerenciar configurações → Exclusões → Adicionar exclusão
   - Adicione a pasta `dist/`

2. Ou desabilite UPX (compactação) no `.spec`:
   ```python
   upx=False,  # Desabilita compactação
   ```

---

## 📊 Estrutura Final

Após seguir todos os passos, sua estrutura será:

```
app-children-alphabeto/
├── BACKEND/
│   ├── .env                    ← Configurações
│   ├── main.py                 ← Código com uvicorn.run()
│   ├── requirements.txt        ← Dependências
│   └── venv/                   ← Virtual environment
├── FRONTEND/
│   └── electron-app/
│       ├── resources/
│       │   └── backend/
│       │       ├── alphabeto_backend.exe  ← Executável
│       │       └── .env                   ← Configurações
│       └── dist/
│           └── electron-app-1.0.0-setup.exe  ← Instalador final
├── build/                      ← PyInstaller temporários
├── dist/
│   └── alphabeto_backend.exe   ← Executável backend
└── alphabeto_backend.spec      ← Configuração PyInstaller
```

---

## ✅ Checklist Final

Antes de distribuir:

- [ ] Backend testado manualmente (`.exe` funciona sozinho)
- [ ] Teste em modo dev (`npm run dev`) funciona
- [ ] Login funciona
- [ ] Upload de PDF funciona
- [ ] Build de produção executado com sucesso
- [ ] Instalador testado
- [ ] Console desabilitado (produção final)

---

## 🎓 Comandos Resumidos (Cola)

```powershell
# 1. Setup
cd C:\Users\CDG\Documents\app-children-alphabeto
.\BACKEND\venv\Scripts\Activate.ps1
pip install -r BACKEND\requirements.txt
pip install pyinstaller

# 2. Compilar backend
pyinstaller alphabeto_backend.spec

# 3. Testar manualmente
cd dist
.\alphabeto_backend.exe
# (Ctrl+C para parar)

# 4. Copiar para Electron
cd ..
Copy-Item dist\alphabeto_backend.exe FRONTEND\electron-app\resources\backend\ -Force
Copy-Item BACKEND\.env FRONTEND\electron-app\resources\backend\ -Force

# 5. Testar em dev
cd FRONTEND\electron-app
npm run dev

# 6. Build produção
npm run build:win

# 7. Testar instalador
.\dist\electron-app-1.0.0-setup.exe
```

---

## 🆘 Precisa de Ajuda?

Se algo não funcionar, me envie:
1. A mensagem de erro exata
2. Logs do console do Electron (F12)
3. Logs da janela do backend (se aparecer)
4. Qual passo você estava executando

Boa sorte! 🚀
