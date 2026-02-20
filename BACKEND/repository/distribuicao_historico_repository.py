"""
Repositorio para gerenciamento de Historico de Distribuicoes
Implementa padrao Repository para isolamento da camada de dados
"""

import sqlite3
import json
from typing import List, Optional
from datetime import datetime

from models.distribuicao_historico import (
    DistribuicaoHistoricoCreate,
    DistribuicaoHistoricoResponse,
    DistribuicaoHistoricoListItem,
    RiscoDetalhadoHistorico
)
from utils.paths import get_database_path


class DistribuicaoHistoricoRepository:
    """Repositorio para operacoes CRUD de Historico de Distribuicoes"""
    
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
        conn.row_factory = sqlite3.Row
        return conn
    
    def _criar_tabela(self):
        """Cria a tabela de distribuicao_historico se não existir"""
        with self._get_connection() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS distribuicao_historico (
                    id INTEGER PRIMARY KEY AUTOINCREMENT,
                    risco_corte_id INTEGER NOT NULL,
                    nome_arquivo_risco TEXT NOT NULL,
                    kg_disponivel_inicial REAL NOT NULL,
                    perda_tecido REAL NOT NULL,
                    kg_ajustado REAL NOT NULL,
                    kg_gasto REAL NOT NULL,
                    kg_sobrando REAL NOT NULL,
                    total_chapas INTEGER NOT NULL,
                    viabilidade INTEGER NOT NULL,
                    percentual_utilizacao REAL NOT NULL,
                    demanda_tamanhos TEXT NOT NULL,
                    producao_tamanhos TEXT NOT NULL,
                    riscos_detalhados TEXT NOT NULL,
                    data_criacao TEXT NOT NULL,
                    FOREIGN KEY (risco_corte_id) REFERENCES riscos_corte(id)
                )
            """)
            
            # Criar índices para melhorar performance
            conn.execute("""
                CREATE INDEX IF NOT EXISTS idx_distribuicao_historico_data 
                ON distribuicao_historico(data_criacao DESC)
            """)
            
            conn.execute("""
                CREATE INDEX IF NOT EXISTS idx_distribuicao_historico_risco 
                ON distribuicao_historico(risco_corte_id)
            """)
            
            conn.commit()
    
    def criar(self, dados: DistribuicaoHistoricoCreate) -> DistribuicaoHistoricoResponse:
        """
        Cria um novo registro de histórico de distribuição
        
        Args:
            dados: Dados da distribuição a ser salva
        
        Returns:
            DistribuicaoHistoricoResponse com o registro criado
        """
        agora = datetime.now().isoformat()
        
        # Serializar dicts/lists para JSON
        demanda_json = json.dumps(dados.demanda_tamanhos)
        producao_json = json.dumps(dados.producao_tamanhos)
        riscos_json = json.dumps([r.dict() for r in dados.riscos_detalhados])
        
        with self._get_connection() as conn:
            cursor = conn.execute("""
                INSERT INTO distribuicao_historico (
                    risco_corte_id, nome_arquivo_risco,
                    kg_disponivel_inicial, perda_tecido, kg_ajustado,
                    kg_gasto, kg_sobrando, total_chapas,
                    viabilidade, percentual_utilizacao,
                    demanda_tamanhos, producao_tamanhos, riscos_detalhados,
                    data_criacao
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                dados.risco_corte_id,
                dados.nome_arquivo_risco,
                dados.kg_disponivel_inicial,
                dados.perda_tecido,
                dados.kg_ajustado,
                dados.kg_gasto,
                dados.kg_sobrando,
                dados.total_chapas,
                1 if dados.viabilidade else 0,
                dados.percentual_utilizacao,
                demanda_json,
                producao_json,
                riscos_json,
                agora
            ))
            
            conn.commit()
            novo_id = cursor.lastrowid
        
        # Retornar o registro criado
        if novo_id is None:
            raise Exception("Falha ao inserir registro - ID não retornado")
        
        registro = self.buscar_por_id(novo_id)
        if registro is None:
            raise Exception(f"Falha ao recuperar registro recém-criado com ID {novo_id}")
        
        return registro
    
    def listar(self, limit: int = 100, offset: int = 0) -> List[DistribuicaoHistoricoListItem]:
        """
        Lista histórico de distribuições ordenado por data (mais recente primeiro)
        
        Args:
            limit: Quantidade máxima de registros
            offset: Offset para paginação
        
        Returns:
            Lista de DistribuicaoHistoricoListItem
        """
        with self._get_connection() as conn:
            rows = conn.execute("""
                SELECT 
                    id, risco_corte_id, nome_arquivo_risco,
                    kg_disponivel_inicial, kg_gasto, kg_sobrando,
                    total_chapas, viabilidade, percentual_utilizacao,
                    data_criacao
                FROM distribuicao_historico
                ORDER BY data_criacao DESC
                LIMIT ? OFFSET ?
            """, (limit, offset)).fetchall()
        
        return [
            DistribuicaoHistoricoListItem(
                id=row['id'],
                risco_corte_id=row['risco_corte_id'],
                nome_arquivo_risco=row['nome_arquivo_risco'],
                kg_disponivel_inicial=row['kg_disponivel_inicial'],
                kg_gasto=row['kg_gasto'],
                kg_sobrando=row['kg_sobrando'],
                total_chapas=row['total_chapas'],
                viabilidade=bool(row['viabilidade']),
                percentual_utilizacao=row['percentual_utilizacao'],
                data_criacao=datetime.fromisoformat(row['data_criacao'])
            )
            for row in rows
        ]
    
    def buscar_por_id(self, id: int) -> Optional[DistribuicaoHistoricoResponse]:
        """
        Busca um registro de histórico pelo ID
        
        Args:
            id: ID do registro
        
        Returns:
            DistribuicaoHistoricoResponse ou None se não encontrado
        """
        with self._get_connection() as conn:
            row = conn.execute("""
                SELECT * FROM distribuicao_historico WHERE id = ?
            """, (id,)).fetchone()
        
        if not row:
            return None
        
        # Deserializar JSON
        demanda = json.loads(row['demanda_tamanhos'])
        producao = json.loads(row['producao_tamanhos'])
        riscos_raw = json.loads(row['riscos_detalhados'])
        
        riscos = [RiscoDetalhadoHistorico(**r) for r in riscos_raw]
        
        return DistribuicaoHistoricoResponse(
            id=row['id'],
            risco_corte_id=row['risco_corte_id'],
            nome_arquivo_risco=row['nome_arquivo_risco'],
            kg_disponivel_inicial=row['kg_disponivel_inicial'],
            perda_tecido=row['perda_tecido'],
            kg_ajustado=row['kg_ajustado'],
            kg_gasto=row['kg_gasto'],
            kg_sobrando=row['kg_sobrando'],
            total_chapas=row['total_chapas'],
            viabilidade=bool(row['viabilidade']),
            percentual_utilizacao=row['percentual_utilizacao'],
            demanda_tamanhos=demanda,
            producao_tamanhos=producao,
            riscos_detalhados=riscos,
            data_criacao=datetime.fromisoformat(row['data_criacao'])
        )
    
    def deletar(self, id: int) -> bool:
        """
        Deleta um registro de histórico pelo ID
        
        Args:
            id: ID do registro a ser deletado
        
        Returns:
            True se deletado, False se não encontrado
        """
        with self._get_connection() as conn:
            cursor = conn.execute("""
                DELETE FROM distribuicao_historico WHERE id = ?
            """, (id,))
            conn.commit()
            
            return cursor.rowcount > 0
    
    def listar_por_risco(self, risco_corte_id: int) -> List[DistribuicaoHistoricoListItem]:
        """
        Lista histórico de distribuições de um risco específico
        
        Args:
            risco_corte_id: ID do risco de corte
        
        Returns:
            Lista de DistribuicaoHistoricoListItem
        """
        with self._get_connection() as conn:
            rows = conn.execute("""
                SELECT 
                    id, risco_corte_id, nome_arquivo_risco,
                    kg_disponivel_inicial, kg_gasto, kg_sobrando,
                    total_chapas, viabilidade, percentual_utilizacao,
                    data_criacao
                FROM distribuicao_historico
                WHERE risco_corte_id = ?
                ORDER BY data_criacao DESC
            """, (risco_corte_id,)).fetchall()
        
        return [
            DistribuicaoHistoricoListItem(
                id=row['id'],
                risco_corte_id=row['risco_corte_id'],
                nome_arquivo_risco=row['nome_arquivo_risco'],
                kg_disponivel_inicial=row['kg_disponivel_inicial'],
                kg_gasto=row['kg_gasto'],
                kg_sobrando=row['kg_sobrando'],
                total_chapas=row['total_chapas'],
                viabilidade=bool(row['viabilidade']),
                percentual_utilizacao=row['percentual_utilizacao'],
                data_criacao=datetime.fromisoformat(row['data_criacao'])
            )
            for row in rows
        ]


def get_distribuicao_historico_repository() -> DistribuicaoHistoricoRepository:
    """Dependency provider para DistribuicaoHistoricoRepository"""
    return DistribuicaoHistoricoRepository()
