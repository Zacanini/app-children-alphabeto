# Script auxiliar para compilar e copiar o backend
# Encoding: UTF-8

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Backend Builder - Children Alphabeto" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Verificar se esta na raiz do projeto
if (-not (Test-Path "BACKEND\main.py")) {
    Write-Host "ERRO: Execute este script da raiz do projeto!" -ForegroundColor Red
    Write-Host "   cd C:\Users\CDG\Documents\app-children-alphabeto" -ForegroundColor Yellow
    exit 1
}

# Verificar se venv existe
if (-not (Test-Path "BACKEND\venv\Scripts\Activate.ps1")) {
    Write-Host "ERRO: Virtual environment nao encontrado!" -ForegroundColor Red
    Write-Host "   Crie o venv primeiro: python -m venv BACKEND\venv" -ForegroundColor Yellow
    exit 1
}

Write-Host "OK - Projeto detectado corretamente" -ForegroundColor Green
Write-Host ""

# Ativar venv
Write-Host "[1/5] Ativando virtual environment..." -ForegroundColor Yellow
& "BACKEND\venv\Scripts\Activate.ps1"

# Instalar dependencias
Write-Host "[2/5] Instalando/atualizando dependencias..." -ForegroundColor Yellow
pip install -q -r BACKEND\requirements.txt
pip install -q pyinstaller

# Compilar backend
Write-Host "[3/5] Compilando backend com PyInstaller..." -ForegroundColor Yellow
Write-Host "      Aguarde, isso pode levar alguns minutos..." -ForegroundColor Gray
pyinstaller alphabeto_backend.spec --clean

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERRO: Falha ao compilar o backend!" -ForegroundColor Red
    exit 1
}

# Verificar se o executavel foi criado
if (-not (Test-Path "dist\alphabeto_backend.exe")) {
    Write-Host "ERRO: Executavel nao foi criado!" -ForegroundColor Red
    exit 1
}

Write-Host "OK - Backend compilado com sucesso!" -ForegroundColor Green
Write-Host ""

# Criar pasta de destino se nao existir
Write-Host "[4/5] Criando pasta de recursos do Electron..." -ForegroundColor Yellow
New-Item -ItemType Directory -Force -Path "FRONTEND\electron-app\resources\backend" | Out-Null

# Copiar executavel e .env
Write-Host "[5/5] Copiando arquivos para o Electron..." -ForegroundColor Yellow
Copy-Item "dist\alphabeto_backend.exe" "FRONTEND\electron-app\resources\backend\alphabeto_backend.exe" -Force
Copy-Item "BACKEND\.env" "FRONTEND\electron-app\resources\backend\.env" -Force

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  CONCLUIDO COM SUCESSO!" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""

# Informacoes finais
Write-Host "Arquivos criados:" -ForegroundColor Cyan
Write-Host "   - dist\alphabeto_backend.exe" -ForegroundColor White
Write-Host "   - FRONTEND\electron-app\resources\backend\alphabeto_backend.exe" -ForegroundColor White
Write-Host "   - FRONTEND\electron-app\resources\backend\.env" -ForegroundColor White
Write-Host ""

Write-Host "Proximos passos:" -ForegroundColor Cyan
Write-Host "   1. Testar backend manualmente:" -ForegroundColor White
Write-Host "      cd dist" -ForegroundColor Gray
Write-Host "      .\alphabeto_backend.exe" -ForegroundColor Gray
Write-Host ""
Write-Host "   2. Testar em modo dev:" -ForegroundColor White
Write-Host "      cd FRONTEND\electron-app" -ForegroundColor Gray
Write-Host "      npm run dev" -ForegroundColor Gray
Write-Host ""
Write-Host "   3. Build producao:" -ForegroundColor White
Write-Host "      npm run build:win" -ForegroundColor Gray
Write-Host ""

# Perguntar se quer testar agora
Write-Host "Deseja testar o backend agora? (S/N): " -ForegroundColor Yellow -NoNewline
$resposta = Read-Host

if ($resposta -eq "S" -or $resposta -eq "s") {
    Write-Host ""
    Write-Host "Iniciando backend..." -ForegroundColor Yellow
    Write-Host "Pressione Ctrl+C para parar" -ForegroundColor Gray
    Write-Host ""
    Start-Sleep -Seconds 2
    & "dist\alphabeto_backend.exe"
}
