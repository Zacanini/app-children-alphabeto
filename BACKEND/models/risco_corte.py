import math
from pydantic import BaseModel, Field, validator, root_validator
from typing import Literal, Optional, Dict, List, Any
from datetime import datetime

CalculationMode = Literal["weight", "length"]


class GradeItem(BaseModel):
    """Representa um par Tamanho/Quantidade em um risco multi-grade"""
    tamanho: str = Field(..., description="Tamanho da peça (ex: 2, 4, 6, P, M, G, GG)")
    quantidade: int = Field(..., gt=0, description="Quantidade de peças deste tamanho")


class MedidaPagina(BaseModel):
    """Representação das medidas extraídas de uma página do PDF"""
    pagina: int = Field(..., description="Número da página")
    M: str = Field(..., description="Código do modelo")
    modelo_base: str = Field(default="", description="Nome base do modelo (antes do ponto)")
    COMPRIMENTO: float = Field(..., gt=0, description="Comprimento do risco (cm)")
    LARGURA: float = Field(..., gt=0, description="Largura do risco (cm)")
    N: int = Field(..., gt=0, description="Quantidade de itens no risco")
    
    # NOVO: Lista de grades (multi-grade support)
    grades: List[GradeItem] = Field(
        default_factory=list,
        description="Lista de tamanhos/quantidades. Ex: [{tamanho: '4', quantidade: 1}, {tamanho: '10', quantidade: 3}]"
    )
    
    # Campos legacy para retrocompatibilidade (alias para primeiro item de grades)
    T: str = Field(default="", description="Tamanho da peça (LEGACY - use grades)")
    P: int = Field(default=0, description="Quantidade de peças (LEGACY - use grades)")
    
    comprimento_arredondado: Optional[float] = Field(
        None,
        alias="largura_arredondada",  # Compatibilidade com registros antigos
        description="Comprimento arredondado (ceil(COMPRIMENTO) + 3cm)"
    )
    
    # Identificação de distribuição dupla (múltiplos tamanhos na mesma página)
    tem_distribuicao_dupla: bool = Field(
        default=False,
        description="Se esta página tem 2 ou mais tamanhos riscados"
    )
    tamanhos_na_pagina: Dict[str, int] = Field(
        default_factory=dict,
        description="Tamanhos e quantidades por chapa. Ex: {'6': 2, '2': 1}"
    )
    ntp_original: Optional[str] = Field(
        None,
        description="String NTP original para referência"
    )
    
    @root_validator(pre=True)
    def populate_grades_from_legacy(cls, values):
        """
        Se grades não estiver preenchido mas T/P estiverem, cria grades a partir deles.
        Se grades estiver preenchido, sincroniza T/P com o primeiro item.
        Também popula tamanhos_na_pagina para compatibilidade com distribuicao_service.
        """
        grades = values.get('grades', None)
        t_value = values.get('T')
        p_value = values.get('P')
        
        # Se grades veio vazio/None mas T e P têm valores válidos, criar grades
        if (grades is None or (isinstance(grades, list) and len(grades) == 0)) and t_value and p_value:
            try:
                p_int = int(p_value) if isinstance(p_value, str) else p_value
                if p_int > 0:
                    values['grades'] = [{'tamanho': str(t_value), 'quantidade': p_int}]
                    grades = values['grades']  # Atualizar referência local
            except (ValueError, TypeError):
                pass
        
        # Se grades existe e tem itens, garantir que T e P estejam sincronizados com primeiro item
        if grades and isinstance(grades, list) and len(grades) > 0:
            first_grade = grades[0]
            if isinstance(first_grade, dict):
                values['T'] = str(first_grade.get('tamanho', ''))
                values['P'] = first_grade.get('quantidade', 0)
            elif hasattr(first_grade, 'tamanho'):
                values['T'] = str(first_grade.tamanho)
                values['P'] = first_grade.quantidade
            
            # Calcular tem_distribuicao_dupla se tem 2+ grades
            if len(grades) >= 2:
                values['tem_distribuicao_dupla'] = True
            
            # NOVO: Popular tamanhos_na_pagina a partir das grades
            # (necessário para compatibilidade com distribuicao_service)
            tamanhos_na_pagina = values.get('tamanhos_na_pagina', {})
            if not tamanhos_na_pagina:
                tamanhos_dict = {}
                for grade in grades:
                    if isinstance(grade, dict):
                        tam = str(grade.get('tamanho', ''))
                        qtd = grade.get('quantidade', 0)
                    elif hasattr(grade, 'tamanho'):
                        tam = str(grade.tamanho)
                        qtd = grade.quantidade
                    else:
                        continue
                    if tam:
                        tamanhos_dict[tam] = qtd
                if tamanhos_dict:
                    values['tamanhos_na_pagina'] = tamanhos_dict
        
        return values

    @validator('comprimento_arredondado', always=True)
    def calcular_comprimento_arredondado(cls, v, values):
        """Garante que o campo exista: ceil(COMPRIMENTO) + 3 se não vier no payload."""
        if v is not None:
            return v
        comprimento = values.get('COMPRIMENTO')
        if comprimento is None:
            raise ValueError('COMPRIMENTO é obrigatório para calcular comprimento_arredondado')
        return math.ceil(comprimento) + 3
    
    @property
    def total_pecas(self) -> int:
        """Retorna o total de peças somando todas as grades"""
        if self.grades:
            return sum(g.quantidade for g in self.grades)
        return self.P if self.P else 0

    class Config:
        allow_population_by_field_name = True


