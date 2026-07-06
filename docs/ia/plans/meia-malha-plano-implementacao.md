# Plano de Implementacao - Meia Malha

Status: aguardando aprovacao antes de implementacao.

Este documento e o checklist operacional da implementacao. Ele deve ser usado para escolher a proxima tarefa e deve ser atualizado somente quando houver mudanca real no plano.

## Fase 0 - Aprovacao e Decisoes Pendentes

Objetivo:

- Confirmar as decisoes de negocio antes de tocar no codigo.

Tarefas:

- Registrar que Meia Malha tera margem final por peca alem dos `+3 cm` por folha.
- Registrar margem final de Meia Malha como `2 cm por peca` (`0,02 m/peca`).
- Criar a margem como constante/configuracao facil de localizar, com comentario para troca futura se o cliente solicitar.
- Registrar tara de `1m por rolo`.
- Registrar que a entrada da Distribuicao em Meia Malha sera a metragem disponivel bruta, com desconto de tara pelo sistema.
- Registrar que dashboards de kg e metros serao separados.
- Confirmar que Debrum fica indisponivel em Meia Malha.
- Confirmar que a Distribuicao deve derivar o modo do risco selecionado.

Dependencias:

- Aprovacao do Documento de Arquitetura.
- Aprovacao deste Plano de Implementacao.

Riscos:

- Implementar margem/unidade errada e contaminar historicos.
- Criar UI ambigua entre Tecido e Meia Malha.

Criterios de aceite:

- Usuario aprova os documentos.
- Decisoes de negocio ficam registradas na arquitetura.
- Valor numerico da margem final por peca fica definido como `0,02 m/peca`.

Estrategia de rollback:

- Nenhum codigo alterado nesta fase.
- Se houver divergencia, revisar somente documentos.

## Fase 1 - Contratos e Modelo de Unidade

Objetivo:

- Introduzir a base conceitual de `calculation_mode` e unidade sem alterar comportamento de tecido.

Tarefas:

- Mapear modelos backend que precisam expor `calculation_mode`.
- Definir DTOs/aliases de recurso neutro.
- Definir compatibilidade para campos legados `kg_*`, `peso_*`, `gramatura_*`.
- Definir tipo TypeScript equivalente para modo de calculo.
- Planejar migracao/schema necessaria, se houver.

Dependencias:

- Fase 0 aprovada.

Riscos:

- Quebrar consumidores existentes que esperam nomes antigos.
- Duplicar campos sem criterio e aumentar confusao.

Criterios de aceite:

- Backend consegue representar `weight` e `length` nos models.
- Frontend consegue carregar um risco com modo.
- Registros antigos continuam assumidos como `weight`.
- Nenhum calculo de tecido muda.

Estrategia de rollback:

- Reverter alteracoes de models/types.
- Manter schema e endpoints antigos intactos.

## Fase 2 - Policies de Calculo

Objetivo:

- Isolar formulas de unidade em estrategias reutilizaveis.

Tarefas:

- Criar interface/base de `ConsumptionPolicy`.
- Implementar `WeightConsumptionPolicy` com a regra atual.
- Implementar `LengthConsumptionPolicy` para Meia Malha.
- Definir constante de margem final de Meia Malha como `0,02 m/peca`, com comentario claro para manutencao futura.
- Cobrir calculos de media, margem final por peca, consumo por folha, capacidade e sobra.
- Adicionar testes unitarios das policies.

Dependencias:

- Fase 1 concluida.

Riscos:

- Reescrever formula atual e gerar regressao em tecido.
- Divergencia de arredondamento em relacao ao comportamento validado.

Criterios de aceite:

- Testes de tecido reproduzem resultados atuais.
- Testes de Meia Malha calculam metros, aplicam margem final por peca e nao dependem de gramatura.
- Policies nao acessam UI nem persistencia.

Estrategia de rollback:

- Manter funcoes atuais como fallback.
- Desabilitar uso das policies por flag interna se necessario.

