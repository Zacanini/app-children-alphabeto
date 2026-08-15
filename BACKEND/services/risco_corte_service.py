"""
Serviço de Cálculos para Riscos de Corte
Implementa a lógica de negócio para cálculo de peso médio por peça
"""

import math
from typing import List, Dict, Tuple, Optional
from fastapi import Depends
from models.risco_corte import (
    RiscoCorteCreate,
    RiscoCorteResponse,
    MedidaPagina,
    GradeItem,
    DistribuicaoTamanho,
    CalculoIntermediario,
    DebrumIntegradoConfig,
    DebrumIntegradoCalculo,
    ModeloGrupo,
    RiscoCorteMultiplosRequest,
    RiscoCorteMultiplosItem,
    RiscoCorteMultiplosResponse
)
from models.debrum import DebrumRunCreate
from repository.debrum_repository import DebrumRepository, get_debrum_repository
from repository.risk_cut_repository import RiskCutRepository, get_risk_cut_repository
from services.debrum_service import (
    ALTURA_PLACA_OPERACIONAL_PADRAO_M,
    calcular_debrum,
    resolver_altura_real_consumo_padrao,
)
from services.consumption_policy import get_consumption_policy, MEIA_MALHA_MARGEM_FINAL_M_PECA
from utils.text_parser import TextParser


DEBRUM_ALTURA_PLACA_PADRAO_M = ALTURA_PLACA_OPERACIONAL_PADRAO_M
DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO = "calculo_medio_mesmo_tecido"


