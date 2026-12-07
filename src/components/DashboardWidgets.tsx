import {
  Building2,
  CreditCard,
  Grip,
  Package,
  Repeat2,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react'
import { lazy, Suspense, type CSSProperties } from 'react'
import { useSortable } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import type { DashboardWidget, Palette } from '../types/dashboard'

interface WidgetProps {
  widget: DashboardWidget
  palette: Palette
  currency: string
}

const KPI_ICONS = [TrendingUp, ShoppingBag, Building2]
const NAMED_KPI_ICONS: Record<string, typeof TrendingUp> = {
  TrendingUp, ShoppingBag, Building2, CreditCard, Package, Repeat2,
}
const DEFAULT_CURRENCY = 'USD'
const ChartRenderer = lazy(() => import('./ChartRenderer'))

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function formatValue(value: unknown, format: string, currency: string): string {
  const numeric = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numeric)) return String(value ?? '—')

  if (format === 'currency') {
    try {
      return new Intl.NumberFormat(undefined, {
        style: 'currency',
        currency: currency || DEFAULT_CURRENCY,
      }).format(numeric)
    } catch {
      return `${currency || DEFAULT_CURRENCY} ${numeric.toLocaleString()}`
    }
  }

  if (format === 'percent') {
    return new Intl.NumberFormat(undefined, {
      style: 'percent',
      maximumFractionDigits: 1,
    }).format(numeric > 1 ? numeric / 100 : numeric)
  }

  return new Intl.NumberFormat(undefined, { maximumFractionDigits: 20 }).format(
    numeric,
  )
}

function metricValue(rows: unknown[] | undefined): unknown {
  const first = rows?.find(isRecord)
  return first?.value ?? undefined
}

export function KpiWidget({
  widget,
  index,
  currency,
}: WidgetProps & { index: number }) {
  const Icon = (widget.icon && NAMED_KPI_ICONS[widget.icon]) || KPI_ICONS[index % KPI_ICONS.length]
  const value = metricValue(widget.rows)
  const format = widget.kpi?.format ?? 'number'
  const hasValue = value !== undefined && widget.rows?.length

  return (
    <div className="kpi-content">
      <div className="kpi-icon">
        <Icon size={18} aria-hidden="true" />
      </div>
      <div className="kpi-copy">
        {hasValue ? (
          <strong className="kpi-value">
            {formatValue(value, format, currency)}
          </strong>
        ) : (
          <strong className="kpi-value unavailable">—</strong>
        )}
        {widget.kpi?.description && (
          <span className="kpi-description">{widget.kpi.description}</span>
        )}
        {!hasValue && (
          <span className="kpi-description">
            {widget.kpi ? 'No data returned for this metric' : 'Waiting for dashboard data'}
          </span>
        )}
      </div>
    </div>
  )
}

export function ChartWidget({ widget, palette }: WidgetProps) {
  const chart = widget.chart

  if (!chart || !widget.rows?.some(isRecord)) {
    return (
      <div className="empty-chart">
        <div className="empty-chart-icon">
          {widget.id.includes('product') ? (
            <Package size={20} />
          ) : widget.id.includes('payment') ? (
            <CreditCard size={20} />
          ) : widget.id.includes('renewal') ? (
            <Repeat2 size={20} />
          ) : widget.id.includes('organization') ? (
            <Building2 size={20} />
          ) : (
            <TrendingUp size={20} />
          )}
        </div>
        <span>
          {chart ? 'No data returned for this visualization' : 'Waiting for dashboard data'}
        </span>
      </div>
    )
  }

  return (
    <Suspense fallback={<div className="empty-chart">Loading visualization…</div>}>
      <ChartRenderer widget={widget} palette={palette} />
    </Suspense>
  )
}

function TableWidget({ widget, currency }: { widget: DashboardWidget; currency: string }) {
  const rows = (widget.rows ?? []).filter(isRecord)
  const columns = widget.columns ?? []
  if (!rows.length || !columns.length) {
    return <div className="empty-chart">No data returned for this table</div>
  }
  return (
    <div className="table-scroll">
      <table className="widget-table">
        <thead><tr>{columns.map((column) => <th key={column.name} scope="col">{column.title}</th>)}</tr></thead>
        <tbody>
          {rows.map((row, index) => (
            <tr key={index}>
              {columns.map((column) => {
                const value = row[column.name]
                return <td key={column.name}>{value == null ? '—' : ['number', 'currency', 'percent'].includes(column.type) && typeof value === 'number' ? formatValue(value, column.type, currency) : String(value)}</td>
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

export function WidgetRenderer({ widget, palette, currency, index }: WidgetProps & { index: number }) {
  if (widget.kind === 'kpi') return <KpiWidget widget={widget} palette={palette} currency={widget.currency ?? currency} index={index} />
  if (widget.kind === 'table') return <TableWidget widget={widget} currency={widget.currency ?? currency} />
  return <ChartWidget widget={widget} palette={palette} currency={currency} />
}

export function SortableWidget({
  widget,
  palette,
  currency,
  index,
}: WidgetProps & { index: number }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: widget.id })

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    '--widget-width': widget.layout.width,
    '--widget-height': widget.layout.height,
  } as CSSProperties

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`dashboard-widget ${widget.kind === 'kpi' ? 'kpi-widget' : 'chart-widget'}${isDragging ? ' is-dragging' : ''}`}
      data-widget-id={widget.id}
    >
      <header className="widget-heading">
        <div>
          <h3>{widget.title}</h3>
          {widget.kind !== 'kpi' && widget.description && (
            <p className="widget-description">{widget.description}</p>
          )}
        </div>
        <button
          ref={setActivatorNodeRef}
          className="drag-handle"
          type="button"
          aria-label={`Reorder ${widget.title}`}
          title="Drag to reorder"
          {...attributes}
          {...listeners}
        >
          <Grip size={16} aria-hidden="true" />
        </button>
      </header>
      <WidgetRenderer widget={widget} palette={palette} currency={currency} index={index} />
    </article>
  )
}

