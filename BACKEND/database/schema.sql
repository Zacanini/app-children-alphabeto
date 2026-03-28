-- ============================================================
-- Schema v2.0 — Sistema Alphabeto
-- Modelo relacional normalizado
-- Substitui: riscos_corte (com JSONs) + distribuicao_historico (com JSONs)
-- ============================================================

PRAGMA foreign_keys = ON;

-- ============================================================
-- NUCLEO DE RISCO DE CORTE
-- ============================================================

-- Armazenamento do PDF original (separado do dado transacional)
CREATE TABLE IF NOT EXISTS risk_cut_file (
    id           INTEGER PRIMARY KEY AUTOINCREMENT,
    storage_type TEXT NOT NULL DEFAULT 'base64',   -- 'base64' ou 'path'
    file_ref     TEXT NOT NULL,                    -- conteudo base64 ou caminho do arquivo
    file_hash    TEXT,                             -- hash MD5/SHA256 para deduplicacao
    uploaded_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Cabecalho do risco de corte
CREATE TABLE IF NOT EXISTS risk_cut (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    file_name               TEXT NOT NULL,
    fabric_weight_gm2       REAL NOT NULL,         -- gramatura do tecido (g/m²) informada pelo usuario
    total_length_cm         REAL NOT NULL,          -- soma de todos os comprimentos arredondados
    total_weight_kg         REAL NOT NULL,          -- peso total do risco em kg
    total_pieces            INTEGER NOT NULL,       -- total de pecas no risco
    average_piece_weight_g  INTEGER NOT NULL,       -- gramatura MEDIA: round(total_kg*1000/pecas) + 1g
    calculation_mode        TEXT NOT NULL DEFAULT 'weight', -- 'weight' (gramatura) | 'length' (malha, futuro)
    source_pdf_id           INTEGER,               -- FK para risk_cut_file (opcional)
    created_at              TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (source_pdf_id) REFERENCES risk_cut_file(id)
);

-- Cada pagina fisica do risco extraida do PDF
CREATE TABLE IF NOT EXISTS risk_cut_page (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    risk_cut_id         INTEGER NOT NULL,
    page_number         INTEGER NOT NULL,
    model_code          TEXT,                      -- ex: "MODELO.001"
    model_base          TEXT,                      -- ex: "MODELO"
    length_cm           REAL NOT NULL,             -- comprimento bruto lido do PDF
    width_cm            REAL NOT NULL,             -- largura lida do PDF
    rounded_length_cm   REAL NOT NULL,             -- ceil(length_cm) + 3
    has_multi_size      INTEGER NOT NULL DEFAULT 0, -- 1 = pagina dupla (2+ tamanhos)
    ntp_original        TEXT,                      -- string NTP original para auditoria
    FOREIGN KEY (risk_cut_id) REFERENCES risk_cut(id) ON DELETE CASCADE,
    UNIQUE (risk_cut_id, page_number)
);

-- Composicao por tamanho em cada pagina (quantas pecas de cada tamanho por chapa)
CREATE TABLE IF NOT EXISTS risk_cut_page_size (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    risk_cut_page_id    INTEGER NOT NULL,
    size_code           TEXT NOT NULL,             -- ex: '2', '4', '6', 'P', 'M', 'G'
    pieces_per_sheet    INTEGER NOT NULL,           -- pecas desse tamanho por chapa
    FOREIGN KEY (risk_cut_page_id) REFERENCES risk_cut_page(id) ON DELETE CASCADE
);

-- Resumo consolidado por tamanho do risco (resultado do calculo)
CREATE TABLE IF NOT EXISTS risk_cut_size_summary (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    risk_cut_id     INTEGER NOT NULL,
    size_code       TEXT NOT NULL,
    total_quantity  INTEGER NOT NULL,              -- total de pecas desse tamanho no risco
    percentage      REAL NOT NULL,                 -- percentual sobre o total de pecas
    piece_weight_g  REAL,                          -- gramatura REAL por peca (g) — preenchida futuramente
    piece_length_cm REAL,                          -- cm por peca (modo malha, futuro)
    FOREIGN KEY (risk_cut_id) REFERENCES risk_cut(id) ON DELETE CASCADE,
    UNIQUE (risk_cut_id, size_code)
);

-- Snapshot tecnico de auditoria do calculo (opcional)
CREATE TABLE IF NOT EXISTS risk_cut_calc_snapshot (
    risk_cut_id             INTEGER PRIMARY KEY,
    avg_without_safety_g    REAL,                  -- media antes da margem de seguranca (+1g)
    safety_margin_g         REAL NOT NULL DEFAULT 1.0,
    formula_version         TEXT NOT NULL DEFAULT '2.0',
    FOREIGN KEY (risk_cut_id) REFERENCES risk_cut(id) ON DELETE CASCADE
);

-- ============================================================
-- MODULOS FUTUROS — estrutura reservada, sem logica implementada
-- ============================================================

-- Modulo Vies
CREATE TABLE IF NOT EXISTS risk_cut_vies (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    risk_cut_id       INTEGER NOT NULL,
    width_cm          REAL,
    length_cm         REAL,
    same_fabric       INTEGER NOT NULL DEFAULT 0,  -- 1 = mesmo tecido da peca
    fabric_weight_gm2 REAL,                        -- se tecido diferente
    FOREIGN KEY (risk_cut_id) REFERENCES risk_cut(id) ON DELETE CASCADE
);

-- Modulo Debrum
CREATE TABLE IF NOT EXISTS risk_cut_debrum (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    risk_cut_id       INTEGER NOT NULL,
    width_cm          REAL,
    length_cm         REAL,
    same_fabric       INTEGER NOT NULL DEFAULT 0,
    fabric_weight_gm2 REAL,
    FOREIGN KEY (risk_cut_id) REFERENCES risk_cut(id) ON DELETE CASCADE
);

-- Modulo Distribuicao por Referencia / Coordenado
CREATE TABLE IF NOT EXISTS coordinated_distribution (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT,
    available_kg    REAL NOT NULL,
    created_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS coordinated_distribution_risk (
    id                          INTEGER PRIMARY KEY AUTOINCREMENT,
    coordinated_distribution_id INTEGER NOT NULL,
    risk_cut_id                 INTEGER NOT NULL,
    FOREIGN KEY (coordinated_distribution_id) REFERENCES coordinated_distribution(id) ON DELETE CASCADE,
    FOREIGN KEY (risk_cut_id) REFERENCES risk_cut(id)
);

-- ============================================================
-- NUCLEO DE DISTRIBUICAO
-- ============================================================

-- Execucao de distribuicao (cada calculo feito pelo usuario)
CREATE TABLE IF NOT EXISTS distribution_run (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    risk_cut_id          INTEGER NOT NULL,
    available_kg_initial REAL NOT NULL,            -- kg bruto informado pelo usuario
    num_rolls            INTEGER,                  -- quantidade de rolos
    tare_per_roll_kg     REAL NOT NULL DEFAULT 1.0, -- tara por rolo em kg
    loss_kg              REAL NOT NULL DEFAULT 0,  -- perda adicional calculada
    adjusted_kg          REAL NOT NULL,            -- kg liquido = disponivel - (tara*rolos) - perda
    used_kg              REAL NOT NULL,            -- kg efetivamente alocado
    remaining_kg         REAL NOT NULL,            -- kg restante apos alocacao
    total_sheets         INTEGER NOT NULL,         -- total de chapas cortadas
    is_feasible          INTEGER NOT NULL DEFAULT 1, -- 1=viavelk, 0=redistribuido
    utilization_percent  REAL,                     -- % de aproveitamento
    adjustment_type      TEXT,                     -- 'none' | 'redistribution'
    calculation_mode     TEXT NOT NULL DEFAULT 'weight', -- 'weight' | 'length' (malha, futuro)
    created_at           TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (risk_cut_id) REFERENCES risk_cut(id)
);

-- Demanda e producao por tamanho em cada execucao
CREATE TABLE IF NOT EXISTS distribution_run_size (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    distribution_run_id  INTEGER NOT NULL,
    size_code            TEXT NOT NULL,
    demanded_qty         INTEGER NOT NULL,          -- demanda informada pelo usuario
    produced_qty         INTEGER NOT NULL,          -- producao calculada pelo motor
    piece_weight_g_used  REAL,                      -- gramatura efetivamente usada (g)
    piece_length_cm_used REAL,                      -- cm usado (modo malha, futuro)
    measure_unit         TEXT NOT NULL DEFAULT 'g', -- 'g' ou 'cm'
    FOREIGN KEY (distribution_run_id) REFERENCES distribution_run(id) ON DELETE CASCADE,
    UNIQUE (distribution_run_id, size_code)
);

-- Alocacao de chapas por pagina na execucao
CREATE TABLE IF NOT EXISTS distribution_run_page_allocation (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    distribution_run_id  INTEGER NOT NULL,
    risk_cut_page_id     INTEGER NOT NULL,
    sheet_qty            INTEGER NOT NULL,          -- chapas alocadas nessa pagina
    used_kg              REAL NOT NULL,             -- kg consumido por essas chapas
    is_multi_size        INTEGER NOT NULL DEFAULT 0, -- 1 = pagina dupla
    FOREIGN KEY (distribution_run_id) REFERENCES distribution_run(id) ON DELETE CASCADE,
    FOREIGN KEY (risk_cut_page_id) REFERENCES risk_cut_page(id)
);

-- Producao por tamanho em cada alocacao de pagina
CREATE TABLE IF NOT EXISTS distribution_run_page_allocation_size (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    allocation_id INTEGER NOT NULL,
    size_code     TEXT NOT NULL,
    produced_qty  INTEGER NOT NULL,
    FOREIGN KEY (allocation_id) REFERENCES distribution_run_page_allocation(id) ON DELETE CASCADE
);

-- ============================================================
-- INDICES
-- ============================================================

CREATE INDEX IF NOT EXISTS idx_risk_cut_created_at
    ON risk_cut(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_risk_cut_file_name
    ON risk_cut(file_name);

CREATE UNIQUE INDEX IF NOT EXISTS idx_risk_cut_page_unique
    ON risk_cut_page(risk_cut_id, page_number);

CREATE INDEX IF NOT EXISTS idx_risk_cut_page_size_page
    ON risk_cut_page_size(risk_cut_page_id);

CREATE INDEX IF NOT EXISTS idx_risk_cut_page_size_code
    ON risk_cut_page_size(size_code);

CREATE UNIQUE INDEX IF NOT EXISTS idx_risk_cut_size_summary_unique
    ON risk_cut_size_summary(risk_cut_id, size_code);

CREATE INDEX IF NOT EXISTS idx_distribution_run_created_at
    ON distribution_run(created_at DESC);

CREATE INDEX IF NOT EXISTS idx_distribution_run_risk_cut
    ON distribution_run(risk_cut_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_distribution_run_size_unique
    ON distribution_run_size(distribution_run_id, size_code);

CREATE INDEX IF NOT EXISTS idx_distribution_run_page_alloc_run
    ON distribution_run_page_allocation(distribution_run_id);

CREATE INDEX IF NOT EXISTS idx_distribution_run_page_alloc_page
    ON distribution_run_page_allocation(risk_cut_page_id);