## Fase 3 - Calculo Medio com Modo

Objetivo:

- Permitir salvar riscos `weight` e `length`.

Tarefas:

- Adaptar orquestracao de `RiscoCorteService` para usar policy.
- Preservar fluxo atual para `weight`.
- Implementar fluxo `length` sem gramatura e sem Debrum.
- Persistir `calculation_mode`.
- Persistir total e media de Meia Malha em campos adequados ou mapeados.
- Adaptar listagem/detalhe de risco.
- Criar testes de risco `length`.

Dependencias:

- Fase 2 concluida.

Riscos:

- Campos legados obrigatorios no schema exigirem valores artificiais.
- Historico de riscos exibir valores incorretos para Meia Malha.
- Debrum ser criado por engano.

Criterios de aceite:

- Risco de tecido continua calculando igual.
- Risco de Meia Malha calcula total em metros e media final em m/peca com margem por peca.
- Risco de Meia Malha nao aceita Debrum.
- Risco `length` aparece na listagem com unidade correta.

Estrategia de rollback:

- Remover caminho `length` do service.
- Manter registros `weight` preservados.
- Se algum registro `length` de teste for criado, apagar manualmente pelo historico.

## Fase 4 - Distribuicao com Recurso Generico

Objetivo:

- Fazer a distribuicao usar kg ou metros conforme o risco.

Tarefas:

- Refatorar `DistribuicaoService` para usar policy do risco.
- Refatorar `AlocadorRiscos` para recurso generico.
- Implementar tara em metros para `length`.
- Adaptar capacidade inicial, consumo por folha e sobra.
- Adaptar redistribuicao de sobra para metros.
- Criar testes de distribuicao `length`.

Dependencias:

- Fase 3 concluida.

Riscos:

- Misturar kg e metros em resposta.
- Perder comportamento de paginas duplas.
- Quebrar redistribuicao de sobra.

Criterios de aceite:

- Distribuicao `weight` permanece igual.
- Distribuicao `length` usa metros em todas as contas.
- Hamilton/Hare permanece igual.
- Variante `surplus` funciona em metros.
- Percentual de utilizacao usa recurso correto.

Estrategia de rollback:

- Roteamento por modo pode voltar a permitir apenas `weight`.
- Reverter refatoracao do alocador se testes de regressao falharem.

## Fase 5 - Persistencia e Historico

Objetivo:

- Salvar e recuperar distribuicoes de ambos os modos sem confundir unidades.

Tarefas:

- Adaptar repository de risco para `calculation_mode`.
- Adaptar repository de distribuicao para `measure_unit`.
- Garantir leitura de historicos antigos como `weight`.
- Adaptar variantes e consolidado para carregar unidade.
- Preparar dados para dashboards separados por modo/unidade.
- Criar testes de persistencia.

Dependencias:

- Fase 4 concluida.

Riscos:

- Schema legado com nomes `kg_*` gerar ambiguidade.
- Dashboard somar kg e metros juntos por engano.
- Historico antigo quebrar por campo novo ausente.

Criterios de aceite:

- Historico antigo abre normalmente.
- Historico `length` abre com metros.
- Variantes `base` e `surplus` preservam modo e unidade.
- Dashboard tem agregados separados para kg e metros.

Estrategia de rollback:

- Manter migracoes aditivas.
- Se necessario, esconder registros `length` de telas agregadas ate correcao.
- Reverter mappers sem remover dados.

## Fase 6 - UI do Calculo Medio

Objetivo:

- Expor o toggle `Tecido | Meia Malha` no fluxo de calculo.

Tarefas:

- Adicionar estado de modo no contexto/hook.
- Ajustar Etapa 2 para pedir gramatura apenas em `weight`.
- Ocultar Debrum em `length`.
- Ajustar revisao e resultado para unidades corretas.
- Ajustar multiplos modelos e multiplas cores.
- Ajustar historico de riscos.

Dependencias:

- Fase 3 concluida.
- Preferencialmente Fase 5 concluida para historico.

Riscos:

- UI permitir payload incompleto/invalido.
- Usuario alternar modo e manter estado antigo de Debrum/gramatura.
- Resultado exibir kg em risco `length`.

Criterios de aceite:

- Toggle define modo do risco.
- `weight` mantem experiencia atual.
- `length` nao mostra campo de gramatura nem Debrum.
- Resultado de Meia Malha mostra m e m/peca.

Estrategia de rollback:

- Esconder toggle e voltar ao modo `weight`.
- Manter backend preparado, mas nao acessivel pela UI.

## Fase 7 - UI da Distribuicao

Objetivo:

- Fazer a Distribuicao respeitar automaticamente o modo do risco selecionado.

Tarefas:

- Exibir unidade do risco no seletor.
- Trocar entrada `kg disponivel` por `metros disponiveis` em `length`.
- Adaptar tara por rolo por modo, usando `1m por rolo` em `length`.
- Adaptar cards de resultado, resumo, sobra e variantes.
- Adaptar salvar historico.
- Adaptar historico de distribuicao.

Dependencias:

- Fase 4 concluida.
- Fase 5 concluida.

Riscos:

- Salvar historico com unidade errada.
- PDF anotado ou historico continuar exibindo kg.
- Usuario confundir risco de tecido com Meia Malha.

Criterios de aceite:

- Risco `weight` exibe e calcula em kg.
- Risco `length` exibe e calcula em metros.
- A tela nao oferece toggle manual conflitante com o modo do risco.
- Salvamento preserva unidade.

Estrategia de rollback:

- Filtrar riscos `length` fora da Distribuicao temporariamente.
- Reverter somente camada de UI se backend estiver correto.

## Fase 8 - PDF, Dashboard e Integracoes

Objetivo:

- Finalizar integracoes visuais e relatorios.

Tarefas:

- Adaptar `pdf_annotator_service` para unidade.
- Adaptar PDF consolidado multi-cor.
- Implementar ou ajustar Dashboard para separar kg e metros.
- Revisar integracao com Debrum e fechamento pos-distribuicao.
- Revisar buscas/placeholders.

Dependencias:

- Fase 5 concluida.
- Fase 7 concluida.

Riscos:

- PDFs consolidados juntarem unidades diferentes.
- Dashboard gerar metricas semanticamente erradas ou misturar kg com metros.
- Debrum tentar fechar distribuicao `length`.

Criterios de aceite:

- PDF de tecido continua em kg.
- PDF de Meia Malha sai em metros.
- Dashboard exibe agregados separados para kg e metros.
- Debrum nao processa riscos `length`.

Estrategia de rollback:

- Desabilitar download de PDF para `length` ate ajuste.
- Ocultar cards agregados mistos ate os dashboards separados estarem corretos.

## Fase 9 - Testes de Regressao e Validacao Final

Objetivo:

- Garantir que o sistema atual permanece estavel e que Meia Malha esta correta.

Tarefas:

- Rodar testes backend existentes.
- Criar/rodar testes novos de Meia Malha.
- Testar manualmente fluxo Calculo Medio `weight`.
- Testar manualmente fluxo Calculo Medio `length`.
- Testar Distribuicao `weight` com sobra.
- Testar Distribuicao `length` com sobra.
- Testar historicos e PDF anotado.

Dependencias:

- Fases 1 a 8 concluidas.

Riscos:

- Casos de arredondamento divergirem.
- Fluxos antigos terem regressao visual.

Criterios de aceite:

- Todos os testes relevantes passam.
- Tecido atual preserva resultados conhecidos.
- Meia Malha fecha em metros ponta a ponta.
- Nenhuma tela mostra unidade errada para o modo.

Estrategia de rollback:

- Desabilitar UI de Meia Malha.
- Manter alteracoes internas aditivas se nao afetarem `weight`.
- Reverter commits da feature se houver regressao critica.
