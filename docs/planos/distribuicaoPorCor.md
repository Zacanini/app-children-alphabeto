# Módulo 1 — Distribuição por Cor — Plano de Implementação

> **✅ IMPLEMENTADO — documento histórico (concluído em 2026-06).**
> Todo o plano abaixo foi executado e está em produção: endpoints `/distribuicao/calcular-multiplas` e `/api/riscos-corte/calcular-multiplos`, os componentes `BlocoDistribuicaoCard`, `DemandaBlocoCard`, `PainelResultadoBloco`, `BlocoGramaturaCard` e o helper `utils/nome-arquivo.ts` existem no código. Mantido apenas como registro da decisão de design — não há trabalho pendente aqui.

## Context

O Módulo 1 do escopo v2.0 (Mês 1) precisa permitir que **uma mesma referência** seja calculada/distribuída em **múltiplas cores** numa só operação. Hoje o sistema processa apenas 1 tecido por vez nos dois fluxos (Cálculo Médio e Distribuição).

A entrega cobre dois módulos do app:
1. **Cálculo Médio por Peça** — Etapa 2 passa a permitir N "médias" (cores), cada uma com seu próprio nome e suas próprias gramaturas (single ou por modelo).
2. **Distribuição** — Etapa 1 passa a permitir N "distribuições" (cores) sobre o mesmo risco, cada uma com seu próprio nome, kg disponível, rolos e demanda.

Ambos persistem **N registros independentes** no banco, e o resultado é exibido em painéis múltiplos reusando o padrão estético já existente (variant tabs do `Etapa3Resultado`).

### Decisões já alinhadas com o usuário
- **Nome final salvo no banco:** `{nome_input}_{filename_sem_extensão}` (ex.: `amarelo_63737_2ref`). Se `nome_input` vazio → usa só `filename_sem_extensão` (comportamento atual preservado).
- **Distribuição multi-cor:** 3 registros independentes em `distribution_run` (sem batch pai). Cada cor terá seu próprio nome no campo `file_name`-equivalente.
- **Cálculo Médio multi-cor:** cada bloco de cor tem seu próprio toggle `same/different` e suas próprias gramaturas por modelo (replicação completa do bloco atual).
- **Backend Distribuição:** novo endpoint `POST /distribuicao/calcular-multiplas` recebendo array, retornando array. Espelha o padrão de `/api/riscos-corte/calcular-multiplos` que já existe.

---

## Stack & Padrões a respeitar

- **Frontend:** React 19 + TS, hooks por feature, Context API, services com axios, CSS por componente usando tokens de `theme.css` (light/dark via `data-theme`).
- **Backend:** FastAPI, padrão Controller → Service → Repository, Pydantic schemas em `models/`.
- **Banco:** SQLite, schema em `BACKEND/database/schema.sql`. Migrations adicionais em `BACKEND/migrations/`.

---

## 1) Cálculo Médio por Peça — Multi-Cor

### Objetivo da UX
Etapa 2 ganha um botão **"+ Adicionar Média"** que clona verticalmente o bloco de gramatura. Cada bloco tem:
- Campo "Nome desta média" (opcional). Placeholder: `Ex: amarelo`.
- Toggle `same/different` interno (já existe — replicado por bloco) **se** o risco tem múltiplos modelos.
- Inputs de gramatura (1 ou N por modelo).
- Botão de remover (lixeira) — só aparece se houver ≥ 2 blocos.

A Etapa 4 (Resultado) exibe **N cards lado a lado** com o nome da cor + dados (peso médio, comprimento, peso total, peças). Reusa CSS dos cards de "múltiplos modelos" que já existe.

### Estado / Tipos

**Novo tipo principal** (a criar em `calculo-medio-peca/types.ts`):
```ts
interface BlocoGramatura {
  id: string                                  // uuid local
  nome: string                                // input do usuário (vazio = default)
  gramaturaMode: 'same' | 'different'
  gramaturaInput: string                      // single
  gramaturasPorModelo: Record<string, string> // por modelo
}
```

