# Contexto do Agente — Alphabeto SGRC

> Atualizado em 2026-06-22 com base no código atual e na documentação em `docs/`.
> Nome do produto: **Alphabeto SGRC** — Sistema de Gestão de Risco, Corte e Distribuição.
> Obs.: o nome do repositório ("app-children-alphabeto") e o título da API ("alfabetização infantil") são legados — o sistema é de **produção têxtil** (marca de roupa infantil Alphabeto).

## 1. Arquitetura geral

Aplicação desktop offline composta por dois processos:

```
FRONTEND/electron-app (Electron + React + TypeScript + Vite)
        │  HTTP (axios, baseURL http://localhost:8000, JWT Bearer)
        ▼
BACKEND (Python + FastAPI + Uvicorn, porta 8000)
        │  sqlite3 (sem ORM)
        ▼
SQLite local (schema v2 normalizado em BACKEND/database/schema.sql)
```

- **Produção**: o backend é empacotado com PyInstaller (`alphabeto_backend.exe`), copiado para `FRONTEND/electron-app/resources/backend/` e iniciado pelo processo main do Electron via `spawn` (`src/main/index.ts`). O Electron faz polling em `/health` (timeout 30s) antes de abrir a janela e mata o processo no encerramento (`taskkill /T /F` no Windows). O banco fica no `userData` do app (env `APP_CHILDREN_USER_DATA_DIR`).
- **Desenvolvimento**: `npm run dev` usa `SKIP_BACKEND=true` (backend manual via uvicorn); `npm run dev:full` sobe o exe empacotado.
- O schema é aplicado de forma idempotente no startup do FastAPI (`utils/database_bootstrap.initialize_database`, via lifespan).

## 2. Backend — organização (camadas)

```
BACKEND/
├── main.py                  # FastAPI, CORS, /health, /upload-pdf
├── routes/routes.py         # registra os routers
├── controllers/             # camada HTTP (auth, dashboard, risco_corte, distribuicao, debrum)
├── services/                # regras de negócio
├── repository/              # acesso a dados (sqlite3 puro, padrão Repository)
├── models/                  # Pydantic (request/response) + models/domain (entidades de domínio)
├── database/schema.sql      # schema v2 normalizado + migrate_v1_to_v2.py
├── middlewares/             # auth JWT (get_current_user)
├── utils/                   # paths (dev vs PyInstaller), bootstrap do BD, text_parser (NTP)
└── test_*.py                # testes pytest na raiz do BACKEND
```

Repositórios ativos (schema v2): `risk_cut_repository`, `distribution_run_repository`, `debrum_repository`, `dashboard_repository`.
Legados (schema v1 com JSON embutido, não importados pelos controllers): `risco_corte_repository`, `distribuicao_historico_repository`. Há também `_deprecated/` no backend e no renderer.

### Endpoints principais

| Rota | Função |
|---|---|
| `POST /auth/login`, `GET /auth/me`, `POST /auth/verify` | Autenticação JWT (usuário fixo em memória `admin`/`admin123`, token sem expiração prática) |
| `POST /upload-pdf/` | Extração do PDF de risco (PyMuPDF, bounding box); suporta exclusão de páginas e modo "apenas contar páginas" |
| `POST /api/riscos-corte/calcular` e `/calcular-multiplos` | Cálculo do peso médio por peça (com Debrum integrado opcional); CRUD/histórico em `GET /`, `/historico`, `/{id}`, `/{id}/pdf`, `DELETE /{id}` |
| `POST /distribuicao/calcular` e `/calcular-multiplas` | Motor de distribuição (multiplas = por cor/tecido); histórico em `/historico/*`; PDF anotado em `/historico/{id}/baixar-corte` e consolidado |
| `POST/GET/DELETE /api/debrum` | Módulo Debrum independente |
| `GET /api/dashboard/summary` | Métricas da home |

## 3. Banco de dados (schema v2)

Núcleo de risco:
- `risk_cut` — cabeçalho (gramatura g/m², comprimento total, peso total, total de peças, `average_piece_weight_g`).
- `risk_cut_file` — PDF original (base64 ou path, hash p/ deduplicação).
- `risk_cut_page` — cada página do PDF (comprimento, largura, `rounded_length_cm = ceil(comprimento)+3`, flag `has_multi_size`, string NTP original p/ auditoria).
- `risk_cut_page_size` — peças por chapa de cada tamanho na página.
- `risk_cut_size_summary` — consolidação por tamanho; `risk_cut_calc_snapshot` — auditoria do cálculo.

