import re
from typing import Optional, Dict, Any, Tuple, List


class GradeItem:
    """Representa um par Tamanho/Quantidade em um risco multi-grade"""
    
    def __init__(self, tamanho: str, quantidade: int):
        self.tamanho = tamanho  # T - pode ser numérico (2, 4, 6) ou alfabético (P, M, G)
        self.quantidade = quantidade  # P - quantidade de peças deste tamanho
    
    def to_dict(self) -> Dict[str, Any]:
        return {"tamanho": self.tamanho, "quantidade": self.quantidade}


class TextParser:
    """Parser para extrair dados estruturados de strings com padrões conhecidos"""
    
    # Pattern para capturar pares TAM*QTD (suporta tamanhos alfanuméricos como P, M, G, GG, 2, 4, 10)
    GRADE_PATTERN = re.compile(r'([\w]+)\*\s*(\d+)')
    
    # Pattern para extrair N (quantidade de itens no risco) - primeiro número isolado antes das grades
    N_PATTERN = re.compile(r'^(\d+)\s+')
    
    @staticmethod
    def parse_ntp_multi_grade(ntp_string: str) -> Optional[Dict[str, Any]]:
        """
        Parse da string NTP para extrair N e TODAS as grades (T*P) - Suporta multi-grade.
        
        Formato esperado: "N T1*P1 [T2*P2 ...]" onde:
        - N = Quantidade de itens no risco
        - T = Tamanho da peça (numérico: 2, 4, 6, 10 OU alfabético: P, M, G, GG)
        - P = Quantidade de peças deste tamanho
        
        Exemplos:
            "12 4* 1 10* 3" -> N=12, grades=[{T:4, P:1}, {T:10, P:3}], total_pecas=4
            "18 2* 2" -> N=18, grades=[{T:2, P:2}], total_pecas=2
            "15 P* 2 M* 3 G* 1" -> N=15, grades=[{T:P, P:2}, {T:M, P:3}, {T:G, P:1}]
        
        Retorna:
        {
            "N": 12,
            "grades": [{"tamanho": "4", "quantidade": 1}, {"tamanho": "10", "quantidade": 3}],
            "tem_multiplas_grades": True,
            "total_pecas": 4,
            "T": "4",  # Alias retrocompatível (primeiro item)
            "P": 1     # Alias retrocompatível (primeiro item)
        }
        
        Se não corresponder ao padrão, retorna None.
        """
        if not ntp_string or not isinstance(ntp_string, str):
            return None
        
        # Normalizar: remover espaços extras e prefixo "NTP:"
        clean = ntp_string.strip()
        if clean.upper().startswith('NTP:'):
            clean = clean[4:].strip()
        
        # 1. Extrair N (primeiro número antes das grades)
        n_match = TextParser.N_PATTERN.match(clean)
        if not n_match:
            return None
        
        n_value = int(n_match.group(1))
        
        # 2. Extrair TODAS as grades (pattern: TAM*QTD)
        grades_raw = TextParser.GRADE_PATTERN.findall(clean)
        
        if not grades_raw:
            return None
        
        # 3. Construir lista de grades
        grades = [
            {"tamanho": tam.strip(), "quantidade": int(qtd)}
            for tam, qtd in grades_raw
        ]
        
        # 4. Calcular total de peças (soma de todas as quantidades)
        total_pecas = sum(g["quantidade"] for g in grades)
        
        return {
            "N": str(n_value),  # String para compatibilidade
            "grades": grades,
            "tem_multiplas_grades": len(grades) > 1,
            "total_pecas": total_pecas,
            # Aliases para compatibilidade retroativa (primeiro item)
            "T": grades[0]["tamanho"] if grades else None,
            "P": str(grades[0]["quantidade"]) if grades else None,
        }
    
    @staticmethod
    def parse_ntp_values(ntp_string: str) -> Optional[Dict[str, str]]:
        """
        Parse da string NTP para extrair os valores (agora usa multi-grade internamente).
        
        RETROCOMPATÍVEL: Mantém assinatura original mas agora inclui 'grades' no retorno.
        
        Formato esperado: "N T1*P1 [T2*P2 ...]" onde:
        - N = Quantidade de itens no risco
        - T = Tamanho da peça riscada (ex: 2, 4, 6, P, M, G, GG)
        - P = Quantidade de peças
        
        Exemplo: "18 2* 2" -> N=18, T=2, P=2 (18 itens, tamanho 2, 2 peças)
        Exemplo Multi-Grade: "12 4* 1 10* 3" -> N=12, T=4, P=1, grades=[{4,1}, {10,3}]
        
        Retorna dict com N, T, P (strings) + grades (list) + total_pecas (int)
        Se não corresponder ao padrão, retorna None.
        """
        result = TextParser.parse_ntp_multi_grade(ntp_string)
        
        if not result:
            return None
        
        # Retornar no formato esperado (strings para N, T, P) + novos campos
        return {
            "N": result["N"],
            "T": result["T"],
            "P": result["P"],
            "grades": result["grades"],
            "tem_multiplas_grades": result["tem_multiplas_grades"],
            "total_pecas": result["total_pecas"]
        }
    
    @staticmethod
    def parse_ntp_distribuicao(ntp_string: str) -> Tuple[bool, Dict[str, int]]:
        """
        Parse da string NTP para identificar distribuição de tamanhos por chapa.
        Detecta se há múltiplos tamanhos na mesma página (distribuição dupla).
        
        Formatos esperados:
        - "NTP: 26 8*2" -> Um tamanho: {"8": 2}
        - "NTP: 27 2*1 6*2" -> Múltiplos tamanhos: {"2": 1, "6": 2}
        - "NTP: 30 4*3 10*1" -> Múltiplos tamanhos: {"4": 3, "10": 1}
        - "NTP: 15 P*2 M*3 G*1" -> Tamanhos alfabéticos: {"P": 2, "M": 3, "G": 1}
        
        Args:
            ntp_string: String NTP completa extraída do PDF
        
        Returns:
            Tuple (tem_distribuicao_dupla, tamanhos_dict)
            - tem_distribuicao_dupla: True se tem 2+ tamanhos na mesma página
            - tamanhos_dict: Dicionário {tamanho: quantidade_por_chapa}
        
        Exemplos:
            "NTP: 26 8*2" -> (False, {"8": 2})
            "NTP: 27 2*1 6*2" -> (True, {"2": 1, "6": 2})
        """
        if not ntp_string or not isinstance(ntp_string, str):
            return False, {}
        
        # Remove "NTP:" prefix se existir
        ntp_clean = re.sub(r'^NTP:\s*', '', ntp_string, flags=re.IGNORECASE).strip()
        
        # Pattern para capturar pares de tamanho*quantidade
        # Formato: TAMANHO*QUANTIDADE (suporta alfanuméricos como P, M, G, GG)
        # Exemplos: "2*1", "6*2", "10*3", "P*2", "GG*1"
        pattern = r'([\w]+)\*\s*(\d+)'
        
        matches = re.findall(pattern, ntp_clean)
        
        if not matches:
            return False, {}
        
        # Construir dicionário de tamanhos
        tamanhos_dict = {}
        for tamanho, quantidade in matches:
            tamanhos_dict[tamanho.strip()] = int(quantidade.strip())
        
        # Tem distribuição dupla se encontrou 2 ou mais pares
        tem_distribuicao_dupla = len(tamanhos_dict) >= 2
        
        return tem_distribuicao_dupla, tamanhos_dict
    
    @staticmethod
    def parse_codigo_line(text: str) -> Optional[Dict[str, Any]]:
        """
        Parse de uma linha de código com formato:
        M: {codigo} L:{comprimento} A:{largura} NTP: {N T* P}
        
        Legenda:
        - M = Código/Modelo
        - L = Comprimento do risco (cm)
        - A = Largura do risco (cm)
        - NTP:
          * N = Quantidade de itens no risco
          * T = Tamanho da peça riscada
          * P = Quantidade de peças
        
        Exemplo:
        "M: B62969BER.R01 L:133.48 A:155.00 NTP: 18 2* 2"
        
        Retorna:
        {
            "M": "B62969BER.R01",
            "COMPRIMENTO": "133.48",
            "LARGURA": "155.00",
            "NTP": "18 2* 2",
            "N": "18",
            "T": "2",
            "P": "2",
            "raw": "M: B62969BER.R01 L:133.48 A:155.00 NTP: 18 2* 2"
        }
        
        Se não corresponder ao padrão, retorna None.
        """
        if not text or not isinstance(text, str):
            return None
        
        # Pattern flexível que captura:
        # M: {qualquer coisa} L:{numero} A:{numero} NTP: {resto}
        pattern = r'M:\s*(?P<M>[^\s]+)\s+L:\s*(?P<L>[\d.]+)\s+A:\s*(?P<A>[\d.]+)\s+NTP:\s*(?P<NTP>.+)'
        
        match = re.search(pattern, text, re.IGNORECASE)
        
        if match:
            ntp_raw = match.group('NTP').strip()
            codigo_modelo = match.group('M').strip()
            result = {
                "M": codigo_modelo,
                "modelo_base": TextParser.extrair_nome_modelo_base(codigo_modelo),
                "COMPRIMENTO": match.group('L').strip(),
                "LARGURA": match.group('A').strip(),
                "NTP": ntp_raw,
                "raw": text.strip()
            }
            
            # Tentar parsear NTP para extrair N, T, P
            ntp_parsed = TextParser.parse_ntp_values(ntp_raw)
            if ntp_parsed:
                result.update(ntp_parsed)
            
            return result
        
        # Se não encontrar padrão, retorna None (indica que string não segue formato esperado)
        return None
    
    @staticmethod
    def parse_codigo_array(items: list) -> list:
        """
        Processa array de objetos com campo 'text' e adiciona campo 'parsed' se encontrar padrão.
        
        Args:
            items: lista de dicts com estrutura { page_number, text, has_content, used_fallback }
        
        Returns:
            lista com mesma estrutura + campo 'parsed' quando aplicável
        """
        result = []
        
        for item in items:
            parsed_item = item.copy()
            text = item.get('text', '')
            
            if text:
                parsed_data = TextParser.parse_codigo_line(text)
                if parsed_data:
                    parsed_item['parsed'] = parsed_data
                else:
                    # Não segue padrão esperado, mantém como texto simples
                    parsed_item['parsed'] = None
            else:
                parsed_item['parsed'] = None
            
            result.append(parsed_item)
        
        return result
    
    @staticmethod
    def validate_parsed_data(parsed: Dict[str, Any]) -> bool:
        """
        Valida se dados parseados têm estrutura completa esperada.
        
        Returns:
            True se todos os campos obrigatórios (M, COMPRIMENTO, LARGURA, N, T, P) estão presentes
        """
        if not parsed or not isinstance(parsed, dict):
            return False
        
        required_fields = ['M', 'COMPRIMENTO', 'LARGURA', 'N', 'T', 'P']
        return all(field in parsed for field in required_fields)

    @staticmethod
    def extrair_nome_modelo_base(codigo_modelo: str) -> str:
        """
        Extrai o nome base do modelo, considerando apenas a parte antes do ponto.
        
        Exemplos:
            "B62969BER.R06" -> "B62969BER"
            "B62969BER.R08" -> "B62969BER"
            "C12345XYZ.R01" -> "C12345XYZ"
            "MODELO_SEM_PONTO" -> "MODELO_SEM_PONTO"
        
        Args:
            codigo_modelo: Código completo do modelo (ex: B62969BER.R06)
        
        Returns:
            Nome base do modelo (parte antes do ponto)
        """
        if not codigo_modelo or not isinstance(codigo_modelo, str):
            return codigo_modelo or ""
        
        # Se tem ponto, pegar apenas a parte antes
        if '.' in codigo_modelo:
            return codigo_modelo.split('.')[0].strip()
        
        return codigo_modelo.strip()
    
    @staticmethod
    def parse_multiple_codigo_lines(text: str) -> list:
        """
        Parse de múltiplas linhas de código em um único bloco de texto.
        Útil quando uma página pode ter mais de um modelo/risco.
        
        Formato de cada linha:
        M: {codigo} L:{comprimento} A:{largura} NTP: {N T* P}
        
        Args:
            text: Texto completo que pode conter múltiplas linhas M:
        
        Returns:
            Lista de dicts parseados, cada um com M, COMPRIMENTO, LARGURA, NTP, N, T, P, modelo_base
        
        Exemplo:
            Input: "M: B62969BER.R06 L:140.17 A:155.00 NTP: 26 12* 2\\nM: B62969EBEREN.R01 L:29.18 A:85.50 NTP: 9 2* 3"
            Output: [
                {M: "B62969BER.R06", modelo_base: "B62969BER", ...},
                {M: "B62969EBEREN.R01", modelo_base: "B62969EBEREN", ...}
            ]
        """
        if not text or not isinstance(text, str):
            return []
        
        results = []
        
        # Pattern para encontrar TODAS as ocorrências de M: ... NTP: ...
        # Cada match é uma entrada completa
        pattern = r'M:\s*([^\s]+)\s+L:\s*([\d.]+)\s+A:\s*([\d.]+)\s+NTP:\s*(\d+\s+\d+\*?\s*\d+)'
        
        matches = re.finditer(pattern, text, re.IGNORECASE)
        
        for match in matches:
            codigo_completo = match.group(1).strip()
            comprimento = match.group(2).strip()
            largura = match.group(3).strip()
            ntp_raw = match.group(4).strip()
            
            result = {
                "M": codigo_completo,
                "modelo_base": TextParser.extrair_nome_modelo_base(codigo_completo),
                "COMPRIMENTO": comprimento,
                "LARGURA": largura,
                "NTP": ntp_raw,
                "raw": match.group(0).strip()
            }
            
            # Tentar parsear NTP para extrair N, T, P
            ntp_parsed = TextParser.parse_ntp_values(ntp_raw)
            if ntp_parsed:
                result.update(ntp_parsed)
            
            results.append(result)
        
        return results
    
    @staticmethod
    def agrupar_por_modelo_base(parsed_items: list) -> Dict[str, list]:
        """
        Agrupa itens parseados pelo modelo_base.
        
        Args:
            parsed_items: Lista de dicts com campo 'modelo_base'
        
        Returns:
            Dict onde chave é modelo_base e valor é lista de itens desse modelo
        
        Exemplo:
            Input: [
                {modelo_base: "B62969BER", pagina: 1, ...},
                {modelo_base: "B62969BER", pagina: 2, ...},
                {modelo_base: "C12345XYZ", pagina: 3, ...}
            ]
            Output: {
                "B62969BER": [{pagina: 1, ...}, {pagina: 2, ...}],
                "C12345XYZ": [{pagina: 3, ...}]
            }
        """
        agrupado: Dict[str, list] = {}
        
        for item in parsed_items:
            modelo_base = item.get('modelo_base', '')
            if not modelo_base:
                # Se não tem modelo_base, tentar extrair do M
                m = item.get('M', '')
                modelo_base = TextParser.extrair_nome_modelo_base(m) if m else 'DESCONHECIDO'
            
            if modelo_base not in agrupado:
                agrupado[modelo_base] = []
            
            agrupado[modelo_base].append(item)
        
        return agrupado
