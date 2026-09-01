"""Testes da media reconstruida ao reler o risco pelo repositorio.

A Distribuicao le o risco por RiskCutRepository.buscar_por_id (e nao pelo
RiscoCorteService), entao a media devolvida aqui precisa bater com a do modulo
de Calculo Medio nos dois modos: peso (Malha/Debrum) e comprimento (Tecido/Vies).

Run: pytest test_risk_cut_repository_media.py -v
"""

import sqlite3
from pathlib import Path

import pytest

from models.debrum import DebrumRunCreate
from models.risco_corte import (
    CalculoIntermediario,
    DistribuicaoTamanho,
    MedidaPagina,
    RiscoCorteCreate,
)
from repository.debrum_repository import DebrumRepository, _arredondar_decimal
from repository.risk_cut_repository import (
    DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
    RiskCutRepository,
)


def _criar_banco(db_path) -> None:
    schema_path = Path(__file__).resolve().parent / "database" / "schema.sql"
    with sqlite3.connect(db_path) as conn:
        conn.executescript(schema_path.read_text(encoding="utf-8"))
        conn.commit()


@pytest.fixture()
def db_path(tmp_path):
    caminho = tmp_path / "database.db"
    _criar_banco(caminho)
    return str(caminho)


def _salvar_risco(
    repo: RiskCutRepository,
    *,
    calculation_mode: str,
    gramatura_metro: float,
    media_sem_margem: float,
    media_final: float,
) -> int:
    medidas = [
        MedidaPagina(
            pagina=1,
            M="MOD-1",
            COMPRIMENTO=100.0,
            LARGURA=1.5,
            N=1,
            T="4",
            P=1558,
            comprimento_arredondado=104,
        )
    ]
    calculos = CalculoIntermediario(
        largura_total_cm=1475.0,
        peso_total_kg=14.75,
        quantidade_total_pecas=1558,
        peso_medio_sem_seguranca=media_sem_margem,
        peso_medio_final=media_final,
        calculation_mode=calculation_mode,
        resource_unit="m" if calculation_mode == "length" else "kg",
        average_unit="m/peca" if calculation_mode == "length" else "g/peca",
        average_piece_consumption=media_final,
        total_resource_consumption=14.75,
        margem_final_por_peca=0.01 if calculation_mode == "length" else 1.0,
    )
    risco = RiscoCorteCreate(
        nome_arquivo="64724",
        gramatura_metro=gramatura_metro,
        calculation_mode=calculation_mode,
        largura_total_cm=1475.0,
        peso_total_kg=14.75,
        quantidade_total_pecas=1558,
        peso_medio_gramas_peca=media_final,
        medidas_por_pagina=medidas,
        distribuicao_tamanhos=[
            DistribuicaoTamanho(tamanho="4", quantidade=1558, percentual=100.0)
        ],
        calculos_intermediarios=calculos,
        paginas_duplas=[],
        total_paginas=1,
    )
    return repo.criar(risco, calculos).id


def _vies(risk_cut_id: int, pecas_por_placa: int, **overrides) -> DebrumRunCreate:
    """Vies do calculo medio. A metragem por peca e derivada (2 m / pecas por placa)
    e o proprio DebrumRepository a recalcula, entao aqui basta o rendimento."""
    campos = dict(
        tipo_debrum="vies",
        altura_placa_m=1.15,
        altura_placa_real_m=1.15,
        largura_vies_m=0.037,
        largura_placa_m=2.0,
        comprimento_vies_peca_m=0.88,
        total_pecas=None,
        risk_cut_id=risk_cut_id,
        source_context=DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
        tiras_por_placa=31,
        pecas_por_tira=2,
        pecas_por_placa=pecas_por_placa,
        metragem_total_vies_m=53.0,
        metragem_por_peca_vies_m=_arredondar_decimal(2.0 / pecas_por_placa, 4),
    )
    campos.update(overrides)
    return DebrumRunCreate(**campos)


