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
from enum import Enum
import math


class TipoPagina(Enum):
    """Tipo de página do risco."""
    SIMPLES = "simples"
    DUPLA = "dupla"


@dataclass
class SaldoTamanhos:
    """
    Value Object que rastreia o saldo (quota restante) por tamanho.
    
    Responsabilidade: Gerenciar e consultar saldos de forma imutável-like.
    Saldo positivo = ainda precisa produzir
    Saldo zero = quota atingida
    Saldo negativo = excesso (pode ser absorvido)
    """
    _saldos: Dict[int, int] = field(default_factory=dict)
    _excessos: Dict[int, int] = field(default_factory=dict)  # Excesso produzido por tamanho
    
    def __post_init__(self):
        """Inicializa estruturas se necessário."""
        if self._saldos is None:
            self._saldos = {}
        if self._excessos is None:
            self._excessos = {}
    
    @classmethod
    def from_quotas(cls, quotas: Dict[int, int]) -> 'SaldoTamanhos':
        """Cria SaldoTamanhos a partir das quotas iniciais."""
        return cls(_saldos=quotas.copy(), _excessos={t: 0 for t in quotas.keys()})
    
    def get_saldo(self, tamanho: int) -> int:
        """Retorna o saldo atual para um tamanho."""
        return self._saldos.get(tamanho, 0)
    
    def get_excesso(self, tamanho: int) -> int:
        """Retorna o excesso acumulado para um tamanho."""
        return self._excessos.get(tamanho, 0)
    
    def get_todos_saldos(self) -> Dict[int, int]:
        """Retorna cópia de todos os saldos."""
        return self._saldos.copy()
    
    def get_todos_excessos(self) -> Dict[int, int]:
        """Retorna cópia de todos os excessos."""
        return self._excessos.copy()
    
    def tem_saldo(self, tamanho: int) -> bool:
        """Verifica se há saldo positivo para um tamanho."""
        return self.get_saldo(tamanho) > 0
    
    def tem_algum_saldo(self, tamanhos: List[int]) -> bool:
        """Verifica se há saldo em pelo menos um dos tamanhos."""
        return any(self.tem_saldo(t) for t in tamanhos)
    
    def consumir(self, tamanho: int, quantidade: int) -> int:
        """
        Consome saldo de um tamanho.
        
        Se quantidade > saldo, o excesso é registrado.
        Retorna a quantidade efetivamente consumida (limitada ao saldo original + absorção).
        """
        saldo_atual = self.get_saldo(tamanho)
        
        if quantidade <= saldo_atual:
            # Produção dentro do saldo
            self._saldos[tamanho] = saldo_atual - quantidade
            return quantidade
        else:
            # Produção excede saldo - registra excesso
            excesso = quantidade - saldo_atual
            self._saldos[tamanho] = 0
            self._excessos[tamanho] = self._excessos.get(tamanho, 0) + excesso
            return quantidade  # Retorna total produzido (incluindo excesso)
    
    def pode_absorver_excesso(self, tamanho: int) -> int:
        """Retorna quanto excesso de outro tamanho poderia ser absorvido aqui."""
        # Se este tamanho tem saldo positivo, pode absorver até esse valor
        return max(0, self.get_saldo(tamanho))
    
    def absorver_excesso(self, tamanho: int, quantidade: int) -> int:
        """
        Tenta absorver excesso em um tamanho que ainda tem saldo.
        
        Retorna a quantidade efetivamente absorvida.
        """
        pode_absorver = self.pode_absorver_excesso(tamanho)
        absorvido = min(quantidade, pode_absorver)
        
        if absorvido > 0:
            self._saldos[tamanho] = self.get_saldo(tamanho) - absorvido
        
        return absorvido
    
    def total_nao_alocado(self) -> int:
        """Retorna o total de peças ainda não alocadas (soma dos saldos positivos)."""
        return sum(max(0, s) for s in self._saldos.values())
    
    def total_excesso(self) -> int:
        """Retorna o total de excesso produzido."""
        return sum(self._excessos.values())


@dataclass
class PaginaRisco:
    """
    Representa uma página do risco de corte.
    
    Responsabilidade: Encapsular informações de uma página (simples ou dupla).
    """
    numero: int
    tamanhos_pecas_por_chapa: Dict[int, int]  # {tamanho: pecas_por_chapa}
    tipo: TipoPagina
    largura: Optional[float] = None
    comprimento: Optional[float] = None
    
    @property
    def tamanhos(self) -> List[int]:
        """Lista de tamanhos nesta página."""
        return list(self.tamanhos_pecas_por_chapa.keys())
    
    @property
    def eh_dupla(self) -> bool:
        """Verifica se é página dupla."""
        return self.tipo == TipoPagina.DUPLA
    
    def pecas_por_chapa(self, tamanho: int) -> int:
        """Retorna quantas peças de um tamanho são produzidas por chapa."""
        return self.tamanhos_pecas_por_chapa.get(tamanho, 0)
    
    def maior_tamanho_ordem(self) -> int:
        """Retorna a ordem do maior tamanho (para ordenação)."""
        mapeamento = {'2': 1, '4': 2, '6': 3, '8': 4, '10': 5, '12': 6, '14': 7}
        return max(mapeamento.get(str(t), 0) for t in self.tamanhos)


