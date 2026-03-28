"""
migrate_v1_to_v2.py

Migra dados das tabelas legadas (riscos_corte + distribuicao_historico com JSONs)
para o schema relacional v2.0.

Uso:
    python BACKEND/database/migrate_v1_to_v2.py
    python BACKEND/database/migrate_v1_to_v2.py --db-path caminho/para/database.db
    python BACKEND/database/migrate_v1_to_v2.py --dry-run   # apenas valida, nao altera

O script e idempotente: verifica se o dado ja foi migrado antes de inserir.
"""

import sys
import os
import json
import sqlite3
import argparse
from pathlib import Path
from datetime import datetime

# Caminho padrao do banco (mesmo calculo que utils/paths.py, sem importar o modulo)
BACKEND_DIR = Path(__file__).parent.parent


def _get_default_db_path() -> str:
    """Calcula o caminho padrao do banco sem importar utils (evita dependencia de fitz)."""
    return str(BACKEND_DIR / "database.db")


def get_connection(db_path: str) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = OFF")  # desativado durante migracao
    return conn


def aplicar_schema(conn: sqlite3.Connection, schema_path: Path):
    """Executa o schema.sql para criar as novas tabelas se nao existirem."""
    sql = schema_path.read_text(encoding="utf-8")
    # executescript() lida corretamente com multiplos statements DDL
    # e faz COMMIT automatico antes de executar
    conn.executescript(sql)


def tabelas_legadas_existem(conn: sqlite3.Connection) -> bool:
    """Verifica se as tabelas legadas existem no banco."""
    tabelas = {
        row[0]
        for row in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table'"
        ).fetchall()
    }
    return "riscos_corte" in tabelas


def ja_migrado(conn: sqlite3.Connection) -> bool:
    """Verifica se ja existe algum dado nas novas tabelas."""
    count = conn.execute("SELECT COUNT(*) FROM risk_cut").fetchone()[0]
    return count > 0


def _parse_producao_str(producao_str: str) -> dict:
    """
    Tenta parsear a string de producao para dict {tamanho: qty}.
    Formato esperado: '4: 10, 6: 15' ou 'P: 10, M: 5'
    Retorna {} em caso de falha de parse.
    """
    result = {}
    if not producao_str:
        return result
    try:
        for parte in producao_str.split(","):
            parte = parte.strip()
            if ":" in parte:
                tam, qty = parte.split(":", 1)
                result[tam.strip()] = int(qty.strip())
    except Exception:
        pass
    return result


