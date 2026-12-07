import { lazy, Suspense, type CSSProperties } from 'react'
import { SortableContext, rectSortingStrategy } from '@dnd-kit/sortable'
import { DashboardLoading } from './DashboardChrome'
import type { DashboardWidget, Palette } from '../types/dashboard'

const SortableWidget = lazy(async () => {
  const module = await import('./DashboardWidgets')
  return { default: module.SortableWidget }
})

export default function DashboardRenderer({ widgets, palette, currency, columns }: { widgets: DashboardWidget[]; palette: Palette; currency: string; columns: number }) {
  return (
    <SortableContext items={widgets.map((widget) => widget.id)} strategy={rectSortingStrategy}>
      <Suspense fallback={<DashboardLoading />}>
        <div className="dashboard-grid" style={{ '--dashboard-columns': columns } as CSSProperties}>
          {widgets.map((widget, index) => (
            <SortableWidget key={widget.id} widget={widget} palette={palette} currency={currency} index={index} />
          ))}
        </div>
      </Suspense>
    </SortableContext>
  )
}