`useGramatura.ts` muda de **estado plano** para **array de blocos**:
- `blocos: BlocoGramatura[]` (init com 1 bloco vazio)
- `adicionarBloco()`, `removerBloco(id)`, `atualizarBloco(id, patch)`

`RiscoCorteContext.tsx` ganha:
- `blocosGramatura: BlocoGramatura[]` (substitui campos planos atuais; manter campos antigos como derivados se necessário)
- `resultadosPorBloco: Record<string, RiscoCorteResponse | RiscoCorteMultiplosResponse>` para Etapa 4

### Helper de nome (compartilhado com Distribuição)

Novo arquivo `FRONTEND/electron-app/src/renderer/src/utils/nome-arquivo.ts`:
```ts
export function montarNomeFinal(nomeInput: string, nomeArquivo: string): string {
  const semExt = nomeArquivo.replace(/\.pdf$/i, '')
  const prefixo = nomeInput.trim()
  return prefixo ? `${prefixo}_${semExt}` : semExt
}
```

### Frontend — arquivos a alterar/criar

| Arquivo | Mudança |
|---|---|
| `calculo-medio-peca/types.ts` | **Novo.** Tipos `BlocoGramatura`. |
| `calculo-medio-peca/hooks/useGramatura.ts` | Refatorar de campos planos para `blocos[]` + ações add/remove/patch. |
| `calculo-medio-peca/hooks/useCalculo.ts` | Loop sobre blocos, montando 1 payload por bloco. Mantém endpoints atuais (`/calcular` ou `/calcular-multiplos`) escolhendo conforme `gramaturaMode`. Salva `resultadosPorBloco`. |
| `calculo-medio-peca/components/Etapa2Gramatura.tsx` | Renderiza `blocos.map()`. Cada bloco em `<BlocoGramaturaCard>` (componente novo). Botão "+ Adicionar Média" abaixo. |
| `calculo-medio-peca/components/BlocoGramaturaCard.tsx` | **Novo.** Encapsula: input nome + toggle same/different + inputs + botão remover. |
| `calculo-medio-peca/components/Etapa4Resultado.tsx` | Itera sobre `resultadosPorBloco`, renderiza N cards (reusa estilo do grid de múltiplos modelos atual). Cada card mostra o nome final salvo. |
| `contexts/RiscoCorteContext.tsx` | Trocar campos planos por `blocosGramatura`, `resultadosPorBloco`. |
| `utils/nome-arquivo.ts` (raiz `renderer/src/utils/`) | **Novo.** Helper compartilhado. |
| `styles/components/CalculoMedioPeca.css` | Estilos do bloco-card, botão "+ adicionar média" (usar `--color-primary` outlined), botão lixeira (`--color-danger` ghost). Tudo via tokens, suporta light/dark. |

### Backend — Cálculo Médio

**Sem novo endpoint.** O front faz N chamadas independentes (uma por bloco) em `Promise.all`, escolhendo `/calcular` ou `/calcular-multiplos` conforme o modo de cada bloco.

**Única mudança:** o campo `nome_arquivo` no payload já passa a vir com o nome final composto (`amarelo_63737_2ref`), e o backend salva tal qual em `risk_cut.file_name`. Nenhuma alteração de schema necessária — o campo já é `TEXT` livre.

**Justificativa:** já existe o endpoint `/calcular-multiplos` para múltiplos modelos do mesmo risco. Cada cor é uma operação semanticamente independente (gramatura diferente = média diferente). Manter atomicidade por cor é simples e não requer endpoint novo.

---

## 2) Distribuição — Multi-Cor

### Objetivo da UX
Etapa 1 separa **seleção do risco** (no topo, fica fora do bloco) das **infos de distribuição**. Botão **"+ Adicionar Distribuição"** abaixo do bloco clona verticalmente:
- Campo "Nome desta distribuição" (opcional)
- Kg disponível
- Quantidade de rolos
- Botão remover (≥ 2 blocos)

Etapa 2 mostra **N grids de demanda** — um por bloco da Etapa 1, com o nome da cor como cabeçalho.

