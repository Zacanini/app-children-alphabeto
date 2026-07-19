# Lógica Final do Debrum

> Para o suporte a **malha tubular (Debrum Ribana)** e o toggle Aberto | Ribana, ver [DEBRUM_RIBANA.md](DEBRUM_RIBANA.md). Este documento descreve o Debrum Aberto (comportamento base) e a separação de grandezas, válida para ambos os tipos.

Este documento registra a correção conceitual do Debrum no sistema. O ponto central é separar duas grandezas que parecem parecidas na tela, mas servem para decisões diferentes:

- `peso_unitario_tecnico_g`: peso físico/técnico do Debrum em uma peça. É o valor que entra no peso médio da roupa.
- `gramatura_por_peca_g`: consumo rateado do lote ou do plano. É valor de auditoria/fechamento, não deve inflar a média da peça.

## Por que a conta antiga inflava

Quando o módulo de média calculava Debrum para um risco com poucas peças, ele arredondava o consumo para uma placa inteira e dividia esse peso pelo total pequeno do risco.

Exemplo: uma placa pesa `405 g` e o risco inicial tem `15 peças`.

```text
405 / 15 = 27 g/peça
```

Esse `27 g` é o rateio daquele lote pequeno. Ele não representa o peso físico de uma peça de Debrum. Usar esse valor como acréscimo da roupa derruba a produção na distribuição, porque a peça passa a parecer muito mais pesada do que realmente é.

## Variáveis

| Variável | Significado | Uso |
| --- | --- | --- |
| `altura_placa_m` | altura operacional da placa | rendimento de tiras e peças |
| `altura_placa_real_m` | altura real para consumo | peso/consumo da placa |
| `largura_placa_m` | largura útil da placa | peças por tira |
| `largura_vies_m` | largura de cada tira de viés | tiras por placa |
| `comprimento_vies_peca_m` | comprimento de viés usado em uma peça | peças por tira |
| `gramatura_linear_g_m` | peso linear do tecido do Debrum em g/m | peso da placa |
| `total_pecas` | quantidade do lote ou plano | rateio/auditoria |

Valores fixos atuais:

```text
altura_placa_m = 1,15 m
altura_placa_real_m = 1,35 m
```

## Fórmulas

Rendimento operacional:

```text
tiras_por_placa = floor_seguro(altura_placa_m / largura_vies_m)
pecas_por_tira = floor_seguro(largura_placa_m / comprimento_vies_peca_m)
pecas_por_placa = tiras_por_placa * pecas_por_tira
```

Peso técnico por peça:

```text
peso_placa_real_g = altura_placa_real_m * gramatura_linear_g_m
peso_unitario_tecnico_g = peso_placa_real_g / pecas_por_placa
```

Consumo rateado do lote/plano:

```text
placas_necessarias = total_pecas / pecas_por_placa
placas_para_consumo = arredondar_placas_meia(placas_necessarias)
```

Regra da meia placa (definida na reunião com a Alphabeto em 16/07/2026): a placa pode ser cortada pela metade, então o consumo fecha em passos de 0,5 placa, sempre para cima.

```text
fração ≤ 0,5 → sobe para X,5   (ex.: 5,2 → 5,5)
fração > 0,5 → sobe para X+1   (ex.: 5,7 → 6,0)
valor inteiro → mantém          (ex.: 5,0 → 5,0)
peso_total_placas_g = placas_para_consumo * peso_placa_real_g
gramatura_por_peca_g = peso_total_placas_g / total_pecas
```

## Exemplo oficial

Entrada:

```text
largura_placa_m = 1,60
altura_placa_m = 1,15
altura_placa_real_m = 1,35
largura_vies_m = 0,033
comprimento_vies_peca_m = 0,50
gramatura_linear_g_m = 300
total_pecas inicial = 15
```

Cálculo:

```text
peso_placa_real_g = 1,35 * 300 = 405 g
tiras_por_placa = floor(1,15 / 0,033) = 34
pecas_por_tira = floor(1,60 / 0,50) = 3
pecas_por_placa = 34 * 3 = 102
peso_unitario_tecnico_g = 405 / 102 = 3,97 g
```

Para a média da roupa, o Debrum correto é `+3,97 g`, arredondado pelo fluxo da média para compor o peso final. O valor `405 / 15 = 27 g` continua existindo apenas como rateio do consumo de um lote pequeno.

## Fluxo no sistema

### 1. Módulo de média

Quando o usuário marca Debrum/Viés no cálculo médio, o backend calcula e salva um `debrum_run` com:

