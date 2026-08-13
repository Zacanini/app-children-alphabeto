"""
Motor de Alocação Inteligente de Riscos
========================================
Implementa a lógica de alocação de chapas respeitando as restrições físicas
do processo de corte têxtil.

Princípios SOLID aplicados:
- SRP: Cada classe tem uma única responsabilidade
- OCP: Aberto para extensão (novos tipos de páginas), fechado para modificação
- LSP: Substituição de Liskov (subclasses podem substituir classes base)
- ISP: Interfaces segregadas (cada componente expõe apenas o necessário)
- DIP: Inversão de dependência (depende de abstrações, não de implementações)

Author: Sistema Alphabeto
Date: 2026-01-04
"""

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Tuple
import math
from services.consumption_policy import get_consumption_policy


def _arredondar_chapas(valor: float) -> int:
    """Arredonda para o inteiro mais próximo (>=0.5 sobe, <0.5 desce).
    
    Usa int(valor + 0.5) em vez de round() para evitar o banker's rounding
    do Python onde round(2.5) = 2 em vez de 3.
    Garante mínimo de 1 chapa quando há demanda.
    """
    return max(int(valor + 0.5), 1)

from models.domain.distribuicao_domain import (
    TipoPagina,
    SaldoTamanhos,
    PaginaRisco,
    ResultadoAlocacao,
    PlanoCorte,
    tamanho_para_ordem
)