Etapa 3 (Resultado) ganha um **seletor de painel** no topo (chips/tabs com o nome de cada cor) que alterna o conteúdo. Dentro de cada painel, mantém o layout atual com banner verde/amarelo, Demanda vs Produção, "Redistribuir Sobra", consolidado e plano de corte. Cada cor opera de forma independente (redistribuir sobra de uma não afeta as outras).

### Estado / Tipos

Novo tipo em `types/distribuicao.types.ts`:
```ts
interface BlocoDistribuicao {
  id: string                                // uuid local
  nome: string                              // input do usuário
  kgDisponivel: string
  rollQuantity: string
  demandaTamanhos: Record<string, string>   // mesma estrutura atual
}
```

`DistribuicaoContext.tsx` muda:
- Remove campos planos `kgDisponivel`, `rollQuantity`, `demandaTamanhos`
- Adiciona `blocosDistribuicao: BlocoDistribuicao[]`
- Adiciona `resultadosPorBloco: Record<string, DistribuicaoResponse>`
- Adiciona `activeBlocoId: string` (qual painel está visível na Etapa 3)
- Mantém `riscoSelecionado` (compartilhado, único por sessão)
- Mantém `taraCalculadaPorBloco: Record<string, number>` (a tara é por bloco porque depende dos rolos de cada cor)

### Frontend — arquivos a alterar/criar

| Arquivo | Mudança |
|---|---|
| `types/distribuicao.types.ts` | Adicionar `BlocoDistribuicao`, `DistribuicaoMultiplaRequest`, `DistribuicaoMultiplaResponse`, `DistribuicaoMultiplaItem`. |
| `contexts/DistribuicaoContext.tsx` | Refatorar para `blocosDistribuicao[]` + `resultadosPorBloco` + `activeBlocoId`. |
| `distribuicao/hooks/useDistribuicaoWizard.ts` | Adicionar `adicionarBloco()`, `removerBloco(id)`, `atualizarBloco(id, patch)`. Validações por bloco (kg, rolos). `handleProximoEtapa1` exige ≥ 1 bloco válido. |
| `distribuicao/hooks/useDistribuicaoCalculo.ts` | Trocar `montarRequestCalculo` para `montarRequestMultiplas` (envia array). Trocar POST para `/distribuicao/calcular-multiplas`. `handleRedistribuirSobra(blocoId)` agora age sobre 1 bloco específico (mantém endpoint atual de cálculo simples + atualiza só o resultado daquele bloco). `handleSalvarDistribuicao` envia loop ou batch. |
| `distribuicao/components/Etapa1Selecao.tsx` | RiskPicker fica no topo (1x). Abaixo, lista de `<BlocoDistribuicaoCard>` + botão "+ Adicionar Distribuição". |
| `distribuicao/components/BlocoDistribuicaoCard.tsx` | **Novo.** Encapsula: nome + kg + rolos + preview tara + remover. |
| `distribuicao/components/Etapa2Demanda.tsx` | `blocos.map()` renderiza N `<DemandaBlocoCard>`. |
| `distribuicao/components/DemandaBlocoCard.tsx` | **Novo.** Cabeçalho com nome da cor + grid de tamanhos atual. |
| `distribuicao/components/Etapa3Resultado.tsx` | No topo, tabs/chips com nome dos blocos. Conteúdo (já existente) renderizado com base em `activeBlocoId`. Botão "Redistribuir Sobra" dispara recálculo só do ativo. |
| `distribuicao/components/PainelResultadoBloco.tsx` | **Novo.** Extração de todo o JSX que hoje vive em `Etapa3Resultado.tsx` para um componente reutilizável que recebe `resultado` + `blocoNome` por props. |
| `services/distribuicao.service.ts` | Adicionar `calcularMultiplas(payload)` e `salvarHistoricoMultiplas(items)` (loop). |
| `styles/components/Distribuicao.css` | Estilos de bloco-card, tabs de cor, botão "+ adicionar distribuição". Tokens de tema. |
| `utils/nome-arquivo.ts` | Reaproveitado (já criado pelo módulo de Cálculo Médio). |

### Backend — Distribuição

**Novo endpoint:** `POST /distribuicao/calcular-multiplas`

