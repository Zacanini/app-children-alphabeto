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
    calculation_mode        TEXT NOT NULL DEFAULT 'weight', -- 'weight' (gramatura) | 'length' (tecido)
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
    piece_length_cm REAL,                          -- cm por peca (modo tecido)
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

-- Conjunto coordenado: N referencias que serao cortadas do MESMO tecido/malha.
-- Cada referencia mantem a media dela; o conjunto so amarra quem divide o rolo.
CREATE TABLE IF NOT EXISTS risk_cut_set (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    name        TEXT NOT NULL,
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS risk_cut_set_item (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    risk_cut_set_id INTEGER NOT NULL,
    risk_cut_id     INTEGER NOT NULL,
    display_order   INTEGER NOT NULL DEFAULT 1,
    FOREIGN KEY (risk_cut_set_id) REFERENCES risk_cut_set(id) ON DELETE CASCADE,
    FOREIGN KEY (risk_cut_id) REFERENCES risk_cut(id),
    UNIQUE (risk_cut_set_id, risk_cut_id)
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

-- Modulo Debrum (stub reservado, sem logica implementada)
CREATE TABLE IF NOT EXISTS risk_cut_debrum (
    id                INTEGER PRIMARY KEY AUTOINCREMENT,
    risk_cut_id       INTEGER NOT NULL,
    width_cm          REAL,
    length_cm         REAL,
    same_fabric       INTEGER NOT NULL DEFAULT 0,
    fabric_weight_gm2 REAL,
    FOREIGN KEY (risk_cut_id) REFERENCES risk_cut(id) ON DELETE CASCADE
);

-- Historico de calculos de Debrum/Vies (modo independente e integrado)
CREATE TABLE IF NOT EXISTS debrum_run (
    id                      INTEGER PRIMARY KEY AUTOINCREMENT,
    tipo_debrum             TEXT NOT NULL DEFAULT 'aberto', -- 'aberto' (tecido aberto), 'ribana' (tubular), 'vies' (corte enviesado; largura_placa_m = comprimento da placa enviesada, sem peso) ou 'fio_reto' (tiras no sentido do fio, sem peso)
    altura_placa_m          REAL NOT NULL,     -- Fio Reto: LARGURA TOTAL DO TECIDO (ex: 1.60), divisor das tiras
    altura_placa_real_m     REAL NOT NULL DEFAULT 1.35,
    largura_placa_m         REAL NOT NULL,     -- Fio Reto: comprimento a cortar, DERIVADO (fileiras * comprimento da tira + 0.10)
    largura_vies_m          REAL NOT NULL,     -- Fio Reto: largura da tira
    comprimento_vies_peca_m REAL NOT NULL,     -- Fio Reto: comprimento da tira
    total_pecas             INTEGER,
    gramatura_linear_g_m    REAL,
    gramatura_vies_g_m2     REAL,
    tiras_por_placa         INTEGER NOT NULL,         -- Fio Reto: tiras por fileira
    pecas_por_tira          INTEGER,                  -- NULL em Ribana (sem peças por tira); Fio Reto: numero de fileiras
    pecas_por_placa         INTEGER NOT NULL,         -- Fio Reto: total de tiras
    placas_necessarias      REAL,
    placas_para_consumo     INTEGER,
    pecas_produzidas_exatas REAL,
    pecas_produzidas_sugeridas INTEGER,
    peso_placa_real_g       REAL,
    peso_unitario_tecnico_g REAL,
    peso_total_placas_g     REAL,
    gramatura_por_peca_g    REAL,
    metragem_total_vies_m   REAL,      -- Viés: placas_para_consumo * 2 + 3 (metros). Fio Reto: o proprio largura_placa_m
    metragem_por_peca_vies_m REAL,     -- valor TECNICO, independe do lote. Viés: 2 / pecas_por_placa. Fio Reto: comprimento da tira / tiras_por_placa
    risk_cut_id             INTEGER,
    distribution_run_id     INTEGER,
    source_context          TEXT,
    observacoes             TEXT,
    label                   TEXT,                  -- nome do debrum quando ha mais de um (ex: gola, punho)
    display_order           INTEGER NOT NULL DEFAULT 0, -- ordem de exibicao entre debruns do mesmo risco
    created_at              TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (risk_cut_id) REFERENCES risk_cut(id),
    FOREIGN KEY (distribution_run_id) REFERENCES distribution_run(id)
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
    calculation_mode     TEXT NOT NULL DEFAULT 'weight', -- 'weight' | 'length' (tecido)
    selected_strategy    TEXT NOT NULL DEFAULT 'base_only', -- 'base_only' | 'base_plus_surplus'
    has_surplus_variant  INTEGER NOT NULL DEFAULT 0,
    unlimited_resource   INTEGER NOT NULL DEFAULT 0,        -- 1 = producao a vontade (sem limite de material/rolos)
    color_name           TEXT,                              -- nome da cor (ex: 'branco', 'azul')
    fabric_name          TEXT,                              -- nome exibivel do tecido informado pelo operador
    fabric_name_normalized TEXT,                            -- chave normalizada para agrupamento case-insensitive
    group_id             TEXT,                              -- UUID da sessao de salvar, igual para todas as cores do mesmo lote
    risk_cut_set_id      INTEGER,                           -- conjunto coordenado: igual para as N referencias que dividiram o mesmo material
    created_at           TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (risk_cut_id) REFERENCES risk_cut(id),
    FOREIGN KEY (risk_cut_set_id) REFERENCES risk_cut_set(id)
);

-- Variantes completas da execucao (base e sobra)
CREATE TABLE IF NOT EXISTS distribution_run_variant (
    id                       INTEGER PRIMARY KEY AUTOINCREMENT,
    distribution_run_id      INTEGER NOT NULL,
    variant_kind             TEXT NOT NULL,              -- 'base' | 'surplus'
    display_order            INTEGER NOT NULL DEFAULT 1,
    source_variant_id        INTEGER,
    title                    TEXT NOT NULL,
    description              TEXT,
    available_kg_initial     REAL NOT NULL,
    loss_kg                  REAL NOT NULL DEFAULT 0,
    adjusted_kg              REAL NOT NULL,
    used_kg                  REAL NOT NULL,
    remaining_kg             REAL NOT NULL,
    total_sheets             INTEGER NOT NULL,
    is_feasible              INTEGER NOT NULL DEFAULT 1,
    utilization_percent      REAL,
    adjustment_type          TEXT,
    calculation_mode         TEXT NOT NULL DEFAULT 'weight',
    piece_weight_base_g      REAL,
    piece_weight_real_g      REAL,
    real_consumption_total_kg REAL,
    real_average_piece_weight_g REAL,
    has_multi_size_page      INTEGER NOT NULL DEFAULT 0,
    plan_is_approximate      INTEGER NOT NULL DEFAULT 0,
    possible_pieces_by_average INTEGER,
    unlimited_resource       INTEGER NOT NULL DEFAULT 0,
    created_at               TEXT NOT NULL DEFAULT (datetime('now')),
    FOREIGN KEY (distribution_run_id) REFERENCES distribution_run(id) ON DELETE CASCADE,
    FOREIGN KEY (source_variant_id) REFERENCES distribution_run_variant(id),
    UNIQUE (distribution_run_id, variant_kind)
);

CREATE TABLE IF NOT EXISTS distribution_run_variant_size (
    id                       INTEGER PRIMARY KEY AUTOINCREMENT,
    distribution_run_variant_id INTEGER NOT NULL,
    size_code                TEXT NOT NULL,
    demanded_qty             INTEGER NOT NULL,
    produced_qty             INTEGER NOT NULL,
    piece_weight_g_used      REAL,
    real_consumption_kg      REAL,
    measure_unit             TEXT NOT NULL DEFAULT 'g',
    FOREIGN KEY (distribution_run_variant_id) REFERENCES distribution_run_variant(id) ON DELETE CASCADE,
    UNIQUE (distribution_run_variant_id, size_code)
);

CREATE TABLE IF NOT EXISTS distribution_run_variant_page_allocation (
    id                       INTEGER PRIMARY KEY AUTOINCREMENT,
    distribution_run_variant_id INTEGER NOT NULL,
    risk_cut_page_id         INTEGER NOT NULL,
    sheet_qty                INTEGER NOT NULL,
    used_kg                  REAL NOT NULL,
    is_multi_size            INTEGER NOT NULL DEFAULT 0,
    FOREIGN KEY (distribution_run_variant_id) REFERENCES distribution_run_variant(id) ON DELETE CASCADE,
    FOREIGN KEY (risk_cut_page_id) REFERENCES risk_cut_page(id)
);

CREATE TABLE IF NOT EXISTS distribution_run_variant_page_allocation_size (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    allocation_id INTEGER NOT NULL,
    size_code     TEXT NOT NULL,
    produced_qty  INTEGER NOT NULL,
    FOREIGN KEY (allocation_id) REFERENCES distribution_run_variant_page_allocation(id) ON DELETE CASCADE
);

-- Demanda e producao por tamanho em cada execucao
CREATE TABLE IF NOT EXISTS distribution_run_size (
    id                   INTEGER PRIMARY KEY AUTOINCREMENT,
    distribution_run_id  INTEGER NOT NULL,
    size_code            TEXT NOT NULL,
    demanded_qty         INTEGER NOT NULL,          -- demanda informada pelo usuario
    produced_qty         INTEGER NOT NULL,          -- producao calculada pelo motor
    piece_weight_g_used  REAL,                      -- gramatura efetivamente usada (g)
    piece_length_cm_used REAL,                      -- cm usado (modo tecido)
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

CREATE INDEX IF NOT EXISTS idx_risk_cut_set_item_set
    ON risk_cut_set_item(risk_cut_set_id);

CREATE INDEX IF NOT EXISTS idx_risk_cut_set_created_at
    ON risk_cut_set(created_at DESC);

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

CREATE INDEX IF NOT EXISTS idx_distribution_run_strategy
    ON distribution_run(selected_strategy);

CREATE INDEX IF NOT EXISTS idx_distribution_run_variant_run
    ON distribution_run_variant(distribution_run_id);

CREATE INDEX IF NOT EXISTS idx_distribution_run_variant_source
    ON distribution_run_variant(source_variant_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_distribution_run_variant_unique
    ON distribution_run_variant(distribution_run_id, variant_kind);

CREATE UNIQUE INDEX IF NOT EXISTS idx_distribution_run_variant_size_unique
    ON distribution_run_variant_size(distribution_run_variant_id, size_code);

CREATE INDEX IF NOT EXISTS idx_distribution_run_variant_alloc_variant
    ON distribution_run_variant_page_allocation(distribution_run_variant_id);

CREATE INDEX IF NOT EXISTS idx_distribution_run_variant_alloc_page
    ON distribution_run_variant_page_allocation(risk_cut_page_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_distribution_run_size_unique
    ON distribution_run_size(distribution_run_id, size_code);

CREATE INDEX IF NOT EXISTS idx_distribution_run_page_alloc_run
    ON distribution_run_page_allocation(distribution_run_id);

CREATE INDEX IF NOT EXISTS idx_distribution_run_page_alloc_page
    ON distribution_run_page_allocation(risk_cut_page_id);

CREATE INDEX IF NOT EXISTS idx_distribution_run_fabric_name_normalized
    ON distribution_run(fabric_name_normalized);