class AlocadorRiscos:
    """
    Motor principal de alocação inteligente de riscos.
    
    Responsabilidade: Orquestrar a alocação de chapas respeitando:
    1. Restrições físicas (chapa produz quantidade fixa de peças)
    2. Quotas por tamanho
    3. Limite de kg disponível
    4. Absorção inteligente de excesso
    
    Algoritmo:
    1. Processa páginas duplas primeiro (maior tamanho primeiro, floor())
    2. Processa páginas simples (ceil())
    3. Tenta absorver excesso em páginas já processadas
    4. Verifica se kg gasto <= kg disponível
    """
    
    def __init__(self, gramatura_peca: float, kg_disponivel: float,
                 gramatura_por_tamanho: Optional[Dict[int, float]] = None,
                 gramatura_metro: float = 0.0,
                 usar_kg_por_pagina: bool = False,
                 calculation_mode: str = "weight"):
        """
        Inicializa o alocador.

        Args:
            gramatura_peca: Gramatura por peça em gramas (fallback/média)
            kg_disponivel: Kg disponível para alocação
            gramatura_por_tamanho: Gramatura real por tamanho {tamanho: gramas}
            gramatura_metro: Gramatura do tecido em g/m (para cálculo por página)
            usar_kg_por_pagina: Se True, calcula kg pela folha inteira (PDFs com dupla)
        """
        self.gramatura_peca = gramatura_peca
        self.kg_disponivel = kg_disponivel
        self.gramatura_por_tamanho = gramatura_por_tamanho or {}
        self.gramatura_metro = gramatura_metro
        self.usar_kg_por_pagina = usar_kg_por_pagina
        self.calculation_mode = calculation_mode or "weight"
        self.consumption_policy = get_consumption_policy(self.calculation_mode)
        self._unit = self.consumption_policy.resource_unit  # 'kg' ou 'm' (apenas para logs)
        self._kg_gasto_acumulado = 0.0  # Rastreia kg gasto durante alocação
        self._limitado_por_recurso = False  # True se alguma página cortou menos por falta de recurso
        self._debug = True  # Ativar logs de debug
    
    def _log(self, mensagem: str):
        """Log de debug."""
        if self._debug:
            print(f"[AlocadorRiscos] {mensagem}")
    
    def _kg_restante(self) -> float:
        """Retorna kg ainda disponível para alocação."""
        return max(0, self.kg_disponivel - self._kg_gasto_acumulado)
    
    def _chapas_que_cabem_no_kg(self, total_pecas_por_chapa: int) -> int:
        """
        Calcula quantas chapas cabem no kg restante.
        
        Args:
            total_pecas_por_chapa: Total de peças produzidas por chapa
            
        Returns:
            Número máximo de chapas que cabem no kg restante
        """
        if total_pecas_por_chapa <= 0:
            return 0
        kg_por_chapa = self._calcular_kg(total_pecas_por_chapa)
        if kg_por_chapa <= 0:
            return 0
        return int(self._kg_restante() / kg_por_chapa)
    
    def _calcular_kg(self, num_pecas: int) -> float:
        """Calcula kg para um número de peças (usando média como fallback)."""
        if self.calculation_mode == "length":
            return num_pecas * self.gramatura_peca
        return (num_pecas * self.gramatura_peca) / 1000
    
    def _calcular_kg_composicao(self, producao: Dict[int, int]) -> float:
        """
        Calcula kg usando gramatura real por tamanho.

        Para cada tamanho na produção, usa a gramatura real daquele tamanho.
        Se não houver gramatura específica, faz fallback para a média.

        Nota: Tenta busca direta e também com tipo alternativo (str↔int)
        para compatibilidade, pois PaginaRisco pode usar chaves str.
        """
        total_gramas = 0.0
        for tamanho, qtd in producao.items():
            gram = self.gramatura_por_tamanho.get(tamanho, None)
            if gram is None:
                # Fallback: tentar tipo alternativo (str↔int)
                chaves_alternativas = []
                if isinstance(tamanho, str) and tamanho.isdigit():
                    chaves_alternativas.append(int(tamanho))
                elif not isinstance(tamanho, str):
                    chaves_alternativas.append(str(tamanho))

                for chave_alternativa in chaves_alternativas:
                    gram = self.gramatura_por_tamanho.get(chave_alternativa, None)
                    if gram is not None:
                        break

                if gram is None:
                    gram = self.gramatura_peca
            total_gramas += qtd * gram
        return total_gramas / 1000
    
    def _chapas_que_cabem_no_kg_composicao(self, tamanhos_pecas: Dict[int, int]) -> int:
        """
        Calcula quantas chapas cabem no kg restante usando composição por tamanho.
        
        Args:
            tamanhos_pecas: Dict {tamanho: pecas_por_chapa} de UMA chapa
        """
        kg_por_chapa = self._calcular_kg_composicao(tamanhos_pecas)
        if kg_por_chapa <= 0:
            return 0
        return int(self._kg_restante() / kg_por_chapa)

    def _calcular_kg_pagina(self, chapas: int, comprimento_bruto: float) -> float:
        """Calcula kg pela folha inteira: chapas × (ceil(comp)+3)/100 × gram_metro / 1000.
        Usado quando PDF tem páginas duplas (comprimento compartilhado entre tamanhos)."""
        return self.consumption_policy.sheet_consumption(chapas, comprimento_bruto, self.gramatura_metro)

    def _chapas_que_cabem_no_kg_pagina(self, comprimento_bruto: float) -> int:
        """Quantas chapas cabem no kg restante usando cálculo por página inteira."""
        kg_por_chapa = self.consumption_policy.sheet_consumption(1, comprimento_bruto, self.gramatura_metro)
        if kg_por_chapa <= 0:
            return 0
        return int(self._kg_restante() / kg_por_chapa)

    def _separar_paginas(
        self, 
        paginas: List[PaginaRisco]
    ) -> Tuple[List[PaginaRisco], List[PaginaRisco]]:
        """
        Separa páginas em duplas e simples.
        Ordena AMBAS por maior tamanho (decrescente).
        
        Returns:
            Tupla (paginas_duplas_ordenadas, paginas_simples_ordenadas)
        """
        duplas = [p for p in paginas if p.eh_dupla]
        simples = [p for p in paginas if not p.eh_dupla]
        
        # Ordenar duplas por maior tamanho (decrescente)
        duplas.sort(key=lambda p: p.maior_tamanho_ordem(), reverse=True)
        
        # Ordenar simples por maior tamanho (decrescente)
        # Isso garante que tamanhos maiores (8, 6, 4, 2) sejam processados primeiro
        simples.sort(key=lambda p: p.maior_tamanho_ordem(), reverse=True)
        
        return duplas, simples
    
    def _alocar_pagina_dupla(
        self,
        pagina: PaginaRisco,
        saldos: SaldoTamanhos
    ) -> Optional[ResultadoAlocacao]:
        """
        Aloca chapas para uma página dupla sempre pelo maior tamanho da grade.
        O menor tamanho vem de quebra como consequência física do corte.

        Regra de negócio invariável: na dupla, o maior tamanho físico é o principal.
        As chapas são calculadas exclusivamente com base no saldo do maior tamanho.
        O menor tamanho é produzido na mesma quantidade (chapas × pecas/chapa)
        independentemente do seu próprio saldo.

        Exemplo:
        - Página {2: 1, 12: 1} com quotas {2: 46, 12: 17}
          - Tam 12 é o maior → 17/1 = 17 chapas
          - Produz: 17 tam2 (de quebra), 17 tam12 ✓

        - Página {4: 1, 10: 3} com quotas {4: 65, 10: 47}
          - Tam 10 é o maior → 47/3 = 16 chapas
          - Produz: 16 tam4 (de quebra), 48 tam10 ✓

        Returns:
            ResultadoAlocacao ou None se não há o que alocar
        """
        # Identificar o maior tamanho da grade — sempre é o tamanho principal
        tamanho_principal = max(
            pagina.tamanhos,
            key=tamanho_para_ordem
        )

        saldo_principal = saldos.get_saldo(tamanho_principal)

        if saldo_principal <= 0:
            self._log(f"Página {pagina.numero} (dupla): maior tamanho {tamanho_principal} "
                      f"já atendido (saldo={saldo_principal}), pulando")
            return None

        pecas_principal = pagina.pecas_por_chapa(tamanho_principal)
        if pecas_principal <= 0:
            return None

        # Chapas baseadas exclusivamente no maior tamanho
        chapas_desejadas = _arredondar_chapas(saldo_principal / pecas_principal)

        self._log(f"Página {pagina.numero} (dupla): tamanho principal={tamanho_principal}, "
                  f"saldo={saldo_principal}, pecas/chapa={pecas_principal}, "
                  f"chapas_desejadas={chapas_desejadas}")

        # LIMITAR AO KG DISPONÍVEL
        if self.usar_kg_por_pagina and pagina.comprimento:
            chapas_que_cabem = self._chapas_que_cabem_no_kg_pagina(pagina.comprimento)
        else:
            chapas_que_cabem = self._chapas_que_cabem_no_kg_composicao(pagina.tamanhos_pecas_por_chapa)
        chapas_a_cortar = min(chapas_desejadas, chapas_que_cabem)

        if chapas_que_cabem < chapas_desejadas:
            self._limitado_por_recurso = True

        self._log(f"Página {pagina.numero} (dupla): limite {self._unit} -> chapas_que_cabem={chapas_que_cabem}, "
                  f"chapas_a_cortar={chapas_a_cortar}")

        if chapas_a_cortar <= 0:
            self._log(f"Página {pagina.numero} (dupla): 0 chapas, pulando")
            return None

        # Produção física: chapas * pecas_por_chapa para TODOS os tamanhos da página.
        # O menor tamanho produz de quebra — seu saldo não influencia as chapas,
        # mas é consumido normalmente (podendo gerar excesso registrado).
        producao = {}
        excesso = {}

        for tam in pagina.tamanhos:
            pecas = pagina.pecas_por_chapa(tam)
            produzido_fisico = chapas_a_cortar * pecas
            saldos.consumir(tam, produzido_fisico)
            producao[tam] = produzido_fisico

            saldo_apos = saldos.get_saldo(tam)
            if saldo_apos < 0:
                excesso[tam] = abs(saldo_apos)

        if self.usar_kg_por_pagina and pagina.comprimento:
            kg = self._calcular_kg_pagina(chapas_a_cortar, pagina.comprimento)
        else:
            kg = self._calcular_kg_composicao(producao)

        # Atualizar kg gasto acumulado
        self._kg_gasto_acumulado += kg

        self._log(f"Página {pagina.numero} (dupla): {chapas_a_cortar} chapas, "
                  f"produz {producao}, gasto={kg:.2f} {self._unit}, acumulado={self._kg_gasto_acumulado:.2f} {self._unit}")

        return ResultadoAlocacao(
            numero_pagina=pagina.numero,
            tipo_pagina=TipoPagina.DUPLA,
            chapas_alocadas=chapas_a_cortar,
            producao_por_tamanho=producao,
            kg_utilizado=kg,
            tamanhos_na_pagina=pagina.tamanhos_pecas_por_chapa,
            largura=pagina.largura,
            comprimento=pagina.comprimento,
            excesso_produzido=excesso
        )
    
    def _alocar_pagina_simples(
        self,
        pagina: PaginaRisco,
        saldos: SaldoTamanhos,
        alocacoes_anteriores: List[ResultadoAlocacao]
    ) -> Optional[ResultadoAlocacao]:
        """
        Aloca chapas para uma página simples usando arredondamento padrão + absorção inteligente.
        
        Lógica:
        1. Calcula chapas necessárias: arredondamento padrão (>=0.5 sobe, <0.5 desce)
        2. Produz fisicamente (chapas * pecas_por_chapa)
        3. Se produção > saldo:
           a) Primeiro tenta absorver em páginas duplas já processadas (mesmo tamanho secundário)
           b) Depois em outras páginas simples
           c) Por último verifica se kg <= disponível
        
        Returns:
            ResultadoAlocacao ou None se não há o que alocar
        """
        if len(pagina.tamanhos) != 1:
            self._log(f"Página {pagina.numero}: esperava simples mas tem {len(pagina.tamanhos)} tamanhos")
            return None
        
        tamanho = pagina.tamanhos[0]
        saldo = saldos.get_saldo(tamanho)
        
        if saldo <= 0:
            self._log(f"Página {pagina.numero} (simples, tam {tamanho}): saldo zerado, pulando")
            return None
        
        pecas_por_chapa = pagina.pecas_por_chapa(tamanho)
        
        # arredondamento padrão (>=0.5 sobe, <0.5 desce)
        chapas_desejadas = _arredondar_chapas(saldo / pecas_por_chapa)
        
        # LIMITAR AO KG DISPONÍVEL
        if self.usar_kg_por_pagina and pagina.comprimento:
            chapas_que_cabem = self._chapas_que_cabem_no_kg_pagina(pagina.comprimento)
        else:
            chapas_que_cabem = self._chapas_que_cabem_no_kg_composicao({tamanho: pecas_por_chapa})
        chapas_a_cortar = min(chapas_desejadas, chapas_que_cabem)

        if chapas_que_cabem < chapas_desejadas:
            self._limitado_por_recurso = True

        self._log(f"Página {pagina.numero} (simples, tam {tamanho}): saldo={saldo}, "
                  f"chapas_desejadas={chapas_desejadas}, chapas_que_cabem={chapas_que_cabem}, "
                  f"chapas_a_cortar={chapas_a_cortar}")
        
        if chapas_a_cortar <= 0:
            self._log(f"Página {pagina.numero} (simples, tam {tamanho}): sem {self._unit} disponível, pulando")
            return None
        
        # Produção física
        producao_fisica = chapas_a_cortar * pecas_por_chapa
        
        # Verificar excesso
        excesso = max(0, producao_fisica - saldo)
        
        # Se há excesso, tentar absorver
        excesso_absorvido = 0
        if excesso > 0:
            excesso_absorvido = self._tentar_absorver_excesso(
                tamanho, 
                excesso, 
                saldos, 
                alocacoes_anteriores
            )
        
        # Excesso real após absorção
        excesso_real = excesso - excesso_absorvido
        
        # Consumir do saldo
        saldos.consumir(tamanho, producao_fisica)
        
        producao = {tamanho: producao_fisica}
        excesso_dict = {tamanho: excesso_real} if excesso_real > 0 else {}

        if self.usar_kg_por_pagina and pagina.comprimento:
            kg = self._calcular_kg_pagina(chapas_a_cortar, pagina.comprimento)
        else:
            kg = self._calcular_kg_composicao(producao)
        
        # Atualizar kg gasto acumulado
        self._kg_gasto_acumulado += kg
        
        self._log(f"Página {pagina.numero} (simples, tam {tamanho}): {chapas_a_cortar} chapas, "
                  f"produz {producao_fisica}, excesso={excesso}, absorvido={excesso_absorvido}, "
                  f"gasto={kg:.2f} {self._unit}, acumulado={self._kg_gasto_acumulado:.2f} {self._unit}")
        
        return ResultadoAlocacao(
            numero_pagina=pagina.numero,
            tipo_pagina=TipoPagina.SIMPLES,
            chapas_alocadas=chapas_a_cortar,
            producao_por_tamanho=producao,
            kg_utilizado=kg,
            tamanhos_na_pagina=pagina.tamanhos_pecas_por_chapa,
            largura=pagina.largura,
            comprimento=pagina.comprimento,
            excesso_produzido=excesso_dict
        )
    
    def _tentar_absorver_excesso(
        self,
        tamanho: int,
        excesso: int,
        saldos: SaldoTamanhos,
        alocacoes_anteriores: List[ResultadoAlocacao]
    ) -> int:
        """
        Tenta absorver excesso de produção em páginas já processadas.
        
        Prioridade de absorção:
        1. Páginas duplas que têm este tamanho como secundário (já processadas)
        2. Outras páginas simples do mesmo tamanho (que ainda têm saldo)
        3. Verificar se kg gasto <= kg disponível
        
        Returns:
            Quantidade de excesso absorvido
        """
        total_absorvido = 0
        excesso_restante = excesso
        
        # 1. Tentar absorver em páginas duplas já processadas
        for alocacao in alocacoes_anteriores:
            if alocacao.tipo_pagina == TipoPagina.DUPLA:
                # Se esta página dupla tem o tamanho como secundário
                if tamanho in alocacao.tamanhos_na_pagina:
                    # Verificar se há "espaço" para absorver
                    # O espaço seria se o saldo deste tamanho ainda é positivo
                    pode_absorver = saldos.pode_absorver_excesso(tamanho)
                    if pode_absorver > 0:
                        absorver = min(excesso_restante, pode_absorver)
                        saldos.absorver_excesso(tamanho, absorver)
                        total_absorvido += absorver
                        excesso_restante -= absorver
                        
                        if excesso_restante <= 0:
                            break
        
        # 2. Outras páginas simples não precisam absorver aqui
        # pois o saldo já foi consumido
        
        # 3. Verificação de kg é feita no final do processo
        
        self._log(f"Absorção tamanho {tamanho}: excesso={excesso}, absorvido={total_absorvido}")
        
        return total_absorvido
    
    def _verificar_kg_viavel(self, kg_gasto: float) -> bool:
        """Verifica se o kg gasto está dentro do disponível."""
        return kg_gasto <= self.kg_disponivel
    
    def alocar(self, paginas: List[PaginaRisco], quotas: Dict[int, int]) -> PlanoCorte:
        """
        Executa a alocação completa de todas as páginas.
        
        Algoritmo:
        1. Separa páginas em duplas e simples
        2. Processa duplas primeiro (floor)
        3. Processa simples depois (ceil + absorção)
        4. Calcula totais
        5. Verifica viabilidade de kg
        
        Args:
            paginas: Lista de PaginaRisco
            quotas: Quotas por tamanho {tamanho: quantidade}
            
        Returns:
            PlanoCorte com o resultado completo
        """
        self._log(f"=== INICIANDO ALOCAÇÃO ===")
        self._log(f"Quotas: {quotas}")
        self._log(f"Páginas: {len(paginas)}")
        self._log(f"Recurso disponível: {self.kg_disponivel:.2f} {self._unit}")
        
        # Resetar estado acumulado da execução
        self._kg_gasto_acumulado = 0.0
        self._limitado_por_recurso = False

        saldos = SaldoTamanhos.from_quotas(quotas)
        alocacoes: List[ResultadoAlocacao] = []
        
        # Separar e ordenar páginas
        duplas, simples = self._separar_paginas(paginas)
        
        self._log(f"Páginas duplas: {[p.numero for p in duplas]}")
        self._log(f"Páginas simples: {[p.numero for p in simples]}")
        
        # 1. Processar páginas duplas
        for pagina in duplas:
            resultado = self._alocar_pagina_dupla(pagina, saldos)
            if resultado:
                alocacoes.append(resultado)
        
        # 2. Processar páginas simples
        for pagina in simples:
            resultado = self._alocar_pagina_simples(pagina, saldos, alocacoes)
            if resultado:
                alocacoes.append(resultado)
        
        # 3. Calcular totais
        producao_real: Dict[int, int] = {t: 0 for t in quotas.keys()}
        total_chapas = 0
        kg_gasto = 0.0
        excesso_total: Dict[int, int] = {t: 0 for t in quotas.keys()}
        
        for alocacao in alocacoes:
            total_chapas += alocacao.chapas_alocadas
            kg_gasto += alocacao.kg_utilizado
            
            for tam, qtd in alocacao.producao_por_tamanho.items():
                producao_real[tam] = producao_real.get(tam, 0) + qtd
            
            for tam, exc in alocacao.excesso_produzido.items():
                excesso_total[tam] = excesso_total.get(tam, 0) + exc
        
        # Saldo não alocado
        saldo_nao_alocado = {t: max(0, s) for t, s in saldos.get_todos_saldos().items() if s > 0}
        
        # 4. Verificar viabilidade de kg
        kg_viavel = self._verificar_kg_viavel(kg_gasto)
        
        self._log(f"=== ALOCAÇÃO FINALIZADA ===")
        self._log(f"Alocações: {len(alocacoes)}")
        self._log(f"Total chapas: {total_chapas}")
        self._log(f"Produção real: {producao_real} = {sum(producao_real.values())} peças")
        self._log(f"Recurso gasto: {kg_gasto:.2f} {self._unit}")
        self._log(f"Recurso viável: {kg_viavel}")
        self._log(f"Saldo não alocado: {saldo_nao_alocado}")
        self._log(f"Excesso total: {excesso_total}")
        self._log(f"Limitado por falta de {self._unit}: {self._limitado_por_recurso}")

        return PlanoCorte(
            alocacoes=alocacoes,
            producao_real=producao_real,
            kg_gasto=kg_gasto,
            total_chapas=total_chapas,
            saldo_nao_alocado=saldo_nao_alocado,
            excesso_total=excesso_total,
            limitado_por_recurso=self._limitado_por_recurso
        )


