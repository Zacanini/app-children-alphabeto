# Contexto Claude Code - Tecido

Status: documentacao inicial criada; implementacao nao iniciada.

## Fonte da verdade

- Arquitetura: `docs/ia/architecture/meia-malha-arquitetura.md`
- Plano: `docs/ia/plans/meia-malha-plano-implementacao.md`
- Este contexto deve ser atualizado ao fim de cada fase.

## Resumo da arquitetura

- Nao criar modulo duplicado para Tecido.
- Usar fluxo unico com `calculation_mode`.
- `weight` = malha atual em gramatura/g/kg.
- `length` = Tecido em metros.
- Isolar formulas em `ConsumptionPolicy`.
- Reaproveitar alocacao fisica de paginas/chapas.
- Distribuicao deve derivar o modo do risco selecionado.

## Decisoes aprovadas ate agora

- Criar primeiro apenas documentos.
- Nao implementar codigo antes da aprovacao do usuario.
- Tecido nao tera Debrum no primeiro momento.
- UI pode usar toggle `Malha | Tecido` no Calculo Medio.
- Na Distribuicao, modo deve vir do risco.
- Tecido tera margem final por peca alem dos `+3 cm` por folha.
- Margem final inicial de Tecido sera `2 cm por peca` (`0,02 m/peca`).
- Tara de Tecido sera `1m por rolo`.
- Entrada da Distribuicao em Tecido sera metragem disponivel bruta, com tara descontada pelo sistema.
- Dashboards de kg e metros devem ser separados.

## Regras de negocio importantes

- Malha atual nao pode mudar.
- Registros antigos devem ser tratados como `weight`.
- Tecido nao converte para peso.
- Tecido calcula: `total_m = soma(ceil(COMPRIMENTO)+3) / 100`.
- Media Tecido: `media_m_peca = (total_m / total_pecas) + 0,02`.
- Implementar a margem como constante facil de buscar, por exemplo `MEIA_MALHA_MARGEM_FINAL_M_PECA = 0.02`, com comentario informando que pode mudar se o cliente solicitar.
- Tara Tecido: `1m por rolo`.
- Debrum deve ficar oculto/rejeitado em `length`.

## Arquivos principais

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
- `FRONTEND/electron-app/src/renderer/src/components/distribuicao/hooks/useDistribuicaoCalculo.ts`
- `FRONTEND/electron-app/src/renderer/src/types/distribuicao.types.ts`
- `FRONTEND/electron-app/src/renderer/src/components/HistoricoRiscos.tsx`
- `FRONTEND/electron-app/src/renderer/src/components/HistoricoDistribuicao.tsx`

## Fases concluidas

- Nenhuma fase de implementacao concluida.
- Documentacao inicial criada.

## Proximas tarefas

1. Aguardar aprovacao do usuario.
2. Iniciar Fase 1 somente apos aprovacao explicita.

## Pendencias

- Nenhuma pendencia de negocio aberta neste momento.

## Pontos de atencao

- Muitos campos tem nomes legados `kg_*`, `peso_*`, `gramatura_*`.
- Schema ja possui `calculation_mode`, mas codigo ainda nao usa `length`.
- PDF annotator escreve `Kg Utilizado` fixo.
- Frontend esta fortemente acoplado a kg/g nos tipos e labels.
- Debrum integrado depende de gramatura e deve ser bloqueado em Tecido.
