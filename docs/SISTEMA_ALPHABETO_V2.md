# Sistema Alphabeto v2.0

## O que o sistema faz hoje

- Lê PDFs de risco e extrai automaticamente as medidas de cada página
- Calcula o peso médio real por peça a partir das medidas do PDF e da gramatura do tecido
- Distribui a produção por tamanho com base no kg de tecido disponível, montando o plano de chapas
- Redistribui proporcionalmente quando o tecido não é suficiente para atender a demanda completa
- Calcula uma segunda distribuição para o tecido que sobrar, se solicitado
- Gera PDF anotado com o plano de corte para uso impresso do PDF;
- Salva histórico completo de todas as distribuições realizadas

---

## Módulos em desenvolvimento

### Módulo 1(O que falta) — Distribuição por Cor
Quando a mesma referência é produzida em múltiplos tecidos (cores), o operador informa o kg e os rolos de cada cor. O sistema calcula a distribuição de cada cor de forma independente usando o mesmo risco de corte, gerando um plano de chapas por cor e o consolidado total.

### Módulo 2 — Viés e Debrum
O sistema passa a perguntar se a peça tem viés ou debrum do mesmo tecido. Se sim, o operador informa as medidas e o consumo adicional entra automaticamente no cálculo de gramatura e na distribuição entre outras funcionalidades necessárias para o módulo

### Módulo 3 — Meia Malha
Novo módulo de distribuição para meia malha, aplicando a mesma lógica já construída para malha e adaptada às especificidades deste tipo de tecido — cálculo de gasto, distribuição e plano de chapas.

### Módulo 4 — Distribuição por Referência Coordenado
Quando um lote único de tecido atende várias referências ao mesmo tempo: o sistema soma o consumo total, verifica a viabilidade, redistribui proporcionalmente entre as referências se faltar tecido, e pergunta ao operador o que fazer com eventual sobra.
