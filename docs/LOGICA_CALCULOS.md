# Lógica de Cálculos — Sistema Alphabeto

Este documento descreve os fluxos de cálculo do sistema de forma matemática e lógica, sem referências a código.

---

## 1. Cadastro do Risco de Corte (Peso Médio por Peça)

O risco de corte é um mapa do tecido extraído de um PDF. Cada página do PDF representa uma folha de corte com suas dimensões e os tamanhos/quantidades de peças que produz.

### Dados extraídos de cada página

| Campo | Descrição |
|-------|-----------|
| **M** (Código) | Identificador do modelo (ex: `B62969BER.R01`) |
| **Comprimento** | Comprimento da folha em cm |
| **Largura** | Largura da folha em cm |
| **N** | Quantidade total de itens no risco |
| **Tamanho (T)** | Código do tamanho (numérico: 2, 4, 6... ou alfabético: P, M, G, GG) |
| **Peças (P)** | Quantidade de peças daquele tamanho por chapa |
| **Grades** | Lista de {tamanho, quantidade} — suporta múltiplos tamanhos por página |

### Fórmula do Peso Médio

```
Para cada página:
  comprimento_arredondado = ⌈comprimento⌉ + 3 cm

Comprimento total:
  comprimento_total = Σ comprimento_arredondado  (de todas as páginas)

Peso total (kg):
  peso_total = (comprimento_total / 100) × gramatura_metro / 1000

Peso médio por peça (g):
  peso_médio = (peso_total × 1000) / quantidade_total_peças

Peso final (com margem de segurança):
  peso_final = ⌊peso_médio⌋ + 1 g
```

> Os 3 cm adicionados representam a margem de corte entre folhas.
> O +1 g final é uma margem de segurança para evitar subestimar o consumo.

### Página Simples vs. Página Dupla

- **Simples**: Apenas 1 tamanho por página (ex: somente tamanho 4)
- **Dupla**: 2 ou mais tamanhos na mesma página (ex: tamanho 2 e tamanho 12 juntos)

### Fluxo: Cadastro do Risco

```
  ┌──────────────┐
  │ PDF do Risco │
  └──────┬───────┘
         ▼
  ┌─────────────────────────────┐
  │ Extrair dados de cada página│
  └──────────────┬──────────────┘
                 ▼
       ┌─────────────────────┐
       │ Quantos tamanhos    │
       │ na página?          │
       └────┬───────────┬────┘
            │           │
      1 tamanho    2+ tamanhos
            │           │
            ▼           ▼
      ┌──────────┐ ┌──────────┐
      │ Simples  │ │  Dupla   │
      └────┬─────┘ └────┬─────┘
           │             │
           └──────┬──────┘
                  ▼
  ┌────────────────────────────────┐
  │ Somar comprimentos arredondados│
  └──────────────┬─────────────────┘
                 ▼
  ┌────────────────────────────┐
  │ Calcular peso total em kg  │
  └──────────────┬─────────────┘
                 ▼
  ┌────────────────────────────────┐
  │ Calcular peso médio por peça   │
  └──────────────┬─────────────────┘
                 ▼
  ┌────────────────────────────┐
  │ Adicionar +1g de segurança │
  └──────────────┬─────────────┘
                 ▼
  ┌────────────────────────────────┐
  │ ✔ Peso Médio Final registrado  │
  └────────────────────────────────┘
```

---

## 2. Distribuição de Produção

A distribuição calcula quantas peças de cada tamanho podem ser produzidas a partir de uma quantidade de tecido disponível, respeitando o risco de corte cadastrado.

### Dados de entrada

| Campo | Descrição |
|-------|-----------|
| **Risco de corte** | Risco previamente cadastrado (com estrutura de páginas) |
| **Kg disponível** | Quantidade total de tecido em kg |
| **Qtd. de rolos** | Número de rolos de tecido |
| **Demanda por tamanho** | Quantidade desejada de cada tamanho (ex: tam 2 = 300, tam 4 = 500) |

### Etapa 1 — Desconto da Tara

Cada rolo de tecido perde tecido na emenda. A tara desconta esse peso:

```
tara_por_rolo = gramatura_metro / 1000  (kg)
tara_total = quantidade_rolos × tara_por_rolo
kg_ajustado = kg_disponível - tara_total
```

