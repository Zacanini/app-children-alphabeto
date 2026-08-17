"""Testes unitários focados no cálculo médio com debrum integrado.

Run: pytest test_risco_corte_service.py -v
"""

import sqlite3
from datetime import datetime
from pathlib import Path

import pytest

from models.debrum import DebrumRunResponse
from models.risco_corte import (
    CalculoIntermediario,
    DebrumIntegradoConfig,
    MedidaPagina,
    ModeloGrupo,
    RiscoCorteCreate,
    RiscoCorteResponse,
)
from repository.debrum_repository import DebrumRepository
from repository.risk_cut_repository import RiskCutRepository
from services.risco_corte_service import (
    DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO,
    RiscoCorteService,
)


class FakeRiskCutRepository:
    """Repositório em memória suficiente para testar a lógica do serviço."""

    def __init__(self) -> None:
        self._next_id = 1
        self.last_risco: RiscoCorteCreate | None = None
        self.last_calculos: CalculoIntermediario | None = None
        self.deleted_ids: list[int] = []
        self.responses_by_id: dict[int, RiscoCorteResponse] = {}

    def criar(
        self,
        risco: RiscoCorteCreate,
        calculos: CalculoIntermediario,
    ) -> RiscoCorteResponse:
        risk_cut_id = self._next_id
        self._next_id += 1
        self.last_risco = risco
        self.last_calculos = calculos

        response = RiscoCorteResponse(
            id=risk_cut_id,
            nome_arquivo=risco.nome_arquivo,
            gramatura_metro=risco.gramatura_metro,
            calculation_mode=risco.calculation_mode,
            data_criacao=datetime.now(),
            largura_total_cm=calculos.largura_total_cm,
            peso_total_kg=calculos.peso_total_kg,
            quantidade_total_pecas=calculos.quantidade_total_pecas,
            peso_medio_gramas_peca=calculos.peso_medio_final,
            average_piece_consumption=calculos.average_piece_consumption,
            total_resource_consumption=calculos.total_resource_consumption,
            resource_unit=calculos.resource_unit or "kg",
            average_unit=calculos.average_unit or "g/peca",
            gramatura_por_tamanho=calculos.gramatura_por_tamanho,
            medidas_por_pagina=risco.medidas_por_pagina,
            distribuicao_tamanhos=risco.distribuicao_tamanhos,
            calculos_intermediarios=calculos,
            paginas_duplas=[],
            total_paginas=len(risco.medidas_por_pagina),
            pdf_base64=risco.pdf_base64,
            has_pdf=bool(risco.pdf_base64),
        )
        self.responses_by_id[risk_cut_id] = response
        return response

    def buscar_por_id(self, risk_cut_id: int) -> RiscoCorteResponse | None:
        return self.responses_by_id.get(risk_cut_id)

    def deletar(self, risk_cut_id: int) -> bool:
        self.deleted_ids.append(risk_cut_id)
        return True


