"""Policies de consumo para riscos de corte.

Centraliza as formulas que dependem da unidade de negocio. O valor de
Meia Malha fica aqui para ser facil de localizar e trocar se o cliente
solicitar no futuro.
"""

from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Literal


CalculationMode = Literal["weight", "length"]
ResourceUnit = Literal["kg", "m"]
AverageUnit = Literal["g/peca", "m/peca"]


# Margem final aprovada para Meia Malha: 1 cm por peca.
# Se o cliente pedir outro valor, alterar esta constante.
MEIA_MALHA_MARGEM_FINAL_M_PECA = 0.01
MEIA_MALHA_TARA_M_POR_ROLO = 1.0


@dataclass(frozen=True)
class ConsumptionMetrics:
    calculation_mode: CalculationMode
    resource_unit: ResourceUnit
    average_unit: AverageUnit
    total_resource: float
    average_without_margin: float
    average_piece_consumption: float
    final_margin_per_piece: float


class ConsumptionPolicy:
    calculation_mode: CalculationMode
    resource_unit: ResourceUnit
    average_unit: AverageUnit

    def validate_risk_inputs(self, gramatura_metro: float) -> None:
        raise NotImplementedError

    def calculate_risk_metrics(
        self,
        total_length_cm: float,
        total_pieces: int,
        gramatura_metro: float = 0.0,
        extra_piece_consumption: float = 0.0,
    ) -> ConsumptionMetrics:
        raise NotImplementedError

    def sheet_consumption(self, sheet_qty: int, length_cm: float, gramatura_metro: float = 0.0) -> float:
        raise NotImplementedError

    def possible_pieces(self, adjusted_resource: float, average_piece_consumption: float) -> int:
        if adjusted_resource <= 0 or average_piece_consumption <= 0:
            return 0
        return int(adjusted_resource / average_piece_consumption)

    def resource_for_pieces(self, pieces: int, average_piece_consumption: float) -> float:
        """Inverso de possible_pieces: quanto recurso N pecas consomem pela media.

        Converte da unidade da media (g/peca ou m/peca) para a unidade do
        recurso (kg ou m). Usado para estimar consumo ANTES de montar o plano.
        """
        if pieces <= 0 or average_piece_consumption <= 0:
            return 0.0
        return pieces * average_piece_consumption

    def real_average_from_plan(self, used_resource: float, produced_qty: int) -> float | None:
        if used_resource <= 0 or produced_qty <= 0:
            return None
        return round(used_resource / produced_qty, 4)

    def tare_per_roll(self, gramatura_metro: float = 0.0) -> float:
        return 0.0


class WeightConsumptionPolicy(ConsumptionPolicy):
    calculation_mode: CalculationMode = "weight"
    resource_unit: ResourceUnit = "kg"
    average_unit: AverageUnit = "g/peca"

    def validate_risk_inputs(self, gramatura_metro: float) -> None:
        if gramatura_metro <= 0:
            raise ValueError("Gramatura deve ser maior que zero")

    def calculate_risk_metrics(
        self,
        total_length_cm: float,
        total_pieces: int,
        gramatura_metro: float = 0.0,
        extra_piece_consumption: float = 0.0,
    ) -> ConsumptionMetrics:
        self.validate_risk_inputs(gramatura_metro)
        if total_pieces <= 0:
            raise ValueError("Quantidade total de pecas nao pode ser zero")

        total_kg = (total_length_cm / 100) * gramatura_metro / 1000
        average_g = (total_kg * 1000) / total_pieces
        average_without_margin = round(average_g, 2)
        clothing_average_g = int(average_without_margin + 1)
        average_final_g = clothing_average_g + int(round(extra_piece_consumption))

        return ConsumptionMetrics(
            calculation_mode="weight",
            resource_unit="kg",
            average_unit="g/peca",
            total_resource=total_kg,
            average_without_margin=average_without_margin,
            average_piece_consumption=average_final_g,
            final_margin_per_piece=1.0,
        )

    def sheet_consumption(self, sheet_qty: int, length_cm: float, gramatura_metro: float = 0.0) -> float:
        if sheet_qty <= 0 or length_cm <= 0 or gramatura_metro <= 0:
            return 0.0
        rounded_cm = math.ceil(length_cm) + 3
        return sheet_qty * (rounded_cm / 100) * gramatura_metro / 1000

    def possible_pieces(self, adjusted_resource: float, average_piece_consumption: float) -> int:
        if adjusted_resource <= 0 or average_piece_consumption <= 0:
            return 0
        return int((adjusted_resource * 1000) / average_piece_consumption)

    def resource_for_pieces(self, pieces: int, average_piece_consumption: float) -> float:
        # Media em g/peca, recurso em kg.
        if pieces <= 0 or average_piece_consumption <= 0:
            return 0.0
        return (pieces * average_piece_consumption) / 1000

    def real_average_from_plan(self, used_resource: float, produced_qty: int) -> float | None:
        if used_resource <= 0 or produced_qty <= 0:
            return None
        return round((used_resource * 1000) / produced_qty, 2)


class LengthConsumptionPolicy(ConsumptionPolicy):
    calculation_mode: CalculationMode = "length"
    resource_unit: ResourceUnit = "m"
    average_unit: AverageUnit = "m/peca"

    def validate_risk_inputs(self, gramatura_metro: float) -> None:
        return None

    def calculate_risk_metrics(
        self,
        total_length_cm: float,
        total_pieces: int,
        gramatura_metro: float = 0.0,
        extra_piece_consumption: float = 0.0,
    ) -> ConsumptionMetrics:
        if total_pieces <= 0:
            raise ValueError("Quantidade total de pecas nao pode ser zero")

        total_m = total_length_cm / 100
        average_without_margin = round(total_m / total_pieces, 4)
        average_final_m = round(
            average_without_margin + MEIA_MALHA_MARGEM_FINAL_M_PECA + round(extra_piece_consumption, 4),
            4,
        )

        return ConsumptionMetrics(
            calculation_mode="length",
            resource_unit="m",
            average_unit="m/peca",
            total_resource=round(total_m, 4),
            average_without_margin=average_without_margin,
            average_piece_consumption=average_final_m,
            final_margin_per_piece=MEIA_MALHA_MARGEM_FINAL_M_PECA,
        )

    def sheet_consumption(self, sheet_qty: int, length_cm: float, gramatura_metro: float = 0.0) -> float:
        if sheet_qty <= 0 or length_cm <= 0:
            return 0.0
        rounded_cm = math.ceil(length_cm) + 3
        return sheet_qty * (rounded_cm / 100)

    def tare_per_roll(self, gramatura_metro: float = 0.0) -> float:
        return MEIA_MALHA_TARA_M_POR_ROLO


def get_consumption_policy(calculation_mode: str | None) -> ConsumptionPolicy:
    if (calculation_mode or "weight") == "length":
        return LengthConsumptionPolicy()
    return WeightConsumptionPolicy()
