import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import { electronApp, optimizer, is } from '@electron-toolkit/utils'
import icon from '../../resources/logo.svg?asset'
import { spawn, ChildProcess, execSync } from 'child_process'
import { existsSync } from 'fs'

// Variável global para manter referência ao processo do backend
let backendProcess: ChildProcess | null = null;

// Esta função iniciará o backend. Ela escolhe o executável correto
// para dev/produção e inicia como um processo filho sem janela.
function startBackend(): void {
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
    console.error('ERRO: Executável do backend não encontrado em:', backendExe);
    return;
  }
  console.log('✓ Executável encontrado!');

  try {
    backendProcess = spawn(backendExe, [], {
      windowsHide: true,
      cwd: resourcesPath // Define o diretório de trabalho para encontrar o .env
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

  } catch (err) {
    console.error('❌ Erro ao tentar executar o backend:', err);
  }
}

function createWindow(): void {
  // Create the browser window.
  const mainWindow = new BrowserWindow({
    width: 900,
    height: 670,
    show: false,
    autoHideMenuBar: true,
    ...(process.platform === 'linux' ? { icon } : {}),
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
app.whenReady().then(() => {
  // Set app user model id for windows
  electronApp.setAppUserModelId('com.electron')

  // Default open or close DevTools by F12 in development
  // and ignore CommandOrControl + R in production.
  // see https://github.com/alex8088/electron-toolkit/tree/master/packages/utils
  app.on('browser-window-created', (_, window) => {
    optimizer.watchWindowShortcuts(window)
  })

  // IPC test
  ipcMain.on('ping', () => console.log('pong'))

  // INICIE O BACKEND AQUI antes de criar a janela
  // Use SKIP_BACKEND=true para desenvolvimento com backend manual
  if (process.env.SKIP_BACKEND !== 'true') {
    startBackend();
  } else {
    console.log('[AVISO] Backend automatico desabilitado (SKIP_BACKEND=true)');
    console.log('[DICA] Certifique-se de rodar o backend manualmente na porta 8000');
  }

  createWindow()

  app.on('activate', function () {
    // On macOS it's common to re-create a window in the app when the
    // dock icon is clicked and there are no other windows open.
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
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