def criar_paginas_do_risco(medidas_por_pagina: list, quotas: Dict[int, int]) -> List[PaginaRisco]:
    """
    Função utilitária para converter medidas_por_pagina em lista de PaginaRisco.
    
    Args:
        medidas_por_pagina: Lista de objetos MedidaItem do risco
        quotas: Quotas calculadas para saber quais tamanhos considerar
        
    Returns:
        Lista de PaginaRisco
    """
    paginas = []
    quota_lookup = {str(chave): chave for chave in quotas.keys()}
    
    for medida in medidas_por_pagina:
        # Reconstruir tamanhos_na_pagina
        tamanhos_na_pagina = {}
        
        if hasattr(medida, 'tamanhos_na_pagina') and medida.tamanhos_na_pagina:
            tamanhos_na_pagina = medida.tamanhos_na_pagina
        elif hasattr(medida, 'grades') and medida.grades:
            tamanhos_na_pagina = {g.tamanho: g.quantidade for g in medida.grades}
        elif hasattr(medida, 'T') and hasattr(medida, 'P') and medida.T and medida.P:
            tamanhos_na_pagina = {medida.T: medida.P}
        
        if not tamanhos_na_pagina:
            continue
        
        # Filtrar apenas tamanhos que estão nas quotas, normalizando str/int.
        # Isso evita que a mesma página seja tratada de forma diferente entre
        # a análise do risco e a geração do plano por causa do tipo da chave.
        tamanhos_filtrados = {}
        for tamanho, pecas_por_chapa in tamanhos_na_pagina.items():
            chave_quota = quota_lookup.get(str(tamanho))
            if chave_quota is None:
                continue
            tamanhos_filtrados[chave_quota] = pecas_por_chapa
        
        if not tamanhos_filtrados:
            continue
        
        # Determinar tipo
        eh_dupla = len(tamanhos_filtrados) >= 2
        tipo = TipoPagina.DUPLA if eh_dupla else TipoPagina.SIMPLES
        
        paginas.append(PaginaRisco(
            numero=medida.pagina,
            tamanhos_pecas_por_chapa=tamanhos_filtrados,
            tipo=tipo,
            largura=getattr(medida, 'LARGURA', None),
            comprimento=getattr(medida, 'COMPRIMENTO', None)
        ))
    
    return paginas
