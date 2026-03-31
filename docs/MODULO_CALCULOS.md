# Módulo de Cálculos de Produção Têxtil
## Documentação de Implementação

**Data:** 10 de novembro de 2025  
**Status:** MVP Funcional - Fase 1 Completa  
**Versão:** 1.0.0

---

## 📋 Resumo Executivo

O módulo de cálculos foi desenvolvido seguindo as melhores práticas de arquitetura de software, com padrão MVC no backend (Python/FastAPI) e arquitetura componentizada no frontend (React/TypeScript).

### ✅ Funcionalidades Implementadas

#### Backend (Python/FastAPI)
- ✅ Sistema completo de gerenciamento de **Riscos** (CRUD)
- ✅ Cálculo de **metragem necessária** com variação de fornecedor (±10%)
- ✅ Simulação de **produção completa** com análise de tecido
- ✅ **Distribuição proporcional** por tamanhos (algoritmo do escopo)
- ✅ Cálculo de **perdas por rolo** (1m por rolo)
- ✅ Conversão **kg ↔ metros** usando gramatura
- ✅ Autenticação JWT em todos os endpoints

#### Frontend (React/TypeScript)
- ✅ Contexto global de cálculos (CalculoContext)
- ✅ Serviço de API (calculo.service.ts)
- ✅ Interface de **listagem de riscos** com filtro
- ✅ Integração completa com Dashboard
- ✅ Estilos consistentes com design existente

---

## 🏗️ Arquitetura Backend

### Estrutura de Diretórios
```
BACKEND/
├── models/
│   ├── risco.py           # Modelos de Risco com validações
│   ├── pedido.py          # Modelos de Pedido
│   └── calculo.py         # Modelos de Cálculo e Simulação
├── services/
│   └── calculo_service.py # Lógica de negócio
├── repository/
│   └── risco_repository.py # Persistência (SQLite)
└── controllers/
    └── calculo_controller.py # Endpoints da API
```

### Modelos de Dados

#### 1. **Risco (risco.py)**
Representa o molde/corte de uma peça de roupa.

```python
class RiscoCreate(BaseModel):
    nome_modelo: str                    # Nome da peça
    estimativa_consumo_cm: float        # Estimativa inicial (cm)
    consumo_validado_cm: Optional[float] # Validado pelo catálogo
    consumo_final_cm: Optional[float]    # Consumo final oficial
    gramatura_tecido: Optional[float]    # Gramatura (g/m²)
    grade_tamanhos: list[GradeTamanho]   # Distribuição de tamanhos
```

**Grade de Tamanhos:**
```python
class GradeTamanho(BaseModel):
    tamanho: str                 # Ex: P, M, G, GG
    proporcao_percentual: float  # Ex: 25% (deve somar 100%)
```

**Status do Risco:**
- `estimativa` → Estimativa inicial
- `validacao_catalogo` → Validado no catálogo
- `aprovado_diretoria` → Aprovado pela diretoria
- `em_producao` → Em produção
- `finalizado` → Finalizado

#### 2. **Simulação (calculo.py)**

```python
class SimulacaoRequest(BaseModel):
    risco_id: str
    tecido_disponivel: TecidoDisponivel
    quantidade_pedida: Optional[int]

class TecidoDisponivel(BaseModel):
    metragem_total: float     # Total de metros disponíveis
    numero_rolos: int         # Quantidade de rolos
    perda_por_rolo: float     # Perda por rolo (padrão: 1m)
```

**Resposta da Simulação:**
```python
class SimulacaoResponse(BaseModel):
    # Informações do tecido
    metragem_total: float
    metragem_util: float      # Após descontar perdas
    perda_total: float
    
    # Cálculos de produção
    pecas_possiveis: int
    diferenca_pedido: Optional[int]
    status_producao: str      # "completo", "deficit" ou "sobra"
    
    # Distribuição por tamanhos
    distribuicao_tamanhos: list[DistribuicaoTamanho]
    
    # Análise de aproveitamento
    metragem_utilizada: float
    metragem_sobra: float
    percentual_aproveitamento: float
```

---

## 🔢 Algoritmos Principais

### 1. Cálculo de Metragem Necessária

```python
def calcular_metragem_necessaria(
    consumo_por_peca_cm: float,
    quantidade_pecas: int,
    aplicar_variacao: bool = True
) -> CalculoMetragemResponse:
    
    consumo_por_peca_m = consumo_por_peca_cm / 100
    metragem_necessaria = quantidade_pecas * consumo_por_peca_m
    
    # Variação do fornecedor (±10%)
    if aplicar_variacao:
        metragem_minima = metragem_necessaria * 0.90
        metragem_maxima = metragem_necessaria * 1.10
    
    return resultado
```