@dataclass
class ResultadoAlocacao:
    """
    DTO que representa o resultado da alocação de uma página.
    
    Responsabilidade: Transportar dados de alocação de forma estruturada.
    """
    numero_pagina: int
    tipo_pagina: TipoPagina
    chapas_alocadas: int
    producao_por_tamanho: Dict[int, int]  # {tamanho: pecas_produzidas}
    kg_utilizado: float
    tamanhos_na_pagina: Dict[int, int]
    largura: Optional[float] = None
    comprimento: Optional[float] = None
    excesso_produzido: Dict[int, int] = field(default_factory=dict)  # Excesso por tamanho
    
    @property
    def total_pecas(self) -> int:
        """Total de peças produzidas nesta alocação."""
        return sum(self.producao_por_tamanho.values())
    
    @property
    def tem_excesso(self) -> bool:
        """Verifica se houve excesso na produção."""
        return sum(self.excesso_produzido.values()) > 0


@dataclass
class PlanoCorte:
    """
    Resultado completo do plano de corte.
    
    Responsabilidade: Agregar todos os resultados de alocação.
    """
    alocacoes: List[ResultadoAlocacao]
    producao_real: Dict[int, int]  # {tamanho: total_produzido}
    kg_gasto: float
    total_chapas: int
    saldo_nao_alocado: Dict[int, int]  # {tamanho: quantidade_nao_alocada}
    excesso_total: Dict[int, int]  # {tamanho: excesso}
    
    @property
    def total_pecas(self) -> int:
        """Total de peças produzidas."""
        return sum(self.producao_real.values())
    
    @property
    def viavel(self) -> bool:
        """Verifica se o plano atendeu todas as quotas."""
        return sum(self.saldo_nao_alocado.values()) == 0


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
    
    def __init__(self, gramatura_peca: float, kg_disponivel: float):
        """
        Inicializa o alocador.
        
        Args:
            gramatura_peca: Gramatura por peça em gramas
            kg_disponivel: Kg disponível para alocação
        """
        self.gramatura_peca = gramatura_peca
        self.kg_disponivel = kg_disponivel
        self._kg_gasto_acumulado = 0.0  # Rastreia kg gasto durante alocação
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
        """Calcula kg para um número de peças."""
        return (num_pecas * self.gramatura_peca) / 1000
    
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
        Aloca chapas para uma página dupla com lógica inteligente.
        
        Lógica:
        - Identifica o tamanho com maior saldo (maior demanda) e o mais eficiente (mais peças/chapa)
        - Se o tamanho prioritário É o mais eficiente → prioriza ele (floor do saldo dele)
        - Se o tamanho prioritário NÃO é o mais eficiente → usa MIN para não causar excesso absurdo
        
        Exemplo:
        - Página {2: 1, 12: 3} com quotas {2: 20, 12: 68}
          - Tam 12 tem maior demanda E mais peças/chapa → prioriza: 68//3=22 chapas
          - Produz: 22 tam2, 66 tam12 ✓
        
        - Página {4: 1, 10: 3} com quotas {4: 65, 10: 47}
          - Tam 4 tem maior demanda, mas tam 10 tem mais peças/chapa
          - Usa MIN: min(65//1, 47//3) = min(65, 15) = 15 chapas
          - Produz: 15 tam4, 45 tam10 ✓ (não explode tam10)
        
        Returns:
            ResultadoAlocacao ou None se não há o que alocar
        """
        tamanhos_com_saldo = [t for t in pagina.tamanhos if saldos.tem_saldo(t)]
        
        if not tamanhos_com_saldo:
            self._log(f"Página {pagina.numero} (dupla): pulando, todos tamanhos atendidos")
            return None
        
        # Calcular chapas para cada tamanho que tem saldo
        chapas_por_tamanho = {}
        saldos_por_tamanho = {}
        pecas_por_chapa = {}
        
        for tam in tamanhos_com_saldo:
            saldo = saldos.get_saldo(tam)
            pecas = pagina.pecas_por_chapa(tam)
            saldos_por_tamanho[tam] = saldo
            pecas_por_chapa[tam] = pecas
            if pecas > 0:
                # floor() = não ultrapassar saldo para este tamanho
                chapas_por_tamanho[tam] = saldo // pecas
        
        if not chapas_por_tamanho:
            return None
        
        # Identificar tamanho com maior saldo (maior demanda)
        tamanho_maior_saldo = max(saldos_por_tamanho.keys(), key=lambda t: saldos_por_tamanho[t])
        
        # Identificar tamanho mais eficiente (mais peças por chapa)
        tamanho_mais_eficiente = max(tamanhos_com_saldo, key=lambda t: pecas_por_chapa.get(t, 0))
        
        if tamanho_maior_saldo == tamanho_mais_eficiente:
            # O tamanho prioritário também é o mais eficiente
            # Priorizar ele para maximizar sua produção
            chapas_desejadas = chapas_por_tamanho.get(tamanho_maior_saldo, 0)
            self._log(f"Página {pagina.numero} (dupla): prioriza tam {tamanho_maior_saldo} "
                      f"(saldo={saldos_por_tamanho[tamanho_maior_saldo]}, "
                      f"pecas/chapa={pecas_por_chapa[tamanho_maior_saldo]}), "
                      f"chapas_desejadas={chapas_desejadas}")
        else:
            # O tamanho com maior demanda NÃO é o mais eficiente
            # Usar MIN para evitar excesso absurdo no tamanho mais eficiente
            chapas_desejadas = min(chapas_por_tamanho.values())
            self._log(f"Página {pagina.numero} (dupla): usa MIN (tam {tamanho_maior_saldo} tem mais demanda "
                      f"mas tam {tamanho_mais_eficiente} é mais eficiente), chapas_desejadas={chapas_desejadas}")
        
        # LIMITAR AO KG DISPONÍVEL
        total_pecas_por_chapa = sum(pagina.tamanhos_pecas_por_chapa.values())
        chapas_que_cabem = self._chapas_que_cabem_no_kg(total_pecas_por_chapa)
        chapas_a_cortar = min(chapas_desejadas, chapas_que_cabem)
        
        self._log(f"Página {pagina.numero} (dupla): limite kg -> chapas_que_cabem={chapas_que_cabem}, "
                  f"chapas_a_cortar={chapas_a_cortar}")
        
        if chapas_a_cortar <= 0:
            # Se floor deu 0, mas ainda há saldo, podemos fazer 1 chapa
            # e verificar se o excesso pode ser absorvido depois
            # Por ora, pulamos (a página simples vai completar)
            self._log(f"Página {pagina.numero} (dupla): 0 chapas por floor(), pulando")
            return None
        
        # Produção física: chapas * pecas_por_chapa (para TODOS os tamanhos da página)
        producao = {}
        excesso = {}
        
        for tam in pagina.tamanhos:
            pecas = pagina.pecas_por_chapa(tam)
            produzido_fisico = chapas_a_cortar * pecas
            
            # Consumir do saldo (registra excesso internamente)
            saldos.consumir(tam, produzido_fisico)
            
            producao[tam] = produzido_fisico
            
            # Verificar se houve excesso
            saldo_antes = saldos.get_saldo(tam)
            if saldo_antes < 0:
                excesso[tam] = abs(saldo_antes)
        
        kg = self._calcular_kg(sum(producao.values()))
        
        # Atualizar kg gasto acumulado
        self._kg_gasto_acumulado += kg
        
        self._log(f"Página {pagina.numero} (dupla): {chapas_a_cortar} chapas, "
                  f"produz {producao}, kg={kg:.2f}, kg_acumulado={self._kg_gasto_acumulado:.2f}")
        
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
        Aloca chapas para uma página simples usando ceil() + absorção inteligente.
        
        Lógica:
        1. Calcula chapas necessárias: ceil(saldo / pecas_por_chapa)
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
        
        # ceil() = garantir que produzimos pelo menos o saldo
        chapas_desejadas = math.ceil(saldo / pecas_por_chapa)
        
        # LIMITAR AO KG DISPONÍVEL
        chapas_que_cabem = self._chapas_que_cabem_no_kg(pecas_por_chapa)
        chapas_a_cortar = min(chapas_desejadas, chapas_que_cabem)
        
        self._log(f"Página {pagina.numero} (simples, tam {tamanho}): saldo={saldo}, "
                  f"chapas_desejadas={chapas_desejadas}, chapas_que_cabem={chapas_que_cabem}, "
                  f"chapas_a_cortar={chapas_a_cortar}")
        
        if chapas_a_cortar <= 0:
            self._log(f"Página {pagina.numero} (simples, tam {tamanho}): sem kg disponível, pulando")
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
        
        kg = self._calcular_kg(producao_fisica)
        
        # Atualizar kg gasto acumulado
        self._kg_gasto_acumulado += kg
        
        self._log(f"Página {pagina.numero} (simples, tam {tamanho}): {chapas_a_cortar} chapas, "
                  f"produz {producao_fisica}, excesso={excesso}, absorvido={excesso_absorvido}, "
                  f"kg={kg:.2f}, kg_acumulado={self._kg_gasto_acumulado:.2f}")
        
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
        self._log(f"Kg disponível: {self.kg_disponivel:.2f}")
        
        # Resetar kg gasto acumulado
        self._kg_gasto_acumulado = 0.0
        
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
        self._log(f"Kg gasto: {kg_gasto:.2f}")
        self._log(f"Kg viável: {kg_viavel}")
        self._log(f"Saldo não alocado: {saldo_nao_alocado}")
        self._log(f"Excesso total: {excesso_total}")
        
        return PlanoCorte(
            alocacoes=alocacoes,
            producao_real=producao_real,
            kg_gasto=kg_gasto,
            total_chapas=total_chapas,
            saldo_nao_alocado=saldo_nao_alocado,
            excesso_total=excesso_total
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
        
        # Filtrar apenas tamanhos que estão nas quotas
        tamanhos_filtrados = {t: p for t, p in tamanhos_na_pagina.items() if t in quotas}
        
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
