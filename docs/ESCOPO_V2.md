# Sistema Alphabeto v2.0 — Escopo Completo

**Cliente:** Children  
**Fornecedor:** Zanart Tec  
**Período:** 4 meses (Abril–Julho 2026)  
**Investimento:** R$ 3.350,00/mês × 4 parcelas = R$ 13.400,00

---

## O que o sistema já faz hoje

O Sistema Alphabeto foi entregue operacional em Janeiro de 2026 e está em uso diário. As funcionalidades atuais são:

### Leitura automática de PDF de risco
- O sistema lê o arquivo PDF gerado pelo software de risco de corte
- Extrai automaticamente de cada página: comprimento, largura, modelo, tamanho(s) e quantidade de peças por chapa
- Suporta **página simples** (1 tamanho por chapa) e **página dupla** (2 ou mais tamanhos na mesma chapa)

### Cálculo de peso médio por peça
A partir das medidas do PDF e da gramatura do tecido (g/m), o sistema calcula o peso médio de cada peça:

```
Para cada página:
  comprimento_arredondado = ⌈comprimento⌉ + 3 cm

Peso total:
  peso_total_kg = (soma dos comprimentos / 100) × gramatura_metro / 1000

Peso médio final:
  gramatura_peca = (peso_total_kg × 1000) / total_peças  +  1g de segurança
```

O resultado mostra também a **gramatura real por tamanho** — uma tabela informativa de quanto cada tamanho consome de tecido. Essa informação já é exibida na tela de resultado (Etapa 4 do cálculo).

### Distribuição inteligente de corte
O operador informa o kg de tecido disponível e a demanda por tamanho. O sistema:
- Desconta a tara dos rolos (gramatura_metro / 1000 por rolo)
- Monta o plano de chapas otimizado, priorizando páginas duplas
- Verifica se o tecido é suficiente para atender a demanda
- Se faltar tecido → redistribui proporcionalmente entre os tamanhos
- Se ativado → calcula uma segunda distribuição para o tecido que sobrar

### PDF anotado para o chão de fábrica
Após a distribuição, o sistema gera um novo PDF com as anotações do plano de corte diretamente sobre o risco original — pronto para uso na produção.

### Histórico de distribuições
Todas as distribuições ficam salvas com todos os detalhes: demanda original, plano de chapas executado, kg gasto, kg sobrado, variantes base e sobra.

### Autenticação de usuários
Sistema de login com controle de acesso por usuário.

---

## Módulo 1 — Distribuição por Média Real e por Cor

**Status:** Em andamento  
**Prazo:** Mês 1  
**Valor:** R$ 3.350,00 (1ª parcela)

### O que já foi entregue neste módulo

O cálculo de distribuição foi ajustado para usar a **média real** do risco. Antes, o sistema usava uma gramatura estimada. Hoje ele usa a gramatura calculada diretamente a partir das medidas reais do PDF — a mesma que aparece na tela de resultado do peso médio.

Isso já elimina a maior parte das distorções no planejamento de corte. O operador trabalha com o consumo real do tecido em vez de uma estimativa.

### O que falta entregar neste módulo — Distribuição por Cor

O cenário de **distribuição por cor** acontece quando a mesma referência (mesmo risco de corte) vai ser produzida em tecidos diferentes — por exemplo, um pedido de 600 peças distribuídas entre tecido azul, vermelho e branco.

Hoje o sistema só processa um tecido por vez. Com a distribuição por cor:

- O operador informa quantos tecidos (cores) serão usados para aquela referência
- Para cada cor: informa o kg disponível e o número de rolos
- O sistema calcula a distribuição de cada cor **de forma independente**, usando o mesmo risco de corte
- Cada cor gera seu próprio plano de chapas, kg gasto e kg sobrando
- O resultado mostra todas as cores lado a lado, com o total consolidado

**Entrega:** Sistema calculando e exibindo a distribuição para múltiplos tecidos/cores de uma mesma referência em uma única operação.

---

## Módulo 2 — Viés e Debrum

**Prazo:** Mês 2  
**Valor:** R$ 3.350,00 (2ª parcela)

Dois novos módulos que acrescentam consumo adicional de tecido ao cálculo de gramatura.

### Viés

O sistema pergunta se a peça tem viés. Se sim, e se o viés for do mesmo tecido da peça principal:

- O operador informa a largura e o comprimento do viés
- O operador informa a largura do tecido
- O cálculo de gramatura incorpora esse consumo adicional à gramatura da peça
- A distribuição passa a considerar o consumo real incluindo o viés

### Debrum

Módulo específico para cálculo do consumo de debrum, integrado ao fluxo de cálculo de gramatura e distribuição.

> Os cálculos exatos de viés e debrum serão refinados durante as visitas técnicas com a equipe de produção, garantindo que a lógica reflita a realidade do dia a dia.

**Entrega:** Ambos os módulos funcionando e integrados ao cálculo de distribuição.

---

## Módulo 3 — Meia Malha

**Prazo:** Mês 3  
**Valor:** R$ 3.350,00 (3ª parcela)

Criação do módulo de distribuição específico para meia malha.

A lógica base já existe e funciona para malha. Este módulo aplica a mesma estrutura adaptada às particularidades da meia malha — diferenças no comportamento do tecido, no cálculo do comprimento aproveitável e na gramatura.

**Entrega:** Módulo de meia malha completo com cálculo de gramatura, distribuição e plano de chapas.

---

## Módulo 4 — Distribuição por Referência Coordenado

**Prazo:** Mês 4  
**Valor:** R$ 3.350,00 (4ª parcela)

Cenário: um lote único de tecido precisa atender várias referências (riscos) ao mesmo tempo.

### Fluxo

1. O operador seleciona múltiplas referências que serão cortadas com o mesmo tecido
2. O sistema soma o consumo total de todas as referências
3. Verifica se o tecido disponível atende o total
4. Se **não atender** → redistribui proporcionalmente entre as referências
5. Dentro de cada referência → distribui por tamanho normalmente
6. Se **sobrar tecido** → pergunta ao operador se quer redistribuir para cima (proporcional ou igualmente entre as referências)

**Entrega:** Módulo coordenado completo, com redistribuição entre referências e opção de redistribuição de sobra.

---

## Resumo do escopo

| Mês | Módulo | Status |
|-----|--------|--------|
| 1 | Distribuição por Média Real + Distribuição por Cor | Em andamento |
| 2 | Viés e Debrum | Aguardando |
| 3 | Módulo Meia Malha | Aguardando |
| 4 | Distribuição por Referência Coordenado | Aguardando |

## O que está incluso em todos os meses

- Visitas presenciais quinzenais para desenvolvimento, testes e validação
- Custos de deslocamento já incluídos no valor
- Testes com dados reais de produção
- Garantia de 100% de funcionamento dos itens entregues
- Suporte por WhatsApp durante todo o período
- Novo build do executável a cada entrega de módulo
- Código-fonte de propriedade do cliente

## Garantia

Todos os módulos são entregues com garantia de funcionamento. Se durante o período de execução ou até 30 dias após a entrega final algum item não funcionar conforme descrito, a correção é feita sem custo adicional.

A garantia cobre exclusivamente os itens e funcionalidades descritos neste documento. Novas funcionalidades ou alterações de escopo serão tratadas em proposta complementar.
