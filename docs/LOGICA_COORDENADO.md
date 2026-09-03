# Lógica do Cálculo Coordenado — Sistema Alphabeto

Este documento explica como funciona a **distribuição coordenada**: várias referências
cortadas do mesmo tecido ou malha. É um documento de regra de negócio, sem referência a
código.

> Pré-requisito: este documento assume o que já está descrito em `LOGICA_CALCULOS.md`
> (cálculo da média por peça e distribuição de uma referência).

---

## 1. O que é um coordenado

Um **coordenado** é um conjunto de referências que serão cortadas do **mesmo material**.
Por exemplo: quatro peças que se vestem juntas, todas saindo do mesmo rolo de tecido.

A diferença para a distribuição normal está no eixo:

| | Distribuição normal | Distribuição coordenada |
|---|---|---|
| Referências | 1 | N (tipicamente 4) |
| Material | N blocos (uma cor cada) | **1 bloco compartilhado** |
| Concorrência | os tamanhos disputam o tecido | as **referências** disputam o tecido |

> **Ponto importante:** cada referência mantém a **média dela**. Não existe uma média
> misturada do conjunto. A única coisa que "coordena" é o material compartilhado.

---

## 2. Fase 1 — Montar o conjunto

No módulo de média, você sobe os PDFs das N referências e calcula todos de uma vez. Cada
um é calculado exatamente como sempre foi, com a fórmula de sempre, e produz a média dele.
Ao final, as N referências são salvas agrupadas como um **conjunto**.

```
  ┌──────────────────────────────────────┐
  │ PDFs das referências (ex.: A, B, C, D)│
  └──────────────────┬───────────────────┘
                     ▼
  ┌──────────────────────────────────────┐
  │ Cada PDF calcula a média DELE         │
  │ (mesma fórmula de sempre)             │
  └──────────────────┬───────────────────┘
                     ▼
  ┌──────────────────────────────────────┐
  │ ✔ Conjunto salvo com as N referências │
  └──────────────────────────────────────┘
```

### Regra de validação

Como as referências vão dividir o **mesmo rolo**, elas precisam obrigatoriamente ter:

- o **mesmo tipo de cálculo** (não dá para coordenar tecido com meia malha: as unidades
  são diferentes, kg contra metros);
- a **mesma gramatura** (gramaturas diferentes são materiais diferentes).

O sistema recusa a criação do conjunto se qualquer uma dessas condições falhar.

---

## 3. Fase 2 — Informar o material e as grades

Na distribuição, você escolhe o **conjunto** (em vez de uma referência solta) e informa:

- **um** bloco de material: quantidade disponível e número de rolos;
- a **grade desejada de cada referência**.

> A **tara é descontada uma vez só**. Como o conjunto tem um bloco de material só, não
> existe tara por referência — seria descontar o mesmo rolo quatro vezes.

---

## 4. Fase 3 — Como o sistema decide

Esta é a parte que mais muda em relação ao que se fazia na mão, e vale ler com calma.

### 4.1 O problema da média

A média por peça carrega uma **margem de segurança** (+1 g por peça no tecido, +0,01 m por
peça na malha). Ela é uma estimativa deliberadamente conservadora.

Além disso, o consumo real só aparece depois que o plano de corte é montado, porque a chapa
não se fraciona: você corta 17 folhas inteiras, não 16,4. Dependendo de como a grade pedida
se encaixa nas páginas do risco, **o consumo real pode ficar abaixo ou acima da estimativa**.

Com uma referência isso já acontece. Com quatro, os erros se somam.

### 4.2 Por que isso importa

A pergunta "o material dá?" manda o cálculo para dois caminhos completamente diferentes.
Errar essa pergunta custa caro nos dois sentidos:

**Cenário A — a estimativa é pessimista**

| Referência | Peças | Média | Estimativa | Consumo real |
|---|---|---|---|---|
| A | 400 | 125 g | 50,00 kg | 49,20 kg |
| B | 360 | 130 g | 46,80 kg | 46,10 kg |
| C | 420 | 122 g | 51,24 kg | 50,30 kg |
| D | 380 | 128 g | 48,64 kg | 47,90 kg |
| **Total** | | | **196,68 kg** | **193,50 kg** |

Material disponível: **195 kg**.

Pela estimativa: `196,68 > 195` → "não dá" → o sistema rateia e **corta as quatro grades**.
Na realidade: `193,50 ≤ 195` → **dava**. As quatro grades cheias cabiam.

Resultado de confiar na estimativa: produção perdida nas quatro referências, sem motivo.

**Cenário B — a estimativa é otimista**

Soma das estimativas: **191,00 kg**. Disponível: **195 kg** → "dá" → manda cortar tudo.
Consumo real: **199,40 kg** → a quarta referência não fecha, e isso só é descoberto depois
que as três primeiras já foram cortadas.

### 4.3 A solução: medir antes de decidir

Antes de decidir qualquer coisa, o sistema **monta o plano de corte completo de cada
referência** e soma os consumos reais. É esse número que decide.

A conta pela média continua sendo feita e **continua aparecendo na tela** — é o número que
você confere na mão. Ela só deixou de ser quem decide. Quando as duas discordam, o sistema
**avisa explicitamente** e segue o plano real.

