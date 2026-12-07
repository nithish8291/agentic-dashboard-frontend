import type { DashboardWidget, GeneratedDashboard } from '../types/dashboard'

export function dashboardWidgets(dashboard: GeneratedDashboard): DashboardWidget[] {
  return dashboard.widgets.map((widget) => {
    if (widget.type === 'kpi_card') {
      return {
        id: widget.id, title: widget.title, kind: 'kpi', currency: widget.config.currency, icon: widget.config.icon, layout: widget.layout,
        kpi: { title: widget.title, queryId: '', format: widget.config.format ?? 'number', description: widget.config.valueLabel },
        rows: widget.data,
      }
    }
    if (widget.type === 'table') {
      return { id: widget.id, title: widget.title, kind: 'table', rows: widget.data, columns: widget.config.columns, currency: widget.config.currency, layout: widget.layout }
    }
    return {
      id: widget.id, title: widget.title, kind: 'chart', rows: widget.data, layout: widget.layout,
      chart: { title: widget.title, type: widget.type.replace('_chart', '') as 'line' | 'bar' | 'pie' | 'area', queryId: '', xAxis: widget.config.xField ?? '', yAxis: widget.config.yField ?? '', xAxisLabel: widget.config.xAxisLabel, yAxisLabel: widget.config.yAxisLabel },
    }
  })
}