**Pydantic schemas (em `BACKEND/models/distribuicao.py`):**
```python
class DistribuicaoItemRequest(BaseModel):
    nome: str                              # nome final composto, vai pra "nome_arquivo_risco" do histórico
    kg_disponivel: float
    demanda_tamanhos: Dict[str, int]

class DistribuicaoMultiplaRequest(BaseModel):
    risco_corte_id: int                    # 1 risco compartilhado
    distribuicoes: List[DistribuicaoItemRequest]
    incluir_redistribuicao_sobra: bool = False

class DistribuicaoMultiplaItemResponse(DistribuicaoResponse):
    nome: str                              # ecoa nome da entrada

class DistribuicaoMultiplaResponse(BaseModel):
    risco_corte_id: int
    resultados: List[DistribuicaoMultiplaItemResponse]
    quantidade: int
```

**Controller (`controllers/distribuicao_controller.py`):**
- Adicionar `POST /distribuicao/calcular-multiplas` que valida payload e delega.

**Service (`services/distribuicao_service.py`):**
- Novo método `calcular_multiplas(request)` que internamente faz um loop chamando o `calcular_distribuicao` atual, agregando resultados. **Reaproveita 100%** da lógica existente — só orquestra. (Atende SOLID: SRP do service de cálculo individual permanece intocado.)

**Histórico:** mantém o endpoint `/distribuicao/historico/salvar` atual chamado N vezes pelo frontend (1 por cor). Cada uma vira um `distribution_run` com seu nome no campo `nome_arquivo_risco`. Sem alteração de schema.

**Justificativa do endpoint multi:** atomicidade de cálculo (uma falha numa cor não corrompe estado inconsistente no front), 1 round-trip ao backend, e abre caminho limpo para o Módulo 4 (referência coordenada) que vai exigir cálculo cruzado entre múltiplas distribuições.

---

## 3) Schema do banco

**Sem migrations necessárias.** Tanto `risk_cut.file_name` quanto `distribution_run.*` (campo `nome_arquivo_risco` em `distribuicao_historico`) são `TEXT` livres e já aceitam o nome composto.

A única observação: garantir que o frontend sempre envie o nome final já formatado pelo helper `montarNomeFinal()`.

---

## 4) Tela de Histórico (impacto residual)

`HistoricoRiscos.tsx` e `HistoricoDistribuicao.tsx` listam pelo `file_name` / `nome_arquivo_risco`. Como os nomes agora trazem prefixo (ex: `amarelo_63737`), eles aparecem naturalmente já diferenciados. **Sem alterações nessas telas para esta entrega.**

---

## 5) Ordem de implementação sugerida

1. **Helper compartilhado:** `utils/nome-arquivo.ts` + tipos novos.
2. **Cálculo Médio Etapa 2:** refatorar `useGramatura` → blocos, criar `BlocoGramaturaCard`, atualizar `Etapa2Gramatura`.
3. **Cálculo Médio Etapa 4:** atualizar `Etapa4Resultado` para múltiplos resultados.
4. **Cálculo Médio fluxo de save:** ajustar `useCalculo` para loop por bloco com `Promise.all`.
5. **Backend Distribuição:** novo schema Pydantic + controller + service `calcular_multiplas`.
6. **Distribuição Context + tipos:** refatorar para blocos.
7. **Distribuição Etapa 1:** RiskPicker no topo + lista de blocos.
8. **Distribuição Etapa 2:** N grids de demanda.
9. **Distribuição Etapa 3:** extrair `PainelResultadoBloco` + tabs no topo.
10. **CSS:** tokens, light/dark, animações de add/remove.

---

## 6) Verificação / Testes ponta-a-ponta

### Cálculo Médio
- Upload PDF `63737_2ref.pdf` (2 modelos).
- Etapa 2: clicar "+" 2 vezes → 3 blocos. Em cada um:
  - Bloco 1 nome="amarelo", modo `different`, gramaturas A=150, B=160.
  - Bloco 2 nome="azul", modo `same`, gramatura única=145.
  - Bloco 3 sem nome (testa default).