### 2. Cálculo de Peças Possíveis

```python
def calcular_pecas_possiveis(
    metragem_disponivel: float,
    consumo_por_peca_cm: float,
    numero_rolos: int,
    perda_por_rolo: float = 1.0
) -> Tuple[int, float, float]:
    
    # Descontar perdas
    perda_total = numero_rolos * perda_por_rolo
    metragem_util = metragem_disponivel - perda_total
    
    # Calcular peças possíveis
    consumo_por_peca_m = consumo_por_peca_cm / 100
    pecas_possiveis = int(metragem_util / consumo_por_peca_m)
    
    return pecas_possiveis, metragem_util, perda_total
```

### 3. Distribuição Proporcional por Tamanhos

**Algoritmo implementado conforme especificação do escopo:**

```python
def distribuir_por_tamanhos(
    quantidade_total_disponivel: int,
    grade_tamanhos: List[GradeTamanho]
) -> List[DistribuicaoTamanho]:
    
    distribuicao = []
    restos = []
    
    # Fase 1: Distribuição inicial (arredondar para baixo)
    for grade in grade_tamanhos:
        proporcao = grade.proporcao_percentual / 100
        quantidade_ideal = quantidade_total_disponivel * proporcao
        quantidade_real = int(quantidade_ideal)  # Arredondar para baixo
        resto = quantidade_ideal - quantidade_real
        
        distribuicao.append({...})
        restos.append((resto, index))
    
    # Fase 2: Distribuir sobra pelos tamanhos com maior resto
    sobra = quantidade_total_disponivel - sum(distribuicao)
    restos.sort(reverse=True)  # Ordenar por resto (maior primeiro)
    
    for i in range(sobra):
        _, idx = restos[i]
        distribuicao[idx]['quantidade_real'] += 1
    
    return distribuicao
```

**Exemplo:**
- Total disponível: 130 peças
- Grade: A=20%, B=33.3%, C=46.6%
- Distribuição inicial: A=26, B=43, C=60 (total: 129)
- Sobra: 1 peça → vai para C (maior resto: 0.58)
- **Resultado final: A=26, B=43, C=61** ✅

### 4. Conversão Kg ↔ Metros

```python
def converter_kg_para_metros(
    peso_kg: float,
    gramatura: float,
    largura_tecido_m: float = 1.5
) -> float:
    
    peso_g = peso_kg * 1000
    metragem = peso_g / (gramatura * largura_tecido_m)
    return metragem

def converter_metros_para_kg(
    metragem: float,
    gramatura: float,
    largura_tecido_m: float = 1.5
) -> float:
    
    peso_g = metragem * gramatura * largura_tecido_m
    peso_kg = peso_g / 1000
    return peso_kg
```

---

## 🛣️ Endpoints da API

Base URL: `http://localhost:8000/calculos`

### Gerenciamento de Riscos

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| POST | `/riscos` | Criar novo risco |
| GET | `/riscos` | Listar todos os riscos |
| GET | `/riscos/{risco_id}` | Buscar risco por ID |
| PUT | `/riscos/{risco_id}` | Atualizar risco |
| DELETE | `/riscos/{risco_id}` | Deletar risco |
| GET | `/riscos/buscar/nome/{nome}` | Buscar por nome |

### Cálculos

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| POST | `/metragem` | Calcular metragem necessária |
| POST | `/simulacao` | Simular produção completa |
| GET | `/conversao/kg-para-metros` | Converter kg → metros |
| GET | `/conversao/metros-para-kg` | Converter metros → kg |

**Autenticação:** Todos os endpoints requerem token JWT no header `Authorization: Bearer <token>`

---

## 💻 Frontend - Arquitetura React

### Estrutura de Componentes

```
src/
├── contexts/
│   └── CalculoContext.tsx     # Gerenciamento de estado global
├── services/
│   └── calculo.service.ts     # Interface com API
├── components/
│   └── Calculos.tsx           # Componente principal
└── styles/
    └── components/
        └── Calculos.css       # Estilos do módulo
```

### Fluxo de Dados

```
User Interaction
      ↓
  Component (Calculos.tsx)
      ↓
  Context (CalculoContext)
      ↓
  Service (calculo.service.ts)
      ↓
  API Backend (FastAPI)
      ↓
  Repository (SQLite)
```