def migrar_riscos(conn: sqlite3.Connection, dry_run: bool) -> dict:
    """
    Migra riscos_corte -> risk_cut + risk_cut_file + risk_cut_page
                        + risk_cut_page_size + risk_cut_size_summary
                        + risk_cut_calc_snapshot

    Retorna mapa: {old_risco_id: {"risk_cut_id": ..., "pages": {page_number: page_id}}}
    """
    rows = conn.execute("SELECT * FROM riscos_corte").fetchall()
    print(f"\n[RISCOS] Encontrados {len(rows)} registros legados.")

    mapa = {}  # {old_id: {risk_cut_id, pages: {num: page_id}}}

    for row in rows:
        old_id = row["id"]
        print(f"  Migrando risco id={old_id} | {row['nome_arquivo']}")

        # Desserializar JSONs
        try:
            medidas = json.loads(row["medidas_por_pagina"])
            distribuicao = json.loads(row["distribuicao_tamanhos"])
            calculos = json.loads(row["calculos_intermediarios"])
        except json.JSONDecodeError as e:
            print(f"    [ERRO] Falha ao desserializar JSON: {e}. Pulando.")
            continue

        gramatura_por_tamanho = calculos.get("gramatura_por_tamanho", {})

        # --- risk_cut_file (somente se tiver pdf_base64) ---
        source_pdf_id = None
        pdf_base64 = row["pdf_base64"] if "pdf_base64" in row.keys() else None
        if pdf_base64:
            if not dry_run:
                cur = conn.execute(
                    """INSERT INTO risk_cut_file (storage_type, file_ref, uploaded_at)
                       VALUES ('base64', ?, ?)""",
                    (pdf_base64, row["data_criacao"]),
                )
                source_pdf_id = cur.lastrowid

        # --- risk_cut ---
        if not dry_run:
            cur = conn.execute(
                """INSERT INTO risk_cut (
                    file_name, fabric_weight_gm2, total_length_cm, total_weight_kg,
                    total_pieces, average_piece_weight_g, calculation_mode,
                    source_pdf_id, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, 'weight', ?, ?)""",
                (
                    row["nome_arquivo"],
                    row["gramatura_metro"],
                    row["largura_total_cm"],
                    row["peso_total_kg"],
                    row["quantidade_total_pecas"],
                    row["peso_medio_gramas_peca"],
                    source_pdf_id,
                    row["data_criacao"],
                ),
            )
            new_risk_cut_id = cur.lastrowid
        else:
            new_risk_cut_id = -1

        mapa[old_id] = {"risk_cut_id": new_risk_cut_id, "pages": {}}

        # --- risk_cut_page + risk_cut_page_size ---
        for medida in medidas:
            pagina = medida.get("pagina", 0)
            comprimento = medida.get("COMPRIMENTO", 0)
            largura = medida.get("LARGURA", 0)
            comprimento_arredondado = medida.get("comprimento_arredondado") or medida.get("largura_arredondada")
            if comprimento_arredondado is None:
                import math
                comprimento_arredondado = math.ceil(comprimento) + 3

            grades = medida.get("grades", [])
            # Fallback para campos legacy T/P
            if not grades and medida.get("T") and medida.get("P"):
                grades = [{"tamanho": str(medida["T"]), "quantidade": int(medida["P"])}]

            has_multi_size = 1 if len(grades) >= 2 else 0

            if not dry_run:
                cur = conn.execute(
                    """INSERT INTO risk_cut_page (
                        risk_cut_id, page_number, model_code, model_base,
                        length_cm, width_cm, rounded_length_cm,
                        has_multi_size, ntp_original
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
                    (
                        new_risk_cut_id,
                        pagina,
                        medida.get("M", ""),
                        medida.get("modelo_base", ""),
                        comprimento,
                        largura,
                        comprimento_arredondado,
                        has_multi_size,
                        medida.get("ntp_original"),
                    ),
                )
                page_id = cur.lastrowid
            else:
                page_id = -1

            mapa[old_id]["pages"][pagina] = page_id

            # risk_cut_page_size
            for grade in grades:
                if isinstance(grade, dict):
                    size_code = str(grade.get("tamanho", ""))
                    pieces = int(grade.get("quantidade", 0))
                else:
                    size_code = str(getattr(grade, "tamanho", ""))
                    pieces = int(getattr(grade, "quantidade", 0))

                if size_code and pieces > 0 and not dry_run:
                    conn.execute(
                        """INSERT INTO risk_cut_page_size
                           (risk_cut_page_id, size_code, pieces_per_sheet)
                           VALUES (?, ?, ?)""",
                        (page_id, size_code, pieces),
                    )

        # --- risk_cut_size_summary ---
        for dist in distribuicao:
            tamanho = str(dist.get("tamanho", ""))
            quantidade = int(dist.get("quantidade", 0))
            percentual = float(dist.get("percentual", 0))
            # gramatura_peca do modelo legado OU de gramatura_por_tamanho nos calculos
            piece_weight_g = dist.get("gramatura_peca") or gramatura_por_tamanho.get(tamanho)

            if tamanho and not dry_run:
                conn.execute(
                    """INSERT INTO risk_cut_size_summary
                       (risk_cut_id, size_code, total_quantity, percentage, piece_weight_g)
                       VALUES (?, ?, ?, ?, ?)""",
                    (new_risk_cut_id, tamanho, quantidade, percentual, piece_weight_g),
                )

        # --- risk_cut_calc_snapshot ---
        if not dry_run:
            conn.execute(
                """INSERT OR IGNORE INTO risk_cut_calc_snapshot
                   (risk_cut_id, avg_without_safety_g, safety_margin_g, formula_version)
                   VALUES (?, ?, 1.0, '1.x-migrated')""",
                (
                    new_risk_cut_id,
                    calculos.get("peso_medio_sem_seguranca"),
                ),
            )

    if not dry_run:
        conn.commit()

    print(f"  [OK] {len(mapa)} riscos migrados.")
    return mapa


def migrar_distribuicoes(conn: sqlite3.Connection, mapa: dict, dry_run: bool):
    """
    Migra distribuicao_historico -> distribution_run + distribution_run_size
                                  + distribution_run_page_allocation
                                  + distribution_run_page_allocation_size
    """
    rows = conn.execute("SELECT * FROM distribuicao_historico").fetchall()
    print(f"\n[DISTRIBUICOES] Encontrados {len(rows)} registros legados.")

    migrados = 0
    pulados = 0

    for row in rows:
        old_risco_id = row["risco_corte_id"]
        info = mapa.get(old_risco_id)

        if not info:
            print(
                f"  [AVISO] distribuicao id={row['id']} referencia risco_corte_id={old_risco_id} "
                f"que nao foi migrado. Pulando."
            )
            pulados += 1
            continue

        new_risk_cut_id = info["risk_cut_id"]
        page_map = info["pages"]  # {page_number: page_id}

        # Desserializar JSONs
        try:
            demanda = json.loads(row["demanda_tamanhos"])
            producao = json.loads(row["producao_tamanhos"])
            riscos_detalhados = json.loads(row["riscos_detalhados"])
        except json.JSONDecodeError as e:
            print(f"  [ERRO] Falha ao desserializar JSON (id={row['id']}): {e}. Pulando.")
            pulados += 1
            continue

        kg_disponivel = row["kg_disponivel_inicial"]
        perda = row["perda_tecido"]
        kg_ajustado = row["kg_ajustado"]
        kg_gasto = row["kg_gasto"]
        kg_sobrando = row["kg_sobrando"]
        total_chapas = row["total_chapas"]
        viabilidade = bool(row["viabilidade"])
        utilizacao = row["percentual_utilizacao"]

        # --- distribution_run ---
        if not dry_run:
            cur = conn.execute(
                """INSERT INTO distribution_run (
                    risk_cut_id, available_kg_initial, num_rolls, tare_per_roll_kg,
                    loss_kg, adjusted_kg, used_kg, remaining_kg,
                    total_sheets, is_feasible, utilization_percent,
                    adjustment_type, calculation_mode, created_at
                ) VALUES (?, ?, NULL, 1.0, ?, ?, ?, ?, ?, ?, ?, ?, 'weight', ?)""",
                (
                    new_risk_cut_id,
                    kg_disponivel,
                    perda,
                    kg_ajustado,
                    kg_gasto,
                    kg_sobrando,
                    total_chapas,
                    1 if viabilidade else 0,
                    utilizacao,
                    "none" if viabilidade else "redistribution",
                    row["data_criacao"],
                ),
            )
            run_id = cur.lastrowid
        else:
            run_id = -1

        # --- distribution_run_size (demanda + producao por tamanho) ---
        todos_tamanhos = set(demanda.keys()) | set(producao.keys())
        for tamanho in todos_tamanhos:
            dem_qty = demanda.get(tamanho, 0)
            prod_qty = producao.get(tamanho, 0)
            if not dry_run:
                conn.execute(
                    """INSERT OR IGNORE INTO distribution_run_size
                       (distribution_run_id, size_code, demanded_qty, produced_qty,
                        piece_weight_g_used, measure_unit)
                       VALUES (?, ?, ?, ?, NULL, 'g')""",
                    (run_id, str(tamanho), dem_qty, prod_qty),
                )

        # --- distribution_run_page_allocation ---
        for risco_det in riscos_detalhados:
            num_pagina = risco_det.get("numero_pagina", 0)
            qtd_chapas = risco_det.get("quantidade_chapas", 0)
            kg_util = risco_det.get("kg_utilizado", 0.0)
            eh_dupla = 1 if risco_det.get("eh_distribuicao_dupla", False) else 0

            # Buscar o page_id correspondente
            page_id = page_map.get(num_pagina)

            if page_id is None:
                # Pagina pode ter sido perdida ou nao mapeada — pular alocacao
                print(
                    f"    [AVISO] Pagina {num_pagina} nao encontrada no mapa. "
                    f"Alocacao sera omitida."
                )
                continue

            if not dry_run:
                cur2 = conn.execute(
                    """INSERT INTO distribution_run_page_allocation
                       (distribution_run_id, risk_cut_page_id, sheet_qty, used_kg, is_multi_size)
                       VALUES (?, ?, ?, ?, ?)""",
                    (run_id, page_id, qtd_chapas, kg_util, eh_dupla),
                )
                alloc_id = cur2.lastrowid
            else:
                alloc_id = -1

            # --- distribution_run_page_allocation_size ---
            # Tenta parsear producao_str: "4: 10, 6: 15"
            producao_str = risco_det.get("producao_str", "")
            producao_pagina = _parse_producao_str(producao_str)
            for tamanho, qty in producao_pagina.items():
                if not dry_run:
                    conn.execute(
                        """INSERT INTO distribution_run_page_allocation_size
                           (allocation_id, size_code, produced_qty)
                           VALUES (?, ?, ?)""",
                        (alloc_id, str(tamanho), qty),
                    )

        migrados += 1

    if not dry_run:
        conn.commit()

    print(f"  [OK] {migrados} distribuicoes migradas. {pulados} puladas.")


def validar_migracao(conn: sqlite3.Connection):
    """Imprime contagens de validacao para conferencia."""
    print("\n[VALIDACAO]")
    tabelas = [
        "riscos_corte",
        "distribuicao_historico",
        "risk_cut",
        "risk_cut_file",
        "risk_cut_page",
        "risk_cut_page_size",
        "risk_cut_size_summary",
        "distribution_run",
        "distribution_run_size",
        "distribution_run_page_allocation",
        "distribution_run_page_allocation_size",
    ]
    for tabela in tabelas:
        try:
            count = conn.execute(f"SELECT COUNT(*) FROM {tabela}").fetchone()[0]
            print(f"  {tabela:45s} {count:>6} registros")
        except Exception:
            print(f"  {tabela:45s} (nao existe)")


def main():
    parser = argparse.ArgumentParser(description="Migra banco Alphabeto v1 -> v2")
    parser.add_argument("--db-path", help="Caminho do arquivo database.db")
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Apenas valida sem gravar no banco",
    )
    args = parser.parse_args()

    db_path = args.db_path or _get_default_db_path()
    schema_path = Path(__file__).parent / "schema.sql"

    print(f"Banco de dados: {db_path}")
    print(f"Schema: {schema_path}")
    print(f"Modo: {'DRY-RUN (sem gravacao)' if args.dry_run else 'GRAVACAO REAL'}")

    if not Path(db_path).exists():
        print(f"[ERRO] Banco nao encontrado: {db_path}")
        sys.exit(1)

    if not schema_path.exists():
        print(f"[ERRO] Schema nao encontrado: {schema_path}")
        sys.exit(1)

    conn = get_connection(db_path)

    # 1. Verificar se tabelas legadas existem
    if not tabelas_legadas_existem(conn):
        print("[INFO] Tabelas legadas nao encontradas. Nada a migrar.")
        sys.exit(0)

    # 2. Verificar se ja foi migrado
    try:
        if ja_migrado(conn) and not args.dry_run:
            print(
                "[AVISO] As novas tabelas ja possuem dados. "
                "Para re-migrar, limpe as novas tabelas primeiro. Abortando."
            )
            validar_migracao(conn)
            sys.exit(0)
    except sqlite3.OperationalError:
        # Tabelas novas nao existem ainda — normal, serao criadas abaixo
        pass

    # 3. Aplicar schema (cria tabelas novas se nao existirem)
    print("\n[SCHEMA] Aplicando schema v2...")
    if not args.dry_run:
        aplicar_schema(conn, schema_path)
    print("  [OK] Schema aplicado.")

    # 4. Migrar riscos de corte
    mapa = migrar_riscos(conn, dry_run=args.dry_run)

    # 5. Migrar distribuicoes
    migrar_distribuicoes(conn, mapa, dry_run=args.dry_run)

    # 6. Validar
    validar_migracao(conn)

    conn.close()
    print("\nMigracao concluida com sucesso.")


if __name__ == "__main__":
    main()
