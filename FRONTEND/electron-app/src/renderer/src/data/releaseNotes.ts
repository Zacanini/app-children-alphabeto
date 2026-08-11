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
