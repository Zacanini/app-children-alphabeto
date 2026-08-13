"""
Domínio de Distribuição
=======================
Contém Value Objects e DTOs utilizados no processo de alocação de riscos.

Princípios SOLID aplicados:
- SRP: Modelos contêm apenas seus dados e lógicas estritamente relacionadas a eles.
"""

from dataclasses import dataclass, field
from typing import Dict, List, Optional, Union
from enum import Enum


Tamanho = Union[int, str]


def tamanho_para_ordem(tamanho: Tamanho) -> int:
    """Converte tamanho para ordenação pela hierarquia física da grade."""
    valor = str(tamanho).strip().upper()

    if valor.isdigit():
        return int(valor)

    mapa_alfabetico = {
        'PP': 50,
        'P': 100,
        'M': 200,
        'G': 300,
        'GG': 400,
        'EX': 500,
        'XG': 500,
        'XGG': 600,
        'EG': 700,
        'EGG': 800,
        'EXG': 900,
    }
    return mapa_alfabetico.get(valor, 0)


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
    _saldos: Dict[Tamanho, int] = field(default_factory=dict)
    _excessos: Dict[Tamanho, int] = field(default_factory=dict)  # Excesso produzido por tamanho
    
    def __post_init__(self):
        """Inicializa estruturas se necessário."""
        if self._saldos is None:
            self._saldos = {}
        if self._excessos is None:
            self._excessos = {}
    
    @classmethod
    def from_quotas(cls, quotas: Dict[Tamanho, int]) -> 'SaldoTamanhos':
        """Cria SaldoTamanhos a partir das quotas iniciais."""
        return cls(_saldos=quotas.copy(), _excessos={t: 0 for t in quotas.keys()})
    
    def get_saldo(self, tamanho: Tamanho) -> int:
        """Retorna o saldo atual para um tamanho."""
        return self._saldos.get(tamanho, 0)
    
    def get_excesso(self, tamanho: Tamanho) -> int:
        """Retorna o excesso acumulado para um tamanho."""
        return self._excessos.get(tamanho, 0)
    
    def get_todos_saldos(self) -> Dict[Tamanho, int]:
        """Retorna cópia de todos os saldos."""
        return self._saldos.copy()
    
    def get_todos_excessos(self) -> Dict[Tamanho, int]:
        """Retorna cópia de todos os excessos."""
        return self._excessos.copy()
    
    def tem_saldo(self, tamanho: Tamanho) -> bool:
        """Verifica se há saldo positivo para um tamanho."""
        return self.get_saldo(tamanho) > 0
    
    def tem_algum_saldo(self, tamanhos: List[Tamanho]) -> bool:
        """Verifica se há saldo em pelo menos um dos tamanhos."""
        return any(self.tem_saldo(t) for t in tamanhos)
    
    def consumir(self, tamanho: Tamanho, quantidade: int) -> int:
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
    
    def pode_absorver_excesso(self, tamanho: Tamanho) -> int:
        """Retorna quanto excesso de outro tamanho poderia ser absorvido aqui."""
        # Se este tamanho tem saldo positivo, pode absorver até esse valor
        return max(0, self.get_saldo(tamanho))
    
    def absorver_excesso(self, tamanho: Tamanho, quantidade: int) -> int:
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
    tamanhos_pecas_por_chapa: Dict[Tamanho, int]  # {tamanho: pecas_por_chapa}
    tipo: TipoPagina
    largura: Optional[float] = None
    comprimento: Optional[float] = None
    
    @property
    def tamanhos(self) -> List[Tamanho]:
        """Lista de tamanhos nesta página."""
        return list(self.tamanhos_pecas_por_chapa.keys())
    
    @property
    def eh_dupla(self) -> bool:
        """Verifica se é página dupla."""
        return self.tipo == TipoPagina.DUPLA
    
    def pecas_por_chapa(self, tamanho: Tamanho) -> int:
        """Retorna quantas peças de um tamanho são produzidas por chapa."""
        return self.tamanhos_pecas_por_chapa.get(tamanho, 0)
    
    def maior_tamanho_ordem(self) -> int:
        """Retorna a ordem do maior tamanho (para ordenação)."""
        return max(tamanho_para_ordem(tamanho) for tamanho in self.tamanhos)


@dataclass
class ResultadoAlocacao:
    """
    DTO que representa o resultado da alocação de uma página.
    
    Responsabilidade: Transportar dados de alocação de forma estruturada.
    """
    numero_pagina: int
    tipo_pagina: TipoPagina
    chapas_alocadas: int
    producao_por_tamanho: Dict[Tamanho, int]  # {tamanho: pecas_produzidas}
    kg_utilizado: float
    tamanhos_na_pagina: Dict[Tamanho, int]
    largura: Optional[float] = None
    comprimento: Optional[float] = None
    excesso_produzido: Dict[Tamanho, int] = field(default_factory=dict)  # Excesso por tamanho
    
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
    # True quando alguma página cortou menos chapas do que precisava porque o
    # recurso (kg/m) acabou. Distingue esse caso do saldo que sobra apenas por
    # arredondamento de chapa — só o primeiro justifica reduzir o alvo total.
    limitado_por_recurso: bool = False

    @property
    def total_pecas(self) -> int:
        """Total de peças produzidas."""
        return sum(self.producao_real.values())
    
    @property
    def viavel(self) -> bool:
        """Verifica se o plano atendeu todas as quotas."""
        return sum(self.saldo_nao_alocado.values()) == 0
