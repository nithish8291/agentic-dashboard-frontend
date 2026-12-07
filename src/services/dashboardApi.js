const API_BASE_URL = import.meta.env.DEV ? '' : (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const REQUEST_TIMEOUT_MS = 60_000

export async function generateDashboard(prompt, conversationId, signal) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
  const abortFromCaller = () => controller.abort()
  if (signal?.aborted) controller.abort()
  else signal?.addEventListener('abort', abortFromCaller, { once: true })

  try {
    const response = await fetch(`${API_BASE_URL}/api/dashboard/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, ...(conversationId ? { conversationId } : {}) }),
      signal: controller.signal,
    })

    let payload
    try {
      payload = await response.json()
    } catch {
      if (!response.ok) throw new Error(`The backend returned HTTP ${response.status}.`)
      throw new Error('The backend returned invalid JSON.')
    }

    if (!response.ok) {
      throw new Error(payload?.error?.message || payload?.message || `The backend returned HTTP ${response.status}.`)
    }
    if (payload?.success === false) {
      throw new Error(payload?.error?.message || payload?.message || 'Dashboard generation failed.')
    }
    const result = payload?.payload
    if (result?.success !== true || typeof result.conversationId !== 'string' || !result.conversationId) {
      throw new Error('The backend returned an invalid dashboard response.')
    }
    const dashboard = result.dashboard
    if (!dashboard || typeof dashboard !== 'object' || Array.isArray(dashboard) ||
        typeof dashboard.id !== 'string' || typeof dashboard.title !== 'string' ||
        typeof dashboard.description !== 'string' || !Array.isArray(dashboard.widgets) ||
        typeof dashboard.currency !== 'string' || !Array.isArray(dashboard.filters) ||
        !dashboard.layout || !Number.isInteger(dashboard.layout.columns) || dashboard.layout.columns < 1 || dashboard.layout.columns > 4 ||
        !dashboard.metadata || typeof dashboard.metadata !== 'object' || Array.isArray(dashboard.metadata)) {
      throw new Error('The backend returned an invalid dashboard.')
    }
    const ids = new Set()
    for (const widget of dashboard.widgets) {
      if (!widget || typeof widget !== 'object' || Array.isArray(widget) ||
          typeof widget.id !== 'string' || !widget.id || ids.has(widget.id) ||
          typeof widget.title !== 'string' ||
          !['kpi_card', 'line_chart', 'bar_chart', 'pie_chart', 'area_chart', 'table'].includes(widget.type) ||
          !widget.config || typeof widget.config !== 'object' || Array.isArray(widget.config) ||
          !widget.layout || !Number.isInteger(widget.layout.width) || widget.layout.width < 1 || widget.layout.width > dashboard.layout.columns ||
          !Number.isInteger(widget.layout.height) || widget.layout.height < 1 || widget.layout.height > 1200) {
        throw new Error('The backend returned an invalid dashboard widget.')
      }
      ids.add(widget.id)
      if (!Array.isArray(widget.data) ||
          !widget.data.every((row) => row && typeof row === 'object' && !Array.isArray(row))) {
        throw new Error(`The backend returned invalid data for widget: ${widget.title}.`)
      }
      if (widget.type === 'kpi_card') {
        if (widget.config.format !== undefined && !['number', 'currency', 'percent'].includes(widget.config.format)) {
          throw new Error(`The backend returned an invalid KPI widget: ${widget.title}.`)
        }
      } else if (widget.type === 'table') {
        if (!Array.isArray(widget.config.columns) || !widget.config.columns.length ||
            !widget.config.columns.every((column) => column && typeof column.name === 'string' && typeof column.title === 'string' &&
              ['string', 'number', 'currency', 'percent', 'date', 'boolean'].includes(column.type))) {
          throw new Error(`The backend returned invalid columns for widget: ${widget.title}.`)
        }
        } else if (typeof widget.config.xField !== 'string' || !widget.config.xField ||
          typeof widget.config.yField !== 'string' || !widget.config.yField) {
        throw new Error(`The backend returned invalid chart axes for widget: ${widget.title}.`)
      }
      const keys = widget.type === 'kpi_card' ? ['value']
        : widget.type === 'table' ? widget.config.columns.map((column) => column.name)
          : [widget.config.xField, widget.config.yField]
      const numericKey = widget.type === 'kpi_card' ? 'value'
        : widget.type === 'table' ? null : widget.config.yField
      if ((widget.type === 'kpi_card' && widget.data.length > 1) ||
          widget.data.some((row) => keys.some((key) => !Object.hasOwn(row, key)) ||
            (numericKey && row[numericKey] !== null && typeof row[numericKey] !== 'number'))) {
        throw new Error(`The backend returned invalid values for widget: ${widget.title}.`)
      }
    }
    return result
  } catch (error) {
    if (controller.signal.aborted && !signal?.aborted) {
      throw new Error('The request timed out. Please try again.')
    }
    if (error instanceof TypeError) {
      throw new Error('Could not reach the backend. Check that the Node.js API is running and permits this origin.')
    }
    throw error
  } finally {
    clearTimeout(timeout)
    signal?.removeEventListener('abort', abortFromCaller)
  }
}