import { app, shell, BrowserWindow, ipcMain, dialog } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/icon_alphabeto.png?asset'
import { spawn, ChildProcess, execSync } from 'child_process'
import { existsSync } from 'fs'
import { autoUpdater } from 'electron-updater'

// Variável global para manter referência ao processo do backend
let backendProcess: ChildProcess | null = null;
type UpdateStatus = 'idle' | 'checking' | 'available' | 'downloading' | 'downloaded' | 'up-to-date' | 'error' | 'unavailable'

interface UpdateState {
  status: UpdateStatus
  message: string
  version?: string
  percent?: number
}

let updateState: UpdateState = {
  status: 'idle',
  message: 'Atualizações ainda não foram verificadas.'
}
let autoUpdateConfigured = false
let updateCheckInProgress = false
let updateDownloadInProgress = false
const BACKEND_HOST = '127.0.0.1';
const BACKEND_PORT = '8000';
const BACKEND_HEALTHCHECK_URL = `http://${BACKEND_HOST}:${BACKEND_PORT}/health`;
const BACKEND_STARTUP_TIMEOUT_MS = 30000;
const BACKEND_POLL_INTERVAL_MS = 500;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function publicarStatusAtualizacao(novoEstado: UpdateState): void {
  updateState = novoEstado
  for (const window of BrowserWindow.getAllWindows()) {
    window.webContents.send('app-update:status', updateState)
  }
}

async function verificarAtualizacao(): Promise<UpdateState> {
  if (!app.isPackaged || !autoUpdateConfigured) {
    publicarStatusAtualizacao({
      status: 'unavailable',
      message: 'As atualizações estão disponíveis apenas no aplicativo instalado.'
    })
    return updateState
  }

  if (updateCheckInProgress || updateDownloadInProgress) {
    return updateState
  }

  updateCheckInProgress = true
  try {
    await autoUpdater.checkForUpdates()
  } catch {
    // O evento `error` centraliza a mensagem segura para a interface.
  } finally {
    updateCheckInProgress = false
  }

  return updateState
}

async function waitForBackendReady(): Promise<void> {
  const deadline = Date.now() + BACKEND_STARTUP_TIMEOUT_MS;

  while (Date.now() < deadline) {
    if (backendProcess && backendProcess.exitCode !== null) {
      throw new Error(`Backend encerrou antes de ficar pronto (code: ${backendProcess.exitCode})`);
    }

    try {
      const response = await fetch(BACKEND_HEALTHCHECK_URL);
      if (response.ok) {
        console.log('✓ Backend respondeu ao healthcheck');
        return;
      }
    } catch {
      // Enquanto o backend sobe, o fetch pode falhar normalmente.
    }

    await sleep(BACKEND_POLL_INTERVAL_MS);
  }

  throw new Error(`Backend não respondeu em ${BACKEND_STARTUP_TIMEOUT_MS / 1000}s`);
}

