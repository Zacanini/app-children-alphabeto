# Manual do Usuário - Sistema de Calculo do Risco

## Versão 1.1 - Janeiro 2026

---

## Sumário

1. [Introdução](#introdução)
2. [Visão Geral do Sistema](#visão-geral-do-sistema)
3. [Cálculo de Peso Médio por Peça](#cálculo-de-peso-médio-por-peça)
4. [Histórico de Riscos de Corte](#histórico-de-riscos-de-corte)
5. [Distribuição de Tecido](#distribuição-de-tecido)
6. [Histórico de Distribuições](#histórico-de-distribuições)
7. [Perguntas Frequentes](#perguntas-frequentes)

---

## Introdução

Bem-vindo ao **Sistema de Calculo do Risco**, uma ferramenta desenvolvida para otimizar o planejamento e a execução da produção de peças de vestuário. Este sistema foi criado para ajudar você a:

- Calcular com precisão o peso médio de cada peça produzida
- Planejar a distribuição eficiente de tecido disponível
- Minimizar desperdícios e maximizar a produtividade
- Manter um histórico completo de todas as operações realizadas

Este manual foi elaborado para guiá-lo através das principais funcionalidades do sistema, explicando cada processo de forma clara e objetiva.

---

## Visão Geral do Sistema

### O que o sistema faz?

O sistema integra três processos essenciais da produção têxtil:

1. **Análise de Riscos de Corte**: Processa informações técnicas dos seus arquivos de risco para calcular automaticamente o peso médio de cada peça
2. **Otimização de Distribuição**: Determina a melhor forma de utilizar o tecido disponível para atender sua demanda de produção
3. **Rastreabilidade**: Mantém um registro histórico completo de todos os cálculos realizados

### Conceitos Importantes

**Risco de Corte**: Documento técnico que contém as especificações de como o tecido será cortado, incluindo medidas, quantidade de peças por página e tamanhos disponíveis.

**Peso Médio por Peça**: Quantidade média de tecido (em gramas) necessária para produzir uma única peça. Este valor é fundamental para o planejamento de compras e controle de estoque.

**Distribuição de Tecido**: Processo de calcular quantas peças de cada tamanho podem ser produzidas com a quantidade de tecido disponível, considerando as limitações do risco de corte.

---

## Cálculo de Peso Médio por Peça

### Para que serve esta funcionalidade?

Esta ferramenta analisa os dados técnicos do seu risco de corte e calcula automaticamente o peso médio de cada peça que será produzida. Com essa informação, você pode:

- Estimar com precisão quanto tecido será necessário para produzir um determinado número de peças
- Calcular custos de produção baseados no consumo real de material
- Planejar compras de tecido de forma mais assertiva

### Como o sistema faz esse cálculo?

O sistema considera três informações principais:

1. **Medidas do Risco**: Comprimento e largura da área de corte
2. **Distribuição de Tamanhos**: Quantas peças de cada tamanho são cortadas por página
3. **Gramatura do Tecido**: Peso do tecido por metro quadrado

Com esses dados, o sistema calcula automaticamente a área total de tecido utilizada e divide pelo número total de peças, gerando o peso médio individual.

### Como usar - Passo a Passo

#### Etapa 1: Carregar o Arquivo de Risco

1. Clique no botão "Escolher Arquivo PDF"
2. Selecione o arquivo do seu risco de corte no computador
3. Aguarde enquanto o sistema processa o documento

**O que acontece nesta etapa:**
- O sistema lê automaticamente todas as páginas do arquivo
- Extrai informações como modelo, medidas e distribuição de tamanhos
- Organiza os dados para facilitar a revisão

**Múltiplos Modelos no Mesmo Arquivo:**
Se o seu arquivo PDF contém mais de um modelo, o sistema identifica automaticamente cada um deles e permite que você calcule o peso médio para todos de uma vez.

**Como Funciona:**
- O sistema detecta automaticamente quando há diferentes modelos no mesmo PDF
- Agrupa as páginas por modelo usando o identificador "M" ou "modelo_base"
- Calcula o peso médio individualmente para cada modelo
- Salva cada modelo como um registro separado no histórico
- Todos os registros compartilham o mesmo PDF original

**Exemplo:**
Se seu PDF contém:
- Páginas 1-3: Modelo A (Camisa Básica)
- Páginas 4-6: Modelo B (Camisa Social)
- Páginas 7-9: Modelo C (Camisa Polo)

O sistema criará 3 registros separados, um para cada modelo, todos utilizando a mesma gramatura informada.

#### Etapa 2: Informar a Gramatura do Tecido

1. Revise as informações extraídas do arquivo
2. No campo "Gramatura do Tecido", digite o valor em gramas por metro quadrado (g/m²)
   - Exemplo: Para um tecido de 150 gramas por metro quadrado, digite "150"
3. Clique em "Avançar"

**Importante:** A gramatura é um valor que normalmente consta na ficha técnica do tecido. Caso não tenha essa informação, consulte seu fornecedor.

#### Etapa 3: Revisar os Dados

Nesta etapa, o sistema apresenta um resumo completo das informações:

**Informações do Risco:**
- Nome do arquivo processado
- Modelo identificado
- Medidas do risco (comprimento × largura)

**Distribuição por Página:**
O sistema mostra quantas peças de cada tamanho são cortadas em cada página do risco. Por exemplo:
- Página 1: 2 peças tamanho 2, 4 peças tamanho 4, 3 peças tamanho 6
- Página 2: 5 peças tamanho 8, 2 peças tamanho 10

**Dica:** Verifique se todos os dados estão corretos antes de avançar. Caso encontre alguma inconsistência, você pode voltar e carregar o arquivo novamente.

#### Etapa 4: Visualizar o Resultado

Após clicar em "Calcular", o sistema apresenta:

**Peso Médio por Peça:**
Valor em gramas que representa quanto tecido é consumido para produzir uma peça individual.

**Detalhamento por Tamanho:**
O sistema calcula e exibe o peso estimado para cada tamanho específico, considerando que peças maiores consomem mais tecido.

**Área Total Utilizada:**
Mostra quantos metros quadrados de tecido são necessários para produzir todas as peças de uma chapa completa.

**Opções Disponíveis:**
- **Salvar no Histórico**: Armazena este cálculo para consulta futura
- **Fazer Novo Cálculo**: Reinicia o processo para processar outro risco

---

## Histórico de Riscos de Corte

### Para que serve esta funcionalidade?

O histórico mantém um registro completo de todos os cálculos de peso médio realizados. Esta funcionalidade é essencial para:

- Consultar rapidamente informações de riscos processados anteriormente
- Comparar diferentes versões de um mesmo modelo
- Acessar dados históricos para relatórios e análises
- Evitar reprocessamento de arquivos já calculados

### Como usar - Passo a Passo

#### Consultando o Histórico

1. Acesse a aba "Histórico de Riscos"
2. O sistema exibe uma lista com todos os riscos calculados

**Informações Disponíveis na Listagem:**
- **Arquivo PDF**: Nome do arquivo original processado
- **Modelo**: Identificação do modelo de roupa
- **Peso Médio**: Valor calculado em gramas por peça
- **Data**: Quando o cálculo foi realizado

#### Visualizando Detalhes Completos

1. Localize o risco desejado na lista
2. Clique no botão "Ver Detalhes"
3. Uma janela com todas as informações será exibida:
   - Medidas do risco
   - Gramatura utilizada no cálculo
   - Distribuição completa de tamanhos
   - Detalhamento do cálculo por página

#### Visualizando o Arquivo Original

Se você precisar consultar o arquivo PDF original:

1. Localize o risco na lista
2. Clique no botão "👁️ Ver PDF"
3. O arquivo será exibido diretamente no sistema

**Nota:** Esta função só está disponível se o arquivo original foi salvo junto com o cálculo.

#### Excluindo Riscos do Histórico

Se um risco de corte não for mais necessário:

1. Selecione os riscos desejados marcando as caixas de seleção
2. Clique no botão **"🗑️ Deletar Selecionados"** no topo da página
3. Confirme a exclusão quando solicitado

**Atenção:** 
- Esta ação não pode ser desfeita
- **Não será possível deletar riscos que estão sendo usados em distribuições salvas**
- Para deletar um risco usado em distribuições, primeiro delete as distribuições relacionadas

**Alternativa - Exclusão Individual:**
- Você também pode clicar no botão "🗑️" na linha do risco específico para deletá-lo individualmente

#### Atualizando a Lista

Caso novos cálculos tenham sido realizados em outra estação de trabalho ou por outro usuário:

1. Clique no botão "Atualizar" (ícone de seta circular)
2. A lista será recarregada com os dados mais recentes

---

## Distribuição de Tecido

### Para que serve esta funcionalidade?

A Distribuição de Tecido é o coração do planejamento de produção. Esta ferramenta responde à pergunta: **"Com o tecido que tenho disponível, quantas peças de cada tamanho consigo produzir?"**

O sistema calcula automaticamente:
- Se é possível atender completamente sua demanda
- Qual a melhor forma de distribuir as peças entre os tamanhos solicitados
- Quanto tecido será consumido e quanto sobrará
- Quantas chapas (páginas) de cada tipo serão necessárias

### Como o sistema faz essa otimização?

O processo envolve cálculos complexos que o sistema realiza automaticamente:

1. **Análise de Viabilidade**: Verifica se há tecido suficiente para produzir a demanda solicitada

2. **Cálculo de Perdas**: O tecido sempre tem uma pequena perda durante o manuseio. O sistema desconta automaticamente essa perda antes de calcular a produção.

3. **Otimização Automática**: O sistema testa diferentes combinações de páginas do risco para encontrar a melhor forma de atender sua demanda, priorizando:
   - Atender primeiro os tamanhos mais solicitados
   - Minimizar desperdício de tecido
   - Utilizar o menor número possível de chapas

4. **Distribuição Inteligente**: Se não for possível produzir exatamente a quantidade solicitada de todos os tamanhos, o sistema distribui a produção de forma proporcional à demanda.

5. **Regra para Página Dupla**: Se o PDF tiver ao menos uma página com dois tamanhos compartilhando a mesma folha, todo o cálculo final passa a ser fechado por folha. Nesse caso, o sistema deixa de mostrar gramatura real por tamanho e apresenta apenas o consumo total real do plano e a média real final em g/peça.

### Entendendo Distribuição Desejada vs. Possível

**Distribuição Desejada:**
É a quantidade que você idealmente gostaria de produzir de cada tamanho. Por exemplo:
- 50 peças tamanho 2
- 80 peças tamanho 4
- 100 peças tamanho 6

**Distribuição Possível:**
É a quantidade que efetivamente pode ser produzida com o tecido disponível. O sistema calcula isso considerando:
- Limitações do risco (você não pode produzir apenas um tamanho se a página do risco contém vários)
- Quantidade de tecido disponível
- Perdas inevitáveis do processo

**Exemplo Prático:**
Se você pediu 100 peças tamanho 6, mas o risco de corte produz 3 peças tamanho 6 por página junto com outros tamanhos, o sistema pode produzir 99 ou 102 peças (33 ou 34 páginas), mas não exatamente 100.

### Como usar - Passo a Passo

#### Etapa 1: Selecionar o Risco e Informar Quantidade de Tecido

1. No campo "Risco de Corte", selecione qual risco você deseja usar
   - Apenas riscos previamente calculados aparecem nesta lista
   
2. Informe a **Quantidade de Rolos de Tecido** disponíveis
   - Digite quantos rolos você tem no estoque

3. Informe o **Peso Bruto por Rolo (kg)**
   - Digite o peso total de cada rolo, incluindo o tubete (embalagem)
   
**O que o sistema faz:**
- Calcula automaticamente o peso líquido de tecido disponível
- Desconta a **tara padrão de 1kg por rolo** (peso do tubete/embalagem)
- O kg disponível final já está ajustado e pronto para uso nos cálculos
- Não há perda percentual adicional aplicada

**Exemplo:**
- 5 rolos de 30kg cada = 150kg bruto
- Tara de 5 rolos (5 × 1kg) = 5kg
- **Tecido disponível (líquido) = 145kg**

**Importante:** O sistema já considera que o peso informado inclui embalagem. Se você já tem o peso líquido, pode informar 1 rolo com o peso total líquido e o sistema apenas descontará 1kg de tara.

4. Clique em "Avançar"

#### Etapa 2: Informar a Demanda de Produção

Nesta etapa, você informa quantas peças de cada tamanho deseja produzir:

1. O sistema exibe todos os tamanhos disponíveis no risco selecionado

2. Para cada tamanho, digite a quantidade desejada no campo correspondente
   - Deixe em branco ou zero para tamanhos que não deseja produzir

**Exemplo de Preenchimento:**
```
Tamanho 2:  [ 30 ] peças
Tamanho 4:  [ 45 ] peças
Tamanho 6:  [ 50 ] peças
Tamanho 8:  [ 35 ] peças
Tamanho 10: [ 20 ] peças
```

3. Clique em "Calcular Distribuição"

**O que o sistema faz:**
- Soma o total de peças solicitadas
- Calcula quanto tecido seria necessário para atender 100% da demanda
- Verifica se há tecido suficiente disponível
- Inicia o processo de otimização

#### Etapa 3: Visualizar o Resultado

O sistema apresenta um relatório completo dividido em seções:

##### Indicadores de Viabilidade

**Status da Produção:**
- ✅ **Tecido Suficiente**: Há tecido suficiente para produzir tudo que foi solicitado
- ❌ **Tecido Insuficiente**: Não há tecido suficiente - o sistema aplicou redistribuição proporcional

**O que significa "Redistribuição Proporcional"?**
Quando não há tecido suficiente para atender 100% da demanda, o sistema mantém a proporção (mix) original de tamanhos e reduz proporcionalmente todas as quantidades para caber no tecido disponível.

**Exemplo:**
Se você pediu 40% de tamanho 2 e 60% de tamanho 4, o sistema manterá essa mesma proporção 40/60 na produção possível, mesmo reduzindo as quantidades totais.

##### Tabela Comparativa: Demanda vs. Produção

Uma tabela detalhada mostrando:

| Tamanho | Desejado | Mix % | Possível | Diferença |
|---------|----------|-------|----------|-----------|
| 2       | 218      | 23.5% | 175 ⚠️   | -43       |
| 4       | 226      | 24.4% | 182 ⚠️   | -44       |
| 6       | 196      | 21.1% | 158 ⚠️   | -38       |
| 8       | 132      | 14.2% | 106 ⚠️   | -26       |
| 10      | 90       | 9.7%  | 72 ⚠️    | -18       |
| 12      | 66       | 7.1%  | 53 ⚠️    | -13       |
| **Total** | **928** | **100%** | **746** | **-182** |

**Entendendo as Colunas:**
- **Desejado**: Quantidade que você solicitou
- **Mix %**: Percentual que este tamanho representa do total
- **Possível**: Quantidade que pode ser produzida com o tecido disponível
- **Diferença**: Quanto a mais (+) ou a menos (-) será produzido

**Símbolos:**
- ✅ Verde: Demanda atendida completamente
- ⚠️ Amarelo: Quantidade reduzida por falta de tecido
- Badge vermelho: Indica quantas peças a menos serão produzidas

##### Resumo de Consumo

Esta seção mostra:
- **Kg Disponível Inicial**: Quantidade de tecido informada (já com tara descontada)
- **Perda de Tecido**: Exibido como 0 kg (não há perda percentual fixa aplicada)
- **Kg Ajustado**: Igual ao kg disponível inicial (sem perda adicional)
- **Kg Efetivamente Gasto**: Quanto será consumido na produção
- **Kg Sobrando**: Quanto restará após a produção
- **Total de Chapas**: Quantas páginas do risco serão cortadas
- **Utilização**: Percentual de aproveitamento do tecido disponível

**Indicador de Utilização:**
- Acima de 90%: ⚠️ Muito próximo do limite - pouca margem de segurança
- 80-90%: Bom aproveitamento
- Abaixo de 80%: Há bastante tecido sobrando

**Quando o PDF possui página dupla:**
- O badge do cálculo muda para **Consumo por Folha**
- A tabela **Consumo Real por Tamanho** não é exibida
- O sistema mostra apenas **Consumo Total Real** e **Média Real Final**
- A média real final é calculada com base no total de kg usado dividido pelo total de peças efetivamente produzidas no plano

##### Detalhamento por Página do Risco

O sistema mostra exatamente como o tecido será utilizado:

**Exemplo:**
```
📄 Página 4
   Chapas: 33
   Tamanhos: 8 (4x)
   Produção: 8: 132
   Kg Utilizado: 18.15 kg
   Gramatura Real: 300.00 g/peça

📄 Página 3
   Chapas: 49
   Tamanhos: 6 (4x)
   Produção: 6: 196
   Kg Utilizado: 26.98 kg
   Gramatura Real: 300.00 g/peça
```

**O que significa cada informação:**
- **Chapas**: Quantas páginas deste tipo serão cortadas
- **Tamanhos**: Quais tamanhos estão nesta página e quantas peças por chapa (4x = 4 peças)
- **Produção**: Total de peças produzidas desta página
- **Kg Utilizado**: Quanto tecido será consumido por esta página
- **Gramatura Real**: Média da página em g/peça

**Observação para PDFs com página dupla:**
- O detalhamento por página continua mostrando chapas, produção e kg utilizado
- A gramatura deixa de aparecer por página porque o fechamento oficial acontece apenas no resumo final do plano

##### Mensagem de Alerta (quando aplicável)

Se houver redistribuição proporcional, você verá:

```
⚠️ Redistribuição Proporcional Aplicada

O sistema manteve o mix (proporção) original de tamanhos,
reduzindo proporcionalmente as quantidades para caber no tecido disponível.
```

Isso significa que o sistema preservou a relação percentual entre os tamanhos conforme você solicitou, mas ajustou as quantidades para o que é possível produzir.

#### Salvando o Resultado

Após revisar todos os dados:

1. Clique em "💾 Salvar Distribuição"
   - O sistema salvará automaticamente todos os detalhes

2. Ou clique em "Novo Cálculo" para planejar outra produção

**Por que salvar?**
- Você poderá consultar esses dados a qualquer momento
- Serve como registro do planejamento de produção
- Facilita a comparação entre diferentes cenários
- Permite rastrear o histórico de decisões

---

## Histórico de Distribuições

### Para que serve esta funcionalidade?

O Histórico de Distribuições funciona como um arquivo completo de todo o planejamento de produção realizado. Esta funcionalidade permite:

- Consultar distribuições calculadas anteriormente
- Verificar o que foi planejado para produção em datas específicas
- Auditar e validar decisões de produção passadas
- Gerar relatórios comparativos entre diferentes períodos
- **Baixar o PDF do risco com anotações de corte** para levar ao chão de fábrica

### Como usar - Passo a Passo

#### Consultando o Histórico

1. Acesse a aba "Histórico de Distribuições"
2. O sistema exibe uma lista com todas as distribuições salvas

**Informações Disponíveis na Listagem:**

| Coluna | Descrição |
|--------|-----------|
| **Risco** | Nome do risco utilizado |
| **Status** | ✅ Viável ou ❌ Tecido Insuficiente |
| **Kg Disponível** | Quantidade de tecido que havia |
| **Kg Utilizado** | Quanto foi consumido |
| **Aproveitamento** | Percentual de uso do tecido |
| **Data** | Quando o cálculo foi realizado |
| **Ações** | Botões para Ver Detalhes e Baixar Corte |

#### Baixando o PDF do Risco com Anotações

Uma das funcionalidades mais úteis do histórico é a possibilidade de baixar o PDF do risco de corte com informações anotadas diretamente no documento:

1. Localize a distribuição desejada na lista
2. Clique no botão **"⬇️ Corte"** na linha correspondente
3. O sistema processará o PDF e iniciará o download automaticamente

**O que o PDF anotado contém?**

O sistema adiciona automaticamente na parte inferior de cada página do risco:
- **Kg Utilizado**: Quantidade exata de tecido consumida naquela página
- **Quantidade de Chapas**: Número de chapas necessárias daquela página específica

**Formatação das Anotações:**
- Fonte: Vermelha de 24pt (alta visibilidade)
- Posição: Parte inferior da página
- Linha separadora entre o conteúdo original e as anotações

**Por que isso é útil?**
- **Praticidade no Chão de Fábrica**: O operador pode consultar diretamente no PDF quantas chapas cortar de cada página
- **Rastreabilidade**: As informações ficam permanentemente vinculadas ao documento de corte
- **Redução de Erros**: Elimina a necessidade de consultar dados em sistemas separados durante o corte
- **Documentação Completa**: O PDF se torna um documento autossuficiente com todas as informações necessárias

**Estados do Botão:**
- Clicável: Pronto para download
- "Baixando...": Download em andamento (aguarde)
- Desabilitado: Se o PDF original não estiver disponível

**Nota Importante:** O download só funcionará se o PDF original do risco foi salvo quando o cálculo de peso médio foi realizado.

#### Visualizando Detalhes Completos

1. Localize a distribuição desejada na lista
2. Clique no botão "Ver Detalhes"
3. Uma janela com todas as informações será exibida

**Conteúdo da Visualização Detalhada:**

##### Informações Gerais
- Nome do risco utilizado
- Data e hora do cálculo
- Status de viabilidade (Viável ou Tecido Insuficiente)

##### Tabela Comparativa Completa
A mesma tabela "Demanda vs. Produção" com todas as colunas:
- Tamanho
- Desejado
- Mix %
- Possível
- Diferença

##### Botão Baixar Corte PDF
No rodapé do modal de detalhes, você encontra o botão **"⬇️ Baixar Corte PDF"** que permite baixar o PDF com as anotações sem fechar a janela de detalhes.

##### Resumo de Recursos
- Kg disponível inicial
- Perda de tecido
- Kg ajustado
- Kg efetivamente gasto
- Kg sobrando
- Total de chapas
- Percentual de utilização
- Consumo total real e média real final quando o risco tiver página dupla
- Estratégia salva: apenas base ou base + sobra

##### Variante Base + Sobra
Quando a distribuição inicial for viável e ainda restar tecido, o módulo pode calcular uma segunda variante completa usando a sobra:

- A variante base continua mostrando a distribuição original calculada
- A variante de sobra redistribui as peças extras pelo mix original da demanda
- O histórico salva ambas as variantes com páginas, chapas, kg e produção próprios
- O modal de detalhes alterna entre as variantes em formato de carrossel
- Ao abrir a variante de sobra, o sistema também mostra um consolidado final da estratégia oficial

##### Distribuição por Página
Informações de como o risco foi utilizado:
- Número da página
- Quantas chapas foram necessárias
- Quais tamanhos foram produzidos
- Quantidade de peças por tamanho
- Kg utilizado por página
- Gramatura real apenas para PDFs sem página dupla

**Badges de Status:**
- ✅ **Tecido Suficiente**: Produção completamente atendida
- ❌ **Tecido Insuficiente**: Redistribuição proporcional foi aplicada

#### Excluindo Distribuições do Histórico

Se um registro de distribuição não for mais necessário:

1. Localize a distribuição na lista
2. Clique no botão **"🗑️ Excluir"** na linha correspondente
3. Confirme a exclusão quando solicitado

**Atenção:** Esta ação não pode ser desfeita. Certifique-se de que realmente não precisa mais dessas informações.

**Quando Usar:**
- Distribuições de teste ou experimentais
- Registros criados por engano
- Dados de planejamentos que não foram executados

**O que é Deletado:**
- Apenas o registro da distribuição no histórico
- O risco de corte original permanece intacto e pode ser usado em novas distribuições

#### Atualizando a Lista

Para ver registros mais recentes:

1. Clique no botão "Atualizar" (ícone de seta circular)
2. A lista será recarregada com todos os dados atuais

---

## Perguntas Frequentes

### Sobre Cálculo de Peso Médio

**P: Por que o peso médio calculado é diferente do informado pelo fornecedor?**

R: O sistema calcula o peso baseado nas medidas reais do risco e na gramatura do tecido. Pequenas diferenças podem ocorrer devido a:
- Variações na gramatura real do tecido
- Tolerâncias nas medidas do risco
- Perdas não consideradas no cálculo teórico

**P: Posso calcular o peso médio sem ter o arquivo PDF?**

R: Não, o sistema precisa extrair as informações técnicas do arquivo de risco. Certifique-se de ter o PDF com todas as especificações.

**P: O que fazer se o sistema não conseguir ler meu PDF?**

R: Verifique se:
- O arquivo não está protegido por senha
- O PDF contém texto legível (não é apenas uma imagem escaneada)
- O arquivo não está corrompido

**P: O sistema suporta múltiplos modelos no mesmo PDF?**

R: Sim! Se o seu PDF contém vários modelos, o sistema identifica automaticamente cada um e permite calcular o peso médio de todos simultaneamente.

### Sobre Distribuição de Tecido

**P: Por que o sistema produziu quantidades diferentes do que solicitei?**

R: Quando não há tecido suficiente, o sistema aplica a redistribuição proporcional, que mantém o mix (proporção) original mas ajusta as quantidades para o que é possível produzir.

**P: O sistema aplica alguma perda percentual no tecido?**

R: Não. O sistema não aplica perda percentual fixa. O único desconto automático é a **tara de 1kg por rolo** (peso do tubete/embalagem). Se você precisar considerar perdas adicionais do processo, informe um kg disponível já descontado ou utilize menos rolos/peso no cálculo inicial.

**P: O que é o "Mix %" mostrado na tabela de resultados?**

R: É o percentual que cada tamanho representa do total da demanda. Por exemplo, se você pediu 100 peças no total e 25 são tamanho 2, o mix é 25%. O sistema usa esse percentual para fazer a redistribuição proporcional quando necessário.

**P: Por que não consigo selecionar um risco para distribuição?**

R: Apenas riscos que já tiveram o peso médio calculado aparecem na lista. Primeiro calcule o peso médio do risco, depois ele estará disponível para distribuição.

**P: O sistema sempre prioriza algum tamanho específico?**

R: Não. O sistema mantém exatamente a proporção (mix) que você definiu na demanda. Se você pediu 40% tamanho P e 60% tamanho M, a produção possível manterá essa mesma proporção 40/60.

**P: Como interpretar as linhas amarelas na tabela de resultados?**

R: As linhas amarelas indicam tamanhos onde a produção possível é menor que a demanda solicitada. O ícone ⚠️ alerta visualmente esta situação.

**P: Posso baixar o PDF do risco com as informações de corte?**

R: Sim! No histórico de distribuições, cada registro possui um botão "⬇️ Corte" que baixa o PDF do risco original com anotações automáticas mostrando o Kg utilizado e a quantidade de chapas necessárias por página. As anotações aparecem em vermelho na parte inferior de cada página do PDF.

**P: Por que não consigo baixar o PDF de corte de algumas distribuições?**

R: O download do PDF anotado só está disponível se o arquivo PDF original foi salvo junto com o cálculo de peso médio do risco. Distribuições que usam riscos cujo PDF não foi armazenado não terão esta opção disponível.

### Sobre os Históricos

**P: Por quanto tempo os registros ficam salvos?**

R: Os registros ficam salvos permanentemente até que sejam excluídos manualmente pelo usuário.

**P: Posso exportar os dados do histórico?**

R: Atualmente o sistema permite a visualização interna e o download do PDF de corte com anotações. Você pode fazer capturas de tela dos relatórios para documentação externa adicional.

**P: Outros usuários podem ver meus cálculos salvos?**

R: Sim, todos os cálculos salvos ficam disponíveis para qualquer usuário do sistema. Isso facilita o trabalho em equipe.

**P: Posso editar um cálculo já salvo?**

R: Não é possível editar registros históricos. Se precisar fazer ajustes, realize um novo cálculo e salve como um novo registro.

### Questões Técnicas

**P: O que fazer se o sistema ficar lento ao processar um PDF?**

R: PDFs muito grandes ou com muitas páginas podem levar mais tempo para processar. Aguarde a conclusão do processamento. Se o problema persistir, tente processar o arquivo em um computador com mais recursos.

**P: Preciso estar conectado à internet para usar o sistema?**

R: Não, o sistema funciona completamente offline após a instalação. A conexão é necessária apenas para atualizações.

**P: Como atualizo o sistema?**

R: Notificações de atualização aparecem automaticamente quando uma nova versão está disponível. Siga as instruções na tela para atualizar.

**P: O que significa "gramatura real" nos detalhes dos riscos?**

R: É o peso real do tecido por metro quadrado usado no cálculo. Este valor vem da gramatura que você informou ao calcular o peso médio do risco.

**P: Por que vejo "Distribuição Dupla" em alguns resultados?**

R: Este termo aparece quando uma página do risco contém dois ou mais tamanhos diferentes. É uma informação técnica que indica maior eficiência no aproveitamento do tecido.

---

## Glossário

**Chapa**: Uma folha completa do risco de corte. Cada chapa produz um conjunto específico de peças conforme definido no risco.

**Download de Corte**: Funcionalidade que permite baixar o PDF do risco com anotações automáticas de Kg utilizado e quantidade de chapas por página, facilitando o trabalho no chão de fábrica.

**Gramatura**: Peso do tecido por metro quadrado, medido em gramas (g/m²). Define o quanto o tecido é pesado ou leve.

**Mix de Tamanhos**: Proporção percentual de cada tamanho em relação ao total da produção. Exemplo: 30% P, 40% M, 30% G.

**Perda de Tecido**: Sempre exibida como 0 kg no sistema, pois não há aplicação de perda percentual fixa. O único desconto automático é a tara de 1kg por rolo.

**Redistribuição Proporcional**: Processo de ajustar as quantidades de produção mantendo o mix original quando não há tecido suficiente para a demanda total.

**Risco de Corte**: Documento técnico (geralmente em PDF) que especifica como as peças serão cortadas do tecido, incluindo todas as medidas e distribuições.

**Tara**: Peso da embalagem ou tubete do rolo de tecido, descontado do peso bruto para obter o peso líquido de tecido disponível.

**Viabilidade**: Indicação se é possível ou não produzir a demanda solicitada com o tecido disponível.

---

## Suporte e Contato

Para dúvidas, sugestões ou suporte técnico, entre em contato com nossa equipe através dos canais oficiais fornecidos pela empresa.

### Informações Importantes

- Mantenha sempre uma cópia de segurança dos seus arquivos de risco em PDF
- Revise cuidadosamente todos os dados antes de salvar no histórico
- Consulte o histórico regularmente para otimizar seu planejamento de produção
- Em caso de dúvidas sobre cálculos específicos, consulte um supervisor de produção

---

**Versão do Manual:** 1.0  

**Última Atualização:** Janeiro 2026 (v1.1)

**Sistema:** Calculo do Risco v1.1

---

### Histórico de Atualizações

**v1.1 - Janeiro 2026**
- ✨ Nova funcionalidade: Download de PDF com anotações de corte
- Anotações automáticas de Kg utilizado e quantidade de chapas por página
- Botão "Baixar Corte" no histórico de distribuições
- Formatação visual em vermelho 24pt para alta visibilidade no chão de fábrica

**v1.0 - Dezembro 2025**
- Versão inicial do sistema
- Cálculo de peso médio por peça
- Distribuição otimizada de tecido
- Histórico de riscos e distribuições

---

*Este manual foi elaborado para facilitar o uso do sistema. Sugestões de melhorias são sempre bem-vindas.*
