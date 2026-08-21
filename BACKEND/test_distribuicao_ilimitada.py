"""Testes do modo "producao a vontade" (distribuicao sem limite de material).

Run: pytest test_distribuicao_ilimitada.py -v
"""

import asyncio
from datetime import datetime

import pytest
from pydantic import ValidationError

from models.distribuicao import DistribuicaoItemRequest, DistribuicaoRequest
from models.risco_corte import (
    CalculoIntermediario,
    DistribuicaoTamanho,
    MedidaPagina,
    RiscoCorteResponse,
)
from services.distribuicao_service import DistribuicaoService


DEMANDA = {"2": 30, "4": 40, "6": 20}


def _medida(pagina: int, tamanho: str, quantidade: int) -> MedidaPagina:
    return MedidaPagina(
        pagina=pagina,
        M=f"MOD.{pagina:03d}",
        modelo_base="MOD",
        COMPRIMENTO=100,
        LARGURA=150,
        N=quantidade,
        grades=[{"tamanho": tamanho, "quantidade": quantidade}],
        T=tamanho,
        P=quantidade,
    )


def _risco(calculation_mode: str = "weight") -> RiscoCorteResponse:
    medidas = [
        _medida(1, "2", 2),
        _medida(2, "4", 2),
        _medida(3, "6", 1),
    ]
    total_pecas = sum(m.P for m in medidas)
    gramatura_metro = 0.0 if calculation_mode == "length" else 200.0
    peso_medio = 0.5 if calculation_mode == "length" else 120.0

    return RiscoCorteResponse(
        id=1,
        nome_arquivo="risco.pdf",
        gramatura_metro=gramatura_metro,
        calculation_mode=calculation_mode,
        medidas_por_pagina=medidas,
        distribuicao_tamanhos=[
            DistribuicaoTamanho(tamanho="2", quantidade=2, percentual=40.0),
            DistribuicaoTamanho(tamanho="4", quantidade=2, percentual=40.0),
            DistribuicaoTamanho(tamanho="6", quantidade=1, percentual=20.0),
        ],
        data_criacao=datetime.now(),
        largura_total_cm=309.0,
        peso_total_kg=0.618,
        quantidade_total_pecas=total_pecas,
        peso_medio_gramas_peca=peso_medio,
        calculos_intermediarios=CalculoIntermediario(
            largura_total_cm=309.0,
            peso_total_kg=0.618,
            quantidade_total_pecas=total_pecas,
            peso_medio_sem_seguranca=peso_medio,
            peso_medio_final=peso_medio,
            calculation_mode=calculation_mode,
        ),
    )


class FakeRiskCutRepository:
    def __init__(self, risco: RiscoCorteResponse) -> None:
        self.risco = risco

    def buscar_por_id(self, risco_id: int):
        return self.risco if risco_id == self.risco.id else None


def _calcular(request: DistribuicaoRequest, calculation_mode: str = "weight"):
    service = DistribuicaoService(repository=FakeRiskCutRepository(_risco(calculation_mode)))
    return asyncio.run(service.calcular_distribuicao(request))


class TestValidacaoDoRequest:
    def test_sem_kg_e_sem_flag_e_rejeitado(self):
        with pytest.raises(ValidationError):
            DistribuicaoRequest(risco_corte_id=1, demanda_tamanhos=DEMANDA)

    def test_ilimitado_com_redistribuicao_de_sobra_e_rejeitado(self):
        """Nao existe sobra para redistribuir quando nao havia limite."""
        with pytest.raises(ValidationError):
            DistribuicaoRequest(
                risco_corte_id=1,
                recurso_ilimitado=True,
                demanda_tamanhos=DEMANDA,
                incluir_redistribuicao_sobra=True,
            )

    def test_ilimitado_dispensa_kg(self):
        request = DistribuicaoRequest(
            risco_corte_id=1, recurso_ilimitado=True, demanda_tamanhos=DEMANDA
        )

        assert request.kg_disponivel is None

    def test_item_multi_cor_sem_kg_e_sem_flag_e_rejeitado(self):
        with pytest.raises(ValidationError):
            DistribuicaoItemRequest(nome="cor 1", demanda_tamanhos=DEMANDA)


