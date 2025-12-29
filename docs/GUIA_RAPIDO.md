# 🚀 Guia Rápido - Módulo de Cálculos

## Como Usar o Módulo

### 1. Iniciar o Sistema

**Backend:**
```bash
cd BACKEND
.\venv\Scripts\Activate.ps1
uvicorn main:app --reload
```

**Frontend:**
```bash
cd FRONTEND/electron-app
npm run dev
```

### 2. Acessar o Módulo

1. Fazer login (usuário: `admin`, senha: `admin123`)
2. Clicar em **"📐 Cálculos"** no menu lateral
3. Você verá a tela de Lista de Riscos

---

## 📋 Criar um Novo Risco

### Via API (Postman/cURL)

```bash
POST http://localhost:8000/calculos/riscos
Authorization: Bearer <seu_token>
Content-Type: application/json

{
  "nome_modelo": "Vestido Infantil Floral",
  "estimativa_consumo_cm": 75.0,
  "gramatura_tecido": 150.0,
  "grade_tamanhos": [
    {"tamanho": "2", "proporcao_percentual": 10.0},
    {"tamanho": "4", "proporcao_percentual": 15.0},
    {"tamanho": "6", "proporcao_percentual": 25.0},
    {"tamanho": "8", "proporcao_percentual": 25.0},
    {"tamanho": "10", "proporcao_percentual": 15.0},
    {"tamanho": "12", "proporcao_percentual": 10.0}
  ],
  "observacoes": "Modelo para coleção primavera/verão 2026"
}
```

**Resposta:**
```json
{
  "id": "550e8400-e29b-41d4-a716-446655440000",
  "nome_modelo": "Vestido Infantil Floral",
  "consumo_ativo_cm": 75.0,
  "status": "estimativa",
  "criado_em": "2025-11-10T10:30:00",
  ...
}
```

---

## 🎯 Simular Produção

### Exemplo: Cálculo Completo

**Cenário:**
- Modelo: Vestido Infantil (consumo: 79 cm/peça)
- Pedido: 1000 peças
- Tecido disponível: 1000 metros em 10 rolos

```bash
POST http://localhost:8000/calculos/simulacao
Authorization: Bearer <token>

{
  "risco_id": "550e8400-e29b-41d4-a716-446655440000",
  "tecido_disponivel": {
    "metragem_total": 1000,
    "numero_rolos": 10,
    "perda_por_rolo": 1.0
  },
  "quantidade_pedida": 1000
}
```

**Resposta:**
```json
{
  "risco_id": "550e8400-...",
  "nome_modelo": "Vestido Infantil Floral",
  "consumo_por_peca_cm": 79.0,
  
  "metragem_total": 1000.0,
  "numero_rolos": 10,
  "perda_total": 10.0,        // 10 rolos × 1m
  "metragem_util": 990.0,      // 1000m - 10m
  
  "pecas_possiveis": 1253,     // 990m ÷ 0.79m
  "quantidade_pedida": 1000,
  "diferenca_pedido": 253,     // 253 peças a mais!
  "status_producao": "sobra",
  
  "distribuicao_tamanhos": [
    {"tamanho": "2", "quantidade_real": 125, ...},
    {"tamanho": "4", "quantidade_real": 188, ...},
    {"tamanho": "6", "quantidade_real": 313, ...},
    {"tamanho": "8", "quantidade_real": 313, ...},
    {"tamanho": "10", "quantidade_real": 188, ...},
    {"tamanho": "12", "quantidade_real": 126, ...}
  ],
  
  "metragem_utilizada": 989.87,
  "metragem_sobra": 0.13,
  "percentual_aproveitamento": 99.99
}
```

**Interpretação:**
- ✅ Conseguimos produzir **1253 peças** (253 a mais que o pedido)
- ✅ Distribuição por tamanho calculada automaticamente
- ✅ Aproveitamento quase 100% do tecido
- ⚠️ Temos sobra de 253 peças (decisão: produzir ou não?)

---

## 🔄 Conversões de Unidades

### Kg → Metros

```bash
GET http://localhost:8000/calculos/conversao/kg-para-metros?peso_kg=50&gramatura=150&largura_m=1.5

Response:
{
  "peso_kg": 50,
  "gramatura": 150,
  "largura_m": 1.5,
  "metragem": 222.22
}
```