> Se kg_ajustado ≤ 0, a distribuição é bloqueada.

### Fluxo geral da distribuição

```
  ┌──────────────────────────────┐
  │ Entrada: Kg, Rolos, Demanda  │
  └──────────────┬───────────────┘
                 ▼
  ┌──────────────────────────┐
  │ Descontar Tara dos rolos │
  └──────────────┬───────────┘
                 ▼
  ┌──────────────────────────┐
  │ Kg Ajustado disponível   │
  └──────────────┬───────────┘
                 ▼
  ┌──────────────────────────────┐
  │ Analisar estrutura do risco  │
  └──────────┬───────────────────┘
             ▼
    ┌──────────────────┐
    │ Tem página dupla?│
    └───┬──────────┬───┘
        │          │
       SIM        NÃO
        │          │
        ▼          ▼
  ┌───────────┐ ┌────────────────┐
  │ Fluxo     │ │ Fluxo          │
  │ Pág.Dupla │ │ Gramatura Real │
  │ (Seção 4) │ │ (Seção 3)      │
  └─────┬─────┘ └───────┬────────┘
        │               │
        └───────┬───────┘
                ▼
       ┌──────────────┐
       │ É viável?    │
       └──┬────────┬──┘
          │        │
         SIM      NÃO
          │        │
          ▼        ▼
  ┌────────────┐ ┌───────────────────────┐
  │ Demanda    │ │ Redistribuição        │
  │ atendida   │ │ proporcional aplicada │
  │ 100%       │ │ (Seção 5)             │
  └────────────┘ └───────────────────────┘
```

---

## 3. Fluxo SEM Página Dupla (Gramatura Real)

Quando todas as páginas do risco são simples (1 tamanho por página), o sistema calcula o consumo real por tamanho.

### Etapa 2 — Gramatura real por tamanho

Para cada tamanho, calcula-se quanto tecido uma peça realmente consome:

```
gramatura_peça(tamanho) = (⌈comprimento⌉ + 3) / 100 × gramatura_metro / x_riscado
```

Onde x_riscado = quantas peças daquele tamanho cabem em uma chapa.

> Tamanhos maiores geralmente consomem mais tecido por peça porque são cortados com menos peças por chapa.

### Etapa 3 — Consumo real por tamanho

```
folhas(tamanho) = demanda(tamanho) / x_riscado
consumo_kg(tamanho) = folhas × (⌈comprimento⌉ + 3) / 100 × gramatura_metro / 1000
consumo_total = Σ consumo_kg  (de todos os tamanhos)
```

### Etapa 4 — Verificação de viabilidade

```
Se consumo_total ≤ kg_ajustado:
    → Demanda original atendida integralmente
Senão:
    → Aplicar redistribuição proporcional (ver Seção 5)
```

### Etapa 5 — Plano de corte (alocação de chapas)

O sistema gera o plano físico de quantas chapas cortar em cada página do risco:

```
  ┌───────────────────────────┐
  │ Gramatura real calculada  │
  └─────────────┬─────────────┘
                ▼
     ┌─────────────────────┐
     │ Demanda cabe no kg? │
     └──┬──────────────┬───┘
        │              │
       SIM            NÃO
        │              │
        ▼              ▼
  ┌───────────┐ ┌──────────────────────┐
  │ Demanda   │ │ Redistribuir         │
  │ original  │ │ proporcionalmente    │
  └─────┬─────┘ └──────────┬───────────┘
        │                  │
        └────────┬─────────┘
                 ▼
  ┌──────────────────────────────────────────┐
  │ Alocar chapas para cada página simples:  │
  │ chapas = ⌈saldo / peças_por_chapa⌉      │
  └──────────────────┬───────────────────────┘
                     ▼
  ┌──────────────────────────────────────────┐
  │ Verificar limite de kg em cada página    │
  └──────────────────┬───────────────────────┘
                     ▼
  ┌──────────────────────────────┐
  │ ✔ Plano de Corte Final       │
  └──────────────────────────────┘
```

---

## 4. Fluxo COM Página Dupla (Consumo por Folha)

Quando o risco contém páginas duplas, não é possível calcular a gramatura real por tamanho isoladamente (pois a folha é compartilhada entre tamanhos). O sistema usa o consumo pela folha inteira.

### Cálculo de kg por chapa (folha inteira)