class TestDistribuicaoIlimitada:
    def test_publica_campos_de_limite_zerados(self):
        resultado = _calcular(
            DistribuicaoRequest(
                risco_corte_id=1, recurso_ilimitado=True, demanda_tamanhos=DEMANDA
            )
        )

        assert resultado.recurso_ilimitado is True
        # O 1e9 do motor nao pode vazar para nenhum campo publicado.
        assert resultado.kg_disponivel_inicial == 0.0
        assert resultado.kg_ajustado == 0.0
        assert resultado.perda_tecido == 0.0
        assert resultado.kg_sobrando == 0.0
        assert resultado.pecas_possiveis_media is None
        assert resultado.kg_gasto > 0
        assert resultado.has_surplus_variant is False

    def test_produz_a_grade_completa(self):
        resultado = _calcular(
            DistribuicaoRequest(
                risco_corte_id=1, recurso_ilimitado=True, demanda_tamanhos=DEMANDA
            )
        )

        assert resultado.viavel is True
        assert sum(resultado.distribuicao_final.values()) == sum(DEMANDA.values())

    def test_variante_base_carrega_a_flag(self):
        resultado = _calcular(
            DistribuicaoRequest(
                risco_corte_id=1, recurso_ilimitado=True, demanda_tamanhos=DEMANDA
            )
        )

        assert len(resultado.variantes) == 1
        assert resultado.variantes[0].recurso_ilimitado is True
        assert resultado.variantes[0].kg_disponivel_inicial == 0.0

    def test_modo_comprimento_tambem_funciona(self):
        resultado = _calcular(
            DistribuicaoRequest(
                risco_corte_id=1, recurso_ilimitado=True, demanda_tamanhos=DEMANDA
            ),
            calculation_mode="length",
        )

        assert resultado.recurso_ilimitado is True
        assert resultado.resource_unit == "m"
        assert resultado.kg_sobrando == 0.0
        assert resultado.kg_gasto > 0


class TestParidadeComModoLimitado:
    """Sem limite deve dar o MESMO plano que um limite folgado — so muda o que e publicado."""

    def test_consumo_e_producao_identicos(self):
        ilimitado = _calcular(
            DistribuicaoRequest(
                risco_corte_id=1, recurso_ilimitado=True, demanda_tamanhos=DEMANDA
            )
        )
        limitado_folgado = _calcular(
            DistribuicaoRequest(
                risco_corte_id=1, kg_disponivel=10_000.0, demanda_tamanhos=DEMANDA
            )
        )

        assert ilimitado.kg_gasto == limitado_folgado.kg_gasto
        assert ilimitado.producao_plano_corte == limitado_folgado.producao_plano_corte
        assert ilimitado.distribuicao_final == limitado_folgado.distribuicao_final
        assert ilimitado.total_chapas == limitado_folgado.total_chapas

    def test_modo_limitado_continua_publicando_sobra_e_disponivel(self):
        """Guarda contra o modo de sempre ser contaminado pela feature nova."""
        resultado = _calcular(
            DistribuicaoRequest(
                risco_corte_id=1, kg_disponivel=10_000.0, demanda_tamanhos=DEMANDA
            )
        )

        assert resultado.recurso_ilimitado is False
        assert resultado.kg_disponivel_inicial == 10_000.0
        assert resultado.kg_ajustado == 10_000.0
        assert resultado.kg_sobrando > 0
        assert resultado.pecas_possiveis_media is not None


