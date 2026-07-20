"""Testes da montagem de filtros de busca dos históricos.

Run: pytest test_historico_filtros.py -v
"""

from utils.historico_filtros import clausulas_busca_historico, escapar_like


class TestEscaparLike:
    def test_escapa_curingas(self):
        assert escapar_like("50%_a\\b") == "50\\%\\_a\\\\b"

    def test_texto_comum_intacto(self):
        assert escapar_like("B62969BER") == "B62969BER"


class TestClausulasBusca:
    def test_sem_filtros_retorna_vazio(self):
        clauses, params = clausulas_busca_historico(
            None, colunas_texto=["file_name"], coluna_data="created_at"
        )
        assert clauses == []
        assert params == []

    def test_q_em_branco_e_ignorado(self):
        clauses, params = clausulas_busca_historico(
            "   ", colunas_texto=["file_name"], coluna_data="created_at"
        )
        assert clauses == []
        assert params == []

    def test_q_gera_or_por_coluna(self):
        clauses, params = clausulas_busca_historico(
            "azul", colunas_texto=["a", "b"], coluna_data="created_at"
        )
        assert len(clauses) == 1
        assert "a LIKE ?" in clauses[0] and "b LIKE ?" in clauses[0]
        assert "COLLATE NOCASE" in clauses[0]
        assert params == ["%azul%", "%azul%"]

    def test_datas_inclusivas(self):
        clauses, params = clausulas_busca_historico(
            None,
            colunas_texto=["x"],
            coluna_data="created_at",
            data_inicio="2026-07-01",
            data_fim="2026-07-19",
        )
        assert clauses == [
            "date(created_at) >= date(?)",
            "date(created_at) <= date(?)",
        ]
        assert params == ["2026-07-01", "2026-07-19"]

    def test_q_com_curinga_e_escapado(self):
        _, params = clausulas_busca_historico(
            "100%", colunas_texto=["x"], coluna_data="c"
        )
        assert params == ["%100\\%%"]