class FakeDebrumRepository:
    def __init__(self) -> None:
        self._next_id = 1
        self.created_runs = []
        self.deleted_by_risk_cut: list[tuple[int, str | None]] = []
        self.runs_by_risk_cut: dict[tuple[int, str | None], list[DebrumRunResponse]] = {}

    def criar(self, dados):
        run_id = self._next_id
        self._next_id += 1
        self.created_runs.append(dados)
        response = DebrumRunResponse(
            id=run_id,
            tipo_debrum=dados.tipo_debrum or "aberto",
            altura_placa_m=dados.altura_placa_m,
            altura_placa_real_m=dados.altura_placa_real_m,
            largura_placa_m=dados.largura_placa_m,
            largura_vies_m=dados.largura_vies_m,
            comprimento_vies_peca_m=dados.comprimento_vies_peca_m,
            total_pecas=dados.total_pecas,
            gramatura_linear_g_m=dados.gramatura_linear_g_m,
            gramatura_vies_g_m2=dados.gramatura_vies_g_m2,
            tiras_por_placa=dados.tiras_por_placa,
            pecas_por_tira=dados.pecas_por_tira,
            pecas_por_placa=dados.pecas_por_placa,
            placas_necessarias=dados.placas_necessarias,
            placas_para_consumo=dados.placas_para_consumo,
            pecas_produzidas_exatas=dados.pecas_produzidas_exatas,
            pecas_produzidas_sugeridas=dados.pecas_produzidas_sugeridas,
            peso_placa_real_g=dados.peso_placa_real_g,
            peso_unitario_tecnico_g=dados.peso_unitario_tecnico_g,
            peso_total_placas_g=dados.peso_total_placas_g,
            gramatura_por_peca_g=dados.gramatura_por_peca_g,
            metragem_total_vies_m=dados.metragem_total_vies_m,
            metragem_por_peca_vies_m=dados.metragem_por_peca_vies_m,
            risk_cut_id=dados.risk_cut_id,
            distribution_run_id=dados.distribution_run_id,
            source_context=dados.source_context,
            observacoes=dados.observacoes,
            label=dados.label,
            display_order=dados.display_order,
            created_at=datetime.now().isoformat(),
        )
        self.runs_by_risk_cut.setdefault(
            (dados.risk_cut_id or 0, dados.source_context), []
        ).append(response)
        return response

    def buscar_por_risk_cut_id(
        self,
        risk_cut_id: int,
        source_context: str | None = None,
    ) -> DebrumRunResponse | None:
        runs = self.runs_by_risk_cut.get((risk_cut_id, source_context)) or []
        return runs[-1] if runs else None

    def listar_por_risk_cut_id(
        self,
        risk_cut_id: int,
        source_context: str | None = None,
    ) -> list[DebrumRunResponse]:
        runs = self.runs_by_risk_cut.get((risk_cut_id, source_context)) or []
        return sorted(runs, key=lambda r: (r.display_order, r.id))

    def deletar_por_risk_cut_id(self, risk_cut_id: int, source_context: str | None = None) -> int:
        self.deleted_by_risk_cut.append((risk_cut_id, source_context))
        return 1


def criar_medida(modelo_base: str, pagina: int = 1) -> MedidaPagina:
    return MedidaPagina(
        pagina=pagina,
        M=f"{modelo_base}.001",
        modelo_base=modelo_base,
        COMPRIMENTO=100,
        LARGURA=150,
        N=4,
        grades=[{"tamanho": "P", "quantidade": 4}],
        T="P",
        P=4,
    )