### Gerenciamento de Estado (CalculoContext)

```typescript
interface CalculoContextType {
  // Estado
  riscos: RiscoResponse[]
  riscoAtivo: RiscoResponse | null
  simulacaoAtiva: SimulacaoResponse | null
  isLoading: boolean
  error: string | null

  // Ações de Riscos
  carregarRiscos: () => Promise<void>
  criarRisco: (risco: RiscoCreate) => Promise<RiscoResponse>
  atualizarRisco: (riscoId: string, update: RiscoUpdate) => Promise<RiscoResponse>
  deletarRisco: (riscoId: string) => Promise<void>
  selecionarRisco: (risco: RiscoResponse | null) => void
  
  // Ações de Simulação
  salvarSimulacao: (simulacao: SimulacaoResponse) => void
  limparSimulacao: () => void
}
```

---

## 🎨 Interface do Usuário

### Tela Implementada: Lista de Riscos

**Funcionalidades:**
- ✅ Tabela com todos os riscos cadastrados
- ✅ Filtro por nome do modelo
- ✅ Exibição de status com badges coloridos
- ✅ Seleção de risco ativo (highlight visual)
- ✅ Ações: Selecionar e Deletar
- ✅ Contador de riscos encontrados

**Design:**
- Segue padrão visual do Dashboard existente
- Tema dark/light compatível
- Responsivo para diferentes tamanhos de tela
- Ícones intuitivos (📐 para cálculos)

---

## 📝 Regras de Negócio Implementadas

### ✅ Validações

1. **Grade de Tamanhos:**
   - Soma das proporções deve ser exatamente 100%
   - Cada proporção entre 0% e 100%

2. **Diferença entre Estimativa e Validação:**
   - Warning se diferença > 10cm
   - Não bloqueia (pode ser revisado pela diretoria)

3. **Consumo Ativo:**
   - Prioridade: `consumo_final` > `consumo_validado` > `estimativa`
   - Sempre usa o mais atualizado disponível

### ✅ Cálculos Conforme Escopo

1. **Variação de Fornecedor:** ±10% aplicada automaticamente
2. **Perda por Rolo:** 1 metro por rolo (configurável)
3. **Distribuição Proporcional:** Algoritmo exato do escopo implementado
4. **Conversão de Unidades:** Suporte a kg ↔ metros com gramatura

### ✅ Regra Especial para PDFs com Página Dupla

- Se o PDF tiver pelo menos uma página dupla, todo o cálculo final passa para o modo `consumo_folha`
- Nesse modo o sistema não calcula nem exibe gramatura real por tamanho
- O consumo real da página passa a usar a folha inteira: `chapas × (ceil(comprimento) + 3) / 100 × gramatura_metro / 1000`
- A média real final passa a ser calculada apenas no fechamento do plano: `media_real_gramatura = total_kg_real / total_pecas_produzidas × 1000`
- O resultado e o histórico mostram `consumo_total_real` e `media_real_gramatura` como resumo oficial desse cenário
- Para PDFs sem página dupla, o comportamento anterior continua válido: cálculo real por tamanho + gramatura real por tamanho

### ✅ Redistribuição Opcional da Sobra

- Quando a distribuição base é viável e ainda sobra tecido, o usuário pode manter o resultado atual ou pedir a redistribuição da sobra
- A sobra é convertida em peças extras pela média real da variante base: `pecas_extras = floor((kg_sobrando × 1000) / media_real_gramatura)`
- Essas peças extras são redistribuídas pelo mix original da demanda usando Hamilton/Hare
- O sistema gera uma segunda variante completa (`surplus`) com páginas, chapas, kg gasto e produção próprios
- O resultado oficial passa a ser `base_plus_surplus`, com carrossel no resultado e no histórico
- A persistência agora é totalmente relacional: cabeçalho em `distribution_run` e detalhes completos em `distribution_run_variant*`

---

## 🔄 Fluxo de Trabalho

### Fluxo Completo (conforme guia.txt)

