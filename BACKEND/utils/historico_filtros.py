"""Montagem de cláusulas WHERE para busca nos históricos (média, distribuição, debrum).

Todos os fragmentos são parametrizados (`?`); o termo de busca livre é escapado
para que `%` e `_` digitados pelo usuário sejam tratados como literais.
"""

from typing import List, Optional, Tuple

LIKE_ESCAPE_CHAR = "\\"


def escapar_like(termo: str) -> str:
    """Escapa curingas do LIKE para busca literal do que o usuário digitou."""
    return (
        termo.replace(LIKE_ESCAPE_CHAR, LIKE_ESCAPE_CHAR + LIKE_ESCAPE_CHAR)
        .replace("%", LIKE_ESCAPE_CHAR + "%")
        .replace("_", LIKE_ESCAPE_CHAR + "_")
    )


def clausulas_busca_historico(
    q: Optional[str],
    colunas_texto: List[str],
    coluna_data: str,
    data_inicio: Optional[str] = None,
    data_fim: Optional[str] = None,
) -> Tuple[List[str], list]:
    """Retorna (clauses, params) para texto livre + intervalo de datas.

    - `q`: aplicado com LIKE case-insensitive em todas as `colunas_texto` (OR).
    - `data_inicio`/`data_fim`: datas 'YYYY-MM-DD' inclusivas sobre `coluna_data`.
    """
    clauses: List[str] = []
    params: list = []

    termo = (q or "").strip()
    if termo and colunas_texto:
        like = f"%{escapar_like(termo)}%"
        ors = " OR ".join(
            f"{coluna} LIKE ? ESCAPE '{LIKE_ESCAPE_CHAR}' COLLATE NOCASE"
            for coluna in colunas_texto
        )
        clauses.append(f"({ors})")
        params.extend([like] * len(colunas_texto))

    if data_inicio:
        clauses.append(f"date({coluna_data}) >= date(?)")
        params.append(data_inicio)
    if data_fim:
        clauses.append(f"date({coluna_data}) <= date(?)")
        params.append(data_fim)

    return clauses, params
