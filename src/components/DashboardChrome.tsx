import { RefreshCw } from 'lucide-react'

export function DashboardLoading() {
  return (
    <div className="loading-grid" aria-label="Loading sales dashboard">
      {[0, 1, 2, 3, 4, 5, 6, 7].map((item) => (
        <div className={`skeleton-card ${item < 3 ? 'skeleton-kpi' : ''}`} key={item}>
          <div className="skeleton-line short" />
          <div className="skeleton-line long" />
          {item > 2 && <div className="skeleton-chart" />}
        </div>
      ))}
      <span className="sr-only">The sales agent is preparing your dashboard.</span>
    </div>
  )
}

export function RefreshIcon({ spinning }: { spinning: boolean }) {
  return <RefreshCw size={15} className={spinning ? 'spin' : ''} aria-hidden="true" />
}