```
1. ESTIMATIVA INICIAL
   └─> Criar risco com estimativa_consumo_cm
   
2. VALIDAÇÃO NO CATÁLOGO
   └─> Atualizar risco com consumo_validado_cm
   └─> Status: validacao_catalogo
   
3. APROVAÇÃO DA DIRETORIA
   └─> Status: aprovado_diretoria
   
4. COMERCIAL (VENDAS)
   └─> Registrar quantidade de peças vendidas
   
5. CÁLCULO DEFINITIVO
   └─> Atualizar com consumo_final_cm
   └─> Calcular metragem necessária
   
6. COMPRA DO TECIDO
   └─> Considerar variação de ±10%
   
7. SIMULAÇÃO DE PRODUÇÃO
   └─> Informar metragem recebida
   └─> Número de rolos
   └─> Simular: peças possíveis + distribuição
   
8. PRODUÇÃO
   └─> Status: em_producao
   └─> Seguir distribuição calculada
```

---

## 📊 Persistência de Dados

### Banco de Dados: SQLite

**Tabela `riscos`:**

```sql
CREATE TABLE riscos (
    id TEXT PRIMARY KEY,
    nome_modelo TEXT NOT NULL,
    estimativa_consumo_cm REAL NOT NULL,
    consumo_validado_cm REAL,
    consumo_final_cm REAL,
    unidade_consumo TEXT DEFAULT 'cm',
    gramatura_tecido REAL,
    grade_tamanhos TEXT NOT NULL,  -- JSON
    status TEXT DEFAULT 'estimativa',
    observacoes TEXT,
    criado_em TEXT NOT NULL,
    atualizado_em TEXT NOT NULL
)
```

**Padrão Repository:**
- Isolamento da camada de dados
- Métodos CRUD completos
- Conversão automática entre SQLite e Models Pydantic
- Conexão gerenciada (context manager)

---

## 🔐 Segurança

- ✅ Todos os endpoints protegidos com JWT
- ✅ Validação de entrada com Pydantic
- ✅ Tratamento de erros consistente
- ✅ Mensagens de erro user-friendly no frontend

---

## 🚀 Próximos Passos

### Fase 2 - Componentes Pendentes

1. **Formulário de Criação de Risco:**
   - Inputs para nome, consumo, gramatura
   - Editor de grade de tamanhos (adicionar/remover)
   - Validação em tempo real
   - Preview da distribuição

2. **Simulador de Produção:**
   - Inputs: metragem, número de rolos
   - Seleção de risco existente
   - Exibição de resultados em cards
   - Tabela de distribuição por tamanhos
   - Gráfico de aproveitamento

3. **Calculadora Rápida:**
   - Cálculo sem criar risco
   - Conversões kg ↔ metros
   - Estimativas rápidas

4. **Visualizações:**
   - Cards de métricas (total peças, metragem, sobras)
   - Gráficos (distribuição, aproveitamento)
   - Relatórios exportáveis (PDF/DOCX)

### Integração com PDF

5. **Conectar Extração PDF com Cálculos:**
   - Dados extraídos (M, L, A, TAMANHO, QUANTIDADE) → Risco
   - Botão "Importar para Risco"
   - Pré-preenchimento automático

---

## 🧪 Testes

### Testar Backend

```bash
cd BACKEND
uvicorn main:app --reload
```

**Testar endpoints:**
1. Login: POST `http://localhost:8000/auth/login`
2. Criar risco: POST `http://localhost:8000/calculos/riscos`
3. Simular: POST `http://localhost:8000/calculos/simulacao`

### Testar Frontend

```bash
cd FRONTEND/electron-app
npm run dev
```

1. Fazer login (admin/admin123)
2. Navegar para "📐 Cálculos"
3. Ver lista de riscos

---

## 📚 Referências

- **Escopo:** `docs/escopos/escopo.txt`
- **Guia de Negócio:** `docs/escopos/guia.txt`
- **Backend:** Python 3.11+ / FastAPI
- **Frontend:** React 19 / TypeScript / Electron
- **Banco:** SQLite
- **Autenticação:** JWT (python-jose)

---

## ✨ Diferenciais da Implementação

1. **Código Limpo e Documentado:**
   - Docstrings completos em Python
   - Comentários JSDoc em TypeScript
   - Nomes descritivos e significativos

2. **Arquitetura Profissional:**
   - Padrão MVC no backend
   - Separação de responsabilidades
   - Context API + Service Layer no frontend

3. **Validações Robustas:**
   - Pydantic para backend
   - TypeScript strict mode no frontend
   - Mensagens de erro claras

4. **Modularidade:**
   - Componentes reutilizáveis
   - Serviços isolados
   - Fácil manutenção e extensão

5. **Consistência Visual:**
   - Segue design system existente
   - Temas dark/light
   - Experiência uniforme

---

**Desenvolvido com ❤️ seguindo as melhores práticas de engenharia de software.**
