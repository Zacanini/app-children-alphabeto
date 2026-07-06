export interface DashboardTotalsResponse {
  risk_cut_total: number
  distribution_run_total: number
  debrum_run_total: number
  used_kg_total: number
  remaining_kg_total: number
  used_m_total: number
  remaining_m_total: number
  average_utilization_percent: number
  pending_risks_without_distribution: number
  pending_distributions_without_debrum: number
  standalone_debrum_total: number
  distinct_fabric_count: number
  missing_fabric_name_count: number
}

export interface DashboardProductionPoint {
  distribution_run_id: number
  label: string
  file_name: string
  demanded_qty: number
  base_produced_qty: number
  surplus_produced_qty: number
  total_produced_qty: number
  base_excess_qty: number
  total_excess_qty: number
  created_at: string
}

export interface DashboardConsumptionPoint {
  distribution_run_id: number
  label: string
  file_name: string
  fabric_name: string | null
  used_kg: number
  remaining_kg: number
  utilization_percent: number
  total_sheets: number
  created_at: string
}

export interface DashboardFabricConsumptionItem {
  fabric_name_display: string
  fabric_name_normalized: string
  used_kg_total: number
  remaining_kg_total: number
  distribution_run_count: number
  last_created_at: string
}

export interface DashboardRecentRisk {
  risk_cut_id: number
  file_name: string
  average_piece_weight_g: number
  calculation_mode?: 'weight' | 'length'
  total_pages: number
  multi_size_pages: number
  has_distribution: boolean
  created_at: string
}

export interface DashboardAlert {
  kind: 'risk_without_distribution' | 'distribution_without_debrum' | 'standalone_debrum'
  severity: 'warning' | 'info'
  title: string
  description: string
  file_name: string
  related_id: number
  created_at: string
}

export interface DashboardPrecisionPoint {
  distribution_run_id: number
  label: string
  file_name: string
  base_piece_weight_g: number | null
  real_piece_weight_g: number | null
  delta_g: number | null
  delta_pct: number | null
  plan_is_approximate: boolean
  created_at: string
}

export interface DashboardSizeMixItem {
  size_code: string
  total_quantity: number
  average_share_percent: number
}

export interface DashboardSummaryResponse {
  generated_at: string
  totals: DashboardTotalsResponse
  production_points: DashboardProductionPoint[]
  consumption_points: DashboardConsumptionPoint[]
  fabric_consumption: DashboardFabricConsumptionItem[]
  recent_risks: DashboardRecentRisk[]
  alerts: DashboardAlert[]
  precision_points: DashboardPrecisionPoint[]
  size_mix: DashboardSizeMixItem[]
}
