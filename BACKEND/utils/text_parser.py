import re
from typing import Optional, Dict, Any, Tuple


class TextParser:
    """Parser para extrair dados estruturados de strings com padrões conhecidos"""
    
    @staticmethod
    def parse_ntp_values(ntp_string: str) -> Optional[Dict[str, str]]:
        """
        Parse da string NTP para extrair os 3 valores individuais.
        
        Formato esperado: "N T* P" onde:
        - N = Quantidade de itens no risco
        - T = Tamanho da peça riscada (ex: 2, 4, 6, P, M, G, GG)
        - P = Quantidade de peças
        
        Exemplo: "18 2* 2" -> N=18, T=2, P=2 (18 itens, tamanho 2, 2 peças)
        
        Retorna:
        {
            "N": "18",
            "T": "2",
            "P": "2"
        }
        
        Se não corresponder ao padrão, retorna None.
        """
        if not ntp_string or not isinstance(ntp_string, str):
            return None
        
        # Pattern que captura: N T* P
        # Aceita espaços variáveis e asterisco opcional
        ntp_pattern = r'(?P<N>\d+)\s+(?P<T>\d+)\*?\s*(?P<P>\d+)'
        
        match = re.search(ntp_pattern, ntp_string)
        
        if match:
            return {
                "N": match.group('N').strip(),
                "T": match.group('T').strip(),
                "P": match.group('P').strip()
            }
        
        return None
    
    @staticmethod
    def parse_ntp_distribuicao(ntp_string: str) -> Tuple[bool, Dict[str, int]]:
        """
        Parse da string NTP para identificar distribuição de tamanhos por chapa.
        Detecta se há múltiplos tamanhos na mesma página (distribuição dupla).
        
        Formatos esperados:
        - "NTP: 26 8*2" -> Um tamanho: {"8": 2}
        - "NTP: 27 2*1 6*2" -> Múltiplos tamanhos: {"2": 1, "6": 2}
        - "NTP: 30 4*3 10*1" -> Múltiplos tamanhos: {"4": 3, "10": 1}
        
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
        # Formato: TAMANHO*QUANTIDADE
        # Exemplos: "2*1", "6*2", "10*3"
        pattern = r'(\d+)\*\s*(\d+)'
        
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
            result = {
                "M": match.group('M').strip(),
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