> Isso elimina de vez a situação de "deu pela média, mas na hora de cortar não fechou".

---

## 5. Fase 3 — O fluxo completo

```
  ┌───────────────────────────────────────────┐
  │ Conjunto + material + grade de cada ref.  │
  └────────────────────┬──────────────────────┘
                       ▼
  ┌───────────────────────────────────────────┐
  │ MEDIR: monta o plano de corte completo de │
  │ cada referência e soma os consumos reais  │
  └────────────────────┬──────────────────────┘
                       ▼
            ┌──────────────────────┐
            │ Consumo real ≤       │
            │ material disponível? │
            └───┬──────────────┬───┘
                │              │
               SIM            NÃO
                │              │
                ▼              ▼
   ┌────────────────────┐  ┌──────────────────────────────┐
   │ ✔ Entrega as N     │  │ RATEIO: divide o material em │
   │   grades cheias    │  │ N partes IGUAIS              │
   │   (sem rateio)     │  │ ex.: 100 kg ÷ 4 = 25 kg cada │
   └────────────────────┘  └───────────────┬──────────────┘
                                           ▼
                           ┌──────────────────────────────┐
                           │ Cada referência distribui a  │
                           │ fatia dela pelo mix da grade │
                           └───────────────┬──────────────┘
                                           ▼
                                 ┌──────────────────┐
                                 │ ✔ Resultado final│
                                 └──────────────────┘
```

---

## 6. O rateio: por que é igual e não proporcional

Quando o material não dá, o sistema **ignora a grade** e divide em partes iguais:

```
100 kg ÷ 4 referências = 25 kg para cada
```

A divisão é igual **independentemente do número de peças** de cada referência. Duas razões:

1. **É determinístico e auditável.** Qualquer pessoa refaz a conta na mão em cinco segundos
   e chega no mesmo número. Não existe "a última referência da fila apanhou" — todas
   partem exatamente do mesmo ponto.
2. **Num coordenado as grades tendem a ser parecidas**, porque as peças se vestem juntas e
   são produzidas em quantidades semelhantes. Quando as grades são parecidas, dividir igual
   **é** dividir proporcional.

E o desequilíbrio tende a ser pequeno justamente por isso: se as grades são parecidas,
todas as referências ficam curtas na mesma medida.

---

## 7. O que sobra da fatia

Cada referência usa da fatia dela o que o plano de corte precisar, e **o que
sobrar fica com ela** — não volta para as outras.

Na prática sobra muito pouco. Como as referências de um coordenado têm
gramatura e quantidade parecidas, a fatia quase sempre é menor do que a
referência precisaria, e ela consome praticamente tudo. O que resta é o
resíduo de chapa inteira, na casa de gramas.

Quando aparece uma sobra grande numa referência, é sinal de que aquele risco
destoa do conjunto — vale conferir se o cadastro está certo. O sistema mostra
esse valor no resultado, mas não toma nenhuma decisão por conta própria.

> **Por que não redistribuir a sobra?** Porque a previsibilidade vale mais que
> os últimos gramas. Com a divisão igual você confere a conta na mão em cinco
> segundos: material ÷ número de referências. Redistribuir produziria fatias
> desiguais e um resultado que ninguém consegue refazer no papel.

## 8. O que significa "não deu"

Uma referência **"não deu"** quando faltou material de verdade e a redistribuição
proporcional precisou ser acionada.

**Não é** a mesma coisa que "faltou peça". O risco de corte trabalha com chapas inteiras,
então é normal sobrar ou faltar uma peça de um tamanho por arredondamento. O sistema tolera
resíduo de **até 1 peça por tamanho** — exatamente a mesma tolerância da distribuição
normal.

Uma referência que entregou 97% da grade dentro da fatia dela **deu**.

---

## 9. Como ler o resultado

| Dado | Significado |
|---|---|
| **Consumo estimado pela média** | A conta pela média (peças × média de cada referência). Informativo — é o número que você confere na mão |
| **Consumo real medido** | O consumo das grades cheias medido no plano de corte. **É este que decidiu** |
| **Aviso de divergência** | Aparece quando os dois números discordam sobre caber ou não. O sistema seguiu o real |
| **Coube direto** | Sim = as grades cheias couberam, sem rateio. Não = o material foi dividido em partes iguais |
| **Fatia recebida** | Quanto material coube a cada referência ao final |
| **Fechou a grade** | Se aquela referência atendeu a grade pedida |
| **Consumo total** | Material efetivamente gasto pelo conjunto |
| **Sobrando** | Material disponível − consumo total |
| **Aproveitamento** | Percentual do material que virou peça |

> A **sobra do conjunto** não é a soma das sobras de cada referência. No caminho em que
> tudo coube, cada referência foi calculada contra o material total, então a "sobra" que
> aparece dentro de uma referência isolada não tem significado sozinha. Quem sabe a sobra
> verdadeira é o conjunto.

Cada referência continua entregando o **plano de corte dela** — página, número de chapas e
produção por tamanho — exatamente no formato de sempre.