### Metros → Kg

```bash
GET http://localhost:8000/calculos/conversao/metros-para-kg?metragem=222.22&gramatura=150&largura_m=1.5

Response:
{
  "metragem": 222.22,
  "gramatura": 150,
  "largura_m": 1.5,
  "peso_kg": 50.0
}
```

---

## 🧮 Calcular Metragem Necessária

```bash
POST http://localhost:8000/calculos/metragem

{
  "consumo_por_peca_cm": 79,
  "quantidade_pecas": 1000,
  "aplicar_variacao": true
}

Response:
{
  "quantidade_pecas": 1000,
  "consumo_por_peca_cm": 79,
  "consumo_por_peca_m": 0.79,
  "metragem_necessaria": 790.0,
  "metragem_minima": 711.0,     // -10%
  "metragem_maxima": 869.0,     // +10%
  "rolos_sugeridos_100m": 8,
  "rolos_sugeridos_50m": 16
}
```

---

## 📝 Atualizar Risco (Validação do Catálogo)

```bash
PUT http://localhost:8000/calculos/riscos/550e8400-...

{
  "consumo_validado_cm": 79.0,
  "status": "validacao_catalogo",
  "observacoes": "Validado pelo catálogo em 10/11/2025"
}
```

---

## 🎨 Interface do Usuário

### Listar Riscos
1. Acesse **📐 Cálculos** no menu
2. Use o filtro para buscar por nome
3. Clique em uma linha para selecionar o risco
4. Use botões de ação (✓ Selecionar, 🗑️ Deletar)

### Status dos Riscos

| Badge | Significado |
|-------|-------------|
| 🟡 Estimativa | Estimativa inicial |
| 🔵 Validação | Validado pelo catálogo |
| 🟢 Aprovado | Aprovado pela diretoria |
| 🟠 Produção | Em produção |
| ⚫ Finalizado | Produção finalizada |

---

## ⚠️ Validações Importantes

### Grade de Tamanhos
- ❌ ERRO: Proporções somam 95%
- ✅ OK: Proporções somam 100%

### Diferença de Consumo
- ⚠️ WARNING: Diferença > 10cm entre estimativa e validação
- Não bloqueia, mas alerta para revisão

### Consumo Ativo
O sistema sempre usa o consumo mais atualizado:
1. `consumo_final_cm` (se disponível)
2. `consumo_validado_cm` (se disponível)
3. `estimativa_consumo_cm` (sempre presente)

---

## 🐛 Resolução de Problemas

### "Token inválido ou expirado"
→ Faça login novamente em `/auth/login`

### "Soma das proporções deve ser 100%"
→ Verifique se a grade de tamanhos soma exatamente 100%

### "Risco não encontrado"
→ Verifique se o `risco_id` está correto

### Backend não responde
→ Verifique se o servidor está rodando na porta 8000

---

## 📊 Exemplos Práticos

### Exemplo 1: Deficit de Tecido

**Situação:** Comprou menos tecido que o necessário

```json
{
  "metragem_total": 500,
  "numero_rolos": 5,
  "quantidade_pedida": 1000
}

Resultado:
- pecas_possiveis: 632
- diferenca_pedido: -368
- status_producao: "deficit"
```

**Ação:** Comprar mais tecido ou ajustar pedido

### Exemplo 2: Sobra de Tecido

**Situação:** Comprou rolo maior que o necessário

```json
{
  "metragem_total": 2000,
  "numero_rolos": 20,
  "quantidade_pedida": 1000
}

Resultado:
- pecas_possiveis: 2506
- diferenca_pedido: +1506
- status_producao: "sobra"
```

**Ação:** Decidir se produz a mais ou guarda tecido em estoque

---

## 🎓 Dicas

1. **Sempre teste com dados reais** do PDF extraído
2. **Use a simulação** antes de comprar tecido
3. **Atualize o status** conforme o risco avança no fluxo
4. **Salve observações** importantes em cada etapa
5. **Considere a variação do fornecedor** (±10%)

---

## 📞 Suporte

- **Documentação completa:** `docs/MODULO_CALCULOS.md`
- **Escopo do projeto:** `docs/escopos/escopo.txt`
- **Guia de negócio:** `docs/escopos/guia.txt`

---

**Versão:** 1.0.0  
**Última atualização:** 10/11/2025
