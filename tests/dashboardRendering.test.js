import assert from 'node:assert/strict'
import test from 'node:test'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { createServer } from 'vite'

test('maps and renders structured widgets and layout spans', async () => {
  const vite = await createServer({ server: { middlewareMode: true }, appType: 'custom' })
  try {
    const { dashboardWidgets } = await vite.ssrLoadModule('/src/components/widgetAdapter.ts')
    const { WidgetRenderer, SortableWidget } = await vite.ssrLoadModule('/src/components/DashboardWidgets.tsx')
    const dashboard = {
      widgets: [
        { id: 'kpi', title: 'Revenue', type: 'kpi_card', config: { format: 'number', valueLabel: 'Total' }, data: [{ value: 42.5, revenueLabel: 'wrong field' }], layout: { width: 1, height: 1 } },
        { id: 'chart', title: 'Trend', type: 'line_chart', config: { xField: 'month', yField: 'sales', xAxisLabel: 'Month', yAxisLabel: 'Sales' }, data: [{ month: 'Jan', sales: 5 }], layout: { width: 2, height: 3 } },
        { id: 'table', title: 'Orders', type: 'table', config: { columns: [{ name: 'sales', title: 'Sales', type: 'currency' }] }, data: [{ sales: 10 }], layout: { width: 2, height: 1 } },
      ],
    }
    const [kpi, chart, table] = dashboardWidgets(dashboard)
    const palette = { label: 'test', colors: ['#123456'] }
    const render = (widget) => renderToStaticMarkup(React.createElement(WidgetRenderer, { widget, palette, currency: 'USD', index: 0 }))

    assert.match(render(kpi), /42[.,]5/)
    assert.match(render(kpi), /Total/)
    assert.deepEqual(chart.layout, { width: 2, height: 3 })
    assert.equal(chart.chart.xAxis, 'month')
    assert.equal(chart.chart.yAxis, 'sales')
    assert.equal(chart.chart.xAxisLabel, 'Month')
    assert.match(render(table), /<th[^>]*>Sales<\/th>/)
    assert.match(render(table), /\$10/)
    assert.match(render({ ...table, rows: [] }), /No data returned/)
    const layout = renderToStaticMarkup(React.createElement(SortableWidget, { widget: chart, palette, currency: 'USD', index: 0 }))
    assert.match(layout, /--widget-width:2/)
    assert.match(layout, /--widget-height:3/)
  } finally {
    await vite.close()
  }
})