Núcleo de distribuição:
- `distribution_run` — cada execução (kg inicial, rolos, tara, kg ajustado/usado/restante, viabilidade, estratégia `base_only|base_plus_surplus`, cor/tecido, `group_id` agrupa cores do mesmo lote).
- `distribution_run_variant` (+`_size`, `_page_allocation`, `_page_allocation_size`) — variantes "base" e "surplus" com plano de chapas por página.
- `distribution_run_size` / `distribution_run_page_allocation(_size)` — demanda×produção e alocação de chapas.

Debrum:
- `debrum_run` — histórico de cálculos (dimensões de placa/viés, rendimentos, `peso_unitario_tecnico_g`, `gramatura_por_peca_g`, FKs opcionais `risk_cut_id` e `distribution_run_id`, `source_context`, `label` e `display_order` p/ múltiplos debruns por risco).
- `risk_cut_vies` / `risk_cut_debrum` — stubs reservados.
- `coordinated_distribution(_risk)` — reservado p/ módulo futuro de distribuição coordenada por referência.

## 4. Módulos e regras de negócio

### 4.1 Média do risco (peso médio por peça)
Doc: `docs/LOGICA_CALCULOS.md` §1. Serviços: `pdf_extraction_service` + `risco_corte_service`.
- Cada página do PDF: `comprimento_arredondado = ceil(comprimento) + 3 cm` (margem entre folhas).
- `peso_total_kg = (Σ comprimentos / 100) × gramatura_g_m / 1000`.
- `peso_médio_g = peso_total×1000 / total_peças`; **peso final = floor(média) + 1 g** (margem de segurança).
- Páginas podem ser **simples** (1 tamanho) ou **duplas** (2+ tamanhos por chapa).
- Pode incluir um ou mais Debruns integrados (ver §4.3): o acréscimo na média é `round(Σ peso_unitario_tecnico_g)` — soma exata primeiro, um único arredondamento no total.

### 4.2 Distribuição
Doc: `docs/LOGICA_CALCULOS.md` §2–6. Serviços: `distribuicao_service` + `alocador_riscos` (motor de alocação) + `models/domain/distribuicao_domain`.
- Entrada: risco salvo + kg disponível + nº de rolos + demanda por tamanho.
- **Tara**: `kg_ajustado = kg − rolos × (gramatura/1000)`; bloqueia se ≤ 0.
- Método principal **consumo_folha**: kg por chapa calculado pela folha inteira; aloca páginas **duplas primeiro** (maior tamanho primeiro), depois simples. Fallback **media_global** quando o risco não tem dados de página (legado).
- Se a demanda não cabe: **bisseção binária** acha o máximo de peças, e a grade é reduzida proporcionalmente via **Hamilton/Hare (maiores restos)**.
- **Sobra**: opcionalmente uma 2ª rodada (`base_plus_surplus`) redistribui o kg restante; consolidado = base + sobra.
- **Múltiplas cores/tecidos** (`/calcular-multiplas`): mesma referência distribuída independentemente por cor, agrupada por `group_id`/`fabric_name`.
- Gera **PDF anotado** do plano de corte (`pdf_annotator_service`).
- Tamanhos processados em ordem decrescente (numéricos 2..12; alfabéticos PP..XG).

### 4.3 Debrum / Viés
Doc: `docs/debrum/LOGICA_DEBRUM.md`. Serviços: `debrum_service` (matemática), `debrum_fechamento_service` (fechamento pós-distribuição).
**Status:** Debrum **entregue** (inclui múltiplos debruns por peça). **Viés ainda não implementado** — `risk_cut_vies` é stub reservado; será desenvolvido junto ao Módulo 3 (Meia Malha), por compartilhar a mesma lógica de negócio.

**Dois tipos de debrum** (campo `tipo_debrum ∈ {'aberto','ribana'}`, default `'aberto'`; doc: `docs/debrum/DEBRUM_RIBANA.md`): **Aberto** (tecido aberto, com peças por tira) e **Ribana** (tubular sem costura, `pecas_por_tira = NULL`). A única divergência é o cálculo de `pecas_por_placa`; o pipeline de peso/consumo é compartilhado. Um bloco pode misturar tipos. Regra de arredondamento da Ribana (floor das tiras + truncamento do produto) é provisória, a validar com a Alphabeto.
Distinção central entre duas grandezas:
- **`peso_unitario_tecnico_g`** = `peso_placa_real_g / pecas_por_placa` — peso físico do debrum em 1 peça; é o que entra no peso médio da roupa. `peso_placa_real_g = altura_placa_real_m (1,35) × gramatura_linear_g_m`; `pecas_por_placa = floor(altura_placa 1,15 / largura_vies) × floor(largura_placa / comprimento_vies_peca)`.
- **`gramatura_por_peca_g`** = `ceil(total_pecas/pecas_por_placa) × peso_placa_real_g / total_pecas` — rateio de consumo do lote/plano, só para auditoria (a conta antiga usava esse rateio na média e inflava o peso, derrubando a produção).

