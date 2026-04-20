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
    ModeloGrupo,
    RiscoCorteMultiplosRequest,
    RiscoCorteMultiplosItem,
    RiscoCorteMultiplosResponse
)
from repository.risk_cut_repository import RiskCutRepository, get_risk_cut_repository
from utils.text_parser import TextParser


class RiscoCorteService:
    """Serviço para processamento de riscos de corte e cálculo de peso médio"""

    def __init__(self, repository: Optional[RiskCutRepository] = None):
        """
        Inicializa o serviço

        Args:
            repository: Instância do repositório (se None, cria uma nova)
        """
        self.repository = repository or RiskCutRepository()
    
    def calcular_peso_medio(
        self,
        nome_arquivo: str,
        gramatura_metro: float,
        medidas_por_pagina: List[MedidaPagina],
        pdf_base64: Optional[str] = None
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
        if gramatura_metro <= 0:
            raise ValueError("Gramatura deve ser maior que zero")
        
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
        peso_total_kg = (comprimento_total_cm / 100) * gramatura_metro / 1000
        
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
        
        # 4. Calcular peso médio em gramas
        peso_medio_gramas = (peso_total_kg * 1000) / quantidade_total_pecas
        
        # 5. Arredondar para 2 casas decimais e adicionar 1g de segurança
        peso_medio_sem_seguranca = round(peso_medio_gramas, 2)
        peso_medio_final = int(peso_medio_sem_seguranca + 1)
        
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
            peso_medio_final=peso_medio_final
        )
        
        # 8. Criar objeto de request
        risco_create = RiscoCorteCreate(
            nome_arquivo=nome_arquivo,
            gramatura_metro=gramatura_metro,
            medidas_por_pagina=medidas_processadas,
            distribuicao_tamanhos=distribuicao,
            pdf_base64=pdf_base64
        )
        
        # 9. Salvar no banco de dados
        risco_response = self.repository.criar(risco_create, calculos)
        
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
    
    def buscar_historico(self, limite: int = 100, offset: int = 0):
        """
        Busca histórico de riscos de corte calculados
        
        Args:
            limite: Número máximo de registros
            offset: Offset para paginação
        
        Returns:
            Lista de RiscoCorteListItem
        """
        return self.repository.listar_todos(limite, offset)
    
    def buscar_por_id(self, risco_id: int):
        """
        Busca um risco de corte específico por ID
        
        Args:
            risco_id: ID do risco
        
        Returns:
            RiscoCorteResponse ou None
        """
        return self.repository.buscar_por_id(risco_id)
    
    def deletar(self, risco_id: int) -> bool:
        """
        Deleta um risco de corte
        
        Args:
            risco_id: ID do risco
        
        Returns:
            True se deletado com sucesso
        """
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
        gramaturas_por_modelo: Optional[Dict[str, float]] = None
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

        # Validações
        if gramatura_metro <= 0:
            raise ValueError("Gramatura deve ser maior que zero")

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
                    pdf_base64=pdf_modelo
                )

                # Criar item de resultado
                resultado_item = RiscoCorteMultiplosItem(
                    modelo_base=modelo_grupo.modelo_base,
                    nome_arquivo_completo=nome_arquivo_modelo,
                    id=risco_response.id,
                    peso_medio_gramas_peca=risco_response.peso_medio_gramas_peca,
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


def get_risco_corte_service(repository=Depends(get_risk_cut_repository)) -> RiscoCorteService:
    """Dependency provider para RiscoCorteService"""
    return RiscoCorteService(repository=repository)
