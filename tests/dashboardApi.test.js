import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

const source = (await readFile(new URL('../src/services/dashboardApi.js', import.meta.url), 'utf8'))
  .replace('import.meta.env.DEV', 'false')
  .replace('import.meta.env.VITE_API_BASE_URL', JSON.stringify('http://localhost:3000'))
const { generateDashboard } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`)
const dashboard = {
  id: 'dashboard', title: 'Dashboard', description: 'Overview', metadata: {}, currency: 'USD', filters: [], layout: { columns: 2 },
  widgets: [
    { id: 'metric', title: 'Metric', type: 'kpi_card', config: { valueLabel: 'Total' }, layout: { width: 1, height: 1 }, data: [{ value: 5 }] },
    ...['line_chart', 'bar_chart', 'pie_chart', 'area_chart'].map((type) => ({
      id: type, title: type, type, config: { xField: 'period', yField: 'amount' }, layout: { width: 2, height: 2 }, data: [{ period: 'Jan', amount: 10 }],
    })),
    { id: 'table', title: 'Table', type: 'table', config: { columns: [{ name: 'amount', title: 'Amount', type: 'currency' }] }, layout: { width: 2, height: 1 }, data: [{ amount: 10 }] },
  ],
}
const payload = { success: true, conversationId: 'conversation-1', dashboard }

test('posts the prompt and returns a validated dashboard', async () => {
  globalThis.fetch = async (url, options) => {
    assert.equal(url, 'http://localhost:3000/api/dashboard/generate')
    assert.equal(options.method, 'POST')
    assert.equal(options.headers['Content-Type'], 'application/json')
    assert.deepEqual(JSON.parse(options.body), { prompt: 'show sales' })
    return Response.json({ payload })
  }
  assert.deepEqual(await generateDashboard('show sales'), payload)
  globalThis.fetch = async (_url, options) => {
    assert.deepEqual(JSON.parse(options.body), { prompt: 'follow up', conversationId: 'conversation-1' })
    return Response.json({ payload })
  }
  assert.deepEqual(await generateDashboard('follow up', 'conversation-1'), payload)
})

test('rejects HTTP errors, invalid JSON, failure responses, and malformed widgets', async () => {
  globalThis.fetch = async () => Response.json({ error: { message: 'Backend error' } }, { status: 500 })
  await assert.rejects(generateDashboard('x'), /Backend error/)
  globalThis.fetch = async () => new Response('not json')
  await assert.rejects(generateDashboard('x'), /invalid JSON/)
  globalThis.fetch = async () => Response.json({ success: false })
  await assert.rejects(generateDashboard('x'), /generation failed/)
  globalThis.fetch = async () => Response.json({ payload: { ...payload, dashboard: { ...dashboard, widgets: [{ ...dashboard.widgets[0], data: [{}] }] } } })
  await assert.rejects(generateDashboard('x'), /invalid values/)
  globalThis.fetch = async () => Response.json({ payload: { ...payload, conversationId: '' } })
  await assert.rejects(generateDashboard('x'), /invalid dashboard response/)
  globalThis.fetch = async () => Response.json({ payload: { ...payload, dashboard: { ...dashboard, widgets: [{ ...dashboard.widgets[0], layout: { width: 3, height: 1 } }] } } })
  await assert.rejects(generateDashboard('x'), /invalid dashboard widget/)
  globalThis.fetch = async () => Response.json({ success: false, error: { code: 'FAILED', message: 'Could not generate' } })
  await assert.rejects(generateDashboard('x'), /Could not generate/)
  globalThis.fetch = async () => Response.json({ payload: { ...payload, dashboard: { ...dashboard, widgets: [] } } })
  assert.deepEqual((await generateDashboard('x')).dashboard.widgets, [])
})

test('reports network errors and propagates cancellation', async () => {
  globalThis.fetch = async () => { throw new TypeError('Network error') }
  await assert.rejects(generateDashboard('x'), /Could not reach the backend/)
  const controller = new AbortController()
  controller.abort()
  globalThis.fetch = async (_url, options) => {
    assert.equal(options.signal.aborted, true)
    throw new DOMException('Aborted', 'AbortError')
  }
  await assert.rejects(generateDashboard('x', undefined, controller.signal), { name: 'AbortError' })
})