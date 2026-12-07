import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import type { DashboardWidget, Palette } from '../types/dashboard'

interface ChartRendererProps {
  widget: DashboardWidget
  palette: Palette
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function resolveColumn(rows: Record<string, unknown>[], requested: string) {
  const keys = [...new Set(rows.flatMap((row) => Object.keys(row)))]
  return keys.find((key) => key.toLowerCase() === requested.toLowerCase())
}

function chartTooltip({
  active,
  payload,
}: {
  active?: boolean
  payload?: readonly { payload?: unknown }[]
}) {
  const data = payload?.[0]?.payload
  if (!active || !isRecord(data)) return null

  return (
    <div className="chart-tooltip">
      {Object.entries(data).map(([key, value]) => (
        <div className="tooltip-row" key={key}>
          <span>{key}</span>
          <strong>
            {typeof value === 'number' ? value.toLocaleString() : String(value ?? '—')}
          </strong>
        </div>
      ))}
    </div>
  )
}

export default function ChartRenderer({ widget, palette }: ChartRendererProps) {
  const chart = widget.chart
  const rows = (widget.rows ?? []).filter(isRecord)
  if (!chart || rows.length === 0) return null

  const xKey = resolveColumn(rows, chart.xAxis)
  const yKey = resolveColumn(rows, chart.yAxis)
  if (!xKey || !yKey) return <div className="empty-chart">Chart columns were not found in the returned data</div>
  const chartColor = palette.colors[0]
  const isHorizontal =
    chart.type === 'bar' && /product|organization|organisation/i.test(chart.title)

  const axis = (
    <>
      <CartesianGrid stroke="var(--grid-line)" vertical={false} />
      <XAxis
        dataKey={isHorizontal ? yKey : xKey}
        type={isHorizontal ? 'number' : 'category'}
        tickLine={false}
        axisLine={false}
        tick={{ fill: 'var(--muted)', fontSize: 11 }}
        label={(isHorizontal ? chart.yAxisLabel : chart.xAxisLabel) ? { value: isHorizontal ? chart.yAxisLabel : chart.xAxisLabel, position: 'insideBottom', offset: -3, fill: 'var(--muted)', fontSize: 10 } : undefined}
        hide={chart.type === 'pie'}
      />
      <YAxis
        dataKey={isHorizontal ? xKey : yKey}
        type={isHorizontal ? 'category' : 'number'}
        tickLine={false}
        axisLine={false}
        tick={{ fill: 'var(--muted)', fontSize: 11 }}
        label={(isHorizontal ? chart.xAxisLabel : chart.yAxisLabel) ? { value: isHorizontal ? chart.xAxisLabel : chart.yAxisLabel, angle: -90, position: 'insideLeft', fill: 'var(--muted)', fontSize: 10 } : undefined}
        width={isHorizontal ? 118 : 52}
        hide={chart.type === 'pie'}
      />
      <Tooltip content={chartTooltip} />
    </>
  )

  return (
    <div className="chart-body" aria-label={chart.title}>
      <ResponsiveContainer width="100%" height="100%">
        {chart.type === 'pie' ? (
          <PieChart>
            <Pie
              data={rows}
              dataKey={yKey}
              nameKey={xKey}
              innerRadius="58%"
              outerRadius="82%"
              paddingAngle={3}
              stroke="var(--surface)"
            >
              {rows.map((row, index) => (
                <Cell
                  key={`${String(row[xKey])}-${index}`}
                  fill={palette.colors[index % palette.colors.length]}
                />
              ))}
            </Pie>
            <Tooltip content={chartTooltip} />
            <Legend
              verticalAlign="bottom"
              height={32}
              formatter={(value) => (
                <span className="legend-label">{String(value)}</span>
              )}
            />
          </PieChart>
        ) : chart.type === 'line' ? (
          <LineChart data={rows}>
            {axis}
            <Line
              type="monotone"
              dataKey={yKey}
              stroke={chartColor}
              strokeWidth={2.5}
              dot={{ r: 3, fill: chartColor, strokeWidth: 0 }}
              activeDot={{ r: 5 }}
            />
          </LineChart>
        ) : chart.type === 'area' ? (
          <AreaChart data={rows}>
            {axis}
            <Area
              type="monotone"
              dataKey={yKey}
              stroke={chartColor}
              fill={chartColor}
              fillOpacity={0.14}
              strokeWidth={2.5}
            />
          </AreaChart>
        ) : chart.type === 'scatter' ? (
          <ScatterChart>
            {axis}
            <Scatter data={rows} dataKey={yKey} fill={chartColor} />
          </ScatterChart>
        ) : (
          <BarChart data={rows} layout={isHorizontal ? 'vertical' : 'horizontal'}>
            {axis}
            <Bar
              dataKey={yKey}
              fill={chartColor}
              radius={isHorizontal ? [0, 5, 5, 0] : [5, 5, 0, 0]}
              maxBarSize={34}
            />
          </BarChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}