class TestPersistenciaIlimitada:
    """Round-trip da flag e do aproveitamento NULL nos montadores do historico."""

    def _repo(self, tmp_path):
        import sqlite3
        from pathlib import Path

        from repository.distribution_run_repository import DistributionRunRepository

        db_path = tmp_path / "database.db"
        schema = Path(__file__).resolve().parent / "database" / "schema.sql"
        with sqlite3.connect(db_path) as conn:
            conn.executescript(schema.read_text(encoding="utf-8"))
            conn.execute(
                """
                INSERT INTO risk_cut (
                    id, file_name, fabric_weight_gm2, total_length_cm, total_weight_kg,
                    total_pieces, average_piece_weight_g, calculation_mode, created_at
                ) VALUES (1, 'risco.pdf', 200, 309, 0.618, 5, 120, 'weight', ?)
                """,
                (datetime.now().isoformat(),),
            )
            conn.commit()
        return DistributionRunRepository(str(db_path)), db_path

    def _dados(self, recurso_ilimitado: bool):
        from models.distribuicao_historico import DistribuicaoHistoricoCreate

        return DistribuicaoHistoricoCreate(
            risco_corte_id=1,
            nome_arquivo_risco="risco.pdf",
            kg_disponivel_inicial=0.0 if recurso_ilimitado else 100.0,
            perda_tecido=0.0,
            kg_ajustado=0.0 if recurso_ilimitado else 100.0,
            kg_gasto=12.5,
            kg_sobrando=0.0 if recurso_ilimitado else 87.5,
            total_chapas=5,
            viabilidade=True,
            percentual_utilizacao=None if recurso_ilimitado else 12.5,
            recurso_ilimitado=recurso_ilimitado,
            demanda_tamanhos=DEMANDA,
            producao_tamanhos=DEMANDA,
            producao_plano_corte_tamanhos=DEMANDA,
            riscos_detalhados=[],
        )

    def test_round_trip_da_flag_e_do_percentual_nulo(self, tmp_path):
        repo, _ = self._repo(tmp_path)

        criado = repo.criar(self._dados(recurso_ilimitado=True))
        detalhe = repo.buscar_por_id(criado.id)
        listagem = repo.listar()

        assert detalhe is not None
        assert detalhe.recurso_ilimitado is True
        assert detalhe.percentual_utilizacao is None
        assert listagem[0].recurso_ilimitado is True
        assert listagem[0].percentual_utilizacao is None
        # O consumo real continua gravado: e o que os relatorios somam.
        assert detalhe.kg_gasto == pytest.approx(12.5)

    def test_modo_limitado_continua_com_percentual(self, tmp_path):
        repo, _ = self._repo(tmp_path)

        criado = repo.criar(self._dados(recurso_ilimitado=False))
        detalhe = repo.buscar_por_id(criado.id)

        assert detalhe is not None
        assert detalhe.recurso_ilimitado is False
        assert detalhe.percentual_utilizacao == pytest.approx(12.5)

    def test_migracao_da_coluna_e_idempotente(self, tmp_path):
        """distribution_run_variant e criada com CREATE TABLE IF NOT EXISTS:
        a coluna nova so chega em banco existente pelo ALTER dedicado."""
        import sqlite3

        from repository.distribution_run_repository import DistributionRunRepository

        repo, db_path = self._repo(tmp_path)

        with sqlite3.connect(db_path) as conn:
            for tabela in ("distribution_run", "distribution_run_variant"):
                colunas = {row[1] for row in conn.execute(f"PRAGMA table_info({tabela})")}
                assert "unlimited_resource" in colunas, tabela

        # Reabrir nao pode falhar por tentar adicionar a coluna de novo.
        DistributionRunRepository(str(db_path))
        DistributionRunRepository(str(db_path))


