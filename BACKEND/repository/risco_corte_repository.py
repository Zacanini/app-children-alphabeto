"""
Repositorio para gerenciamento de Riscos de Corte
Implementa padrao Repository para isolamento da camada de dados
"""

import sqlite3
import json
from typing import List, Optional
from datetime import datetime
from pathlib import Path

from models.risco_corte import (
    RiscoCorteCreate, 
    RiscoCorteResponse, 
    RiscoCorteListItem,
    MedidaPagina,
    DistribuicaoTamanho,
    CalculoIntermediario
)
from utils.paths import get_database_path


class RiscoCorteRepository:
    """Repositorio para operacoes CRUD de Riscos de Corte"""
    
    def __init__(self, db_path: str = None):
        """
        Inicializa o repositorio
        
        Args:
            db_path: Caminho para o arquivo SQLite (usa padrao se None)
        """
        self.db_path = db_path or get_database_path()
        self._criar_tabela()
    
    def _get_connection(self) -> sqlite3.Connection:
        """Cria conexão com o banco de dados"""
        conn = sqlite3.Connection(self.db_path)
        conn.row_factory = sqlite3.Row  # Permite acessar colunas por nome
        return conn
    
    def _criar_tabela(self):
        """Cria a tabela de riscos_corte se não existir"""
        with self._get_connection() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS riscos_corte (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    nome_arquivo TEXT NOT NULL,
                    gramatura_metro REAL NOT NULL,
                    data_criacao TEXT NOT NULL,
                    largura_total_cm REAL NOT NULL,
                    peso_total_kg REAL NOT NULL,
                    quantidade_total_pecas INTEGER NOT NULL,
                    peso_medio_gramas_peca INTEGER NOT NULL,
                    medidas_por_pagina TEXT NOT NULL,
                    distribuicao_tamanhos TEXT NOT NULL,
                    calculos_intermediarios TEXT NOT NULL,
                    pdf_base64 TEXT,
                    UNIQUE(nome_arquivo, gramatura_metro, data_criacao)
                )
            """)
            
            # Criar índice para melhorar performance de busca
            conn.execute("""
                CREATE INDEX IF NOT EXISTS idx_riscos_corte_data 
                ON riscos_corte(data_criacao DESC)
            """)

            # Garantir coluna pdf_base64 em bases já existentes
            columns = {row[1] for row in conn.execute("PRAGMA table_info(riscos_corte)").fetchall()}
            if "pdf_base64" not in columns:
                conn.execute("ALTER TABLE riscos_corte ADD COLUMN pdf_base64 TEXT")
            
            conn.commit()
    
    def criar(self, risco: RiscoCorteCreate, calculos: CalculoIntermediario) -> RiscoCorteResponse:
        """
        Cria um novo risco de corte
        
        Args:
            risco: Dados do risco a ser criado
            calculos: Informações dos cálculos intermediários
        
        Returns:
            RiscoCorteResponse com o risco criado
        """
        agora = datetime.now().isoformat()
        
        # Serializar listas para JSON
        medidas_json = json.dumps([m.dict() for m in risco.medidas_por_pagina])
        distribuicao_json = json.dumps([d.dict() for d in risco.distribuicao_tamanhos])
        calculos_json = json.dumps(calculos.dict())
        
        with self._get_connection() as conn:
            cursor = conn.execute("""
                INSERT INTO riscos_corte (
                    nome_arquivo, gramatura_metro, data_criacao,
                    largura_total_cm, peso_total_kg, quantidade_total_pecas,
                    peso_medio_gramas_peca, medidas_por_pagina,
                    distribuicao_tamanhos, calculos_intermediarios,
                    pdf_base64
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                risco.nome_arquivo,
                risco.gramatura_metro,
                agora,
                calculos.largura_total_cm,
                calculos.peso_total_kg,
                calculos.quantidade_total_pecas,
                calculos.peso_medio_final,
                medidas_json,
                distribuicao_json,
                calculos_json,
                risco.pdf_base64
            ))
            conn.commit()
            risco_id = cursor.lastrowid
        
        if risco_id is None:
            raise RuntimeError("Falha ao obter ID do registro inserido")
            
        resultado = self.buscar_por_id(risco_id)
        if not resultado:
            raise RuntimeError(f"Falha ao buscar risco recém-criado com ID {risco_id}")
        return resultado
    
    def buscar_por_id(self, risco_id: int) -> Optional[RiscoCorteResponse]:
        """
        Busca um risco de corte por ID
        
        Args:
            risco_id: ID do risco
        
        Returns:
            RiscoCorteResponse ou None se não encontrado
        """
        with self._get_connection() as conn:
            row = conn.execute(
                "SELECT * FROM riscos_corte WHERE id = ?",
                (risco_id,)
            ).fetchone()
        
        if not row:
            return None
        
        return self._row_to_response(row)
    
    def listar_todos(self, limite: int = 100, offset: int = 0) -> List[RiscoCorteListItem]:
        """
        Lista todos os riscos de corte (simplificado para listagem)
        
        Args:
            limite: Número máximo de registros
            offset: Offset para paginação
        
        Returns:
            Lista de RiscoCorteListItem
        """
        with self._get_connection() as conn:
            rows = conn.execute("""
                  SELECT id, nome_arquivo, data_criacao, gramatura_metro,
                      quantidade_total_pecas, peso_medio_gramas_peca,
                      medidas_por_pagina,
                      CASE WHEN pdf_base64 IS NOT NULL AND pdf_base64 != '' THEN 1 ELSE 0 END AS has_pdf
                FROM riscos_corte
                ORDER BY data_criacao DESC
                LIMIT ? OFFSET ?
            """, (limite, offset)).fetchall()
        
        return [self._row_to_list_item(row) for row in rows]
    
    def deletar(self, risco_id: int) -> bool:
        """
        Deleta um risco de corte
        
        Args:
            risco_id: ID do risco a deletar
        
        Returns:
            True se deletado, False se não encontrado
        """
        with self._get_connection() as conn:
            cursor = conn.execute(
                "DELETE FROM riscos_corte WHERE id = ?",
                (risco_id,)
            )
            conn.commit()
            return cursor.rowcount > 0
    
    def contar_total(self) -> int:
        """
        Conta o total de riscos de corte
        
        Returns:
            Número total de registros
        """
        with self._get_connection() as conn:
            row = conn.execute("SELECT COUNT(*) as total FROM riscos_corte").fetchone()
            return row['total']
    
    def _row_to_response(self, row: sqlite3.Row) -> RiscoCorteResponse:
        """Converte um registro do banco para RiscoCorteResponse"""
        
        # Desserializar JSON
        medidas = [MedidaPagina(**m) for m in json.loads(row['medidas_por_pagina'])]
        distribuicao = [DistribuicaoTamanho(**d) for d in json.loads(row['distribuicao_tamanhos'])]
        calculos = CalculoIntermediario(**json.loads(row['calculos_intermediarios']))
        
        # NOVO: Identificar páginas duplas
        paginas_duplas = [m.pagina for m in medidas if m.tem_distribuicao_dupla]
        total_paginas = len(medidas)
        
        return RiscoCorteResponse(
            id=row['id'],
            nome_arquivo=row['nome_arquivo'],
            gramatura_metro=row['gramatura_metro'],
            data_criacao=datetime.fromisoformat(row['data_criacao']),
            largura_total_cm=row['largura_total_cm'],
            peso_total_kg=row['peso_total_kg'],
            quantidade_total_pecas=row['quantidade_total_pecas'],
            peso_medio_gramas_peca=row['peso_medio_gramas_peca'],
            gramatura_por_tamanho=calculos.gramatura_por_tamanho or {},
            medidas_por_pagina=medidas,
            distribuicao_tamanhos=distribuicao,
            calculos_intermediarios=calculos,
            paginas_duplas=paginas_duplas,
            total_paginas=total_paginas,
            pdf_base64=row['pdf_base64'],
            has_pdf=bool(row['pdf_base64'])
        )
    
    def _row_to_list_item(self, row: sqlite3.Row) -> RiscoCorteListItem:
        """Converte um registro do banco para RiscoCorteListItem (versão simplificada)"""
        
        # Desserializar medidas para calcular total_paginas e paginas_duplas
        medidas = [MedidaPagina(**m) for m in json.loads(row['medidas_por_pagina'])]
        paginas_duplas = [m.pagina for m in medidas if m.tem_distribuicao_dupla]
        total_paginas = len(medidas)
        
        return RiscoCorteListItem(
            id=row['id'],
            nome_arquivo=row['nome_arquivo'],
            data_criacao=datetime.fromisoformat(row['data_criacao']),
            gramatura_metro=row['gramatura_metro'],
            quantidade_total_pecas=row['quantidade_total_pecas'],
            peso_medio_gramas_peca=row['peso_medio_gramas_peca'],
            total_paginas=total_paginas,
            paginas_duplas=paginas_duplas,
            has_pdf=bool(row['has_pdf']) if 'has_pdf' in row.keys() else (
                bool(row['pdf_base64']) if 'pdf_base64' in row.keys() else False
            )
        )

    def buscar_pdf_por_id(self, risco_id: int) -> Optional[str]:
        """Retorna somente o PDF em base64 de um risco"""
        with self._get_connection() as conn:
            row = conn.execute(
                "SELECT pdf_base64 FROM riscos_corte WHERE id = ?",
                (risco_id,)
            ).fetchone()
        if not row:
            return None
        return row['pdf_base64']


def get_risco_corte_repository() -> RiscoCorteRepository:
    """Dependency provider para RiscoCorteRepository"""
    return RiscoCorteRepository()