```
kg_por_chapa = (⌈comprimento⌉ + 3) / 100 × gramatura_metro / 1000
kg_total_página = chapas × kg_por_chapa
```

### Alocação inteligente de chapas

O algoritmo processa as páginas na seguinte ordem de prioridade:

**1. Páginas duplas primeiro** (maior tamanho primeiro, ordem decrescente):

```
Para cada página dupla {tam_A: qtd_A, tam_B: qtd_B}:

  1. Identificar tamanho com maior saldo (demanda pendente)
  2. Identificar tamanho mais eficiente (mais peças/chapa)

  Se prioridade = mais eficiente:
      chapas = ⌊saldo_prioridade / peças_por_chapa⌋
  Senão:
      chapas = min(⌊saldo_A / qtd_A⌋, ⌊saldo_B / qtd_B⌋)

  3. Limitar ao kg disponível restante
  4. Produzir: chapas × peças_por_chapa (para cada tamanho da página)
```

**2. Páginas simples depois** (maior tamanho primeiro):

```
Para cada página simples {tam: qtd_por_chapa}:
  chapas = ⌈saldo(tam) / qtd_por_chapa⌉
  Limitar ao kg disponível restante
```

### Busca por bisseção (quando não cabe)

Se a demanda original não cabe no tecido, o sistema busca por bisseção binária o maior número total de peças que cabe:

```
mínimo = 0, máximo = demanda_total
Enquanto mínimo ≤ máximo:
    meio = (mínimo + máximo) / 2
    Gerar plano com 'meio' peças (Hamilton/Hare)
    Se kg_gasto ≤ kg_ajustado:
        melhor = meio, mínimo = meio + 1
    Senão:
        máximo = meio - 1
```

### Fluxo: Página Dupla

```
  ┌──────────────────────────┐
  │ Risco com página dupla   │
  └──────────────┬───────────┘
                 ▼
  ┌──────────────────────────────┐
  │ Tentar atender demanda total │
  └──────────────┬───────────────┘
                 ▼
     ┌───────────────────────┐
     │ Kg gasto ≤ Kg ajust.? │
     └───┬───────────────┬───┘
         │               │
        SIM             NÃO
         │               │
         ▼               ▼
  ┌──────────────┐ ┌────────────────────────────┐
  │ Demanda      │ │ Busca por bisseção:        │
  │ atendida ✔   │ │ encontrar máximo de peças  │
  └──────────────┘ │ que cabem no tecido        │
                   └──────────────┬─────────────┘
                                  ▼
                   ┌──────────────────────────────┐
                   │ Hamilton/Hare proporcional    │
                   └──────────────┬───────────────┘
                                  ▼
                   ┌──────────────────────────────┐
                   │ Alocar chapas duplas primeiro │
                   └──────────────┬───────────────┘
                                  ▼
                   ┌──────────────────────────────┐
                   │ Alocar chapas simples depois  │
                   └──────────────┬───────────────┘
                                  ▼
                   ┌──────────────────────────────┐
                   │ ✔ Plano de Corte Final        │
                   └──────────────────────────────┘
```

---

## 5. Redistribuição Proporcional (Hamilton/Hare)

Quando o tecido é insuficiente para toda a demanda, cada tamanho é reduzido proporcionalmente usando o Método de Maiores Restos.

### Algoritmo

```
total_desejado = Σ demanda(tamanho)

Para cada tamanho:
  proporção = demanda(tamanho) / total_desejado
  quota_exata = peças_possíveis × proporção
  quota_inteira = ⌊quota_exata⌋
  resto = quota_exata - quota_inteira

sobra = peças_possíveis - Σ quota_inteira

Ordenar tamanhos por resto (decrescente)
Para i de 1 até sobra:
  quota(tamanho_i) += 1
```

> A soma final é **exatamente** igual a `peças_possíveis`, sem decimais. Todos os tamanhos mantêm a mesma proporção do mix original.

### Exemplo

| Tamanho | Demanda | Proporção | Quota exata | Quota inteira | Resto |
|---------|---------|-----------|-------------|---------------|-------|
| 2       | 45      | 12.9%     | 5.68        | 5             | 0.68  |
| 4       | 35      | 10.1%     | 4.43        | 4             | 0.43  |
| 6       | 56      | 16.1%     | 7.08        | 7             | 0.08  |
| 8       | 67      | 19.3%     | 8.47        | 8             | 0.47  |
| 10      | 80      | 23.0%     | 10.11       | 10            | 0.11  |
| 12      | 65      | 18.7%     | 8.22        | 8             | 0.22  |
| **Total** | **348** | | | **42** | |

