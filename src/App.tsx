import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  sortableKeyboardCoordinates,
  arrayMove,
} from '@dnd-kit/sortable'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import {
  BarChart3,
  Check,
  ChevronDown,
  CircleHelp,
  Command,
  Eraser,
  Moon,
  Send,
  Settings2,
  Sparkles,
  Sun,
  X,
} from 'lucide-react'
import { generateDashboard } from './services/dashboardApi.js'
import DashboardRenderer from './components/DashboardRenderer'
import { dashboardWidgets } from './components/widgetAdapter'
import {
  DashboardLoading,
  RefreshIcon,
} from './components/DashboardChrome'
import type {
  GeneratedDashboard,
  Palette,
} from './types/dashboard'
import './App.css'

type Theme = 'light' | 'dark' | 'system'
type ConnectionState = 'idle' | 'connecting' | 'connected' | 'offline'
type Message = {
  id: string
  role: 'user' | 'assistant'
  text: string
  error?: boolean
}

const STORAGE_KEYS = {
  theme: 'sales-intelligence-theme',
  palette: 'sales-intelligence-palette',
  layout: 'sales-intelligence-widget-layout',
}

const PALETTES: Palette[] = [
  { label: 'Ocean Blue', colors: ['#3277d3', '#54b6b5', '#77a9ee', '#1d4f91', '#9bc4f3'] },
  { label: 'Professional', colors: ['#5269c8', '#41a6a0', '#e5a84b', '#d97565', '#8f78bd'] },
  { label: 'Vibrant', colors: ['#6858d5', '#ed7d47', '#27a99a', '#df5d83', '#e8b53c'] },
  { label: 'Earth', colors: ['#668c63', '#b27b4f', '#d0a84c', '#547a77', '#a8a16b'] },
  { label: 'Monochrome', colors: ['#526071', '#738194', '#909bab', '#adb5c0', '#c8cdd5'] },
]

const QUICK_PROMPTS = [
  'Show sales performance for the last 12 months.',
  'Show the top 10 products by revenue.',
  'Compare renewal and normal orders.',
  'Which organizations generated the highest revenue?',
  'Show monthly sales trends.',
]

function readStored<T>(
  key: string,
  fallback: T,
  isValid: (value: unknown) => value is T,
): T {
  try {
    const stored = localStorage.getItem(key)
    if (!stored) return fallback
    const parsed: unknown = JSON.parse(stored)
    return isValid(parsed) ? parsed : fallback
  } catch (error) {
    console.warn(`Could not read the saved ${key} preference.`, error)
    return fallback
  }
}

function persist(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch (error) {
    console.error(`Could not save the ${key} preference.`, error)
  }
}

function isTheme(value: unknown): value is Theme {
  return value === 'light' || value === 'dark' || value === 'system'
}

function isPalette(value: unknown): value is string {
  return typeof value === 'string' && PALETTES.some((palette) => palette.label === value)
}

function isStringArray(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((item) => typeof item === 'string')
}

function ThemeGlyph({ theme }: { theme: Theme }) {
  if (theme === 'dark') return <Moon size={16} aria-hidden="true" />
  if (theme === 'light') return <Sun size={16} aria-hidden="true" />
  return <Command size={16} aria-hidden="true" />
}

