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

## Módulos concluídos

### Módulo 1 — Distribuição por Cor ✅
Quando a mesma referência é produzida em múltiplos tecidos (cores), o operador informa o kg e os rolos de cada cor. O sistema calcula a distribuição de cada cor de forma independente usando o mesmo risco de corte, gerando um plano de chapas por cor e o consolidado total. O Cálculo Médio por Peça também aceita múltiplas médias (cores). **Entregue.**

### Módulo 2 — Debrum ✅
O sistema pergunta se a peça tem debrum do mesmo tecido; se sim, o operador informa as medidas e o consumo adicional entra automaticamente no cálculo de gramatura da peça. Suporta **múltiplos debruns por peça** (ex.: gola e punho) e fechamento automático com a produção real após a distribuição. **Entregue.**

---

## Módulos em desenvolvimento / planejados

### Módulo 2 — Viés ⏳
O sistema passará a perguntar se a peça tem viés do mesmo tecido. Se sim, o operador informa as medidas e o consumo adicional entra automaticamente no cálculo de gramatura e na distribuição. **Pendente** — será desenvolvido junto ao Módulo 3 (Meia Malha), por compartilhar a mesma lógica de negócio.

### Módulo 3 — Meia Malha ⏳
Novo módulo de distribuição para meia malha, aplicando a mesma lógica já construída para malha e adaptada às especificidades deste tipo de tecido — cálculo de gasto, distribuição e plano de chapas. Inclui a entrega do módulo de Viés.

### Módulo 4 — Distribuição por Referência Coordenado ⏳
Quando um lote único de tecido atende várias referências ao mesmo tempo: o sistema soma o consumo total, verifica a viabilidade, redistribui proporcionalmente entre as referências se faltar tecido, e pergunta ao operador o que fazer com eventual sobra.
