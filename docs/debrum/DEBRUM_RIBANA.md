# Debrum Ribana (malha tubular)

> Complementa [LOGICA_DEBRUM.md](LOGICA_DEBRUM.md). Implementado em 2026-06.

## Contexto de negócio

O sistema passa a suportar **dois tipos de debrum**, escolhidos por um toggle
**Aberto | Ribana** — tanto no módulo Debrum standalone quanto na seção Debrum do
cálculo de gramatura média.

- **Debrum Aberto** (comportamento original): tecido aberto, costura circular.
  Existe a lógica de **peças por tira** (a tira é subdividida em peças).
- **Debrum Ribana** (novo): tecido tubular **sem costura**. Não existe o conceito
  de peças por tira — a tira inteira já rende as peças.

Um mesmo bloco/peça pode ter **vários debruns de tipos diferentes** (ex.: gola
Aberto + punho Ribana). Cada debrum carrega seu próprio `tipo_debrum`.

## A única diferença entre os dois tipos

O cálculo do **rendimento da placa** (`pecas_por_placa`) é a única parte que
diverge. A partir de `pecas_por_placa`, todo o pipeline de peso e consumo é
**idêntico** (`peso_placa_real_g`, `peso_unitario_tecnico_g = peso_placa_real /
pecas_por_placa`, `gramatura_por_peca_g`, produção exata/sugerida).

| | Aberto | Ribana |
|---|---|---|
| Tiras por placa | `floor(altura_placa / largura_vies)` | `floor(altura_placa / largura_vies)` |
| Fator 2 | `floor(largura_placa / comprimento_peça)` | `largura_placa / comprimento_peça` (sem floor isolado) |
| `pecas_por_placa` | tiras × fator2 (inteiro) | `floor(tiras × largura_placa / comprimento_peça)` |
| `pecas_por_tira` | `floor(largura_placa / comprimento_peça)` | **NULL** (não se aplica) |

### Mapeamento de campos (reuso total — sem campo de entrada novo)

Os mesmos campos do Aberto são reusados; mudam apenas os rótulos na UI:

| Campo interno | Aberto (rótulo) | Ribana (rótulo) |
|---|---|---|
| `altura_placa_m` | Altura da placa | Comprimento da placa |
| `largura_vies_m` | Largura do viés | Largura do debrum |
| `largura_placa_m` | Largura da placa | Largura da ribana |
| `comprimento_vies_peca_m` | Comprimento por peça | Comprimento da tira |

### Exemplo (folha de referência da Alphabeto)

```
Comprimento da placa = 1,15 m   ÷ Largura do debrum = 0,042 m → 27 tiras  (floor de 27,38)
27 tiras × Largura ribana 1,60 m ÷ Comprimento da tira 0,48 m → 90 peças/placa  (floor de 90,0)
```

Os campos fixos seguem a mesma lógica do Aberto: altura operacional **1,15 m** e
altura real de consumo **1,35 m** (read-only).

## ⚠️ Decisões de arredondamento — A VALIDAR com a Alphabeto

Estas regras foram adotadas **provisoriamente** e precisam de validação com a
equipe de produção:

1. **Quantidade de tiras fracionada → arredonda para baixo (floor):** 27,38 → 27.
2. **`pecas_por_placa` fracionário → truncado para inteiro (floor do produto):**
   `floor(27 × 1,60 / 0,48) = floor(90,0) = 90`.

Como ambos os fatores são "achatados", o `pecas_por_placa` de Ribana acaba sendo
inteiro — por isso a coluna permanece `INTEGER` no banco. Se a validação com a
Alphabeto indicar outra regra (ex.: manter decimais ou arredondar para cima),
revisar `_rendimento_ribana` em `BACKEND/services/debrum_service.py` e o preview
client-side (`calcularPreviewDebrum` em `BlocoGramaturaCard.tsx` e `calcularLocal`
em `useDebrumCalculo.ts`).

## Modelagem de dados

- `debrum_run.tipo_debrum TEXT NOT NULL DEFAULT 'aberto'`.
- `debrum_run.pecas_por_tira` passou a ser **nullable** (NULL em Ribana).
  - Em bancos existentes (coluna era `INTEGER NOT NULL`), a migração reconstrói a
    tabela via `_relaxar_campos_pendentes_calculo_medio`
    (`BACKEND/repository/debrum_repository.py`), preservando os dados.
  - Registros antigos sem `tipo_debrum` caem no default `'aberto'`.

## Impacto nas telas

- **Histórico / Detalhe / Etapa 4 (cálculo médio):** badge de tipo (Aberto/Ribana),
  rótulos condicionais e ocultação de "peças por tira"/"Sequência" em Ribana.
- **Diagrama de corte (`DebrumCutDiagram`):** em Ribana mostra apenas as tiras,
  sem a subdivisão vertical por peça (que não existe no tubular).

## Pontos de extensão / fechamento

- Standalone: `POST /api/debrum` recebe `tipo_debrum`.
- Cálculo médio integrado: `DebrumIntegradoConfig.tipo_debrum` flui por
  `risco_corte_service._calcular_debrum_integrado` → `_persistir_debruns_integrados`.
- Fechamento pós-distribuição: `debrum_fechamento_service` reconstrói o
  `DebrumRunCreate` repassando `tipo_debrum`, então um Ribana é refechado como
  Ribana (mantendo `pecas_por_tira` NULL).