class TestRiscoCorteService:
    def test_calcula_breakdown_do_debrum_no_fluxo_simples(self):
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        resultado = service.calcular_peso_medio(
            nome_arquivo="risco.pdf",
            gramatura_metro=160,
            medidas_por_pagina=[criar_medida("BASE")],
            debrum_integrado=DebrumIntegradoConfig(
                largura_placa_m=1.6,
                largura_vies_m=0.03,
                comprimento_vies_peca_m=0.6,
            ),
        )

        assert resultado.calculos_intermediarios.peso_roupa_g_peca == 42
        assert resultado.calculos_intermediarios.peso_debrum_g_peca == pytest.approx(2.84)
        assert resultado.peso_medio_gramas_peca == 45
        assert resultado.calculos_intermediarios.debrum_integrado is not None
        assert resultado.calculos_intermediarios.debrum_integrado.altura_placa_real_m == pytest.approx(1.35)
        assert resultado.calculos_intermediarios.debrum_integrado.gramatura_linear_g_m == pytest.approx(160.0)
        # Regra da meia placa: lote pequeno fecha em 0,5 placa (antes: 1 inteira).
        assert resultado.calculos_intermediarios.debrum_integrado.placas_para_consumo == 0.5
        assert resultado.calculos_intermediarios.debrum_integrado.peso_placa_real_g == pytest.approx(216.0)
        assert resultado.calculos_intermediarios.debrum_integrado.peso_unitario_tecnico_g == pytest.approx(2.84)
        assert resultado.calculos_intermediarios.debrum_integrado.peso_total_placas_g == pytest.approx(108.0)
        assert resultado.calculos_intermediarios.debrum_integrado.gramatura_por_peca_g == pytest.approx(27.0)
        assert resultado.calculos_intermediarios.debrum_integrado.pecas_por_placa == 76
        assert resultado.calculos_intermediarios.debrum_integrado.debrum_run_id == 1
        assert len(debrum_repository.created_runs) == 1
        assert debrum_repository.created_runs[0].risk_cut_id == resultado.id
        assert debrum_repository.created_runs[0].source_context == DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO
        assert debrum_repository.created_runs[0].total_pecas is None
        assert debrum_repository.created_runs[0].placas_necessarias is None
        assert debrum_repository.created_runs[0].peso_total_placas_g is None
        assert debrum_repository.created_runs[0].gramatura_por_peca_g is None

    def test_calcula_debrum_por_modelo_quando_a_gramatura_muda(self):
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        resultado = service.calcular_peso_medio_multiplos_modelos(
            nome_arquivo="risco.pdf",
            gramatura_metro=160,
            modelos=[
                ModeloGrupo(
                    modelo_base="A",
                    paginas=[1],
                    medidas=[criar_medida("A", pagina=1)],
                    quantidade_paginas=1,
                ),
                ModeloGrupo(
                    modelo_base="B",
                    paginas=[2],
                    medidas=[criar_medida("B", pagina=2)],
                    quantidade_paginas=1,
                ),
            ],
            gramaturas_por_modelo={"A": 160, "B": 240},
            debrum_integrado=DebrumIntegradoConfig(
                largura_placa_m=1.6,
                largura_vies_m=0.03,
                comprimento_vies_peca_m=0.6,
            ),
        )

        resultados = {item.modelo_base: item for item in resultado.resultados}

        assert resultados["A"].calculos_intermediarios.peso_debrum_g_peca == pytest.approx(2.84)
        assert resultados["B"].calculos_intermediarios.peso_debrum_g_peca == pytest.approx(4.26)
        assert resultados["A"].peso_medio_gramas_peca == 45
        assert resultados["B"].peso_medio_gramas_peca == 66
        assert (
            resultados["B"].calculos_intermediarios.debrum_integrado.gramatura_linear_g_m
            == pytest.approx(240.0)
        )
        assert len(debrum_repository.created_runs) == 2
        assert {run.risk_cut_id for run in debrum_repository.created_runs} == {1, 2}

    def test_salva_multiplos_modelos_com_debrum_usando_repositorio_real(self, tmp_path):
        db_path = tmp_path / "database.db"
        schema_path = Path(__file__).resolve().parent / "database" / "schema.sql"
        with sqlite3.connect(db_path) as conn:
            conn.executescript(schema_path.read_text(encoding="utf-8"))

        service = RiscoCorteService(
            repository=RiskCutRepository(str(db_path)),
            debrum_repository=DebrumRepository(str(db_path)),
        )

        resultado = service.calcular_peso_medio_multiplos_modelos(
            nome_arquivo="risco.pdf",
            gramatura_metro=160,
            modelos=[
                ModeloGrupo(
                    modelo_base="A62969BER",
                    paginas=[1],
                    medidas=[criar_medida("A62969BER", pagina=1)],
                    quantidade_paginas=1,
                ),
                ModeloGrupo(
                    modelo_base="B62969BER",
                    paginas=[2],
                    medidas=[criar_medida("B62969BER", pagina=2)],
                    quantidade_paginas=1,
                ),
            ],
            gramaturas_por_modelo={"A62969BER": 160, "B62969BER": 240},
            debrum_integrado=DebrumIntegradoConfig(
                largura_placa_m=1.6,
                largura_vies_m=0.03,
                comprimento_vies_peca_m=0.6,
            ),
        )

        resultados = {item.modelo_base: item for item in resultado.resultados}
        assert resultados["A62969BER"].calculos_intermediarios.peso_debrum_g_peca == pytest.approx(2.84)
        assert resultados["B62969BER"].calculos_intermediarios.peso_debrum_g_peca == pytest.approx(4.26)
        assert resultados["B62969BER"].calculos_intermediarios.debrum_integrado is not None

    def test_deletar_limpa_apenas_debrum_integrado_do_risco(self):
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        deletado = service.deletar(42)

        assert deletado is True
        assert repository.deleted_ids == [42]
        assert debrum_repository.deleted_by_risk_cut == [
            (42, DEBRUM_SOURCE_CONTEXTO_CALCULO_MEDIO)
        ]

    def test_reidrata_breakdown_ao_buscar_risco_salvo_com_debrum_integrado(self):
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        risco_salvo = service.calcular_peso_medio(
            nome_arquivo="risco.pdf",
            gramatura_metro=160,
            medidas_por_pagina=[criar_medida("BASE")],
            debrum_integrado=DebrumIntegradoConfig(
                largura_placa_m=1.6,
                largura_vies_m=0.03,
                comprimento_vies_peca_m=0.6,
            ),
        )

        # Simula nova leitura do banco: remove o breakdown em memória e busca de novo via serviço.
        repository.responses_by_id[risco_salvo.id].calculos_intermediarios.peso_roupa_g_peca = None
        repository.responses_by_id[risco_salvo.id].calculos_intermediarios.peso_debrum_g_peca = 0.0
        repository.responses_by_id[risco_salvo.id].calculos_intermediarios.debrum_integrado = None

        resultado = service.buscar_por_id(risco_salvo.id)

        assert resultado is not None
        assert resultado.calculos_intermediarios.peso_roupa_g_peca == 42
        assert resultado.calculos_intermediarios.peso_debrum_g_peca == pytest.approx(2.84)
        assert resultado.calculos_intermediarios.debrum_integrado is not None
        assert resultado.calculos_intermediarios.debrum_integrado.debrum_run_id == 1
        assert resultado.calculos_intermediarios.debrum_integrado.gramatura_tecido_g_m == pytest.approx(160.0)
        assert resultado.calculos_intermediarios.debrum_integrado.placas_necessarias is None
        assert resultado.calculos_intermediarios.debrum_integrado.gramatura_por_peca_g is None

    def test_calcula_dois_debruns_com_round_da_soma(self):
        """Dois debruns: o acréscimo é round(p1+p2), não round(p1)+round(p2)."""
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        resultado = service.calcular_peso_medio(
            nome_arquivo="risco.pdf",
            gramatura_metro=160,
            medidas_por_pagina=[criar_medida("BASE")],
            debruns_integrados=[
                DebrumIntegradoConfig(
                    largura_placa_m=1.6,
                    largura_vies_m=0.05,
                    comprimento_vies_peca_m=0.55,
                    nome="gola",
                ),
                DebrumIntegradoConfig(
                    largura_placa_m=1.6,
                    largura_vies_m=0.05,
                    comprimento_vies_peca_m=0.55,
                ),
            ],
        )

        calculos = resultado.calculos_intermediarios
        # Cada debrum pesa 4,70g (216g de placa / 46 peças por placa).
        # Round da soma: round(4,70 + 4,70) = round(9,40) = +9g.
        # Se fosse soma dos rounds seria round(4,70)+round(4,70) = 5+5 = +10g.
        assert calculos.peso_debrum_g_peca == pytest.approx(9.4)
        assert calculos.peso_roupa_g_peca == 42
        assert resultado.peso_medio_gramas_peca == 51
        assert len(calculos.debruns_integrados) == 2
        assert calculos.debruns_integrados[0].nome == "gola"
        assert calculos.debruns_integrados[1].nome == "Debrum 2"
        assert calculos.debruns_integrados[0].display_order == 0
        assert calculos.debruns_integrados[1].display_order == 1
        assert calculos.debrum_integrado is calculos.debruns_integrados[0]
        # Persistência: um debrum_run por debrum, com label e ordem
        assert len(debrum_repository.created_runs) == 2
        assert debrum_repository.created_runs[0].label == "gola"
        assert debrum_repository.created_runs[1].label == "Debrum 2"
        assert debrum_repository.created_runs[0].display_order == 0
        assert debrum_repository.created_runs[1].display_order == 1
        assert calculos.debruns_integrados[0].debrum_run_id == 1
        assert calculos.debruns_integrados[1].debrum_run_id == 2

    def test_reidrata_dois_debruns_com_soma_e_ordem(self):
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        risco_salvo = service.calcular_peso_medio(
            nome_arquivo="risco.pdf",
            gramatura_metro=160,
            medidas_por_pagina=[criar_medida("BASE")],
            debruns_integrados=[
                DebrumIntegradoConfig(
                    largura_placa_m=1.6,
                    largura_vies_m=0.03,
                    comprimento_vies_peca_m=0.6,
                    nome="gola",
                ),
                DebrumIntegradoConfig(
                    largura_placa_m=1.6,
                    largura_vies_m=0.03,
                    comprimento_vies_peca_m=0.6,
                    nome="punho",
                ),
            ],
        )

        # Simula nova leitura do banco
        intermediarios = repository.responses_by_id[risco_salvo.id].calculos_intermediarios
        intermediarios.peso_roupa_g_peca = None
        intermediarios.peso_debrum_g_peca = 0.0
        intermediarios.debrum_integrado = None
        intermediarios.debruns_integrados = []

        resultado = service.buscar_por_id(risco_salvo.id)

        assert resultado is not None
        calculos = resultado.calculos_intermediarios
        assert calculos.peso_debrum_g_peca == pytest.approx(5.68)
        assert resultado.peso_medio_gramas_peca == 48
        assert [d.nome for d in calculos.debruns_integrados] == ["gola", "punho"]
        assert calculos.debrum_integrado is calculos.debruns_integrados[0]

    def test_request_legado_singular_continua_funcionando(self):
        """Risco antigo com 1 debrum (campo singular): comportamento idêntico ao anterior."""
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        resultado = service.calcular_peso_medio(
            nome_arquivo="risco.pdf",
            gramatura_metro=160,
            medidas_por_pagina=[criar_medida("BASE")],
            debrum_integrado=DebrumIntegradoConfig(
                largura_placa_m=1.6,
                largura_vies_m=0.03,
                comprimento_vies_peca_m=0.6,
            ),
        )

        assert resultado.peso_medio_gramas_peca == 45
        assert len(resultado.calculos_intermediarios.debruns_integrados) == 1
        assert resultado.calculos_intermediarios.debruns_integrados[0].nome == "Debrum 1"
        assert len(debrum_repository.created_runs) == 1

    def test_busca_risco_salvo_sem_debrum_mantem_breakdown_zerado(self):
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        risco_salvo = service.calcular_peso_medio(
            nome_arquivo="risco-sem-debrum.pdf",
            gramatura_metro=160,
            medidas_por_pagina=[criar_medida("BASE")],
        )

        repository.responses_by_id[risco_salvo.id].calculos_intermediarios.peso_roupa_g_peca = None
        repository.responses_by_id[risco_salvo.id].calculos_intermediarios.peso_debrum_g_peca = 999.0
        repository.responses_by_id[risco_salvo.id].calculos_intermediarios.debrum_integrado = None

        resultado = service.buscar_por_id(risco_salvo.id)

        assert resultado is not None
        assert resultado.calculos_intermediarios.peso_roupa_g_peca == risco_salvo.peso_medio_gramas_peca
        assert resultado.calculos_intermediarios.peso_debrum_g_peca == 0.0
        assert resultado.calculos_intermediarios.debrum_integrado is None


