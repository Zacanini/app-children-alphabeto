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
    version: '1.7.3',
    date: '2026-09-08',
    novidades: [],
    correcoes: [
      {
        titulo: 'Rateio do coordenado agora segue o consumo de cada referência',
        resumo:
          'Quando o material não dá, o coordenado dividia o disponível em partes iguais entre as referências. Agora divide na proporção do que cada uma consome: quem gasta mais recebe mais, e todas fecham a mesma fração da grade.',
        detalhes: `### O que acontecia

Com material insuficiente, o sistema dividia igual: 1.928 m entre 2 referências dava 964 m
para cada. Mas as referências não custam o mesmo. Se uma gasta 1.616 m e a outra 552 m, a
pequena recebia material que não conseguia usar enquanto a grande ficava curta.

### O que mudou

A fatia passa a ser a fração que a referência representa do consumo total:

\`\`\`
Referência 1: 1.616 m de 2.168 m = 74,5%  ->  1.928 x 74,5% = 1.436 m
Referência 2:   552 m de 2.168 m = 25,5%  ->  1.928 x 25,5% =   492 m
\`\`\`

| | Antes | Agora |
| --- | --- | --- |
| Divisão | material ÷ nº de referências | proporcional ao consumo de cada uma |
| Efeito | a menor sobrava, a maior faltava | todas fecham a mesma fração da grade |
| Rodadas | 1 | 1 |

O consumo da grade cheia e o percentual de cada referência agora aparecem na tela de
resultado, ao lado da fatia recebida — dá para refazer a conta na mão.

### O que não mudou

Continua sendo **uma passada só**: não existe realocação de sobra entre referências. O
caminho em que o material é suficiente, o cálculo da média, o plano de corte e a
distribuição comum seguem exatamente iguais.`
      }
    ]
  },
  {
    version: '1.7.2',
    date: '2026-09-02',
    novidades: [],
    correcoes: [
      {
        titulo: 'Rateio do coordenado quando o material não dá',
        resumo:
          'Quando o material era insuficiente, o coordenado dividia em partes iguais mas logo em seguida redistribuía as sobras entre as referências, e as fatias terminavam desiguais. Agora ele faz o que foi combinado: divide igual e distribui cada fatia pelo mix da grade, sem rodadas de realocação.',
        detalhes: `### O que acontecia

A regra combinada era simples: material dividido em partes iguais, cada fatia distribuída
pelo mix da referência. Mas depois do rateio o sistema entrava num ciclo de realocação —
recolhia o que sobrava em cada referência e passava para as outras, repetindo até não valer
mais a pena.

O resultado eram fatias bem diferentes das esperadas. Num caso real de 198,50 kg entre 4
referências, em vez de 49,63 kg para cada, as fatias terminaram em 49,63 / 139,58 / 49,63 /
37,56 — impossível de conferir na mão.

### O que mudou

\`\`\`
90 kg ÷ 3 referências = 30 kg para cada
\`\`\`

Cada referência distribui os 30 kg pelo mix da grade dela, e acabou. Sem rodadas.

| | Antes | Agora |
| --- | --- | --- |
| Fatias | desiguais, após realocação | **iguais**: material ÷ nº de referências |
| Rodadas | até 10 | 1 |
| Conferir na mão | impossível | uma divisão |

O que sobra numa fatia fica com a referência dela — não volta para as outras. Na prática
sobra pouco: como as referências de um coordenado têm gramatura e quantidade parecidas, a
fatia quase sempre é menor do que a referência precisaria e ela consome quase tudo. Uma
sobra grande é sinal de que aquele risco destoa do conjunto, e o sistema mostra o valor
para você conferir o cadastro.

### O que não mudou

O caminho em que o material é suficiente continua exatamente igual, assim como o cálculo
da média, o plano de corte e a distribuição comum.`
      }
    ]
  },
  {
    version: '1.7.1',
    date: '2026-09-01',
    novidades: [],
    correcoes: [
      {
        titulo: 'Distribuição errada quando a média tinha viés',
        resumo:
          'Riscos de Tecido calculados com viés entravam na Distribuição com um consumo por peça muito maior que o real, o que gerava falta de tecido e redistribuição proporcional sem necessidade. A Distribuição agora usa exatamente a mesma média que aparece no Cálculo Médio.',
        detalhes: `### O que acontecia

O Cálculo Médio mostrava a média certa, mas a Distribuição lia o risco por outro caminho
e reconstruía a média com a regra de peso (gramas inteiras) em vez da regra de metros.

Num risco real de 1554 peças, a média de **1,0365 m/peça** virava **2 m/peça** na
Distribuição — quase o dobro. Com 1950 m e 22 rolos, o sistema concluiu que só cabiam
964 peças e aplicou redistribuição proporcional, quando o tecido era suficiente para a
grade inteira.

### O que mudou

| Situação | Antes | Agora |
| --- | --- | --- |
| Tecido com viés | média arredondada para metro inteiro | média em metros, com casas decimais |
| Tecido com vários viés | só um viés era somado | soma a metragem de todos os viés da peça |
| Malha com debrum | correto | **sem alteração** |

O cálculo do viés e o motor de distribuição não foram alterados: a correção está apenas
na releitura do risco salvo. Riscos de Malha com debrum continuam exatamente como estavam.

### O que fazer com os riscos já salvos

Não é preciso recalcular nada. Basta abrir a Distribuição novamente para o risco:
a média correta passa a ser usada automaticamente.`
      }
    ]
  },
  {
    version: '1.7.0',
    date: '2026-08-31',
    novidades: [
      {
        titulo: 'Distribuição coordenada',
        resumo:
          'Novo módulo para quando várias referências são cortadas do mesmo tecido ou malha. Você sobe os PDFs de todas de uma vez, o sistema calcula a média de cada uma e as agrupa num conjunto; depois é só informar o material uma vez só e distribuir.',
        detalhes: `
Até agora a distribuição resolvia **uma referência para várias cores**. O coordenado resolve o contrário: **várias referências dividindo o mesmo rolo**.

Cada referência continua com a **média dela** — não existe média misturada do conjunto. A única coisa que "coordena" é o material compartilhado.

**Como usar**

1. Em **Média Coordenada**, arraste os PDFs de todas as referências de uma vez. Depois dê um nome ao conjunto, escolha se é Malha ou Tecido e informe a gramatura — **uma só, para o conjunto inteiro**. Por último, nas abas de cada referência, descarte as páginas que não entram e configure o debrum (Malha) ou o viés (Tecido) daquela peça.
2. Em **Distribuição Coordenada**, escolha o conjunto, informe o material **uma vez só** e preencha a grade de cada referência.

As duas telas ficam agrupadas na seção *Coordenado* do menu lateral. Um PDF com mais de um modelo vira uma referência por modelo, automaticamente.

Todas as referências de um conjunto precisam ter o mesmo tipo de cálculo e a mesma gramatura — elas vão dividir o mesmo rolo. O sistema recusa conjuntos misturados.

**A tara é descontada uma vez.** O conjunto tem um bloco de material só, então não existe tara por referência.

**Como o sistema decide se o material dá**

Esta é a parte que muda em relação à conta feita na mão. A média por peça carrega uma margem de segurança, e o consumo real só aparece depois que o plano de corte é montado — a chapa não se fraciona. Por isso o consumo real pode ficar **abaixo ou acima** da estimativa, e com quatro referências os erros se somam.

Antes de decidir qualquer coisa, o sistema monta o plano de corte completo de cada referência e soma os consumos **reais**. É esse número que decide.

A conta pela média continua aparecendo na tela, lado a lado com a medida real — é o número que você confere na mão. Quando as duas discordam, o sistema **avisa** e segue o plano real. Isso elimina a situação de "deu pela média, mas na hora de cortar não fechou".

**Quando o material não dá**

O sistema ignora a grade e divide o material em partes iguais:

\`\`\`
100 kg ÷ 4 referências = 25 kg para cada
\`\`\`

A divisão é igual independentemente do número de peças — é determinística e você refaz na mão em cinco segundos. Depois de cada rodada, a sobra de **todas** as referências é recolhida e redistribuída entre as que **ficaram sem material**, até não valer mais a pena continuar.

Uma referência que parou por arredondamento de chapa não entra nessa fila: dar mais material a ela não produziria nem uma peça a mais. O material vai só para quem realmente ficou sem.

Uma referência "não deu" quando faltou material de verdade e a grade precisou ser reduzida. Resíduo de até 1 peça por tamanho é tolerado, igual à distribuição normal — é o arredondamento de chapa inteira, não falta de material.

O conjunto inteiro pode ser salvo no histórico, onde aparece agrupado como uma entrega só. No **Histórico de Riscos**, as referências de um mesmo conjunto também aparecem agrupadas, em vez de soltas.
`,
      },
    ],
    correcoes: [],
  },
  {
    version: '1.6.1',
    date: '2026-08-27',
    novidades: [],
    correcoes: [
      {
        titulo: 'Conta do fio reto estava errada',
        resumo:
          'O fio reto mandava cortar uma única placa enorme e não calculava a quantidade de placas. Agora você informa quantas peças saem de cada tira, e o sistema devolve as placas e os metros gastos.',
        detalhes: `
A primeira versão do fio reto **deduzia sozinha** o comprimento da placa a partir do tamanho do pedido. Na prática isso produzia uma instrução de corte impossível: para 600 peças, o sistema mandava cortar uma peça de tecido de 6,10 m de comprimento, em vez das 4 placas de 1,50 m que a produção realmente corta. E como o cálculo nunca chegava a dividir em placas, a quantidade de placas não aparecia.

A ordem correta, revisada com a produção, é esta:

\`\`\`
1. largura do tecido ÷ largura da tira      = quantidade de tiras
2. peças por tira × comprimento da tira     = comprimento da placa (+ 0,10 de margem)
3. quantidade de tiras × peças por tira     = peças por placa
4. total de peças ÷ peças por placa         = quantidade de placas
5. quantidade de placas × comprimento       = metros gastos
\`\`\`

**O que muda na tela:** apareceu o campo **Peças por tira**. É ele que define o comprimento da placa — antes o sistema chutava esse número a partir da demanda. O painel voltou a mostrar placas exatas e placas para consumo, como no viés e no debrum, e ganhou uma linha de **Metros gastos** mostrando a conta (\`4 × 1,60\`).

Com tecido de 1,60 m, tira de 3,2 cm, comprimento de 0,50 m e 3 peças por tira:

| Total de peças | Placas | Metros gastos |
| --- | --- | --- |
| 150 | 1 | 1,60 m |
| 300 | 2 | 3,20 m |
| 500 | 3,5 | 5,60 m |
| 600 | 4 | 6,40 m |
| 1000 | 7 | 11,20 m |

A quantidade de placas agora respeita a **regra da meia placa**, igual ao resto do módulo: sobra até meia placa arredonda para a meia, acima disso sobe para a placa inteira.

A margem de segurança de 0,10 m entra **no comprimento de cada placa**, já que cada placa é um corte separado: uma placa de 3 peças por tira mede 1,50 m de aproveitamento e 1,60 m de corte. É por isso que 600 peças dão 4 placas de 1,60 m, e não 6,10 m corridos.
`,
      },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-08-26',
    novidades: [
      {
        titulo: 'Fio reto no módulo Viés',
        resumo:
          'Novo tipo de corte na aba Viés: em vez da placa de 1,15 m, o cálculo parte da largura do tecido e diz quanto cortar para atender o pedido.',
        detalhes: `
Na aba **Viés** há agora um seletor **Enviesado / Fio reto**. O enviesado continua exatamente como sempre foi; o fio reto é a conta que a produção já fazia no papel e que o sistema não cobria.

A diferença está no ponto de partida. No enviesado o divisor é a altura fixa da placa (1,15 m). No fio reto o divisor é a **largura do tecido**, que você informa — ela varia de rolo para rolo:

\`\`\`
tiras por fileira = largura do tecido ÷ largura da tira
                  = 1,60 ÷ 0,032 = 50 tiras
\`\`\`

Essas 50 tiras ficam lado a lado ocupando toda a largura do tecido. Cada uma tem o comprimento que você definir — 0,50 m, por exemplo. Para produzir mais do que 50 peças, o corte ganha fileiras:

\`\`\`
fileiras          = total de peças ÷ tiras por fileira
                  = 150 ÷ 50 = 3 fileiras
comprimento útil  = 3 × 0,50 = 1,50 m
comprimento a cortar = 1,50 + 0,10 = 1,60 m
\`\`\`

Os 10 cm somados no final são **margem de segurança**: eles não viram tiras, servem para que um pequeno erro de alinhamento ou de entrada na máquina não custe uma fileira inteira. Por isso a margem entra só no total, nunca no consumo por peça.

| | Enviesado | Fio reto |
| --- | --- | --- |
| Divisor das tiras | altura da placa, fixa em 1,15 m | largura do tecido, informada |
| Comprimento | você informa | calculado a partir do pedido |
| Resultado principal | placas para consumo | comprimento a cortar |

O que o sistema entrega no fim é o **comprimento a cortar** e o consumo de tecido por peça (no exemplo, 0,50 ÷ 50 = 0,01 m por peça). Esse valor por peça é técnico: depende só da configuração do corte, não do tamanho do lote.

Quando o comprimento passa de 10 m, a tela avisa que a peça de tecido fica difícil de manusear na mesa — é só um aviso, o cálculo continua válido.

Os cálculos de fio reto ficam salvos no mesmo histórico do viés, com etiqueta própria e filtro por tipo. O diagrama técnico mostra as tiras na largura do tecido e as fileiras no comprimento.
`,
      },
    ],
    correcoes: [
      {
        titulo: 'Metragem do viés não era gravada ao salvar',
        resumo:
          'Um viés salvo pela tela de cálculo ficava sem a metragem no histórico, mostrando apenas traços até que outro cálculo fosse feito.',
        detalhes: `
Ao salvar um viés pela aba **Calcular**, a metragem total e a metragem por peça apareciam corretamente no painel de resultado, mas chegavam vazias ao histórico.

O motivo: no momento de gravar, esses dois valores não estavam sendo copiados junto com o restante do cálculo. Eles só eram preenchidos mais tarde, quando uma correção automática do sistema passava pelos registros antigos — o que podia levar até o próximo cálculo salvo.

Agora a metragem é gravada junto com o cálculo, e o histórico já mostra os valores certos assim que o registro aparece na lista. Registros antigos continuam sendo corrigidos automaticamente, como já acontecia.
`,
      },
    ],
  },
  {
    version: '1.5.1',
    date: '2026-08-20',
    novidades: [],
    correcoes: [
      {
        titulo: 'Erro ao calcular distribuição em produção à vontade',
        resumo: 'Calcular uma distribuição com o tipo de produção "à vontade" falhava e não chegava a mostrar o resultado.',
        detalhes: `
A tela de Distribuição travava ao avançar da demanda para o resultado quando alguma cor estava marcada como **à vontade**, exibindo apenas uma mensagem de erro genérica.

O motivo: nesse modo a metragem disponível não é informada, e uma verificação antiga do sistema ainda tentava conferir se esse valor era maior que zero — comparação impossível quando o campo simplesmente não existe.

A verificação agora só é feita no modo **limitada**, onde a metragem é obrigatória de fato. O modo limitada continua exatamente como antes, inclusive recusando valores zerados ou negativos.
`,
      },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-08-17',
    novidades: [
      {
        titulo: 'Produção à vontade na Distribuição',
        resumo: 'Para tecidos que você tem sem limite, agora dá para calcular só quanto a grade consome, sem precisar informar metragem e rolos.',
        detalhes: `
Antes toda distribuição exigia informar a metragem (ou os quilos) disponível e a quantidade de rolos, e o sistema encaixava a grade dentro desse limite — reduzindo os tamanhos proporcionalmente quando não cabia. Para os tecidos que a fábrica tem à vontade isso não fazia sentido: a pergunta ali não é "cabe?", e sim **"quanto essa grade gasta?"**.

Na etapa em que você informa os dados de cada cor há agora um seletor **Limitada / À vontade**:

- **Limitada** é exatamente o comportamento de sempre, sem nenhuma mudança.
- **À vontade** esconde os campos de material e de rolos e calcula o plano de corte da grade inteira, informando o consumo real.

A escolha é **por cor**: na mesma operação você pode ter uma cor com metragem contada e outra com tecido à vontade.

No modo à vontade, os campos que dependem de um limite — disponível, sobra e percentual de aproveitamento — não aparecem nem na tela de resultado nem no histórico, já que não teriam significado. O que continua aparecendo é o que importa: consumo gasto, folhas e média ponderada.

O consumo dessas distribuições **entra normalmente nos relatórios** de quilos e metros gastos. Já a média de aproveitamento do painel inicial ignora essas execuções, para não ser puxada para baixo por distribuições que nunca tiveram um limite a aproveitar.
`,
      },
    ],
    correcoes: [
      {
        titulo: 'Metragem por peça do viés',
        resumo: 'A metragem por peça estava sendo dividida pelo tamanho do lote; agora usa o comprimento da placa dividido pelas peças que saem dela.',
        detalhes: `
A fórmula correta, alinhada na reunião, é:

\`\`\`
metragem por peça = comprimento da placa (2 m) ÷ peças por placa
\`\`\`

Exemplo do caso reportado: uma placa que rende **105 peças** consome \`2 ÷ 105 = 0,019 m\` por peça. O sistema mostrava \`0,025 m\`, porque dividia a metragem total do lote pela quantidade de peças pedidas.

A diferença prática é que o valor agora é **técnico**: depende só do rendimento do corte, não de quantas peças você vai produzir. Fazer 40 peças ou 6.000 dá exatamente a mesma metragem por peça — do mesmo jeito que o peso técnico do Debrum já funcionava.

A **metragem total** não mudou: continua \`placas × 2 + 3\`.

Cálculos de viés salvos na versão anterior são corrigidos automaticamente ao abrir esta versão. Riscos de Tecido que tenham viés vinculado ao cálculo médio terão a média por peça atualizada, já que essa metragem entra na média.
`,
      },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-08-15',
    novidades: [
      {
        titulo: 'Metragem total do viés',
        resumo: 'O cálculo de Viés agora mostra quantos metros de tecido o lote inteiro consome, e quanto disso cabe a cada peça.',
        detalhes: `
Até agora o Viés só dizia quantas placas seriam usadas — a conversão para metros ficava por conta de quem estava operando. Agora o próprio sistema fecha essa conta:

\`\`\`
metragem total = placas para consumo × 2 m + 3 m
\`\`\`

Cada placa de viés tem **2 metros** de comprimento, e os **3 metros** fixos cobrem as sobras de emenda do lote — entram uma única vez, não por placa.

Exemplo com 2 placas: \`2 × 2 + 3 = 7 m\`.

A **metragem por peça** é essa metragem total dividida pela quantidade de peças do lote. Ela aparece no formulário, no detalhe do cálculo salvo e no histórico do Debrum.
`,
      },
      {
        titulo: 'Viés no cálculo médio de tecido (metros)',
        resumo: 'Riscos calculados em metros agora aceitam viés do mesmo tecido, somando o consumo na média da peça — como o Debrum já fazia para malha.',
        detalhes: `
O Debrum já podia ser vinculado a uma média em **Malha** (quilos), somando o peso do acabamento na média de cada peça. O Viés agora percorre esse mesmo caminho para riscos em **Tecido** (metros).

Como funciona:

1. Na etapa de gramatura, ao escolher o tipo de cálculo **Tecido**, a seção "Viés (mesmo tecido)" fica disponível. Não há campo de gramatura nem escolha entre Aberto e Ribana — em metros só existe Viés.
2. Você informa o comprimento da placa enviesada, a largura do viés e o comprimento de viés por peça. A prévia já mostra a metragem por peça que será somada.
3. A média final da peça passa a ser:
   \`\`\`
   média do risco + margem + metragem do viés
   \`\`\`
4. Ao salvar uma distribuição desse risco, o viés é **refeito com a produção real** do plano de corte, do mesmo jeito que o Debrum já era. A metragem estimada no cálculo médio é substituída pela metragem definitiva.

Peças com mais de um viés são somadas normalmente. Diferente do peso, que arredonda o acréscimo para gramas inteiras, a metragem mantém as casas decimais.

As combinações inválidas continuam bloqueadas: uma média em Malha não aceita viés, e uma média em Tecido não aceita Debrum Aberto ou Ribana.
`,
      },
    ],
    correcoes: [
      {
        titulo: 'Arredondamento de placas na prévia do Debrum e do Viés',
        resumo: 'A prévia do formulário arredondava as placas sempre para cima, ignorando a regra da meia placa — e por consequência mostrava produção maior do que a real.',
        detalhes: `
A regra acordada é que a placa pode ser cortada pela metade:

| Placas exatas | Consumo correto | Mostrava antes |
|---|---|---|
| 1,04 | 1,5 placas | 2 placas |
| 5,2 | 5,5 placas | 6 placas |
| 5,7 | 6 placas | 6 placas |

Ou seja: fração até 0,5 sobe para meia placa; acima de 0,5 sobe para a placa inteira seguinte.

O cálculo salvo no histórico **sempre esteve correto** — o erro estava só na prévia exibida enquanto o formulário era preenchido, e no campo "Placas necessárias" da tela de detalhe. Como a produção sugerida deriva das placas, ela também vinha inflada (no exemplo de 1,04 placa, mostrava 210 peças em vez de 157).

A correção vale para os três tipos: Aberto, Ribana e Viés.
`,
      },
      {
        titulo: 'Detalhes cortados na tela de Novidades',
        resumo: 'Ao abrir "Ver detalhes" de um item, o conteúdo passava da altura da janela e não era possível rolar até o fim.',
      },
    ],
  },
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
