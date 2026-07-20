/// <reference types="electron-vite/node" />

interface ImportMetaEnv {
  /** Token GitHub fine-grained, só-leitura, restrito a este repo — usado pelo app instalado para baixar releases. */
  readonly MAIN_VITE_GH_UPDATE_TOKEN?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