class TestRiscoCorteServiceVies:
    """Viés integrado ao cálculo médio em modo Tecido (comprimento)."""

    def _debrum_vies_config(self, **overrides) -> DebrumIntegradoConfig:
        campos = dict(
            tipo_debrum="vies",
            largura_placa_m=1.6,   # comprimento da placa enviesada
            largura_vies_m=0.03,
            comprimento_vies_peca_m=0.6,
        )
        campos.update(overrides)
        return DebrumIntegradoConfig(**campos)

    def test_length_com_vies_soma_metragem_na_media(self):
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        resultado = service.calcular_peso_medio(
            nome_arquivo="risco.pdf",
            gramatura_metro=0,
            medidas_por_pagina=[criar_medida("BASE")],
            calculation_mode="length",
            debrum_integrado=self._debrum_vies_config(),
        )

        calculos = resultado.calculos_intermediarios
        # 4 peças / 76 peças-por-placa = 0,0526 -> meia placa: fração <= 0,5 -> 0,5
        # metragem_total = 0,5 x 2 + 3 = 4m; por peça = 2/76 = 0,0263m (valor técnico)
        assert calculos.debrum_integrado.tipo_debrum == "vies"
        assert calculos.debrum_integrado.placas_para_consumo == 0.5
        assert calculos.debrum_integrado.pecas_por_placa == 76
        assert calculos.debrum_integrado.metragem_total_vies_m == pytest.approx(4.0)
        assert calculos.debrum_integrado.metragem_por_peca_vies_m == pytest.approx(0.0263, abs=1e-4)
        assert calculos.debrum_integrado.peso_unitario_tecnico_g is None
        assert calculos.debrum_integrado.gramatura_linear_g_m is None
        # média sem margem 0,2575 + margem 0,01 + viés 0,0263 = 0,2938
        assert calculos.peso_medio_sem_seguranca == pytest.approx(0.2575)
        assert calculos.peso_debrum_g_peca == pytest.approx(0.0263, abs=1e-4)
        assert calculos.peso_medio_final == pytest.approx(0.2938, abs=1e-4)
        assert resultado.peso_medio_gramas_peca == pytest.approx(0.2938, abs=1e-4)
        assert resultado.average_piece_consumption == pytest.approx(0.2938, abs=1e-4)
        # Persistência: metragem já salva definitiva (a por peça não depende do lote).
        assert len(debrum_repository.created_runs) == 1
        run_salvo = debrum_repository.created_runs[0]
        assert run_salvo.metragem_total_vies_m == pytest.approx(4.0)
        assert run_salvo.metragem_por_peca_vies_m == pytest.approx(0.0263, abs=1e-4)
        assert run_salvo.total_pecas is None
        assert run_salvo.placas_para_consumo is None

    def test_length_sem_debrum_media_nao_muda(self):
        """Sem viés, a média em metros continua igual à de antes desta mudança."""
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        resultado = service.calcular_peso_medio(
            nome_arquivo="risco.pdf",
            gramatura_metro=0,
            medidas_por_pagina=[criar_medida("BASE")],
            calculation_mode="length",
        )

        calculos = resultado.calculos_intermediarios
        assert calculos.peso_medio_sem_seguranca == pytest.approx(0.2575)
        assert calculos.peso_medio_final == pytest.approx(0.2675)
        assert calculos.debrum_integrado is None
        assert len(debrum_repository.created_runs) == 0

    def test_length_bloqueia_debrum_aberto(self):
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        with pytest.raises(ValueError):
            service.calcular_peso_medio(
                nome_arquivo="risco.pdf",
                gramatura_metro=0,
                medidas_por_pagina=[criar_medida("BASE")],
                calculation_mode="length",
                debrum_integrado=DebrumIntegradoConfig(
                    tipo_debrum="aberto",
                    largura_placa_m=1.6,
                    largura_vies_m=0.03,
                    comprimento_vies_peca_m=0.6,
                ),
            )

    def test_weight_bloqueia_debrum_vies(self):
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        with pytest.raises(ValueError):
            service.calcular_peso_medio(
                nome_arquivo="risco.pdf",
                gramatura_metro=160,
                medidas_por_pagina=[criar_medida("BASE")],
                debrum_integrado=self._debrum_vies_config(),
            )

    def test_reidrata_breakdown_vies_recompoe_media_em_metros(self):
        repository = FakeRiskCutRepository()
        debrum_repository = FakeDebrumRepository()
        service = RiscoCorteService(repository=repository, debrum_repository=debrum_repository)

        risco_salvo = service.calcular_peso_medio(
            nome_arquivo="risco.pdf",
            gramatura_metro=0,
            medidas_por_pagina=[criar_medida("BASE")],
            calculation_mode="length",
            debrum_integrado=self._debrum_vies_config(),
        )

        # Simula nova leitura do banco: remove o breakdown em memória.
        intermediarios = repository.responses_by_id[risco_salvo.id].calculos_intermediarios
        intermediarios.peso_debrum_g_peca = 0.0
        intermediarios.debrum_integrado = None
        intermediarios.debruns_integrados = []

        resultado = service.buscar_por_id(risco_salvo.id)

        assert resultado is not None
        calculos = resultado.calculos_intermediarios
        assert calculos.debrum_integrado is not None
        assert calculos.debrum_integrado.tipo_debrum == "vies"
        assert calculos.debrum_integrado.metragem_por_peca_vies_m == pytest.approx(0.0263, abs=1e-4)
        assert calculos.peso_debrum_g_peca == pytest.approx(0.0263, abs=1e-4)
        assert calculos.peso_medio_final == pytest.approx(0.2938, abs=1e-4)
        assert resultado.peso_medio_gramas_peca == pytest.approx(0.2938, abs=1e-4)
        assert resultado.average_piece_consumption == pytest.approx(0.2938, abs=1e-4)