```text
source_context = calculo_medio_mesmo_tecido
risk_cut_id = id do risco salvo
distribution_run_id = null
```

Esse registro guarda as dimensões, a sequência de corte, o peso da placa e o `peso_unitario_tecnico_g`. Os campos de lote/plano (`total_pecas`, `placas_necessarias`, `placas_para_consumo`, produções e rateio) ficam pendentes até existir uma distribuição salva. O peso médio da roupa usa apenas:

```text
peso_debrum_g_peca = peso_unitario_tecnico_g
peso_medio_final = peso_roupa_g_peca + round(peso_debrum_g_peca)
```

### 2. Distribuição

A distribuição usa o peso médio corrigido do risco. Assim, a produção não é reduzida por um rateio artificial de lote pequeno.

Ao salvar o histórico da distribuição, o backend tenta fechar o Debrum automaticamente. Esse fechamento não bloqueia o salvamento da distribuição; se falhar, o histórico principal continua salvo.

### 3. Fechamento pós-distribuição

Depois que a distribuição é salva, o sistema calcula a produção real do plano na seguinte prioridade:

```text
consolidado_final.producao_plano_corte_total
variantes.producao_plano_corte
variante_base.producao_plano_corte
producao_plano_corte_tamanhos
producao_tamanhos
```

Com essa produção real, ele atualiza o registro original em `debrum_run`:

```text
source_context = calculo_medio_mesmo_tecido
risk_cut_id = id do risco
distribution_run_id = id da distribuição salva
total_pecas = produção real do plano
```

Exemplo com `492 peças` no plano:

```text
pecas_por_placa = 102
peso_placa_real_g = 405
placas_para_consumo = arredondar_placas_meia(492 / 102 = 4,82) = 5
peso_total_placas_g = 5 * 405 = 2025 g
gramatura_por_peca_g = 2025 / 492 = 4,12 g
```

Nesse fechamento, o `peso_unitario_tecnico_g` continua `3,97 g`. O `4,12 g` é o consumo real rateado do plano, útil para auditoria e comparação.

### 4. Módulo Debrum independente

O módulo Debrum independente também exibe os dois valores:

- peso técnico por peça, calculado por uma placa e sua capacidade;
- consumo rateado por peça, calculado pela quantidade informada ou pela produção real da distribuição selecionada.

Assim, o operador consegue ver o consumo do plano sem misturar esse rateio com o peso físico usado na média da roupa.
## Vários debruns na mesma peça

Uma peça pode ter mais de um tipo de debrum no mesmo tecido (ex: um na gola e outro no punho). O módulo de média aceita quantos debruns forem necessários, e cada um pode receber um **nome opcional** (ex: "gola", "punho") para facilitar a leitura nos históricos. Sem nome, o sistema exibe "Debrum 1", "Debrum 2" etc.

### Como cada debrum é tratado

- Cada debrum tem suas próprias medidas (largura da placa, largura do viés, comprimento por peça) e portanto seu próprio `peso_unitario_tecnico_g` e seu próprio rendimento (`pecas_por_placa`).
- Cada debrum gera um registro próprio em `debrum_run`, com `label` (nome) e `display_order` (ordem de exibição).
- No fechamento pós-distribuição, **todos** os debruns pendentes do risco são fechados com a **mesma produção real** do plano — cada um calcula seu próprio rateio (`gramatura_por_peca_g`), pois os rendimentos diferem.

### Regra de arredondamento — round da soma (importante para o cliente)

O acréscimo no peso médio da roupa é calculado **somando primeiro os pesos técnicos exatos de todos os debruns e arredondando uma única vez sobre o total**:

```text
peso_medio_final = peso_roupa + round(peso_debrum_1 + peso_debrum_2 + ...)
```

**Exemplo:** dois debruns de 3,4 g cada.

```text
Round da soma (regra adotada):
  round(3,4 + 3,4) = round(6,8) = 7 g  ✔

Se fosse soma dos rounds (NÃO usado):
  round(3,4) + round(3,4) = 3 + 3 = 6 g  ✘
```

Ou seja: o sistema preserva as casas decimais de cada debrum até o final e só converte para gramas inteiras no total. Isso evita acumular erro de arredondamento a cada debrum — com vários debruns, arredondar um por um poderia subestimar (ou superestimar) o consumo em 1 g ou mais por peça, o que em milhares de peças vira quilos de tecido. Com um único debrum o comportamento é idêntico ao anterior.