class RiscoCorteService:
    """Serviço para processamento de riscos de corte e cálculo de peso médio"""

    def __init__(
        self,
        repository: Optional[RiskCutRepository] = None,
        debrum_repository: Optional[DebrumRepository] = None,
    ):
        """
        Inicializa o serviço

        Args:
            repository: Instância do repositório (se None, cria uma nova)
        """
        self.repository = repository or RiskCutRepository()
        self.debrum_repository = debrum_repository or DebrumRepository()

    @staticmethod
    def _normalizar_configs_debrum(
        debrum_integrado: Optional[DebrumIntegradoConfig],
        debruns_integrados: Optional[List[DebrumIntegradoConfig]],
    ) -> List[DebrumIntegradoConfig]:
        """Unifica o campo legado singular e a lista nova em uma única lista."""
        if debruns_integrados:
            return list(debruns_integrados)
        if debrum_integrado is not None:
            return [debrum_integrado]
        return []

    @staticmethod
    def _somar_peso_debrum(calculos: List[DebrumIntegradoCalculo]) -> Tuple[float, int]:
        """Retorna (soma exibida com 2 casas, acréscimo inteiro = round da soma).

        Regra de negócio: o arredondamento para gramas inteiras acontece UMA vez,
        sobre a soma dos pesos técnicos — ex: 3,4 + 3,4 = 6,8 → +7g (e não 3+3=6g).
        """
        soma = sum(c.peso_unitario_tecnico_g or 0.0 for c in calculos)
        return round(soma, 2), int(round(soma))

    @staticmethod
    def _somar_metragem_debrum_vies(calculos: List[DebrumIntegradoCalculo]) -> float:
        """Soma a metragem por peça de todos os debruns Viés, mantendo 4 casas.

        Diferente do peso (que arredonda para grama inteira UMA vez sobre a soma),
        a metragem não tem essa regra — soma direto, mantendo a precisão que a
        média em metros já usa (ver LengthConsumptionPolicy).
        """
        soma = sum(c.metragem_por_peca_vies_m or 0.0 for c in calculos)
        return round(soma, 4)

    def _calcular_debrum_integrado(
        self,
        gramatura_metro: float,
        quantidade_total_pecas: int,
        config: Optional[DebrumIntegradoConfig],
        ordem: int = 0,
    ) -> Optional[DebrumIntegradoCalculo]:
        """Deriva o debrum integrado a partir da config: gramatura do risco (peso,
        aberto/ribana) ou apenas dimensões (comprimento, viés — ver _calcular_debrum_vies_integrado).
        """
        if config is None:
            return None

        if (config.tipo_debrum or "aberto") == "vies":
            return self._calcular_debrum_vies_integrado(quantidade_total_pecas, config, ordem)

        gramatura_linear_g_m = round(gramatura_metro, 2)
        dados_debrum = DebrumRunCreate(
            tipo_debrum=config.tipo_debrum,
            altura_placa_m=DEBRUM_ALTURA_PLACA_PADRAO_M,
            altura_placa_real_m=resolver_altura_real_consumo_padrao(config.tipo_debrum),
            largura_placa_m=config.largura_placa_m,
            largura_vies_m=config.largura_vies_m,
            comprimento_vies_peca_m=config.comprimento_vies_peca_m,
            total_pecas=quantidade_total_pecas,
            gramatura_linear_g_m=gramatura_linear_g_m,
            gramatura_vies_g_m2=gramatura_linear_g_m,
        )
        calculo_debrum = calcular_debrum(dados_debrum)
        peso_unitario_tecnico_g = calculo_debrum.get("peso_unitario_tecnico_g") or 0.0
        gramatura_por_peca_g = calculo_debrum.get("gramatura_por_peca_g") or peso_unitario_tecnico_g

        return DebrumIntegradoCalculo(
            tipo_debrum=calculo_debrum["tipo_debrum"],
            altura_placa_m=DEBRUM_ALTURA_PLACA_PADRAO_M,
            altura_placa_real_m=calculo_debrum["altura_placa_real_m"],
            largura_placa_m=config.largura_placa_m,
            largura_vies_m=config.largura_vies_m,
            comprimento_vies_peca_m=config.comprimento_vies_peca_m,
            gramatura_tecido_g_m=round(gramatura_metro, 2),
            gramatura_linear_g_m=calculo_debrum["gramatura_linear_g_m"] or gramatura_linear_g_m,
            gramatura_vies_g_m2=calculo_debrum["gramatura_linear_g_m"] or gramatura_linear_g_m,
            tiras_por_placa=calculo_debrum["tiras_por_placa"],
            pecas_por_tira=calculo_debrum["pecas_por_tira"],
            pecas_por_placa=calculo_debrum["pecas_por_placa"],
            placas_necessarias=calculo_debrum["placas_necessarias"],
            placas_para_consumo=calculo_debrum["placas_para_consumo"],
            pecas_produzidas_exatas=calculo_debrum["pecas_produzidas_exatas"],
            pecas_produzidas_sugeridas=calculo_debrum["pecas_produzidas_sugeridas"],
            peso_placa_real_g=calculo_debrum["peso_placa_real_g"],
            peso_unitario_tecnico_g=peso_unitario_tecnico_g,
            peso_total_placas_g=calculo_debrum["peso_total_placas_g"],
            gramatura_por_peca_g=gramatura_por_peca_g,
            nome=config.nome or f"Debrum {ordem + 1}",
            display_order=ordem,
        )

    def _calcular_debrum_vies_integrado(
        self,
        quantidade_total_pecas: int,
        config: DebrumIntegradoConfig,
        ordem: int = 0,
    ) -> DebrumIntegradoCalculo:
        """Deriva o Viés integrado a partir só das dimensões (sem gramatura/peso).

        Usa `quantidade_total_pecas` do próprio risco como estimativa provisória
        (a mesma lógica do peso: o valor exato só é conhecido após a distribuição
        real, quando `debrum_fechamento_service` recalcula com a produção real).
        """
        dados_debrum = DebrumRunCreate(
            tipo_debrum="vies",
            altura_placa_m=DEBRUM_ALTURA_PLACA_PADRAO_M,
            largura_placa_m=config.largura_placa_m,
            largura_vies_m=config.largura_vies_m,
            comprimento_vies_peca_m=config.comprimento_vies_peca_m,
            total_pecas=quantidade_total_pecas,
        )
        calculo_debrum = calcular_debrum(dados_debrum)

        return DebrumIntegradoCalculo(
            tipo_debrum="vies",
            altura_placa_m=DEBRUM_ALTURA_PLACA_PADRAO_M,
            altura_placa_real_m=calculo_debrum["altura_placa_real_m"],
            largura_placa_m=config.largura_placa_m,
            largura_vies_m=config.largura_vies_m,
            comprimento_vies_peca_m=config.comprimento_vies_peca_m,
            tiras_por_placa=calculo_debrum["tiras_por_placa"],
            pecas_por_tira=calculo_debrum["pecas_por_tira"],
            pecas_por_placa=calculo_debrum["pecas_por_placa"],
            placas_necessarias=calculo_debrum["placas_necessarias"],
            placas_para_consumo=calculo_debrum["placas_para_consumo"],
            pecas_produzidas_exatas=calculo_debrum["pecas_produzidas_exatas"],
            pecas_produzidas_sugeridas=calculo_debrum["pecas_produzidas_sugeridas"],
            metragem_total_vies_m=calculo_debrum["metragem_total_vies_m"],
            metragem_por_peca_vies_m=calculo_debrum["metragem_por_peca_vies_m"],
            nome=config.nome or f"Debrum {ordem + 1}",
            display_order=ordem,
        )

    def _calcular_debruns_integrados(
        self,
        gramatura_metro: float,
        quantidade_total_pecas: int,
        configs: List[DebrumIntegradoConfig],
    ) -> List[DebrumIntegradoCalculo]:
        """Calcula todos os debruns integrados da peça, preservando a ordem informada."""
        calculos: List[DebrumIntegradoCalculo] = []
        for ordem, config in enumerate(configs):
            calculo = self._calcular_debrum_integrado(
                gramatura_metro=gramatura_metro,
                quantidade_total_pecas=quantidade_total_pecas,
                config=config,
                ordem=ordem,
            )
            if calculo is not None:
                calculos.append(calculo)
        return calculos

    def _persistir_debruns_integrados(
        self,
        risk_cut_id: int,
        calculos: List[DebrumIntegradoCalculo],
    ) -> None:
        """Salva um debrum_run por debrum integrado e preenche debrum_run_id em cada cálculo."""
        for calculo in calculos:
            debrum_salvo = self.debrum_repository.criar(
                DebrumRunCreate(
                    tipo_debrum=calculo.tipo_debrum,
                    altura_placa_m=calculo.altura_placa_m,
                    altura_placa_real_m=calculo.altura_placa_real_m,
                    largura_placa_m=calculo.largura_placa_m,
                    largura_vies_m=calculo.largura_vies_m,
                    comprimento_vies_peca_m=calculo.comprimento_vies_peca_m,
                    total_pecas=None,
                    gramatura_linear_g_m=calculo.gramatura_linear_g_m,
                    gramatura_vies_g_m2=calculo.gramatura_linear_g_m,
                    risk_cut_id=risk_cut_id,
                    source_context=DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
                    observacoes="Gerado automaticamente pelo cálculo médio (mesmo tecido); aguardando distribuição para fechar consumo.",
                    label=calculo.nome,
                    display_order=calculo.display_order,
                    tiras_por_placa=calculo.tiras_por_placa,
                    pecas_por_tira=calculo.pecas_por_tira,
                    pecas_por_placa=calculo.pecas_por_placa,
                    placas_necessarias=None,
                    placas_para_consumo=None,
                    pecas_produzidas_exatas=None,
                    pecas_produzidas_sugeridas=None,
                    peso_placa_real_g=calculo.peso_placa_real_g,
                    peso_unitario_tecnico_g=calculo.peso_unitario_tecnico_g,
                    peso_total_placas_g=None,
                    gramatura_por_peca_g=None,
                    # Viés não tem um valor "técnico" estável independente do lote
                    # (diferente de peso_unitario_tecnico_g) — persiste a estimativa
                    # provisória (a partir do total do próprio risco) já aqui, para a
                    # média em metros e a reidratação funcionarem antes do fechamento;
                    # debrum_fechamento_service substitui pelo valor real depois.
                    metragem_total_vies_m=calculo.metragem_total_vies_m,
                    metragem_por_peca_vies_m=calculo.metragem_por_peca_vies_m,
                )
            )
            calculo.debrum_run_id = debrum_salvo.id

    def _reidratar_breakdown_debrum(
        self,
        risco_response: RiscoCorteResponse,
    ) -> RiscoCorteResponse:
        if getattr(risco_response, "calculation_mode", "weight") == "length":
            return self._reidratar_breakdown_debrum_vies(risco_response)

        debruns_salvos = self.debrum_repository.listar_por_risk_cut_id(
            risco_response.id,
            source_context=DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
        )

        if not debruns_salvos:
            risco_response.calculos_intermediarios.peso_roupa_g_peca = (
                risco_response.peso_medio_gramas_peca
            )
            risco_response.calculos_intermediarios.peso_debrum_g_peca = 0.0
            risco_response.calculos_intermediarios.debrum_integrado = None
            risco_response.calculos_intermediarios.debruns_integrados = []
            return risco_response

        calculos_debrum: List[DebrumIntegradoCalculo] = []
        for ordem, debrum_salvo in enumerate(debruns_salvos):
            peso_unitario_g = round(
                debrum_salvo.peso_unitario_tecnico_g
                or debrum_salvo.gramatura_por_peca_g
                or 0.0,
                2,
            )
            gramatura_linear_g_m = (
                debrum_salvo.gramatura_linear_g_m
                or debrum_salvo.gramatura_vies_g_m2
                or 0.0
            )
            calculos_debrum.append(DebrumIntegradoCalculo(
                tipo_debrum=debrum_salvo.tipo_debrum,
                altura_placa_m=debrum_salvo.altura_placa_m,
                altura_placa_real_m=debrum_salvo.altura_placa_real_m,
                largura_placa_m=debrum_salvo.largura_placa_m,
                largura_vies_m=debrum_salvo.largura_vies_m,
                comprimento_vies_peca_m=debrum_salvo.comprimento_vies_peca_m,
                gramatura_tecido_g_m=round(gramatura_linear_g_m, 2),
                gramatura_linear_g_m=round(gramatura_linear_g_m, 2),
                gramatura_vies_g_m2=round(gramatura_linear_g_m, 2),
                tiras_por_placa=debrum_salvo.tiras_por_placa,
                pecas_por_tira=debrum_salvo.pecas_por_tira,
                pecas_por_placa=debrum_salvo.pecas_por_placa,
                placas_necessarias=debrum_salvo.placas_necessarias,
                placas_para_consumo=debrum_salvo.placas_para_consumo,
                pecas_produzidas_exatas=debrum_salvo.pecas_produzidas_exatas,
                pecas_produzidas_sugeridas=debrum_salvo.pecas_produzidas_sugeridas,
                peso_placa_real_g=debrum_salvo.peso_placa_real_g,
                peso_unitario_tecnico_g=peso_unitario_g,
                peso_total_placas_g=debrum_salvo.peso_total_placas_g,
                gramatura_por_peca_g=debrum_salvo.gramatura_por_peca_g,
                debrum_run_id=debrum_salvo.id,
                nome=debrum_salvo.label or f"Debrum {ordem + 1}",
                display_order=debrum_salvo.display_order or ordem,
            ))

        peso_debrum_g_peca, acrescimo_debrum_g = self._somar_peso_debrum(calculos_debrum)
        peso_roupa_g_peca = int(
            round(risco_response.calculos_intermediarios.peso_medio_sem_seguranca + 1)
        )
        peso_medio_final = peso_roupa_g_peca + acrescimo_debrum_g

        risco_response.calculos_intermediarios.peso_roupa_g_peca = peso_roupa_g_peca
        risco_response.calculos_intermediarios.peso_debrum_g_peca = peso_debrum_g_peca
        risco_response.calculos_intermediarios.peso_medio_final = peso_medio_final
        risco_response.peso_medio_gramas_peca = peso_medio_final
        risco_response.calculos_intermediarios.debruns_integrados = calculos_debrum
        risco_response.calculos_intermediarios.debrum_integrado = calculos_debrum[0]
        return risco_response

    def _reidratar_breakdown_debrum_vies(
        self,
        risco_response: RiscoCorteResponse,
    ) -> RiscoCorteResponse:
        """Equivalente a _reidratar_breakdown_debrum, mas para Viés em metros.

        Recompõe a média em metros a partir de peso_medio_sem_seguranca (que, em
        modo comprimento, guarda o valor sem margem — mesmo nome de campo,
        reaproveitado para os dois modos) + margem fixa + metragem do(s) viés.
        """
        debruns_salvos = self.debrum_repository.listar_por_risk_cut_id(
            risco_response.id,
            source_context=DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
        )

        if not debruns_salvos:
            risco_response.calculos_intermediarios.debrum_integrado = None
            risco_response.calculos_intermediarios.debruns_integrados = []
            risco_response.calculos_intermediarios.peso_debrum_g_peca = 0.0
            return risco_response

        calculos_debrum: List[DebrumIntegradoCalculo] = []
        for ordem, debrum_salvo in enumerate(debruns_salvos):
            calculos_debrum.append(DebrumIntegradoCalculo(
                tipo_debrum=debrum_salvo.tipo_debrum,
                altura_placa_m=debrum_salvo.altura_placa_m,
                altura_placa_real_m=debrum_salvo.altura_placa_real_m,
                largura_placa_m=debrum_salvo.largura_placa_m,
                largura_vies_m=debrum_salvo.largura_vies_m,
                comprimento_vies_peca_m=debrum_salvo.comprimento_vies_peca_m,
                tiras_por_placa=debrum_salvo.tiras_por_placa,
                pecas_por_tira=debrum_salvo.pecas_por_tira,
                pecas_por_placa=debrum_salvo.pecas_por_placa,
                placas_necessarias=debrum_salvo.placas_necessarias,
                placas_para_consumo=debrum_salvo.placas_para_consumo,
                pecas_produzidas_exatas=debrum_salvo.pecas_produzidas_exatas,
                pecas_produzidas_sugeridas=debrum_salvo.pecas_produzidas_sugeridas,
                metragem_total_vies_m=debrum_salvo.metragem_total_vies_m,
                metragem_por_peca_vies_m=debrum_salvo.metragem_por_peca_vies_m,
                debrum_run_id=debrum_salvo.id,
                nome=debrum_salvo.label or f"Debrum {ordem + 1}",
                display_order=debrum_salvo.display_order or ordem,
            ))

        metragem_debrum_por_peca = self._somar_metragem_debrum_vies(calculos_debrum)
        margem = (
            risco_response.calculos_intermediarios.margem_final_por_peca
            or MEIA_MALHA_MARGEM_FINAL_M_PECA
        )
        media_sem_margem = risco_response.calculos_intermediarios.peso_medio_sem_seguranca
        average_final_m = round(media_sem_margem + margem + metragem_debrum_por_peca, 4)

        risco_response.calculos_intermediarios.peso_debrum_g_peca = metragem_debrum_por_peca
        risco_response.calculos_intermediarios.peso_medio_final = average_final_m
        risco_response.calculos_intermediarios.average_piece_consumption = average_final_m
        risco_response.peso_medio_gramas_peca = average_final_m
        risco_response.average_piece_consumption = average_final_m
        risco_response.calculos_intermediarios.debruns_integrados = calculos_debrum
        risco_response.calculos_intermediarios.debrum_integrado = calculos_debrum[0]
        return risco_response

    def calcular_peso_medio(
        self,
        nome_arquivo: str,
        gramatura_metro: float,
        medidas_por_pagina: List[MedidaPagina],
        pdf_base64: Optional[str] = None,
        debrum_integrado: Optional[DebrumIntegradoConfig] = None,
        debruns_integrados: Optional[List[DebrumIntegradoConfig]] = None,
        gramatura_adicional_g_peca: float = 0.0,
        paginas_excluidas_lista: Optional[List[int]] = None,
        paginas_originais_mantidas: Optional[List[int]] = None,
        total_paginas_original: Optional[int] = None,
        calculation_mode: str = "weight",
    ) -> RiscoCorteResponse:
        """
        Calcula o peso médio por peça a partir das medidas extraídas do PDF.
        
        Fórmula:
        1. Para cada página: comprimento_arredondado = ceil(COMPRIMENTO) + 3
        2. comprimento_total_cm = Σ(comprimento_arredondado)
        3. peso_total_kg = comprimento_total_cm / gramatura_metro
        4. peso_medio_gramas = (peso_total_kg * 1000) / quantidade_total_pecas
        5. peso_medio_final = round(peso_medio_gramas, 2) + 1
        
        Args:
            nome_arquivo: Nome do arquivo PDF
            gramatura_metro: Gramatura do tecido em g/m
            medidas_por_pagina: Lista de medidas extraídas de cada página do PDF
        
        Returns:
            RiscoCorteResponse com todos os cálculos realizados
        
        Raises:
            ValueError: Se gramatura_metro <= 0 ou lista vazia
        """
        # Validações
        policy = get_consumption_policy(calculation_mode)
        configs_debrum = self._normalizar_configs_debrum(debrum_integrado, debruns_integrados)
        if policy.calculation_mode == "length":
            if gramatura_adicional_g_peca:
                raise ValueError("Tecido nao possui gramatura adicional neste momento")
            if any((c.tipo_debrum or "aberto") != "vies" for c in configs_debrum):
                raise ValueError("Tecido so aceita debrum do tipo 'vies'")
            gramatura_metro = 0.0
        else:
            policy.validate_risk_inputs(gramatura_metro)
            if any((c.tipo_debrum or "aberto") == "vies" for c in configs_debrum):
                raise ValueError("Malha nao aceita debrum do tipo 'vies'")

        if not medidas_por_pagina:
            raise ValueError("Lista de medidas não pode estar vazia")
        
        # 1. Calcular comprimentos arredondados e total
        comprimento_total_cm = 0.0
        medidas_processadas: List[MedidaPagina] = []
        paginas_duplas: List[int] = []
        
        for medida in medidas_por_pagina:
            comprimento_arredondado = math.ceil(medida.COMPRIMENTO) + 3
            
            # NOVO: Analisar NTP para identificar distribuição dupla
            tem_distribuicao_dupla = False
            tamanhos_na_pagina = {}
            ntp_original = None
            
            # Se a medida tem um campo NTP ou similar, analisar
            if hasattr(medida, 'NTP') and medida.NTP:
                ntp_original = medida.NTP
                tem_dupla, tamanhos_dict = TextParser.parse_ntp_distribuicao(medida.NTP)
                tem_distribuicao_dupla = tem_dupla
                tamanhos_na_pagina = tamanhos_dict
                
                # Adicionar à lista de páginas duplas
                if tem_distribuicao_dupla:
                    paginas_duplas.append(medida.pagina)
            
            # Criar nova medida com comprimento arredondado e info de distribuição
            # Preservar grades da medida original (multi-grade support)
            grades_originais = []
            if hasattr(medida, 'grades') and medida.grades:
                grades_originais = medida.grades
            
            medida_processada = MedidaPagina(
                pagina=medida.pagina,
                M=medida.M,
                modelo_base=getattr(medida, 'modelo_base', ''),
                COMPRIMENTO=medida.COMPRIMENTO,
                LARGURA=medida.LARGURA,
                N=medida.N,
                grades=grades_originais,  # Passar grades para multi-grade
                T=medida.T,
                P=medida.P,
                comprimento_arredondado=comprimento_arredondado,
                tem_distribuicao_dupla=tem_distribuicao_dupla or (len(grades_originais) > 1),
                tamanhos_na_pagina=tamanhos_na_pagina,
                ntp_original=ntp_original
            )
            medidas_processadas.append(medida_processada)
            comprimento_total_cm += comprimento_arredondado
        
        # 2. Calcular peso total em kg (converter cm -> m e multiplicar pela gramatura g/m, depois para kg)
        peso_total_kg = 0.0
        
        # 3. Calcular quantidade total de peças (usando grades ou P para retrocompatibilidade)
        quantidade_total_pecas = 0
        for m in medidas_processadas:
            # Se tem grades, soma todas as quantidades
            if m.grades and len(m.grades) > 0:
                quantidade_total_pecas += sum(g.quantidade for g in m.grades)
            else:
                # Fallback para campo P (retrocompatibilidade)
                quantidade_total_pecas += m.P
        
        if quantidade_total_pecas == 0:
            raise ValueError("Quantidade total de peças não pode ser zero")
        
        debruns_calculados = self._calcular_debruns_integrados(
            gramatura_metro=gramatura_metro,
            quantidade_total_pecas=quantidade_total_pecas,
            configs=configs_debrum,
        )
        if policy.calculation_mode == "length":
            extra_piece_consumption = self._somar_metragem_debrum_vies(debruns_calculados)
            peso_debrum_g_peca = extra_piece_consumption
        elif debruns_calculados:
            peso_debrum_g_peca, extra_piece_consumption = self._somar_peso_debrum(debruns_calculados)
        else:
            peso_debrum_g_peca = round(gramatura_adicional_g_peca, 2)
            extra_piece_consumption = int(round(peso_debrum_g_peca))

        metrics = policy.calculate_risk_metrics(
            total_length_cm=comprimento_total_cm,
            total_pieces=quantidade_total_pecas,
            gramatura_metro=gramatura_metro,
            extra_piece_consumption=extra_piece_consumption,
        )
        peso_total_kg = metrics.total_resource
        peso_medio_sem_seguranca = metrics.average_without_margin
        peso_medio_final = metrics.average_piece_consumption
        peso_roupa_g_peca = (
            int(peso_medio_sem_seguranca + 1)
            if policy.calculation_mode == "weight"
            else None
        )

        
        # 6. Calcular distribuição de tamanhos
        distribuicao = self._calcular_distribuicao_tamanhos(medidas_processadas, quantidade_total_pecas)
        
        # 7. Criar objeto de cálculos intermediários
        # NOTA: gramatura_por_tamanho foi removida daqui. O cálculo real de consumo
        # por tamanho é feito no módulo de distribuição (distribuicao_service.py),
        # usando a fórmula: folhas × comprimento_risco × gramatura_metro.
        calculos = CalculoIntermediario(
            largura_total_cm=comprimento_total_cm,
            peso_total_kg=peso_total_kg,
            quantidade_total_pecas=quantidade_total_pecas,
            peso_medio_sem_seguranca=peso_medio_sem_seguranca,
            peso_roupa_g_peca=peso_roupa_g_peca,
            peso_debrum_g_peca=peso_debrum_g_peca,
            debrum_integrado=debruns_calculados[0] if debruns_calculados else None,
            debruns_integrados=debruns_calculados,
            peso_medio_final=peso_medio_final,
            calculation_mode=policy.calculation_mode,
            resource_unit=policy.resource_unit,
            average_unit=policy.average_unit,
            average_piece_consumption=metrics.average_piece_consumption,
            total_resource_consumption=metrics.total_resource,
            margem_final_por_peca=metrics.final_margin_per_piece,
            paginas_excluidas_lista=paginas_excluidas_lista or [],
            paginas_originais_mantidas=paginas_originais_mantidas or [],
            total_paginas_original=total_paginas_original,
        )
        
        # 8. Criar objeto de request
        risco_create = RiscoCorteCreate(
            nome_arquivo=nome_arquivo,
            gramatura_metro=gramatura_metro,
            calculation_mode=policy.calculation_mode,
            medidas_por_pagina=medidas_processadas,
            distribuicao_tamanhos=distribuicao,
            pdf_base64=pdf_base64
        )
        
        # 9. Salvar no banco de dados
        risco_response = self.repository.criar(risco_create, calculos)
        self._persistir_debruns_integrados(
            risk_cut_id=risco_response.id,
            calculos=debruns_calculados,
        )
        risco_response.calculos_intermediarios = calculos
        
        return risco_response
    
    def _calcular_distribuicao_tamanhos(
        self,
        medidas: List[MedidaPagina],
        quantidade_total: int
    ) -> List[DistribuicaoTamanho]:
        """
        Calcula a distribuição agregada de tamanhos a partir das medidas.
        Suporta multi-grade: itera sobre todas as grades de cada medida.
        
        Args:
            medidas: Lista de medidas processadas
            quantidade_total: Total de peças
        
        Returns:
            Lista de DistribuicaoTamanho ordenada
        """
        # Agregar quantidades por tamanho
        distribuicao_dict: Dict[str, int] = {}
        
        for medida in medidas:
            # Se tem grades, iterar sobre todas
            if medida.grades and len(medida.grades) > 0:
                for grade in medida.grades:
                    tamanho = grade.tamanho
                    quantidade = grade.quantidade
                    distribuicao_dict[tamanho] = distribuicao_dict.get(tamanho, 0) + quantidade
            else:
                # Fallback para T/P (retrocompatibilidade)
                tamanho = medida.T
                quantidade = medida.P
                distribuicao_dict[tamanho] = distribuicao_dict.get(tamanho, 0) + quantidade
        
        # Converter para lista de DistribuicaoTamanho com percentuais
        distribuicao: List[DistribuicaoTamanho] = []
        
        for tamanho, quantidade in distribuicao_dict.items():
            percentual = (quantidade / quantidade_total) * 100
            
            distribuicao.append(DistribuicaoTamanho(
                tamanho=tamanho,
                quantidade=quantidade,
                percentual=round(percentual, 2)
            ))
        
        # Ordenar: números primeiro (ordem crescente), depois letras (alfabética)
        def sort_key(dist: DistribuicaoTamanho) -> Tuple:
            try:
                return (0, int(dist.tamanho))  # Tamanho numérico
            except ValueError:
                return (1, dist.tamanho)  # Tamanho alfabético
        
        distribuicao.sort(key=sort_key)
        
        return distribuicao
    
    def _calcular_gramatura_por_tamanho(
        self,
        medidas: List[MedidaPagina],
        gramatura_metro: float
    ) -> Dict[str, float]:
        """
        Calcula a gramatura real em gramas/peça para CADA tamanho.
        
        Para cada página:
        1. Calcula kg_pagina = (ceil(COMPRIMENTO) + 3) / 100 * gramatura_metro / 1000
        2. Divide o peso total da página pelas peças
        3. Agrupa por tamanho (média ponderada)
        
        Args:
            medidas: Lista de medidas processadas
            gramatura_metro: Gramatura do tecido em g/m
        
        Returns:
            Dict com gramatura em gramas/peça por tamanho. Ex: {'2': 83.0, '12': 201.5}
        """
        # Acumuladores: {tamanho: [soma_gramas_ponderada, soma_quantidades]}
        acumulador: Dict[str, List[float]] = {}
        
        for medida in medidas:
            comprimento_arredondado = math.ceil(medida.COMPRIMENTO) + 3
            kg_pagina = (comprimento_arredondado / 100) * gramatura_metro / 1000
            gramas_pagina = kg_pagina * 1000
            
            # Total de peças nesta página
            total_pecas_pagina = medida.total_pecas
            if total_pecas_pagina <= 0:
                continue
            
            # Gramas por peça nesta página (dividido igualmente)
            gramas_por_peca = gramas_pagina / total_pecas_pagina
            
            # Distribuir para cada tamanho
            if medida.grades and len(medida.grades) > 0:
                for grade in medida.grades:
                    tam = grade.tamanho
                    qtd = grade.quantidade
                    if tam not in acumulador:
                        acumulador[tam] = [0.0, 0]
                    acumulador[tam][0] += gramas_por_peca * qtd
                    acumulador[tam][1] += qtd
            else:
                tam = medida.T
                qtd = medida.P
                if tam not in acumulador:
                    acumulador[tam] = [0.0, 0]
                acumulador[tam][0] += gramas_por_peca * qtd
                acumulador[tam][1] += qtd
        
        # Calcular média ponderada por tamanho + 1g de segurança
        resultado: Dict[str, float] = {}
        for tam, (soma_gramas, total_qtd) in acumulador.items():
            media = soma_gramas / total_qtd if total_qtd > 0 else 0.0
            resultado[tam] = round(media + 1, 2)
        
        return resultado
    
    def buscar_historico(
        self,
        limite: int = 100,
        offset: int = 0,
        q: str | None = None,
        mode: str | None = None,
        data_inicio: str | None = None,
        data_fim: str | None = None,
    ):
        """
        Busca histórico de riscos de corte calculados

        Args:
            limite: Número máximo de registros
            offset: Offset para paginação
            q: Busca livre pelo nome do arquivo
            mode: 'weight' (malha) ou 'length' (tecido)
            data_inicio/data_fim: intervalo inclusivo (YYYY-MM-DD)

        Returns:
            Lista de RiscoCorteListItem
        """
        return self.repository.listar_todos(
            limite,
            offset,
            q=q,
            mode=mode,
            data_inicio=data_inicio,
            data_fim=data_fim,
        )
    
    def buscar_por_id(self, risco_id: int):
        """
        Busca um risco de corte específico por ID
        
        Args:
            risco_id: ID do risco
        
        Returns:
            RiscoCorteResponse ou None
        """
        risco_response = self.repository.buscar_por_id(risco_id)
        if risco_response is None:
            return None
        return self._reidratar_breakdown_debrum(risco_response)
    
    def deletar(self, risco_id: int) -> bool:
        """
        Deleta um risco de corte
        
        Args:
            risco_id: ID do risco
        
        Returns:
            True se deletado com sucesso
        """
        self.debrum_repository.deletar_por_risk_cut_id(
            risco_id,
            source_context=DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
        )
        return self.repository.deletar(risco_id)
    
    def contar_total(self) -> int:
        """
        Retorna o total de riscos salvos
        
        Returns:
            Quantidade de registros
        """
        return self.repository.contar_total()
    
    def calcular_peso_medio_multiplos_modelos(
        self,
        nome_arquivo: str,
        gramatura_metro: float,
        modelos: List[ModeloGrupo],
        pdf_base64: Optional[str] = None,
        gramaturas_por_modelo: Optional[Dict[str, float]] = None,
        debrum_integrado: Optional[DebrumIntegradoConfig] = None,
        debruns_integrados: Optional[List[DebrumIntegradoConfig]] = None,
        gramatura_adicional_g_peca: float = 0.0,
        paginas_excluidas_lista: Optional[List[int]] = None,
        paginas_originais_mantidas: Optional[List[int]] = None,
        total_paginas_original: Optional[int] = None,
        calculation_mode: str = "weight",
    ) -> RiscoCorteMultiplosResponse:
        """
        Calcula o peso médio por peça para múltiplos modelos em um único PDF.
        Cada modelo gera um registro separado no banco de dados.

        Args:
            nome_arquivo: Nome do arquivo PDF original
            gramatura_metro: Gramatura do tecido em g/m (fallback global)
            modelos: Lista de grupos de modelos com suas medidas
            pdf_base64: PDF original em base64
            gramaturas_por_modelo: Gramatura específica por modelo (opcional).
                Se fornecido, sobrepõe gramatura_metro para cada modelo.

        Returns:
            RiscoCorteMultiplosResponse com resultados de todos os modelos

        Raises:
            ValueError: Se gramatura_metro <= 0 ou lista de modelos vazia
        """
        from utils.pdf_processor import PDFProcessor

        policy = get_consumption_policy(calculation_mode)
        if policy.calculation_mode == "weight":
            policy.validate_risk_inputs(gramatura_metro)
        else:
            gramatura_metro = 0.0

        if not modelos:
            raise ValueError("Lista de modelos não pode estar vazia")

        # Split de PDF: extrair apenas as páginas de cada modelo
        pdf_por_modelo: Dict[str, str] = {}
        # Rastreia quais modelos tiveram split bem-sucedido (para saber se deve remapear páginas)
        split_bem_sucedido: Dict[str, bool] = {}
        if pdf_base64:
            for modelo_grupo in modelos:
                try:
                    pdf_por_modelo[modelo_grupo.modelo_base] = PDFProcessor.extract_pages_as_pdf(
                        pdf_base64, modelo_grupo.paginas
                    )
                    split_bem_sucedido[modelo_grupo.modelo_base] = True
                    print(f"[PDF Split] {modelo_grupo.modelo_base}: extraídas páginas {modelo_grupo.paginas}")
                except Exception as e:
                    print(f"[PDF Split] Erro ao dividir PDF para {modelo_grupo.modelo_base}: {e}")
                    # Fallback: usar o PDF inteiro (não remapear páginas neste caso)
                    pdf_por_modelo[modelo_grupo.modelo_base] = pdf_base64
                    split_bem_sucedido[modelo_grupo.modelo_base] = False

        resultados: List[RiscoCorteMultiplosItem] = []
        modelos_processados: List[str] = []
        total_pecas_geral = 0
        total_paginas_geral = 0

        for modelo_grupo in modelos:
            # Construir nome do arquivo com identificador do modelo
            nome_arquivo_modelo = f"{nome_arquivo} - {modelo_grupo.modelo_base}"

            # Determinar gramatura para este modelo
            gramatura_modelo = (
                gramaturas_por_modelo.get(modelo_grupo.modelo_base, gramatura_metro)
                if gramaturas_por_modelo
                else gramatura_metro
            )
            if policy.calculation_mode == "length":
                gramatura_modelo = 0.0

            # PDF parcial (só as páginas deste modelo) ou None
            pdf_modelo = pdf_por_modelo.get(modelo_grupo.modelo_base) if pdf_base64 else None

            # Remapear número de página das medidas para coincidir com o PDF partido.
            # O PDF extraído sempre começa da página 1, mas as medidas originais carregam
            # os números do PDF pai (ex: 5, 6, 7, 8). Sem o remapeamento o anotador
            # tenta escrever nas páginas 5-8 de um PDF de 4 páginas e não encontra nada.
            # Só remapeia se o split foi bem-sucedido; se caiu no fallback (PDF inteiro),
            # os números originais já estão corretos.
            if split_bem_sucedido.get(modelo_grupo.modelo_base, False) and modelo_grupo.paginas:
                pagina_minima = min(modelo_grupo.paginas)
                if pagina_minima > 1:
                    medidas_para_salvar = [
                        m.copy(update={'pagina': m.pagina - pagina_minima + 1})
                        for m in modelo_grupo.medidas
                    ]
                    print(f"[PDF Split] {modelo_grupo.modelo_base}: páginas remapeadas "
                          f"{[m.pagina for m in modelo_grupo.medidas]} → "
                          f"{[m.pagina for m in medidas_para_salvar]}")
                else:
                    medidas_para_salvar = modelo_grupo.medidas
            else:
                medidas_para_salvar = modelo_grupo.medidas

            # Calcular peso médio para este modelo usando método existente
            try:
                risco_response = self.calcular_peso_medio(
                    nome_arquivo=nome_arquivo_modelo,
                    gramatura_metro=gramatura_modelo,
                    medidas_por_pagina=medidas_para_salvar,
                    pdf_base64=pdf_modelo,
                    debrum_integrado=debrum_integrado,
                    debruns_integrados=debruns_integrados,
                    gramatura_adicional_g_peca=gramatura_adicional_g_peca,
                    paginas_excluidas_lista=paginas_excluidas_lista,
                    paginas_originais_mantidas=paginas_originais_mantidas,
                    total_paginas_original=total_paginas_original,
                    calculation_mode=policy.calculation_mode,
                )

                # Criar item de resultado
                resultado_item = RiscoCorteMultiplosItem(
                    modelo_base=modelo_grupo.modelo_base,
                    nome_arquivo_completo=nome_arquivo_modelo,
                    id=risco_response.id,
                    peso_medio_gramas_peca=risco_response.peso_medio_gramas_peca,
                    calculation_mode=risco_response.calculation_mode,
                    resource_unit=risco_response.resource_unit,
                    average_unit=risco_response.average_unit,
                    average_piece_consumption=risco_response.average_piece_consumption,
                    quantidade_total_pecas=risco_response.quantidade_total_pecas,
                    quantidade_paginas=modelo_grupo.quantidade_paginas,
                    distribuicao_tamanhos=risco_response.distribuicao_tamanhos,
                    calculos_intermediarios=risco_response.calculos_intermediarios
                )

                resultados.append(resultado_item)
                modelos_processados.append(modelo_grupo.modelo_base)
                total_pecas_geral += risco_response.quantidade_total_pecas
                total_paginas_geral += modelo_grupo.quantidade_paginas

            except Exception as e:
                # Log do erro mas continua processando outros modelos
                print(f"Erro ao processar modelo {modelo_grupo.modelo_base}: {str(e)}")
                raise ValueError(f"Erro ao processar modelo {modelo_grupo.modelo_base}: {str(e)}")

        # Construir resumo geral
        resumo = {
            "total_modelos": len(modelos_processados),
            "total_pecas_geral": total_pecas_geral,
            "total_paginas_geral": total_paginas_geral,
            "gramatura_utilizada": gramatura_metro,
            "modelos": modelos_processados
        }

        # Incluir gramaturas por modelo no resumo se fornecidas
        if gramaturas_por_modelo:
            resumo["gramaturas_por_modelo"] = {
                m: gramaturas_por_modelo.get(m, gramatura_metro)
                for m in modelos_processados
            }

        return RiscoCorteMultiplosResponse(
            nome_arquivo_original=nome_arquivo,
            quantidade_modelos=len(modelos_processados),
            modelos_processados=modelos_processados,
            resultados=resultados,
            resumo=resumo
        )

    def buscar_pdf_por_id(self, risco_id: int) -> Optional[str]:
        """Retorna apenas o PDF em base64 para um risco"""
        return self.repository.buscar_pdf_por_id(risco_id)


def get_risco_corte_service(
    repository=Depends(get_risk_cut_repository),
    debrum_repository=Depends(get_debrum_repository),
) -> RiscoCorteService:
    """Dependency provider para RiscoCorteService"""
    return RiscoCorteService(repository=repository, debrum_repository=debrum_repository)