- Avançar até Etapa 4 → ver 3 cards com peso médio distinto.
- Conferir banco (`risk_cut.file_name`):
  - `amarelo_63737_2ref - {modelo_base}` (×2 do bloco com modo different)
  - `azul_63737_2ref` (×1)
  - `63737_2ref` (×1 default)
- Excluir o resultado e refazer só com 1 bloco → comportamento original preservado.

### Distribuição
- Selecionar risco previamente calculado.
- Etapa 1: 3 blocos. Cor1: 30kg/3 rolos, Cor2: 50kg/4 rolos, Cor3: 20kg/2 rolos.
- Etapa 2: cada cor com sua demanda (cor1: tam2=20, tam4=30; cor2: tam2=50; cor3: tam6=15).
- Etapa 3: 3 tabs no topo. Alternar entre cores → cada uma mostra plano próprio. Em uma das cores, clicar "Redistribuir Sobra" → só ela ganha a aba `surplus`, as outras ficam intactas.
- Salvar histórico → `distribuicao_historico` deve ter 3 linhas novas com `nome_arquivo_risco` distintos (`amarelo_...`, `azul_...`, etc.).
- Conferir tema light/dark via `ThemeToggle`: bloco-cards, tabs e botões "+" usam tokens (`--color-primary`, `--bg-elevated`, `--text-primary`).

### Regressão
- Fluxo single (1 bloco) deve produzir resultado idêntico ao atual em ambos módulos.
- Endpoint `/distribuicao/calcular` original continua existindo e funcional (usado pelo "Redistribuir Sobra" individual).
- `/api/riscos-corte/calcular` e `/calcular-multiplos` originais continuam intocados.

---

## Arquivos críticos (referência rápida)

**Frontend Cálculo Médio:**
- `FRONTEND/electron-app/src/renderer/src/components/calculo-medio-peca/components/Etapa2Gramatura.tsx`
- `FRONTEND/electron-app/src/renderer/src/components/calculo-medio-peca/components/Etapa4Resultado.tsx`
- `FRONTEND/electron-app/src/renderer/src/components/calculo-medio-peca/hooks/useGramatura.ts`
- `FRONTEND/electron-app/src/renderer/src/components/calculo-medio-peca/hooks/useCalculo.ts`
- `FRONTEND/electron-app/src/renderer/src/contexts/RiscoCorteContext.tsx`

**Frontend Distribuição:**
- `FRONTEND/electron-app/src/renderer/src/components/distribuicao/components/Etapa1Selecao.tsx`
- `FRONTEND/electron-app/src/renderer/src/components/distribuicao/components/Etapa2Demanda.tsx`
- `FRONTEND/electron-app/src/renderer/src/components/distribuicao/components/Etapa3Resultado.tsx`
- `FRONTEND/electron-app/src/renderer/src/components/distribuicao/hooks/useDistribuicaoWizard.ts`
- `FRONTEND/electron-app/src/renderer/src/components/distribuicao/hooks/useDistribuicaoCalculo.ts`
- `FRONTEND/electron-app/src/renderer/src/contexts/DistribuicaoContext.tsx`
- `FRONTEND/electron-app/src/renderer/src/services/distribuicao.service.ts`
- `FRONTEND/electron-app/src/renderer/src/types/distribuicao.types.ts`

**Frontend compartilhado:**
- `FRONTEND/electron-app/src/renderer/src/utils/nome-arquivo.ts` (novo)
- `FRONTEND/electron-app/src/renderer/src/styles/components/CalculoMedioPeca.css`
- `FRONTEND/electron-app/src/renderer/src/styles/components/Distribuicao.css`
- `FRONTEND/electron-app/src/renderer/src/styles/theme.css` (referência de tokens — sem mudanças)

**Backend:**
- `BACKEND/controllers/distribuicao_controller.py` (adicionar rota multi)
- `BACKEND/services/distribuicao_service.py` (adicionar método `calcular_multiplas`)
- `BACKEND/models/distribuicao.py` (novos schemas Pydantic)
- `BACKEND/routes/routes.py` (apenas confirmar registro automático via router)
