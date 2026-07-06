# Arquitetura - Modulo Meia Malha

Status: aguardando aprovacao antes de implementacao.

Este documento e a fonte da verdade para a implementacao do suporte a Meia Malha no sistema Children (Alphabeto). Ele descreve o funcionamento final esperado da feature, as decisoes tecnicas aprovadas e os limites de negocio que devem orientar qualquer alteracao futura.

## 1. Objetivo

Adicionar suporte a um novo modo de calculo chamado `Meia Malha`, no qual o consumo deixa de ser calculado por peso e passa a ser calculado diretamente por comprimento.

Modo atual:

```text
metros do risco -> gramas -> kg
```

Modo Meia Malha:

```text
metros do risco -> metros medios por peca
```

A solucao deve reutilizar os fluxos existentes de Calculo Medio e Distribuicao, evitando a criacao de modulos paralelos completos.

## 2. Decisoes Arquiteturais

### 2.1 Um unico fluxo com modos de calculo

Nao sera criado um modulo separado completo para Meia Malha. O sistema tera um fluxo unico parametrizado por `calculation_mode`.

Valores previstos:

| Valor | Significado |
|---|---|
| `weight` | Tecido atual, calculado por gramatura, gramas e kg |
| `length` | Meia Malha, calculada por metros |

Quando `calculation_mode` nao existir em registros antigos, o sistema deve assumir `weight`.

### 2.2 Estrategias de consumo

A logica matematica sensivel a unidade deve ser isolada em estrategias de calculo.

Conceito recomendado:

```text
ConsumptionPolicy
  - WeightConsumptionPolicy
  - LengthConsumptionPolicy
```

Responsabilidades da policy:

- validar entradas especificas do modo;
- calcular consumo total do risco;
- calcular consumo medio por peca;
- calcular consumo de uma folha/chapa;
- calcular capacidade de producao;
- calcular tara por rolo;
- converter sobra em pecas extras;
- fornecer metadados de unidade para exibicao e persistencia.

O restante do sistema deve trabalhar com conceitos neutros como `available_resource`, `used_resource`, `remaining_resource`, `average_piece_consumption` e `resource_unit`.

### 2.3 Alocacao fisica reaproveitada

A alocacao de paginas/chapas deve ser reaproveitada.

Regras fisicas continuam iguais:

- paginas duplas primeiro;
- dentro das paginas duplas, priorizar maior tamanho fisico;
- paginas simples depois;
- ordenacao por tamanho do maior para o menor;
- Hamilton/Hare para redistribuicao proporcional;
- plano de corte pode produzir quantidade fisica diferente da quota proporcional.

O alocador nao deve conhecer `kg`, `g` ou `m`. Ele deve receber uma policy ou funcao para calcular o recurso consumido por folha.

### 2.4 Persistencia compativel

O schema atual ja contem alguns campos preparados para modo `length`, como:

- `risk_cut.calculation_mode`;
- `risk_cut_size_summary.piece_length_cm`;
- `distribution_run.calculation_mode`;
- `distribution_run_size.piece_length_cm_used`;
- `distribution_run_size.measure_unit`.

Mesmo assim, muitos campos persistidos ainda possuem nomes de peso, como `available_kg_initial`, `used_kg`, `remaining_kg`, `average_piece_weight_g`.

Decisao: na primeira implementacao, manter compatibilidade com o schema existente, mas introduzir campos/DTOs semanticamente claros na camada de modelo e API sempre que possivel. A persistencia pode continuar usando colunas legadas internamente, desde que:

- `calculation_mode` seja salvo corretamente;
- `measure_unit` seja salvo como `g` para tecido e `m` para Meia Malha;
- a UI nunca exiba `kg` ou `g/peca` para registros `length`;
- os nomes tecnicos legados fiquem isolados em mappers/repositories.

### 2.5 Unidade canonica para Meia Malha

A unidade de negocio exibida para Meia Malha sera metro (`m`).

Para precisao interna, o backend pode calcular em metros como `float`, usando os comprimentos extraidos do PDF convertidos de cm para m.

Campos de exibicao:

| Conceito | Tecido (`weight`) | Meia Malha (`length`) |
|---|---|---|
| Entrada do calculo medio | gramatura `g/m` | nenhuma gramatura |
| Total do risco | `kg` | `m` |
| Media por peca | `g/peca` | `m/peca` |
| Disponivel na distribuicao | `kg` | `m` |
| Tara por rolo | `kg` equivalente a 1m | `m` |
| Gasto por folha | `kg` | `m` |
| Sobra | `kg` | `m` |
| PDF anotado | `Kg Utilizado` | `Metros Utilizados` |