Três contextos de uso:
1. **Integrado à média** (`source_context = calculo_medio_mesmo_tecido`): salva `debrum_run` vinculado ao `risk_cut`, campos de lote pendentes.
2. **Fechamento pós-distribuição**: ao salvar a distribuição, o backend resolve a produção real (prioridade: `consolidado_final.producao_plano_corte_total` → `variantes.producao_plano_corte` → variante base → `producao_plano_corte_tamanhos` → `producao_tamanhos`) e atualiza o `debrum_run` com `distribution_run_id` e o rateio real. Falha no fechamento **não** bloqueia o salvamento da distribuição.
3. **Módulo independente** (`/api/debrum`): exibe os dois valores lado a lado.

**Múltiplos debruns por peça** (doc: `docs/debrum/LOGICA_DEBRUM.md`, seção "Vários debruns na mesma peça"):
- O cálculo de média aceita N debruns por bloco (`debruns_integrados: List[DebrumIntegradoCalculo]` em `CalculoIntermediario`); o campo singular `debrum_integrado` está **deprecated** mas continua aceito/preenchido (retrocompatibilidade = primeiro da lista).
- Cada debrum tem nome opcional (`nome`/`label`, ex: "gola", "punho"; fallback de exibição "Debrum N") e ordem (`display_order`); cada um gera seu próprio `debrum_run` com rendimento e `peso_unitario_tecnico_g` próprios.
- **Arredondamento — round da soma**: `peso_medio_final = peso_roupa + round(Σ pesos técnicos exatos)` — um único arredondamento sobre o total, nunca soma de rounds individuais (evita acumular erro de 1 g+ por peça).
- No fechamento pós-distribuição, **todos** os debruns pendentes do risco são fechados com a mesma produção real, cada um com seu próprio rateio (`gramatura_por_peca_g`).
- Migração de schema: `label` e `display_order` adicionados em `debrum_run` via ALTER guardado.
- UI: botão "+ Adicionar debrum" no `BlocoGramaturaCard`, preview por debrum e total, históricos exibem o nome.

### 4.4 Dashboard
`dashboard_service`/`dashboard_repository` → `GET /api/dashboard/summary`; métricas agregadas para a home (cards e barras em `components/dashboard/`).

## 5. Frontend — organização (`FRONTEND/electron-app/src`)

- `main/index.ts` — processo principal: spawn/healthcheck/kill do backend, janela, F12 DevTools.
- `preload/` — bridge padrão electron-toolkit.
- `renderer/src/`
  - `components/` — telas: `Login`, `Dashboard`, `CalculoMedioPeca`, `Distribuicao`, `Debrum`, históricos; subpastas por módulo (`calculo-medio-peca/`, `distribuicao/`, `debrum/`, `dashboard/`) com `components/`, `hooks/`, `utils/`, `types`.
  - `contexts/` — `AuthContext`, `RiscoCorteContext`, `DistribuicaoContext`.
  - `services/` — `api.service.ts` (axios singleton, injeta JWT, baseURL `http://localhost:8000`) + serviços por módulo.
  - `types/`, `styles/`, `utils/`.

## 6. Estado dos módulos (escopo v2.0)

Conforme `docs/ESCOPO_V2.md` e `docs/SISTEMA_ALPHABETO_V2.md`:

| Módulo | Status |
|---|---|
| 1 — Distribuição por Média Real + por Cor | ✅ **Concluído** (via `/distribuicao/calcular-multiplas` e `/api/riscos-corte/calcular-multiplos`) |
| 2 — Debrum | ✅ **Entregue** (inclui múltiplos debruns por peça) |
| 2 — Viés | ⏳ **Pendente** — stub `risk_cut_vies`; será feito junto ao Módulo 3 |
| 3 — Meia Malha | ⏳ Não implementado (modo `calculation_mode='length'` reservado no schema); inclui o Viés |
| 4 — Distribuição coordenada por referência | ⏳ Não implementado (tabelas `coordinated_distribution*` reservadas) |

## 7. Inconsistências conhecidas

- Naming legado: "children alphabeto / alfabetização infantil" em `main.py` e no nome do repo.
- Autenticação com usuário fixo hardcoded (`admin`/`admin123`), `SECRET_KEY` placeholder no código e token sem expiração — adequado só para app desktop offline.
- Repositórios/tabelas v1 (`risco_corte_repository`, `distribuicao_historico_repository`) ainda presentes e criam tabelas JSON legadas, mas não são usados pelos controllers; `migrate_v1_to_v2.py` cobre a migração.
- Pastas `_deprecated/` no backend e no renderer e `.pytest_cache` versionados.
- O modelo `DistribuicaoHistoricoResponse` (nomenclatura v1) ainda é o contrato usado pelo fluxo de histórico/fechamento do Debrum, embora a persistência seja v2.