class DistribuicaoTamanho(BaseModel):
    """Distribuição de tamanhos com quantidades"""
    tamanho: str = Field(..., description="Tamanho da peça (ex: P, M, G, 2, 4, 6)")
    quantidade: int = Field(..., gt=0, description="Quantidade total de peças deste tamanho")
    percentual: float = Field(..., ge=0, le=100, description="Percentual deste tamanho no total")
    gramatura_peca: Optional[float] = Field(
        default=None,
        description="Gramatura real em gramas/peça deste tamanho específico"
    )


    comprimento_peca_m: Optional[float] = Field(
        default=None,
        description="Consumo real em metros/peca deste tamanho especifico (Tecido)"
    )


class DebrumIntegradoConfig(BaseModel):
    """Configuração operacional do debrum integrado ao cálculo médio."""
    tipo_debrum: str = Field(
        default="aberto",
        description=(
            "Tipo de debrum: 'aberto' (tecido aberto) ou 'ribana' (tubular sem costura) "
            "quando o risco é peso (Malha); 'vies' quando o risco é comprimento (Tecido)"
        )
    )
    largura_placa_m: float = Field(..., gt=0, description="Largura da placa em metros")
    largura_vies_m: float = Field(..., gt=0, description="Largura do viés em metros")
    comprimento_vies_peca_m: float = Field(
        ..., gt=0, description="Comprimento de viés por peça em metros"
    )
    nome: Optional[str] = Field(
        default=None,
        max_length=60,
        description="Nome opcional do debrum quando a peça tem mais de um (ex: gola, punho)"
    )

    @validator('nome')
    def normalizar_nome(cls, v):
        if v is None:
            return None
        v = v.strip()
        return v or None