### 2.6 Margem de seguranca

Regra atual de tecido:

- cada folha recebe `ceil(COMPRIMENTO) + 3 cm`;
- a media final recebe `+1 g`.

Regra proposta para Meia Malha:

- manter `ceil(COMPRIMENTO) + 3 cm` por folha;
- aplicar margem final de `2 cm por peca` (`0,02 m/peca`), alem dos `+3 cm` por folha;
- nao usar `+1 g`, pois nao existe conversao para peso;
- manter a margem final como parametro explicito do modo `length`, para evitar valor escondido em codigo.

Comentario para implementacao: marcar a constante da margem como algo facil de localizar, por exemplo `MEIA_MALHA_MARGEM_FINAL_M_PECA = 0.02`, com comentario informando que este valor representa 2 cm por peca e pode ser alterado se o cliente solicitar.

### 2.7 Debrum

No primeiro momento, Meia Malha nao possui Debrum.

Decisoes:

- ocultar/desabilitar configuracao de Debrum quando `calculation_mode = length`;
- backend deve rejeitar ou ignorar payload de Debrum no modo `length`;
- fechamento pos-distribuicao de Debrum deve continuar exclusivo para riscos `weight`;
- nenhum registro `debrum_run` deve ser criado para risco Meia Malha.

### 2.8 UI/UX

O Calculo Medio tera um toggle de modo:

```text
Tecido | Meia Malha
```

O toggle define o `calculation_mode` do risco antes do calculo.

Comportamento:

- `Tecido`: fluxo atual, com gramatura, Debrum e resultados em kg/g.
- `Meia Malha`: sem gramatura, sem Debrum, resultados em metros.

Na Distribuicao, o modo deve ser derivado do risco selecionado. O usuario nao deve conseguir distribuir um risco `weight` como `length` ou o inverso.

### 2.9 Historico e Dashboard

Historico e Dashboard devem ser sensiveis a `calculation_mode`.

Regras:

- registros `weight` continuam exibindo kg/g;
- registros `length` exibem metros;
- percentuais de utilizacao continuam validos, pois sao `used / adjusted`;
- buscas e filtros podem continuar compartilhados;
- dashboards devem ser separados por modo/unidade;
- cards agregados de kg e metros nao devem ser misturados.

### 2.10 PDF anotado

O anotador de PDF deve receber metadados de unidade.

Para `weight`:

```text
Kg Utilizado: X.XX kg
Chapas: N
Producao: ...
```

Para `length`:

```text
Metros Utilizados: X.XX m
Chapas: N
Producao: ...
```

O consolidado multi-cor tambem deve respeitar a unidade de cada historico. PDFs consolidados nao devem agrupar historicos de modos diferentes no mesmo bloco sem identificacao explicita.

## 3. Funcionamento Final - Calculo Medio

### 3.1 Modo Tecido

Permanece igual ao fluxo atual.

Entradas:

- PDF;
- medidas por pagina;
- gramatura `g/m`;
- opcionalmente Debrum;
- opcionalmente gramaturas por modelo.

Calculos:

```text
comprimento_total_cm = soma(ceil(COMPRIMENTO) + 3)
peso_total_kg = (comprimento_total_cm / 100) * gramatura_g_m / 1000
peso_medio_sem_seguranca_g = (peso_total_kg * 1000) / total_pecas
peso_roupa_g_peca = int(peso_medio_sem_seguranca_g + 1)
peso_medio_final_g = peso_roupa_g_peca + debrum_tecnico_g
```

Saidas:

- `calculation_mode = weight`;
- total em kg;
- media em g/peca;
- distribuicao de tamanhos;
- paginas simples/duplas;
- Debrum, quando houver.

### 3.2 Modo Meia Malha

Entradas:

- PDF;
- medidas por pagina;
- sem gramatura;
- sem Debrum.

Calculos:

```text
comprimento_total_cm = soma(ceil(COMPRIMENTO) + 3)
comprimento_total_m = comprimento_total_cm / 100
media_sem_margem_m_peca = comprimento_total_m / total_pecas
margem_final_m_peca = 0.02
media_m_peca = media_sem_margem_m_peca + margem_final_m_peca
```

Saidas:

- `calculation_mode = length`;
- total em metros;
- media em m/peca;
- distribuicao de tamanhos;
- paginas simples/duplas.

## 4. Funcionamento Final - Distribuicao

### 4.1 Modo Tecido

Permanece igual ao fluxo atual:

- usuario informa kg disponivel bruto;
- frontend ou backend desconta tara equivalente a 1m por rolo convertido para kg;
- backend calcula capacidade por media em g/peca;
- plano por folha calcula kg por folha;
- sobra e redistribuicao usam kg.

### 4.2 Modo Meia Malha

Entradas:

- risco `length`;
- metros disponiveis informados pelo usuario antes da tara;
- quantidade de rolos;
- demanda por tamanho.

Tara:

```text
tara_m = quantidade_rolos * 1m
metros_ajustados = metros_disponiveis - tara_m
```

Regra: a entrada de Meia Malha na Distribuicao segue o mesmo comportamento do tecido. O usuario informa a metragem disponivel bruta, e o sistema desconta a tara antes do calculo.

Capacidade inicial:

```text
pecas_possiveis = floor(metros_ajustados / media_m_peca)
```

Consumo por folha:

```text
metros_por_chapa = (ceil(COMPRIMENTO) + 3) / 100
metros_usados_pagina = chapas * metros_por_chapa
```

Sobra:

```text
metros_sobrando = metros_ajustados - metros_gastos
pecas_extras = floor(metros_sobrando / media_real_m_peca)
```

Redistribuicao:

- manter Hamilton/Hare;
- usar a mesma demanda original como mix;
- gerar variante `surplus` quando houver sobra aproveitavel.

## 5. Contratos de API

Decisao de compatibilidade:

- endpoints existentes podem ser mantidos;
- novos campos devem indicar `calculation_mode`;
- respostas antigas continuam funcionando para `weight`;
- frontend deve interpretar resposta por modo.

Campos recomendados para evolucao:

```text
calculation_mode: "weight" | "length"
resource_unit: "kg" | "m"
average_piece_consumption: number
available_resource_initial: number
adjusted_resource: number
used_resource: number
remaining_resource: number
real_average_piece_consumption: number | null
```

Campos legados de kg/g podem continuar presentes temporariamente para compatibilidade, mas nao devem ser a fonte de exibicao no modo `length`.

## 6. Arquivos Principais

Backend:

- `BACKEND/services/risco_corte_service.py`
- `BACKEND/services/distribuicao_service.py`
- `BACKEND/services/alocador_riscos.py`
- `BACKEND/services/pdf_annotator_service.py`
- `BACKEND/repository/risk_cut_repository.py`
- `BACKEND/repository/distribution_run_repository.py`
- `BACKEND/models/risco_corte.py`
- `BACKEND/models/distribuicao.py`
- `BACKEND/models/distribuicao_historico.py`
- `BACKEND/database/schema.sql`

Frontend:

- `FRONTEND/electron-app/src/renderer/src/contexts/RiscoCorteContext.tsx`
- `FRONTEND/electron-app/src/renderer/src/contexts/DistribuicaoContext.tsx`
- `FRONTEND/electron-app/src/renderer/src/components/calculo-medio-peca/hooks/useGramatura.ts`
- `FRONTEND/electron-app/src/renderer/src/components/calculo-medio-peca/hooks/useCalculo.ts`
- `FRONTEND/electron-app/src/renderer/src/components/calculo-medio-peca/components/*`
- `FRONTEND/electron-app/src/renderer/src/components/distribuicao/hooks/useDistribuicaoCalculo.ts`
- `FRONTEND/electron-app/src/renderer/src/components/distribuicao/components/*`
- `FRONTEND/electron-app/src/renderer/src/types/distribuicao.types.ts`
- `FRONTEND/electron-app/src/renderer/src/components/HistoricoRiscos.tsx`
- `FRONTEND/electron-app/src/renderer/src/components/HistoricoDistribuicao.tsx`

## 7. Regras de Compatibilidade

- Nenhum calculo existente de tecido deve mudar.
- Registros antigos devem ser tratados como `weight`.
- Historicos antigos devem continuar abrindo.
- PDF anotado atual deve continuar exibindo kg para tecido.
- Debrum atual deve continuar funcionando em `weight`.
- Meia Malha nao deve criar, calcular ou fechar Debrum.

## 8. Decisoes de Negocio

Decisoes aprovadas:

1. Meia Malha deve ter margem final por peca alem dos `+3 cm` por folha.
2. A tara de Meia Malha e exatamente `1m por rolo`.
3. A entrada de Meia Malha na Distribuicao e a metragem disponivel bruta; o sistema desconta a tara, igual ao fluxo de tecido em kg.
4. Dashboards devem ser separados para kg e metros, sem agregados mistos.
5. A margem final inicial de Meia Malha sera `2 cm por peca` (`0,02 m/peca`), devendo ficar em constante/configuracao facil de localizar para troca futura.
