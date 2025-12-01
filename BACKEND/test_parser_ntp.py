"""
Script de teste para validar o parser NTP de distribuição dupla
Execute: python test_parser_ntp.py
"""

import sys
import re
from typing import Dict, Tuple


# Copiar a função diretamente para evitar imports complexos
def parse_ntp_distribuicao(ntp_string: str) -> Tuple[bool, Dict[str, int]]:
    """
    Parse da string NTP para identificar distribuição de tamanhos por chapa.
    """
    if not ntp_string or not isinstance(ntp_string, str):
        return False, {}
    
    # Remove "NTP:" prefix se existir
    ntp_clean = re.sub(r'^NTP:\s*', '', ntp_string, flags=re.IGNORECASE).strip()
    
    # Pattern para capturar pares de tamanho*quantidade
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


def testar_parse_ntp_distribuicao():
    """Testa diferentes formatos de NTP"""
    
    casos_teste = [
        # (input, esperado_tem_dupla, esperado_dict)
        ("NTP: 26 8*2", False, {"8": 2}),
        ("NTP: 27 2*1 6*2", True, {"2": 1, "6": 2}),
        ("NTP: 30 4*3 10*1", True, {"4": 3, "10": 1}),
        ("26 8*2", False, {"8": 2}),  # Sem "NTP:"
        ("2*1 6*2", True, {"2": 1, "6": 2}),  # Sem número inicial
        ("NTP: 28 2* 1 4* 2 6* 1", True, {"2": 1, "4": 2, "6": 1}),  # Com espaços extras
        ("", False, {}),  # String vazia
        (None, False, {}),  # None
        ("NTP: 25", False, {}),  # Sem asterisco
    ]
    
    print("=" * 70)
    print("TESTANDO PARSER NTP - DISTRIBUIÇÃO DUPLA")
    print("=" * 70)
    
    passou = 0
    falhou = 0
    
    for i, (input_str, esperado_dupla, esperado_dict) in enumerate(casos_teste, 1):
        print(f"\n[Teste {i}]")
        print(f"  Input: {repr(input_str)}")
        
        tem_dupla, tamanhos_dict = parse_ntp_distribuicao(input_str)
        
        print(f"  Resultado:")
        print(f"    - Distribuição Dupla: {tem_dupla}")
        print(f"    - Tamanhos: {tamanhos_dict}")
        
        print(f"  Esperado:")
        print(f"    - Distribuição Dupla: {esperado_dupla}")
        print(f"    - Tamanhos: {esperado_dict}")
        
        # Validar
        if tem_dupla == esperado_dupla and tamanhos_dict == esperado_dict:
            print("  ✅ PASSOU")
            passou += 1
        else:
            print("  ❌ FALHOU")
            falhou += 1
    
    print("\n" + "=" * 70)
    print(f"RESULTADO FINAL: {passou} passaram, {falhou} falharam")
    print("=" * 70)
    
    return falhou == 0


if __name__ == "__main__":
    sucesso = testar_parse_ntp_distribuicao()
    exit(0 if sucesso else 1)
