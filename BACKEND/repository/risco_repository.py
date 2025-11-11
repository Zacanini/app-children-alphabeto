"""
Repositório para gerenciamento de Riscos
Implementa padrão Repository para isolamento da camada de dados
"""

import sqlite3
import json
import uuid
from typing import List, Optional, Dict, Any
from datetime import datetime
from pathlib import Path

from models.risco import RiscoCreate, RiscoResponse, RiscoUpdate, StatusRisco, GradeTamanho


class RiscoRepository:
    """Repositório para operações CRUD de Riscos"""
    
    def __init__(self, db_path: str = "database.db"):
        """
        Inicializa o repositório
        
        Args:
            db_path: Caminho para o arquivo SQLite
        """
        self.db_path = db_path
        self._criar_tabela()
    
    def _get_connection(self) -> sqlite3.Connection:
        """Cria conexão com o banco de dados"""
        conn = sqlite3.Connection(self.db_path)
        conn.row_factory = sqlite3.Row  # Permite acessar colunas por nome
        return conn
    
    def _criar_tabela(self):
        """Cria a tabela de riscos se não existir"""
        with self._get_connection() as conn:
            conn.execute("""
                CREATE TABLE IF NOT EXISTS riscos (
                    id TEXT PRIMARY KEY,
                    nome_modelo TEXT NOT NULL,
                    estimativa_consumo_cm REAL NOT NULL,
                    consumo_validado_cm REAL,
                    consumo_final_cm REAL,
                    unidade_consumo TEXT DEFAULT 'cm',
                    gramatura_tecido REAL,
                    grade_tamanhos TEXT NOT NULL,
                    status TEXT DEFAULT 'estimativa',
                    observacoes TEXT,
                    criado_em TEXT NOT NULL,
                    atualizado_em TEXT NOT NULL
                )
            """)
            conn.commit()
    
    def criar(self, risco: RiscoCreate) -> RiscoResponse:
        """
        Cria um novo risco
        
        Args:
            risco: Dados do risco a ser criado
        
        Returns:
            RiscoResponse com o risco criado
        """
        risco_id = str(uuid.uuid4())
        agora = datetime.now().isoformat()
        
        # Serializar grade de tamanhos para JSON
        grade_json = json.dumps([g.dict() for g in risco.grade_tamanhos])
        
        with self._get_connection() as conn:
            conn.execute("""
                INSERT INTO riscos (
                    id, nome_modelo, estimativa_consumo_cm, consumo_validado_cm,
                    consumo_final_cm, unidade_consumo, gramatura_tecido, grade_tamanhos,
                    status, observacoes, criado_em, atualizado_em
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """, (
                risco_id,
                risco.nome_modelo,
                risco.estimativa_consumo_cm,
                risco.consumo_validado_cm,
                risco.consumo_final_cm,
                risco.unidade_consumo,
                risco.gramatura_tecido,
                grade_json,
                StatusRisco.ESTIMATIVA.value,
                risco.observacoes,
                agora,
                agora
            ))
            conn.commit()
        
        return self.buscar_por_id(risco_id)
    
    def buscar_por_id(self, risco_id: str) -> Optional[RiscoResponse]:
        """
        Busca um risco por ID
        
        Args:
            risco_id: ID do risco
        
        Returns:
            RiscoResponse ou None se não encontrado
        """
        with self._get_connection() as conn:
            cursor = conn.execute("""
                SELECT * FROM riscos WHERE id = ?
            """, (risco_id,))
            
            row = cursor.fetchone()
            
            if not row:
                return None
            
            return self._row_to_response(row)
    
    def listar_todos(self, limite: int = 100, offset: int = 0) -> List[RiscoResponse]:
        """
        Lista todos os riscos com paginação
        
        Args:
            limite: Número máximo de registros
            offset: Deslocamento para paginação
        
        Returns:
            Lista de RiscoResponse
        """
        with self._get_connection() as conn:
            cursor = conn.execute("""
                SELECT * FROM riscos 
                ORDER BY criado_em DESC
                LIMIT ? OFFSET ?
            """, (limite, offset))
            
            rows = cursor.fetchall()
            return [self._row_to_response(row) for row in rows]
    
    def atualizar(self, risco_id: str, risco_update: RiscoUpdate) -> Optional[RiscoResponse]:
        """
        Atualiza um risco existente
        
        Args:
            risco_id: ID do risco
            risco_update: Dados a serem atualizados
        
        Returns:
            RiscoResponse atualizado ou None se não encontrado
        """
        # Buscar risco atual
        risco_atual = self.buscar_por_id(risco_id)
        if not risco_atual:
            return None
        
        # Preparar dados para atualização
        updates = []
        params = []
        
        if risco_update.nome_modelo is not None:
            updates.append("nome_modelo = ?")
            params.append(risco_update.nome_modelo)
        
        if risco_update.consumo_validado_cm is not None:
            updates.append("consumo_validado_cm = ?")
            params.append(risco_update.consumo_validado_cm)
        
        if risco_update.consumo_final_cm is not None:
            updates.append("consumo_final_cm = ?")
            params.append(risco_update.consumo_final_cm)
        
        if risco_update.gramatura_tecido is not None:
            updates.append("gramatura_tecido = ?")
            params.append(risco_update.gramatura_tecido)
        
        if risco_update.grade_tamanhos is not None:
            updates.append("grade_tamanhos = ?")
            grade_json = json.dumps([g.dict() for g in risco_update.grade_tamanhos])
            params.append(grade_json)
        
        if risco_update.status is not None:
            updates.append("status = ?")
            params.append(risco_update.status.value)
        
        if risco_update.observacoes is not None:
            updates.append("observacoes = ?")
            params.append(risco_update.observacoes)
        
        # Sempre atualizar data de modificação
        updates.append("atualizado_em = ?")
        params.append(datetime.now().isoformat())
        
        # Adicionar ID ao final dos parâmetros
        params.append(risco_id)
        
        with self._get_connection() as conn:
            conn.execute(f"""
                UPDATE riscos 
                SET {', '.join(updates)}
                WHERE id = ?
            """, params)
            conn.commit()
        
        return self.buscar_por_id(risco_id)
    
    def deletar(self, risco_id: str) -> bool:
        """
        Deleta um risco
        
        Args:
            risco_id: ID do risco
        
        Returns:
            True se deletado com sucesso, False se não encontrado
        """
        with self._get_connection() as conn:
            cursor = conn.execute("""
                DELETE FROM riscos WHERE id = ?
            """, (risco_id,))
            conn.commit()
            
            return cursor.rowcount > 0
    
    def _row_to_response(self, row: sqlite3.Row) -> RiscoResponse:
        """
        Converte uma linha do banco para RiscoResponse
        
        Args:
            row: Linha do SQLite
        
        Returns:
            RiscoResponse
        """
        # Deserializar grade de tamanhos
        grade_data = json.loads(row['grade_tamanhos'])
        grade_tamanhos = [GradeTamanho(**g) for g in grade_data]
        
        # Determinar consumo ativo (final > validado > estimativa)
        consumo_ativo = (
            row['consumo_final_cm'] or 
            row['consumo_validado_cm'] or 
            row['estimativa_consumo_cm']
        )
        
        return RiscoResponse(
            id=row['id'],
            nome_modelo=row['nome_modelo'],
            estimativa_consumo_cm=row['estimativa_consumo_cm'],
            consumo_validado_cm=row['consumo_validado_cm'],
            consumo_final_cm=row['consumo_final_cm'],
            consumo_ativo_cm=consumo_ativo,
            unidade_consumo=row['unidade_consumo'],
            gramatura_tecido=row['gramatura_tecido'],
            grade_tamanhos=grade_tamanhos,
            status=StatusRisco(row['status']),
            observacoes=row['observacoes'],
            criado_em=datetime.fromisoformat(row['criado_em']),
            atualizado_em=datetime.fromisoformat(row['atualizado_em'])
        )
    
    def buscar_por_nome(self, nome_modelo: str) -> List[RiscoResponse]:
        """
        Busca riscos por nome do modelo (busca parcial)
        
        Args:
            nome_modelo: Nome ou parte do nome do modelo
        
        Returns:
            Lista de RiscoResponse
        """
        with self._get_connection() as conn:
            cursor = conn.execute("""
                SELECT * FROM riscos 
                WHERE nome_modelo LIKE ?
                ORDER BY criado_em DESC
            """, (f"%{nome_modelo}%",))
            
            rows = cursor.fetchall()
            return [self._row_to_response(row) for row in rows]
