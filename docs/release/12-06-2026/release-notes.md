# Alphabeto SGRC — Notas de Atualização

**Data:** 12/06/2026

---

## Resumo da versão

Esta atualização do Alphabeto SGRC traz um conjunto importante de evoluções focadas em dar **mais visibilidade, mais precisão e mais flexibilidade** ao dia a dia da produção. Os destaques são o **novo Dashboard** na tela inicial, o suporte a **múltiplos debruns na mesma peça**, e melhorias significativas no **processamento de PDFs de risco**, incluindo a possibilidade de excluir páginas indesejadas antes do cálculo.

---

## Principais novidades

### Novo Dashboard na tela inicial
A tela inicial do sistema foi completamente redesenhada. Agora, ao entrar no Alphabeto SGRC, você tem uma visão geral e imediata da operação, com indicadores e gráficos que resumem o que está acontecendo na produção — sem precisar navegar pelos históricos para encontrar informações.

### Vários debruns na mesma peça
Peças que levam mais de um tipo de debrum (por exemplo, um na gola e outro no punho) agora são totalmente suportadas no cálculo de peso médio. Antes, era possível considerar apenas um debrum por peça; agora você adiciona quantos forem necessários.

### Exclusão de páginas do PDF de risco
Ao enviar o PDF do risco, agora é possível **excluir páginas específicas** antes do cálculo — útil quando o arquivo contém páginas de capa, anotações ou riscos que não fazem parte do lote. O sistema também passou a registrar mais informações sobre o arquivo processado, dando mais segurança e rastreabilidade.

---

## Melhorias realizadas

- **Ordenação inteligente de tamanhos**: os tamanhos das grades passaram a ser exibidos sempre na ordem correta (2, 4, 6... ou PP, P, M, G, GG), tornando tabelas e relatórios mais fáceis de ler.
- **Históricos mais claros**: as telas de histórico de riscos e de distribuições foram reorganizadas, com visual aprimorado e informações mais completas — incluindo o nome de cada debrum quando a peça tem mais de um.
- **Tela de resultado do cálculo de média**: o resultado agora mostra o detalhamento de cada debrum individualmente e o total somado, deixando transparente como o peso final da peça foi composto.
- **Tabelas de comparação de produção e demanda**: o visual das tabelas de comparação na distribuição foi simplificado e refinado, priorizando as informações que realmente importam na decisão de corte.

---

## Novo Dashboard

O Dashboard é a nova porta de entrada do sistema e reúne, em uma única tela:

- **Cartões de indicadores** com os números-chave da operação (riscos calculados, distribuições realizadas, volumes processados, entre outros);
- **Gráficos de barras** que permitem comparar métricas rapidamente;
- **Visão consolidada** da atividade recente, facilitando o acompanhamento por gestores e operadores.

Com isso, perguntas como "quanto já foi processado?" ou "como está o volume de distribuições?" passam a ser respondidas de relance, sem buscas manuais.

---

## Evoluções do módulo de Debrum

Esta é a maior evolução funcional da versão:

### Múltiplos debruns por peça
- Cada peça pode ter **quantos debruns forem necessários**, cada um com suas próprias medidas (largura da placa, largura do viés, comprimento por peça).
- Cada debrum pode receber um **nome** (ex: "gola", "punho") para facilitar a identificação nos históricos. Sem nome, o sistema identifica automaticamente como "Debrum 1", "Debrum 2", etc.
- Na tela de cálculo, basta clicar em **"+ Adicionar debrum"** para incluir um novo.

### Cálculo mais preciso
O acréscimo dos debruns no peso médio da roupa agora é feito **somando primeiro os valores exatos de todos os debruns e arredondando uma única vez no total**. Isso evita acumular pequenos erros de arredondamento a cada debrum — uma diferença que parece pequena (1 grama por peça), mas que em milhares de peças representa **quilos de tecido** na compra e no planejamento. Para peças com um único debrum, o resultado permanece idêntico ao de antes.

### Fechamento automático após a distribuição
Quando uma distribuição é salva, o sistema agora atualiza **todos os debruns** daquele risco com a produção real do plano de corte — cada um com seu próprio consumo calculado, já que os rendimentos variam entre debruns. Tudo de forma automática, sem ação manual do operador.

---

## Correções e ajustes

- Ajustes de estabilidade e consistência no processamento de PDFs com diferentes formatos de página.
- Refinamentos visuais em diversas telas (cálculo de média, distribuição, históricos).
- Compatibilidade preservada: riscos e cálculos feitos em versões anteriores continuam funcionando normalmente, inclusive os que usavam o formato antigo de debrum único.
- Ampliação dos testes internos do sistema, aumentando a confiabilidade dos cálculos de média, alocação e fechamento de debrum.

---

## Impactos para os usuários

| Quem | O que muda |
|---|---|
| **Operadores de corte** | Podem excluir páginas do PDF antes do cálculo e cadastrar todos os debruns da peça de uma vez, com nomes identificáveis. |
| **Planejamento / PCP** | Cálculo de peso médio mais preciso em peças com vários debruns, reduzindo distorções no consumo previsto de tecido. |
| **Gestores de produção** | Novo Dashboard com visão imediata dos números da operação, sem precisar consultar históricos manualmente. |
| **Todos os usuários** | Telas mais claras, tamanhos sempre na ordem correta e históricos mais informativos. |

Nenhuma ação é necessária por parte dos usuários: os dados existentes são preservados e os novos recursos ficam disponíveis automaticamente após a atualização.

---

## Considerações finais

Esta versão consolida o módulo de Debrum como uma ferramenta completa — do cálculo técnico ao fechamento com a produção real — e dá o primeiro passo em direção a uma gestão mais visual da operação com o novo Dashboard. As próximas evoluções continuarão focadas em precisão de cálculo e produtividade do time de corte.

Em caso de dúvidas sobre os novos recursos, entre em contato com o suporte.