class TestMediaTecidoComVies:
    """Regressao: o Vies entra em METROS, sem a formula de gramas inteiras."""

    def test_media_soma_metragem_do_vies_sem_arredondar_para_inteiro(self, db_path):
        repo = RiskCutRepository(db_path=db_path)
        debrum_repo = DebrumRepository(db_path)
        risk_cut_id = _salvar_risco(
            repo,
            calculation_mode="length",
            gramatura_metro=0.0,
            media_sem_margem=0.9466,
            media_final=0.9889,
        )
        # metragem por peca = 2 m / pecas por placa = 2 / 62 = 0,0323
        debrum_repo.criar(_vies(risk_cut_id, pecas_por_placa=62))

        lido = repo.buscar_por_id(risk_cut_id)

        # 0,9466 + 0,01 (margem) + 0,0323 (vies) — e nao int(0,9466 + 1) = 2
        assert lido.peso_medio_gramas_peca == pytest.approx(0.9889)
        assert lido.calculos_intermediarios.peso_debrum_g_peca == pytest.approx(0.0323)
        assert lido.calculos_intermediarios.peso_roupa_g_peca is None

    def test_media_soma_todos_os_vies_da_peca(self, db_path):
        repo = RiskCutRepository(db_path=db_path)
        debrum_repo = DebrumRepository(db_path)
        risk_cut_id = _salvar_risco(
            repo,
            calculation_mode="length",
            gramatura_metro=0.0,
            media_sem_margem=0.9466,
            media_final=1.0363,
        )
        # Tres vies na mesma peca (decote costas, decote frente, alcas/cavas):
        # 2/62 + 2/124 + 2/64 = 0,0323 + 0,0161 + 0,0313 = 0,0797
        for ordem, pecas_por_placa in enumerate([62, 124, 64]):
            debrum_repo.criar(
                _vies(
                    risk_cut_id,
                    pecas_por_placa=pecas_por_placa,
                    label=f"Vies {ordem + 1}",
                    display_order=ordem,
                )
            )

        lido = repo.buscar_por_id(risk_cut_id)

        assert lido.calculos_intermediarios.peso_debrum_g_peca == pytest.approx(0.0797)
        assert lido.peso_medio_gramas_peca == pytest.approx(1.0363)

    def test_risco_tecido_sem_vies_mantem_media_salva(self, db_path):
        repo = RiskCutRepository(db_path=db_path)
        risk_cut_id = _salvar_risco(
            repo,
            calculation_mode="length",
            gramatura_metro=0.0,
            media_sem_margem=0.9466,
            media_final=0.9566,
        )

        lido = repo.buscar_por_id(risk_cut_id)

        assert lido.peso_medio_gramas_peca == pytest.approx(0.9566)
        assert lido.calculos_intermediarios.peso_debrum_g_peca == 0.0


class TestMediaMalhaComDebrum:
    """O caminho de peso nao muda: gramas inteiras, um debrum, arredondamento unico."""

    def test_debrum_de_peso_continua_somando_em_gramas_inteiras(self, db_path):
        repo = RiskCutRepository(db_path=db_path)
        debrum_repo = DebrumRepository(db_path)
        risk_cut_id = _salvar_risco(
            repo,
            calculation_mode="weight",
            gramatura_metro=300.0,
            media_sem_margem=144.2,
            media_final=149.0,
        )
        debrum_repo.criar(
            DebrumRunCreate(
                tipo_debrum="aberto",
                altura_placa_m=1.15,
                altura_placa_real_m=1.35,
                largura_vies_m=0.032,
                largura_placa_m=1.65,
                comprimento_vies_peca_m=0.50,
                total_pecas=None,
                gramatura_linear_g_m=300,
                gramatura_vies_g_m2=300,
                risk_cut_id=risk_cut_id,
                source_context=DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
                tiras_por_placa=35,
                pecas_por_tira=3,
                pecas_por_placa=105,
                peso_placa_real_g=405,
                peso_unitario_tecnico_g=3.86,
            )
        )

        lido = repo.buscar_por_id(risk_cut_id)

        # int(144,2 + 1) = 145, + int(round(3,86)) = 4  ->  149 g/peca
        assert lido.peso_medio_gramas_peca == 149
        assert lido.calculos_intermediarios.peso_roupa_g_peca == 145
        assert lido.calculos_intermediarios.peso_debrum_g_peca == pytest.approx(3.86)