// Esta função iniciará o backend. Ela escolhe o executável correto
// para dev/produção e inicia como um processo filho sem janela.
async function startBackend(): Promise<void> {
  // Em produção, o backend está em: <pasta-do-exe>/resources/app.asar.unpacked/resources/backend/
  // Em desenvolvimento, está em: electron-app/resources/backend/
  const resourcesPath = app.isPackaged
    ? join(process.resourcesPath, 'app.asar.unpacked', 'resources', 'backend')
    : join(__dirname, '../../resources/backend');

  const backendExe = join(
    resourcesPath,
    process.platform === 'win32' ? 'alphabeto_backend.exe' : 'alphabeto_backend'
  );

  // Logs para debug
  console.log('=== INICIANDO BACKEND ===');
  console.log('app.isPackaged:', app.isPackaged);
  console.log('process.resourcesPath:', process.resourcesPath);
  console.log('__dirname:', __dirname);
  console.log('resourcesPath calculado:', resourcesPath);
  console.log('backendExe:', backendExe);

  // Verificar se o arquivo existe
  if (!existsSync(backendExe)) {
    throw new Error(`Executável do backend não encontrado em: ${backendExe}`);
  }
  console.log('✓ Executável encontrado!');

  try {
    backendProcess = spawn(backendExe, [], {
      windowsHide: true,
      cwd: resourcesPath,
      env: {
        ...process.env,
        APP_CHILDREN_USER_DATA_DIR: app.getPath('userData'),
        HOST: BACKEND_HOST,
        PORT: BACKEND_PORT,
      }
    });

    console.log('✓ Processo spawn iniciado com PID:', backendProcess.pid);

    backendProcess.on('error', (err) => {
      console.error('❌ Falha ao iniciar o backend:', err);
    });

    backendProcess.on('spawn', () => {
      console.log('✓ Backend spawned com sucesso!');
    });

    backendProcess.on('exit', (code, signal) => {
      console.log(`Backend encerrado - code: ${code}, signal: ${signal}`);
    });

    backendProcess.stdout?.on('data', (data) => {
      console.log(`[Backend STDOUT]: ${data}`);
    });

    backendProcess.stderr?.on('data', (data) => {
      console.error(`[Backend STDERR]: ${data}`);
    });

    await waitForBackendReady();

  } catch (err) {
    console.error('❌ Erro ao tentar executar o backend:', err);
    throw err;
  }
}