class DebrumIntegradoCalculo(BaseModel):
    """Snapshot técnico do cálculo de debrum integrado retornado ao frontend."""
    tipo_debrum: str = Field(default="aberto", description="Tipo de debrum: 'aberto', 'ribana' ou 'vies'")
    altura_placa_m: float = Field(..., gt=0, description="Altura operacional fixa da placa")
    altura_placa_real_m: float = Field(..., gt=0, description="Altura real da placa para consumo")
    largura_placa_m: float = Field(..., gt=0, description="Largura da placa em metros")
    largura_vies_m: float = Field(..., gt=0, description="Largura do viés em metros")
    comprimento_vies_peca_m: float = Field(
        ..., gt=0, description="Comprimento de viés por peça em metros"
    )
    # Gramatura/peso não existem para tipo_debrum='vies' (risco em comprimento) — Optional.
    gramatura_tecido_g_m: Optional[float] = Field(default=None, gt=0, description="Gramatura do tecido base em g/m")
    gramatura_linear_g_m: Optional[float] = Field(default=None, gt=0, description="Gramatura linear usada no consumo em g/m")
    gramatura_vies_g_m2: Optional[float] = Field(default=None, gt=0, description="Campo legado: use gramatura_linear_g_m")
    tiras_por_placa: int = Field(..., ge=0, description="Quantidade de tiras por placa")
    pecas_por_tira: Optional[int] = Field(default=None, ge=0, description="Quantidade de peças por tira (None em Ribana)")
    pecas_por_placa: int = Field(..., ge=0, description="Quantidade de peças por placa")
    placas_necessarias: Optional[float] = Field(default=None, ge=0, description="Quantidade exata de placas")
    placas_para_consumo: Optional[float] = Field(default=None, ge=0, description="Placas usadas no consumo, fechadas em meias placas")
    pecas_produzidas_exatas: Optional[float] = Field(default=None, ge=0, description="Produção exata exibida")
    pecas_produzidas_sugeridas: Optional[int] = Field(default=None, ge=0, description="Produção sugerida inteira")
    peso_placa_real_g: Optional[float] = Field(default=None, ge=0, description="Peso de uma placa real de debrum")
    peso_unitario_tecnico_g: Optional[float] = Field(default=None, ge=0, description="Peso físico/técnico do debrum por peça")
    peso_total_placas_g: Optional[float] = Field(default=None, ge=0, description="Peso total das placas de debrum")
    gramatura_por_peca_g: Optional[float] = Field(default=None, ge=0, description="Consumo rateado do lote em gramas por peça")
    metragem_total_vies_m: Optional[float] = Field(
        default=None, ge=0, description="Metragem total consumida (apenas Viés): placas_para_consumo * 2 + 3"
    )
    metragem_por_peca_vies_m: Optional[float] = Field(
        default=None, ge=0, description="Metragem rateada por peça (apenas Viés)"
    )
    debrum_run_id: Optional[int] = Field(
        default=None,
        description="ID do histórico de debrum integrado, quando já persistido"
    )
    nome: Optional[str] = Field(
        default=None,
        max_length=60,
        description="Nome do debrum (ex: gola, punho); fallback 'Debrum N' quando vazio"
    )
    display_order: int = Field(
        default=0,
        ge=0,
        description="Ordem de exibição entre os debruns do mesmo risco"
    )


class CalculoIntermediario(BaseModel):
    """Informações intermediárias do cálculo para transparência"""
    largura_total_cm: float = Field(..., description="Soma de todas as larguras arredondadas + 3cm")
    peso_total_kg: float = Field(
        ...,
        description="Peso total em kg = (largura_total_cm/100) * gramatura_metro / 1000"
    )
    quantidade_total_pecas: int = Field(..., gt=0, description="Total de peças produzidas")
    peso_medio_sem_seguranca: float = Field(..., description="Peso médio antes de adicionar 1g")
    peso_roupa_g_peca: Optional[float] = Field(
        default=None,
        description="Peso médio da roupa já com a margem operacional, sem somar debrum"
    )
    peso_debrum_g_peca: float = Field(
        default=0.0,
        ge=0,
        description="Peso adicional do debrum por peça em gramas"
    )
    peso_medio_final: float = Field(..., description="Peso médio final em gramas (arredondado + 1g)")
    calculation_mode: CalculationMode = Field(default="weight", description="Modo de calculo")
    resource_unit: Literal["kg", "m"] = Field(default="kg", description="Unidade do recurso")
    average_unit: Literal["g/peca", "m/peca"] = Field(default="g/peca", description="Unidade da media")
    average_piece_consumption: Optional[float] = Field(default=None, description="Media final neutra por peca")
    total_resource_consumption: Optional[float] = Field(default=None, description="Consumo total neutro")
    margem_final_por_peca: Optional[float] = Field(default=None, description="Margem final por peca")
    gramatura_por_tamanho: Dict[str, float] = Field(
        default_factory=dict,
        description="Gramatura real em gramas/peça, por tamanho. Ex: {'2': 82.5, '12': 195.3}"
    )
    debrum_integrado: Optional[DebrumIntegradoCalculo] = Field(
        default=None,
        description="DEPRECATED: primeiro debrum da lista debruns_integrados (mantido por retrocompatibilidade)"
    )
    debruns_integrados: List[DebrumIntegradoCalculo] = Field(
        default_factory=list,
        description="Detalhes operacionais de todos os debruns integrados (mesmo tecido), em ordem de exibição"
    )
    paginas_excluidas_lista: List[int] = Field(
        default_factory=list,
        description="Páginas originais removidas pelo usuário antes do cálculo"
    )
    paginas_originais_mantidas: List[int] = Field(
        default_factory=list,
        description="Páginas originais mantidas no PDF efetivo salvo"
    )
    total_paginas_original: Optional[int] = Field(
        default=None,
        description="Total de páginas do PDF antes da remoção"
    )


