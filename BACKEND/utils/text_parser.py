import re
from typing import Optional, Dict, Any


class TextParser:
    """Parser para extrair dados estruturados de strings com padrões conhecidos"""
    
    @staticmethod
    def parse_codigo_line(text: str) -> Optional[Dict[str, Any]]:
        """
        Parse de uma linha de código com formato:
        M: {codigo} L:{largura} A:{altura} NTP: {numeros}
        
        Exemplo:
        "M: B62969BER.R01 L:133.48 A:155.00 NTP: 39 2* 3"
        
        Retorna:
        {
            "M": "B62969BER.R01",
            "L": "133.48",
            "A": "155.00",
            "NTP": "39 2* 3",
            "raw": "M: B62969BER.R01 L:133.48 A:155.00 NTP: 39 2* 3"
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
            return {
                "M": match.group('M').strip(),
                "L": match.group('L').strip(),
                "A": match.group('A').strip(),
                "NTP": match.group('NTP').strip(),
                "raw": text.strip()
            }
        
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
            True se todos os campos obrigatórios (M, L, A, NTP) estão presentes
        """
        if not parsed or not isinstance(parsed, dict):
            return False
        
        required_fields = ['M', 'L', 'A', 'NTP']
        return all(field in parsed for field in required_fields)