// === Atualização automática (electron-updater) ===
//
// O app instalado no cliente busca releases no GitHub. Como o repositório é
// privado, precisamos de um token de LEITURA embutido no build (variável
// MAIN_VITE_GH_UPDATE_TOKEN, injetada pelo electron-vite a partir de um
// arquivo .env local — nunca commitado). Esse token é diferente do GH_TOKEN
// usado na máquina do desenvolvedor para PUBLICAR releases (esse tem
// permissão de escrita e nunca é embutido no app).
function configurarAutoUpdate(): void {
  const updateToken = import.meta.env.MAIN_VITE_GH_UPDATE_TOKEN

  if (!updateToken) {
    publicarStatusAtualizacao({
      status: 'unavailable',
      message: 'Atualização automática não configurada neste pacote.'
    })
    console.warn('[AutoUpdate] MAIN_VITE_GH_UPDATE_TOKEN não configurado — atualização automática desabilitada.')
    return
  }

  autoUpdater.setFeedURL({
    provider: 'github',
    owner: 'Zacanini',
    repo: 'app-children-alphabeto',
    private: true,
    token: updateToken
  })

  autoUpdater.autoDownload = true
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdateConfigured = true

  autoUpdater.on('checking-for-update', () => {
    publicarStatusAtualizacao({ status: 'checking', message: 'Buscando atualizações...' })
    console.log('[AutoUpdate] Verificando atualizações...')
  })

  autoUpdater.on('update-available', (info) => {
    updateDownloadInProgress = true
    publicarStatusAtualizacao({
      status: 'available',
      version: info.version,
      message: `Atualização ${info.version} encontrada. Iniciando download...`
    })
    console.log('[AutoUpdate] Atualização disponível:', info.version)
  })

  autoUpdater.on('update-not-available', () => {
    publicarStatusAtualizacao({ status: 'up-to-date', message: 'Você já está na versão mais recente.' })
    console.log('[AutoUpdate] App já está na versão mais recente.')
  })

  autoUpdater.on('download-progress', (progress) => {
    publicarStatusAtualizacao({
      status: 'downloading',
      version: updateState.version,
      percent: progress.percent,
      message: `Baixando atualização: ${Math.round(progress.percent)}%`
    })
  })

  autoUpdater.on('error', (err) => {
    updateDownloadInProgress = false
    publicarStatusAtualizacao({
      status: 'error',
      message: 'Não foi possível verificar ou baixar a atualização. Tente novamente.'
    })
    console.error('[AutoUpdate] Erro ao verificar/baixar atualização:', err)
  })

  autoUpdater.on('update-downloaded', (info) => {
    updateDownloadInProgress = false
    publicarStatusAtualizacao({
      status: 'downloaded',
      version: info.version,
      percent: 100,
      message: `A atualização ${info.version} foi baixada e está pronta para instalar.`
    })
    console.log('[AutoUpdate] Atualização baixada:', info.version)
    dialog
      .showMessageBox({
        type: 'info',
        title: 'Atualização disponível',
        message: `Uma nova versão (${info.version}) foi baixada.`,
        detail: 'Reinicie o aplicativo para aplicar a atualização. Seus dados não são afetados.',
        buttons: ['Reiniciar agora', 'Depois'],
        defaultId: 0,
        cancelId: 1
      })
      .then(({ response }) => {
        if (response === 0) {
          autoUpdater.quitAndInstall()
        }
      })
  })

  void verificarAtualizacao()
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform !== 'darwin' ? { icon } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false
    }
  })

  mainWindow.on('ready-to-show', () => {
    mainWindow.show()
  })

  // Atalho F12 para abrir DevTools (funciona em dev e producao)
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.key === 'F12') {
      mainWindow.webContents.toggleDevTools()
      event.preventDefault()
    }
  })

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  // HMR for renderer base on electron-vite cli.
  // Load the remote URL for development or the local html file for production.
  if (is.dev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'])
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

// This method will be called when Electron has finished
// initialization and is ready to create browser windows.
// Some APIs can only be used after this event occurs.
app.whenReady().then(async () => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.alphabeto.sgrc')
  app.setName('Alphabeto SGRC')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))
  ipcMain.handle('app-update:get-status', () => updateState)
  ipcMain.handle('app-update:check', () => verificarAtualizacao())
  ipcMain.handle('app:get-version', () => app.getVersion())

  // INICIE O BACKEND AQUI antes de criar a janela
  // Use SKIP_BACKEND=true para desenvolvimento com backend manual
  if (process.env.SKIP_BACKEND !== 'true') {
    await startBackend();
  } else {
    console.log('[AVISO] Backend automatico desabilitado (SKIP_BACKEND=true)');
    console.log('[DICA] Certifique-se de rodar o backend manualmente na porta 8000');
  }

  createWindow()

  if (app.isPackaged) {
    configurarAutoUpdate()
  }

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
}).catch((error) => {
  const message = error instanceof Error ? error.message : 'Falha desconhecida ao iniciar o backend.';
  console.error('❌ Falha ao iniciar o aplicativo:', error);
  dialog.showErrorBox('Falha ao iniciar o aplicativo', message);
  app.quit();
})

// Quit when all windows are closed, except on macOS. There, it's common
// for applications and their menu bar to stay active until the user quits
// explicitly with Cmd + Q.
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
  }
})

// GARANTA QUE O BACKEND SEJA ENCERRADO AO FECHAR O APP
app.on('will-quit', () => {
  killBackend();
});

app.on('before-quit', () => {
  killBackend();
});

// Funcao para matar o backend de forma robusta
function killBackend(): void {
  if (backendProcess) {
    console.log('Encerrando processo do backend...');
    const pid = backendProcess.pid;
    try {
      // No Windows, usamos taskkill para garantir que o processo seja morto
      if (process.platform === 'win32' && pid) {
        try {
          execSync(`taskkill /PID ${pid} /T /F`, { windowsHide: true });
          console.log('Backend encerrado via taskkill');
        } catch {
          // Ignora erro se processo ja foi encerrado
        }
      } else {
        backendProcess.kill('SIGTERM');
      }
    } catch (err) {
      console.error('Erro ao encerrar o backend:', err);
    }
    backendProcess = null;
  }
}

// In this file you can include the rest of your app's specific main process
// code. You can also put them in separate files and require them here.
