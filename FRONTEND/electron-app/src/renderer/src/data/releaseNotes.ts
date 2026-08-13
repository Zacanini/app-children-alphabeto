// Notas de versão exibidas ao usuário (Home + tela "Novidades").
// Mantenha manualmente a cada release: adicione uma nova entrada no topo
// do array com a versão que vai bater com "version" em package.json.
// `titulo`/`resumo` são texto simples (sem markdown, sem emoji).
// `detalhes` é opcional e aceita markdown (títulos, negrito, código, tabelas, listas) —
// só inclua quando houver algo a explicar (fórmula, tabela); sem isso o item não mostra
// o botão "Ver detalhes".

export interface ReleaseNoteItem {
  titulo: string
  resumo: string
  detalhes?: string
}

export interface ReleaseNoteEntry {
  version: string
  date: string
  novidades: ReleaseNoteItem[]
  correcoes: ReleaseNoteItem[]
}

export const RELEASE_NOTES: ReleaseNoteEntry[] = [
  {
    version: '1.3.0',
    date: '2026-08-13',
    novidades: [],
    correcoes: [
      {
        titulo: 'Redistribuição proporcional quando o tecido não é suficiente',
        resumo: 'Quando a grade pedida não cabe no tecido disponível, todos os tamanhos voltam a ser reduzidos na mesma proporção — como já era antes.',
        detalhes: `
Quando a demanda pedida não cabe no tecido disponível, o sistema passa a seguir o mesmo raciocínio de uma conferência manual:

1. Monta o plano de corte da grade completa, sem se preocupar ainda com o limite de tecido.
2. Soma o consumo desse plano e divide pela quantidade de peças — essa é a **média real** (já considerando folha inteira e o desperdício da distribuição dupla, não uma estimativa).
3. Divide o tecido disponível por essa média real para saber quantas peças cabem de fato.
4. Redistribui esse total entre os tamanhos, mantendo a proporção da grade pedida.
5. Confere no plano de corte físico e ajusta se necessário, até garantir que o plano seja realmente cortável.

Antes, o sistema calculava com uma média estimada (sem considerar arredondamento de folha nem o desperdício da distribuição dupla) e aceitava o resultado do corte físico sem conferir se batia com essa estimativa. Quando o tecido acabava no meio do corte, o déficit inteiro caía sobre os últimos tamanhos da fila — geralmente os menores:

| Tamanho | Antes | Agora |
|---|---|---|
| 2 | 68% do pedido | 93% do pedido |
| 4 | 91% do pedido | 93% do pedido |
| 6, 8, 10, 12 | 98% do pedido | 93% do pedido |

Agora todos os tamanhos ficam na mesma proporção, sem nenhum tamanho sendo prejudicado sozinho — vale tanto para tecido calculado por metro quanto por quilo.
`,
      },
      {
        titulo: 'Histórico mostrando "kg" em telas de tecido calculado por metro',
        resumo: 'Corrigido: os históricos de Distribuição e de Risco mostravam valores em metros com o rótulo "kg".',
        detalhes: `
Telas afetadas: resumo de consumo da variante, riscos utilizados e consolidado final da estratégia (Histórico de Distribuição), além do card de peso médio (Histórico de Risco).

O sistema já sabe diferenciar tecido calculado por **peso** (kg) de tecido calculado por **comprimento** (metros), mas essa informação não estava chegando até esses componentes específicos — por isso eles sempre assumiam "kg", mesmo quando o cálculo era em metros.
`,
      },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-08-10',
    novidades: [
      {
        titulo: 'Cálculo de Viés no Debrum',
        resumo: 'O Debrum ganhou um terceiro tipo de cálculo, com a mesma lógica do Debrum Aberto.',
        detalhes: `
Cada medida tem um significado próprio no cálculo de Viés:

1. **Tiras por placa** = altura da placa ÷ largura do viés
   \`\`\`
   Ex.: altura da placa (1,15 m) ÷ largura do viés = quantidade de tiras por placa
   \`\`\`
2. **Peças por tira** = comprimento da placa enviesada ÷ comprimento de viés por peça
3. **Peças por placa** = tiras por placa × peças por tira *(cada tira rende essa quantidade de peças)*

Diferente do Aberto e do Ribana, o Viés **não soma peso/gramatura** ao cálculo médio da peça — ele serve só para dimensionar o consumo de tecido.
`,
      },
      {
        titulo: 'Relatório de consumo por período (kg / metros)',
        resumo: 'Nova tela Relatórios: mostra quanto tecido e quanto Debrum/Ribana foram gastos num período.',
        detalhes: `
- Total em **quilos** (tecidos calculados por peso) e em **metros** (tecidos calculados por comprimento) — sempre exibidos separados, nunca somados um com o outro.
- Consumo de **Debrum/Ribana** do período, convertido de gramas para quilos.
- Quebra de consumo por tecido e uma tabela com todos os lançamentos do período.
`,
      },
    ],
    correcoes: [
      {
        titulo: 'Margem de segurança do tecido: 2 cm → 1 cm',
        resumo: 'A margem somada ao consumo médio por peça caiu de 2 cm para 1 cm.',
        detalhes: `
O cálculo de consumo médio por peça (tecidos medidos em metro) soma uma margem de segurança ao resultado:

\`\`\`
consumo por peça (m) = metragem total ÷ quantidade de peças + margem de segurança
\`\`\`

A correção foi feita em dois lugares:

- Na constante que controla o cálculo (usada pelas telas de Cálculo Médio, Etapas 2 e 4).
- Na tela de detalhe de riscos antigos, que repetia o valor \`0.02\` direto no código em vez de usar a mesma constante — por isso ainda mostrava o valor errado antes da correção.
`,
      },
      {
        titulo: 'Debrum Ribana: altura real corrigida para 1,30 m',
        resumo: 'O cálculo de peso agora diferencia Aberto (1,35 m) de Ribana (1,30 m).',
        detalhes: `
| Tipo   | Altura real de consumo |
|--------|-------------------------|
| Aberto | 1,35 m                  |
| Ribana | 1,30 m                  |

Antes, os dois tipos usavam o mesmo valor (1,35 m) — o sistema não fazia essa distinção. Agora o Ribana usa a altura correta em todos os lugares onde esse cálculo aparece: no módulo Debrum e também dentro do Cálculo Médio por Peça.
`,
      },
      {
        titulo: 'Histórico: nomes não ficam mais escondidos',
        resumo: 'Ajustado o layout das tabelas de histórico para que nomes de arquivos e tecidos não fiquem cortados.',
      },
    ],
  },
]