class TestControllerIlimitado:
    """O controller valida kg antes do service — e era ai que o modo a vontade
    quebrava com 500 (`'<=' not supported between NoneType and int`), porque os
    testes acima chamam o service direto e pulam essa camada."""

    def _service(self, calculation_mode: str = "weight") -> DistribuicaoService:
        return DistribuicaoService(repository=FakeRiskCutRepository(_risco(calculation_mode)))

    def test_calcular_multiplas_aceita_item_sem_kg(self):
        from controllers.distribuicao_controller import calcular_distribuicao_multiplas
        from models.distribuicao import DistribuicaoMultiplaRequest

        request = DistribuicaoMultiplaRequest(
            risco_corte_id=1,
            distribuicoes=[
                DistribuicaoItemRequest(
                    nome="cor a vontade",
                    recurso_ilimitado=True,
                    demanda_tamanhos=DEMANDA,
                )
            ],
        )

        resposta = asyncio.run(
            calcular_distribuicao_multiplas(
                request=request,
                current_user=None,
                distribuicao_service=self._service(),
            )
        )

        assert resposta.quantidade == 1
        assert resposta.resultados[0].resultado.recurso_ilimitado is True

    def test_calcular_multiplas_mistura_os_dois_modos(self):
        """Uma cor limitada e outra a vontade na mesma operacao."""
        from controllers.distribuicao_controller import calcular_distribuicao_multiplas
        from models.distribuicao import DistribuicaoMultiplaRequest

        request = DistribuicaoMultiplaRequest(
            risco_corte_id=1,
            distribuicoes=[
                DistribuicaoItemRequest(
                    nome="limitada", kg_disponivel=10_000.0, demanda_tamanhos=DEMANDA
                ),
                DistribuicaoItemRequest(
                    nome="a vontade", recurso_ilimitado=True, demanda_tamanhos=DEMANDA
                ),
            ],
        )

        resposta = asyncio.run(
            calcular_distribuicao_multiplas(
                request=request,
                current_user=None,
                distribuicao_service=self._service(),
            )
        )

        limitada, a_vontade = (item.resultado for item in resposta.resultados)
        assert limitada.recurso_ilimitado is False
        assert limitada.kg_sobrando > 0
        assert a_vontade.recurso_ilimitado is True
        assert a_vontade.kg_sobrando == 0.0

    def test_calcular_multiplas_com_sobra_global_e_item_a_vontade(self):
        """A flag de sobra e global; sem o `and not recurso_ilimitado` no service
        o item a vontade seria rejeitado e derrubaria a operacao inteira."""
        from controllers.distribuicao_controller import calcular_distribuicao_multiplas
        from models.distribuicao import DistribuicaoMultiplaRequest

        request = DistribuicaoMultiplaRequest(
            risco_corte_id=1,
            incluir_redistribuicao_sobra=True,
            distribuicoes=[
                DistribuicaoItemRequest(
                    nome="a vontade", recurso_ilimitado=True, demanda_tamanhos=DEMANDA
                ),
            ],
        )

        resposta = asyncio.run(
            calcular_distribuicao_multiplas(
                request=request,
                current_user=None,
                distribuicao_service=self._service(),
            )
        )

        assert resposta.resultados[0].resultado.has_surplus_variant is False

    def test_calcular_multiplas_ainda_rejeita_limitada_sem_kg_valido(self):
        """A protecao do modo de sempre continua valendo."""
        from fastapi import HTTPException

        from controllers.distribuicao_controller import calcular_distribuicao_multiplas
        from models.distribuicao import DistribuicaoMultiplaRequest

        request = DistribuicaoMultiplaRequest(
            risco_corte_id=1,
            distribuicoes=[
                DistribuicaoItemRequest(
                    nome="limitada", kg_disponivel=50.0, demanda_tamanhos=DEMANDA
                )
            ],
        )
        # Simula o valor chegando zerado depois da validacao do modelo.
        request.distribuicoes[0].kg_disponivel = 0

        with pytest.raises(HTTPException) as erro:
            asyncio.run(
                calcular_distribuicao_multiplas(
                    request=request,
                    current_user=None,
                    distribuicao_service=self._service(),
                )
            )

        assert erro.value.status_code == 400

    def test_calcular_simples_aceita_sem_kg(self):
        from controllers.distribuicao_controller import calcular_distribuicao

        resultado = asyncio.run(
            calcular_distribuicao(
                request=DistribuicaoRequest(
                    risco_corte_id=1, recurso_ilimitado=True, demanda_tamanhos=DEMANDA
                ),
                current_user=None,
                distribuicao_service=self._service(),
            )
        )

        assert resultado.recurso_ilimitado is True