class RiscoCorteCreate(BaseModel):
    """Model para criação de novo cálculo de risco de corte"""
    nome_arquivo: str = Field(..., min_length=1, max_length=255, description="Nome do arquivo PDF original")
    gramatura_metro: float = Field(default=0.0, ge=0, description="Gramatura do tecido em g/m")
    calculation_mode: CalculationMode = Field(default="weight", description="weight = Malha, length = Tecido")
    medidas_por_pagina: List[MedidaPagina] = Field(..., min_length=1, description="Lista de medidas extraídas de cada página")
    distribuicao_tamanhos: List[DistribuicaoTamanho] = Field(..., min_length=1, description="Distribuição agregada de tamanhos")
    pdf_base64: Optional[str] = Field(
        default=None,
        description="PDF original em base64 para consulta no histórico"
    )
    
    @validator('distribuicao_tamanhos')
    def validar_soma_percentuais(cls, v):
        """Valida se a soma dos percentuais é aproximadamente 100%"""
        total = sum(dist.percentual for dist in v)
        if abs(total - 100.0) > 0.1:  # Tolerância de 0.1% para erros de arredondamento
            raise ValueError(f'A soma dos percentuais deve ser 100%, mas é {total:.2f}%')
        return v
    
    @validator('medidas_por_pagina')
    def validar_consistencia_quantidades(cls, v, values):
        """Valida se as quantidades nas medidas batem com a distribuição (suporta multi-grade)"""
        if 'distribuicao_tamanhos' in values:
            # Somar quantidades por tamanho das páginas (usando grades se disponível)
            quantidades_paginas: Dict[str, int] = {}
            for medida in v:
                # Se tem grades, iterar sobre todas
                if medida.grades and len(medida.grades) > 0:
                    for grade in medida.grades:
                        tamanho = grade.tamanho
                        quantidade = grade.quantidade
                        quantidades_paginas[tamanho] = quantidades_paginas.get(tamanho, 0) + quantidade
                else:
                    # Fallback para T/P (retrocompatibilidade)
                    quantidades_paginas[medida.T] = quantidades_paginas.get(medida.T, 0) + medida.P
            
            # Comparar com distribuição
            quantidades_distribuicao = {dist.tamanho: dist.quantidade for dist in values['distribuicao_tamanhos']}
            
            if quantidades_paginas != quantidades_distribuicao:
                raise ValueError('As quantidades nas páginas não batem com a distribuição de tamanhos')
        
        return v


