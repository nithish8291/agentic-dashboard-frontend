export type KpiFormat = 'currency' | 'number' | 'percent'
export type ChartType = 'line' | 'bar' | 'pie' | 'area' | 'scatter'

export interface KpiConfig {
  title: string
  queryId: string
  format: KpiFormat
  description?: string
}

export interface ChartConfig {
  title: string
  type: ChartType
  queryId: string
  xAxis: string
  yAxis: string
  xAxisLabel?: string
  yAxisLabel?: string
  description?: string
}

export interface GeneratePayload {
  success: true
  conversationId: string
  dashboard: GeneratedDashboard
}

export type GenerateResponse = { payload: GeneratePayload } | {
  success: false
  error: { code: string; message: string }
  correlationId?: string
}

export type TableColumnType = 'string' | 'number' | 'currency' | 'percent' | 'date' | 'boolean'
export interface TableColumn { name: string; title: string; type: TableColumnType }
export interface WidgetLayout { width: number; height: number }

export interface DashboardWidget {
  id: string
  kind: 'kpi' | 'chart' | 'table'
  title: string
  kpi?: KpiConfig
  chart?: ChartConfig
  rows?: unknown[]
  columns?: TableColumn[]
  description?: string
  currency?: string
  icon?: string
  layout: WidgetLayout
}

export interface GeneratedWidget {
  id: string
  title: string
  type: 'kpi_card' | 'line_chart' | 'bar_chart' | 'pie_chart' | 'area_chart' | 'table'
  data: Record<string, unknown>[]
  config: {
    format?: KpiFormat
    currency?: string
    xField?: string
    yField?: string
    xAxisLabel?: string
    yAxisLabel?: string
    icon?: string
    valueLabel?: string
    columns?: TableColumn[]
  }
  layout: WidgetLayout
}

export interface GeneratedDashboard {
  id: string
  title: string
  description: string
  widgets: GeneratedWidget[]
  metadata: Record<string, unknown>
  currency: string
  filters: Array<{ field: string; operator: string; value: string | number | boolean | null }>
  layout: { columns: number }
}

export interface Palette {
  label: string
  colors: string[]
}