Sobra = 44 - 42 = **2 peças** → vão para tamanhos 2 (resto 0.68) e 8 (resto 0.47).

**Resultado**: {2: **6**, 4: 4, 6: 7, 8: **9**, 10: 10, 12: 8} = **44 peças**

---

## 6. Redistribuição da Sobra (Base + Sobra)

Quando a distribuição base é viável e ainda sobra tecido, o sistema pode redistribuir o restante em uma segunda rodada.

### Fluxo: Redistribuição da Sobra

```
  ┌────────────────────────────┐
  │ Distribuição Base executada│
  └──────────────┬─────────────┘
                 ▼
      ┌───────────────────────────┐
      │ Viável e kg sobrando > 0? │
      └───┬───────────────────┬───┘
          │                   │
         SIM                 NÃO
          │                   │
          ▼                   ▼
  ┌──────────────────────┐  ┌───────────────────────┐
  │ Calcular peças extras│  │ Fim: apenas base      │
  │ = ⌊kg_sobra × 1000  │  └───────────────────────┘
  │   / gram_média_real⌋ │
  └──────────┬───────────┘
             ▼
    ┌───────────────────┐
    │ Peças extras > 0? │
    └──┬─────────────┬──┘
       │             │
      SIM           NÃO → Fim: apenas base
       │
       ▼
  ┌────────────────────────────────────┐
  │ Gerar grade proporcional da sobra  │
  │ via Hamilton/Hare                  │
  └──────────────────┬─────────────────┘
                     ▼
  ┌────────────────────────────────────┐
  │ Executar nova distribuição         │
  │ usando apenas o kg sobrando        │
  └──────────────────┬─────────────────┘
                     ▼
  ┌────────────────────────────────────┐
  │ ✔ Consolidar resultado:            │
  │   Base + Sobra                     │
  └────────────────────────────────────┘
```

### Consolidado final

```
produção_total(tamanho) = base(tamanho) + sobra(tamanho)
kg_gasto_total = kg_base + kg_sobra
percentual = (kg_gasto_total / kg_disponível_original) × 100
```

---

## 7. Dados do Resultado

### Por distribuição

| Dado | Significado |
|------|-------------|
| **Viável** | Toda a demanda foi atendida e o kg gasto não excedeu o disponível |
| **Kg disponível inicial** | Kg informado pelo usuário (antes da tara) |
| **Kg ajustado** | Kg disponível após descontar a tara dos rolos |
| **Kg gasto** | Tecido efetivamente consumido pela produção |
| **Kg sobrando** | Tecido restante (kg_ajustado − kg_gasto) |
| **Total de chapas** | Quantidade total de folhas a serem cortadas |
| **% Utilização** | (kg_gasto / kg_ajustado) × 100 |

### Por página do risco (plano de corte)

| Dado | Significado |
|------|-------------|
| **Nº da página** | Qual página do PDF usar |
| **Tamanhos na página** | Quais tamanhos e quantas peças por chapa |
| **É dupla** | Se a página tem 2+ tamanhos |
| **Qtd. chapas** | Quantas vezes cortar essa página |
| **Produção** | Total de peças produzidas (chapas × peças/chapa) |
| **Kg utilizado** | Tecido consumido por essa página |

### Métodos de cálculo

| Método | Quando é usado |
|--------|---------------|
| **gramatura_real** | PDF sem páginas duplas — consumo calculado por tamanho |
| **consumo_folha** | PDF com páginas duplas — consumo calculado pela folha inteira |
| **media_global** | Sem dados de página — usa apenas o peso médio por peça |

---

## 8. Ordenação de Tamanhos (Prioridade)

O sistema processa tamanhos maiores primeiro para otimizar o uso de tecido:

| Tipo | Ordem (crescente) |
|------|-------------------|
| Numéricos | 2 → 4 → 6 → 8 → 10 → 12 |
| Alfabéticos | PP → P → M → G → GG → XG |

> No processamento de chapas, a ordem é **decrescente** (do maior para o menor).