class RiscoCorteResponse(RiscoCorteCreate):
    """Model de resposta com dados calculados e metadados"""
    id: int = Field(..., description="ID único do registro")
    data_criacao: datetime = Field(default_factory=datetime.now, description="Data e hora da criação")
    largura_total_cm: float = Field(..., description="Largura total somada em cm")
    peso_total_kg: float = Field(..., description="Peso total em kg")
    quantidade_total_pecas: int = Field(..., description="Quantidade total de peças")
    peso_medio_gramas_peca: float = Field(..., description="Peso médio por peça em gramas")
    gramatura_por_tamanho: Dict[str, float] = Field(
        default_factory=dict,
        description="Gramatura real por tamanho em gramas/peça"
    )
    calculos_intermediarios: CalculoIntermediario = Field(..., description="Detalhes dos cálculos intermediários")
    
    # NOVO: Para facilitar distribuição
    resource_unit: Literal["kg", "m"] = Field(default="kg", description="Unidade de consumo do risco")
    average_unit: Literal["g/peca", "m/peca"] = Field(default="g/peca", description="Unidade da media por peca")
    average_piece_consumption: Optional[float] = Field(default=None, description="Media final neutra por peca")
    total_resource_consumption: Optional[float] = Field(default=None, description="Consumo total neutro")
    paginas_duplas: List[int] = Field(
        default_factory=list,
        description="Índices das páginas com 2 ou mais tamanhos riscados"
    )
    total_paginas: int = Field(
        default=0,
        description="Total de páginas no risco"
    )
    has_pdf: bool = Field(
        default=False,
        description="Indica se o PDF em base64 está armazenado"
    )
    
    class Config:
        from_attributes = True
        allow_population_by_field_name = True


class RiscoCorteListItem(BaseModel):
    """Model simplificado para listagem de riscos"""
    id: int
    nome_arquivo: str
    data_criacao: datetime
    gramatura_metro: float
    calculation_mode: CalculationMode = "weight"
    quantidade_total_pecas: int
    peso_medio_gramas_peca: float
    resource_unit: Literal["kg", "m"] = "kg"
    average_unit: Literal["g/peca", "m/peca"] = "g/peca"
    average_piece_consumption: Optional[float] = None
    total_paginas: int
    paginas_duplas: List[int] = Field(default_factory=list)
    has_pdf: bool = Field(
        default=False,
        description="Indica se o PDF em base64 está armazenado"
    )
    # Preenchidos quando o risco faz parte de um conjunto coordenado, para o
    # historico conseguir agrupar as referencias em vez de mostra-las soltas.
    risk_cut_set_id: Optional[int] = Field(
        default=None, description="ID do conjunto coordenado, se houver"
    )
    risk_cut_set_name: Optional[str] = Field(
        default=None, description="Nome do conjunto coordenado, se houver"
    )
    
    class Config:
        from_attributes = True
        allow_population_by_field_name = True


# ============================================
# MODELS PARA MÚLTIPLOS MODELOS POR PDF
# ============================================

class ModeloGrupo(BaseModel):
    """Representa um grupo de medidas de um mesmo modelo"""
    modelo_base: str = Field(..., description="Nome base do modelo (parte antes do ponto)")
    paginas: List[int] = Field(..., description="Lista de páginas que contêm este modelo")
    medidas: List[MedidaPagina] = Field(..., description="Medidas deste modelo")
    quantidade_paginas: int = Field(..., description="Quantidade de páginas do modelo")


class RiscoCorteMultiplosRequest(BaseModel):
    """Request para calcular peso médio de múltiplos modelos em um único PDF"""
    nome_arquivo: str = Field(..., min_length=1, max_length=255, description="Nome do arquivo PDF original")
    gramatura_metro: float = Field(default=0.0, ge=0, description="Gramatura do tecido em g/m")
    calculation_mode: CalculationMode = Field(default="weight", description="weight = Malha, length = Tecido")
    modelos: List[ModeloGrupo] = Field(..., min_length=1, description="Lista de grupos de modelos com suas medidas")
    
    @validator('modelos')
    def validar_modelos_unicos(cls, v):
        """Valida que não há modelos duplicados"""
        modelos_base = [m.modelo_base for m in v]
        if len(modelos_base) != len(set(modelos_base)):
            raise ValueError('Modelos duplicados encontrados')
        return v