function App() {
  const [order, setOrder] = useState(() =>
    readStored(STORAGE_KEYS.layout, [], isStringArray),
  )
  const [theme, setTheme] = useState<Theme>(() =>
    readStored(STORAGE_KEYS.theme, 'system', isTheme),
  )
  const [paletteName, setPaletteName] = useState(() =>
    readStored(STORAGE_KEYS.palette, 'Ocean Blue', isPalette),
  )
  const [dashboard, setDashboard] = useState<GeneratedDashboard | null>(null)
  const [lastPrompt, setLastPrompt] = useState<string | null>(null)
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: 'Welcome to Sales Intelligence. Ask a question or choose an example to build a dashboard.',
    },
  ])
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [connection, setConnection] = useState<ConnectionState>('idle')
  const [lastRefreshed, setLastRefreshed] = useState<string | null>(null)
  const [period, setPeriod] = useState('Last 12 months')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const controllerRef = useRef<AbortController | null>(null)
  const conversationRef = useRef<string | null>(null)
  const toastTimerRef = useRef<number | null>(null)
  const chatEndRef = useRef<HTMLDivElement | null>(null)

  const palette = PALETTES.find((item) => item.label === paletteName) ?? PALETTES[0]
  const widgets = useMemo(() => dashboard ? dashboardWidgets(dashboard) : [], [dashboard])
  const sortedWidgets = useMemo(() => {
    const byId = new Map(widgets.map((widget) => [widget.id, widget]))
    const ordered = order.flatMap((id) => {
      const widget = byId.get(id)
      return widget ? [widget] : []
    })
    const orderedIds = new Set(ordered.map((widget) => widget.id))
    return [...ordered, ...widgets.filter((widget) => !orderedIds.has(widget.id))]
  }, [order, widgets])

  const notify = useCallback((kind: 'success' | 'error', text: string) => {
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    setToast({ kind, text })
    toastTimerRef.current = window.setTimeout(() => setToast(null), 4200)
  }, [])

  const appendMessage = useCallback((role: Message['role'], text: string, error = false) => {
    setMessages((current) => [
      ...current,
      { id: `${Date.now()}-${Math.random()}`, role, text, error },
    ])
  }, [])

  const runGenerate = useCallback(
    async (message: string, showUserMessage: boolean) => {
      if (controllerRef.current) return
      const controller = new AbortController()
      controllerRef.current = controller
      if (showUserMessage) appendMessage('user', message)
      setBusy(true)
      setConnection('connecting')

      try {
        const response = await generateDashboard(message, conversationRef.current, controller.signal)
        conversationRef.current = response.conversationId
        setConnection('connected')
        setDashboard(response.dashboard)
        setLastPrompt(message)
        setLastRefreshed(new Date().toISOString())
        appendMessage('assistant', `Dashboard generated: ${response.dashboard.title}`)
      } catch (error) {
        if (controller.signal.aborted) return
        const text =
          error instanceof Error ? error.message : 'The sales agent request failed.'
        setConnection('offline')
        appendMessage('assistant', `**Request failed:** ${text}`, true)
        notify('error', text)
      } finally {
        if (controllerRef.current === controller) {
          controllerRef.current = null
          setBusy(false)
        }
      }
    },
    [appendMessage, notify],
  )

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    persist(STORAGE_KEYS.theme, theme)
  }, [theme])

  useEffect(() => {
    persist(STORAGE_KEYS.palette, paletteName)
  }, [paletteName])

  useEffect(() => {
    persist(STORAGE_KEYS.layout, order)
  }, [order])

  useEffect(() => {
    return () => {
      controllerRef.current?.abort()
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current)
    }
  }, [])

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages, busy])

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 7 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const message = input.trim()
    if (!message || busy) return
    setInput('')
    void runGenerate(message, true)
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      if (!busy && input.trim()) {
        const message = input.trim()
        setInput('')
        void runGenerate(message, true)
      }
    }
  }

  const handleRefresh = async () => {
    if (lastPrompt) await runGenerate(lastPrompt, false)
  }

  const handlePeriodChange = (nextPeriod: string) => {
    setPeriod(nextPeriod)
    if (nextPeriod === period || busy) return
    const prompt =
      nextPeriod === 'Year to date'
        ? 'Show sales performance for the current year to date.'
        : `Show sales performance for the ${nextPeriod.toLowerCase()}.`
    void runGenerate(prompt, true)
  }

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event
    if (!over || active.id === over.id) return
    const ids = sortedWidgets.map((widget) => widget.id)
    const oldIndex = ids.indexOf(String(active.id))
    const newIndex = ids.indexOf(String(over.id))
    if (oldIndex < 0 || newIndex < 0) return
    setOrder(arrayMove(ids, oldIndex, newIndex))
  }

  const handleClearConversation = () => {
    if (controllerRef.current) return
    conversationRef.current = null
    setDashboard(null)
    setLastPrompt(null)
    setConnection('idle')
    setPeriod('Last 12 months')
    setOrder([])
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        text: 'Conversation cleared. Ask a sales question to build a new dashboard.',
      },
    ])
    setLastRefreshed(null)
  }

  const handleResetLayout = () => {
    if (!window.confirm('Reset the dashboard widget order to its default layout?')) return
    setOrder(widgets.map((widget) => widget.id))
    notify('success', 'Dashboard layout reset.')
  }

  const selectPrompt = (prompt: string) => {
    if (busy) return
    void runGenerate(prompt, true)
  }

  const refreshedLabel = lastRefreshed
    ? new Intl.DateTimeFormat(undefined, {
        dateStyle: 'medium',
        timeStyle: 'short',
      }).format(new Date(lastRefreshed))
    : 'Not refreshed yet'

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand">
          <div className="brand-mark">
            <BarChart3 size={19} aria-hidden="true" />
          </div>
          <div className="brand-copy">
            <strong>Sales Intelligence</strong>
            <span>Business analytics</span>
          </div>
        </div>
        <div className="topbar-center">
          <span className="dashboard-context">Current dashboard</span>
          <span className="dashboard-name">{dashboard?.title ?? 'Sales overview'}</span>
        </div>
        <div className="topbar-actions">
          <div className={`connection-status ${connection}`} aria-live="polite">
            <span className="status-dot" />
            {connection === 'connected'
              ? 'Connected'
              : connection === 'connecting'
                ? 'Connecting'
                : connection === 'idle' ? 'Not connected' : 'Request failed'}
          </div>
          <button
            type="button"
            className="button button-secondary top-refresh"
            onClick={() => void handleRefresh()}
            disabled={busy || !lastPrompt}
          >
            <RefreshIcon spinning={busy} />
            <span>Refresh data</span>
          </button>
          <div className="settings-wrap">
            <button
              type="button"
              className={`icon-button settings-trigger${settingsOpen ? ' active' : ''}`}
              aria-label={settingsOpen ? 'Close settings' : 'Open settings'}
              aria-expanded={settingsOpen}
              onClick={() => setSettingsOpen((open) => !open)}
            >
              {settingsOpen ? <X size={17} /> : <Settings2 size={17} />}
            </button>
            {settingsOpen && (
              <section className="settings-popover" aria-label="Appearance settings">
                <div className="settings-title">
                  <div>
                    <strong>Appearance</strong>
                    <span>Personalize your workspace</span>
                  </div>
                  <button
                    className="subtle-icon-button"
                    type="button"
                    aria-label="Close settings"
                    onClick={() => setSettingsOpen(false)}
                  >
                    <X size={16} />
                  </button>
                </div>
                <fieldset className="settings-field">
                  <legend>Theme</legend>
                  <div className="theme-options">
                    {(['light', 'dark', 'system'] as Theme[]).map((option) => (
                      <button
                        key={option}
                        type="button"
                        className={`theme-option${theme === option ? ' selected' : ''}`}
                        onClick={() => setTheme(option)}
                      >
                        <ThemeGlyph theme={option} />
                        <span>{option[0].toUpperCase() + option.slice(1)}</span>
                        {theme === option && <Check size={13} />}
                      </button>
                    ))}
                  </div>
                </fieldset>
                <fieldset className="settings-field">
                  <legend>Chart colors</legend>
                  <div className="palette-options">
                    {PALETTES.map((option) => (
                      <button
                        key={option.label}
                        type="button"
                        className={`palette-option${paletteName === option.label ? ' selected' : ''}`}
                        onClick={() => setPaletteName(option.label)}
                      >
                        <span className="palette-swatches" aria-hidden="true">
                          {option.colors.slice(0, 4).map((color) => (
                            <i key={color} style={{ backgroundColor: color }} />
                          ))}
                        </span>
                        <span>{option.label}</span>
                        {paletteName === option.label && <Check size={13} />}
                      </button>
                    ))}
                  </div>
                </fieldset>
              </section>
            )}
          </div>
          <button
            type="button"
            className="icon-button help-button"
            aria-label="Dashboard help"
            title="Dashboard data comes from your connected sales agent"
            onClick={() =>
              notify('success', 'Ask a question to update the dashboard with live backend data.')
            }
          >
            <CircleHelp size={17} />
          </button>
        </div>
      </header>

      <main className="workspace">
        <aside className="assistant-panel">
          <div className="panel-heading assistant-heading">
            <div className="assistant-title-wrap">
              <div className="assistant-avatar">
                <Sparkles size={16} aria-hidden="true" />
              </div>
              <div>
                <h1>AI Assistant</h1>
                <span>Ask about your sales data</span>
              </div>
            </div>
            <button
              type="button"
              className="subtle-icon-button"
              title="Clear conversation"
              aria-label="Clear conversation"
              onClick={handleClearConversation}
              disabled={busy}
            >
              <Eraser size={16} />
            </button>
          </div>

          <div className="chat-history" aria-live="polite" aria-label="Conversation">
            {messages.map((message) => (
              <div
                className={`message-row ${message.role}${message.error ? ' message-error' : ''}`}
                key={message.id}
              >
                {message.role === 'assistant' && (
                  <div className="message-avatar">
                    <Sparkles size={13} aria-hidden="true" />
                  </div>
                )}
                <div className="message-bubble">
                  <div className="message-meta">
                    {message.role === 'assistant' ? 'Sales assistant' : 'You'}
                  </div>
                  {message.role === 'assistant' ? (
                    <div className="markdown-body">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{message.text}</ReactMarkdown>
                    </div>
                  ) : (
                    <p>{message.text}</p>
                  )}
                </div>
              </div>
            ))}
            {busy && (
              <div className="message-row assistant">
                <div className="message-avatar">
                  <Sparkles size={13} aria-hidden="true" />
                </div>
                <div className="message-bubble loading-message" role="status">
                  <span className="typing-dots"><i /><i /><i /></span>
                  <span>Analyzing your sales data…</span>
                </div>
              </div>
            )}
            <div ref={chatEndRef} />
          </div>

          {!busy && (
            <div className="quick-prompts">
              <div className="quick-prompts-title">
                <span>Try asking</span>
                <ChevronDown size={13} aria-hidden="true" />
              </div>
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  type="button"
                  className="quick-prompt"
                  key={prompt}
                  onClick={() => selectPrompt(prompt)}
                >
                  {prompt}
                </button>
              ))}
            </div>
          )}

          <form className="composer" onSubmit={handleSubmit}>
            <label className="sr-only" htmlFor="assistant-input">
              Ask a business question
            </label>
            <textarea
              id="assistant-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Ask a question about your sales…"
              rows={2}
              disabled={busy}
            />
            <div className="composer-footer">
              <span><kbd>Enter</kbd> to send · <kbd>Shift + Enter</kbd> for a new line</span>
              <button
                type="submit"
                className="send-button"
                disabled={!input.trim() || busy}
                aria-label="Send message"
              >
                <Send size={15} aria-hidden="true" />
              </button>
            </div>
          </form>
        </aside>

        <section className="dashboard-panel" aria-label="Sales dashboard">
          <div className="dashboard-heading">
            <div className="dashboard-heading-copy">
              <div className="eyebrow">OVERVIEW</div>
              <h2>{dashboard?.title ?? 'Sales overview'}</h2>
              <p>{dashboard?.description ?? 'Your sales performance, at a glance.'}</p>
            </div>
            <div className="dashboard-controls">
              <label className="period-select">
                <span className="sr-only">Reporting period</span>
                <select
                  value={period}
                  onChange={(event) => handlePeriodChange(event.target.value)}
                  disabled={busy}
                >
                  <option>Last 12 months</option>
                  <option>Last 6 months</option>
                  <option>Last 3 months</option>
                  <option>Year to date</option>
                </select>
                <ChevronDown size={14} aria-hidden="true" />
              </label>
              <button
                type="button"
                className="button button-secondary panel-refresh"
                onClick={() => void handleRefresh()}
                disabled={busy || !lastPrompt}
              >
                <RefreshIcon spinning={busy} />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                className="button button-quiet reset-button"
                onClick={handleResetLayout}
              >
                <span>Reset layout</span>
              </button>
            </div>
          </div>

          <div className="dashboard-meta">
            <span className="refresh-caption">
              <span className="refresh-dot" />
              Last refreshed: {refreshedLabel}
            </span>
            <span className="data-source-note">
              {connection === 'connected'
                ? 'Live data from your sales agent'
                : 'Waiting for sales agent connection'}
            </span>
          </div>

          {busy && !dashboard ? (
            <DashboardLoading />
          ) : (
            <DndContext
              sensors={sensors}
              collisionDetection={closestCenter}
              onDragEnd={handleDragEnd}
            >
              <DashboardRenderer widgets={sortedWidgets} palette={palette} currency={dashboard?.currency ?? 'USD'} columns={dashboard?.layout.columns ?? 1} />
            </DndContext>
          )}
          {!busy && sortedWidgets.length === 0 && (
            <div className="dashboard-empty">
              <BarChart3 size={22} />
              <strong>{dashboard ? 'No visualizations were returned' : 'No dashboard yet'}</strong>
              <span>Ask the assistant a sales question to generate dashboard data.</span>
            </div>
          )}
        </section>
      </main>

      {toast && (
        <div className={`toast ${toast.kind}`} role={toast.kind === 'error' ? 'alert' : 'status'}>
          <span className="toast-indicator">{toast.kind === 'success' ? <Check size={15} /> : <X size={15} />}</span>
          <span>{toast.text}</span>
          <button
            type="button"
            className="toast-close"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
          >
            <X size={14} />
          </button>
        </div>
      )}

      <footer className="app-footer">
        <span>Sales Intelligence</span>
        <span><Sparkles size={12} /> Powered by your connected analytics agent</span>
      </footer>
    </div>
  )
}

export default App