class RiscoCorteMultiplosItem(BaseModel):
    """Resultado do cálculo de um modelo individual"""
    modelo_base: str = Field(..., description="Nome base do modelo")
    nome_arquivo_completo: str = Field(..., description="Nome do arquivo com identificador do modelo")
    id: int = Field(..., description="ID do registro salvo")
    peso_medio_gramas_peca: float = Field(..., description="Peso médio por peça em gramas")
    quantidade_total_pecas: int = Field(..., description="Quantidade total de peças")
    calculation_mode: CalculationMode = "weight"
    resource_unit: Literal["kg", "m"] = "kg"
    average_unit: Literal["g/peca", "m/peca"] = "g/peca"
    average_piece_consumption: Optional[float] = None
    quantidade_paginas: int = Field(..., description="Quantidade de páginas usadas no cálculo")
    distribuicao_tamanhos: List[DistribuicaoTamanho] = Field(..., description="Distribuição de tamanhos")
    calculos_intermediarios: CalculoIntermediario = Field(..., description="Detalhes dos cálculos")


class RiscoCorteMultiplosResponse(BaseModel):
    """Response contendo resultados de múltiplos modelos calculados"""
    nome_arquivo_original: str = Field(..., description="Nome do arquivo PDF original")
    quantidade_modelos: int = Field(..., description="Quantidade de modelos processados")
    modelos_processados: List[str] = Field(..., description="Lista de nomes base dos modelos")
    resultados: List[RiscoCorteMultiplosItem] = Field(..., description="Resultados individuais por modelo")
    resumo: Dict[str, Any] = Field(default_factory=dict, description="Resumo geral do processamento")


# ============================================
# MODELS PARA CONJUNTO COORDENADO
# ============================================

class RiscoCorteConjuntoCreate(BaseModel):
    """Payload para agrupar N riscos ja calculados num conjunto coordenado."""
    nome: str = Field(..., min_length=1, description="Nome do conjunto coordenado")
    risk_cut_ids: List[int] = Field(
        ...,
        min_length=2,
        description="IDs dos riscos que dividem o mesmo tecido/malha (minimo 2)"
    )

    @validator('risk_cut_ids')
    def validar_ids_unicos(cls, v):
        if len(v) != len(set(v)):
            raise ValueError('Nao e possivel repetir o mesmo risco no conjunto')
        return v


class RiscoCorteConjuntoItem(BaseModel):
    """Uma referencia dentro do conjunto coordenado."""
    risk_cut_id: int = Field(..., description="ID do risco de corte")
    display_order: int = Field(..., ge=1, description="Ordem de exibicao no conjunto")
    nome_arquivo: str = Field(..., description="Nome do arquivo do risco")
    quantidade_total_pecas: int = Field(..., description="Total de pecas do risco")
    peso_medio_gramas_peca: float = Field(..., description="Media propria desta referencia")
    average_unit: Literal["g/peca", "m/peca"] = "g/peca"


class RiscoCorteConjuntoResponse(BaseModel):
    """Conjunto coordenado com suas referencias."""
    id: int = Field(..., description="ID do conjunto")
    nome: str = Field(..., description="Nome do conjunto")
    data_criacao: datetime = Field(..., description="Data de criacao")
    calculation_mode: CalculationMode = Field(
        default="weight",
        description="Modo compartilhado por todas as referencias do conjunto"
    )
    resource_unit: Literal["kg", "m"] = "kg"
    gramatura_metro: float = Field(
        default=0.0,
        description="Gramatura compartilhada (0 no modo length)"
    )
    quantidade_referencias: int = Field(..., description="Quantas referencias o conjunto tem")
    referencias: List[RiscoCorteConjuntoItem] = Field(
        default_factory=list,
        description="Referencias do conjunto, na ordem de exibicao"
    )
