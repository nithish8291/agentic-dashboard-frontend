# Sales Intelligence frontend

React + TypeScript frontend for a Node.js dashboard API. The browser only calls the REST API; agent execution, MCP connections, credentials, and database access remain on the backend.

## Run locally

1. Configure and start the Node.js backend on port 3000.
2. In this directory:

   ```powershell
   npm install
   Copy-Item .env.example .env
   npm run dev
   ```

3. Open the Vite URL and submit a prompt. The previous dashboard remains visible while a request is running or after a failure. Refresh regenerates the last successful prompt.

`VITE_API_BASE_URL` defaults to `http://localhost:3000`. Set it in `.env` to the backend origin; restart Vite after changing it. Vite proxies local `/api` requests to that origin. Production builds call the configured origin directly, so the backend must allow the frontend's origin and the `POST`, `OPTIONS`, and `Content-Type` CORS requirements. Never put credentials in Vite environment variables.

## API contract

The frontend sends `POST /api/dashboard/generate` with JSON `{ "prompt": "..." }`, adding `conversationId` on subsequent requests. A successful response contains `{ "payload": { "success": true, "conversationId": "...", "dashboard": { "id": "...", "title": "...", "description": "...", "currency": "USD", "filters": [], "layout": { "columns": 2 }, "widgets": [], "metadata": {} } } }`. Errors use the top-level shape `{ "success": false, "error": { "code": "...", "message": "..." } }`.

Widgets use the structured dashboard schema defined by the backend's `src/types/dashboard.types.ts`:

- Every widget has a unique `id`, `title`, `type`, `data`, `config`, and numeric `layout.width` and `layout.height` grid spans. `dashboard.layout.columns` sets the number of columns; narrow screens use one column.
- `kpi_card`: the single data row contains a numeric or null `value`; `format`, `currency`, `icon`, and `valueLabel` are optional config fields.
- `line_chart`, `bar_chart`, `pie_chart`, `area_chart`: `config.xField` and `config.yField` identify row fields; the y value is numeric or null. Axis labels are optional.
- `table`: `config.columns` is an array of `{ "name": "field", "title": "Heading", "type": "string" }` objects. Types include string, number, currency, percent, date, and boolean.
- Empty data arrays show an empty state.

Conversation context is held in memory by the backend and may be lost after a backend restart. Clear the conversation and submit a new prompt if previous context is unavailable. Refresh regenerates the last successful prompt through the generate endpoint; structured dashboards cannot use the legacy refresh endpoint.

### Backend requirements

Use the backend version whose generate handler accepts `prompt` and returns `StructuredDashboardResponseSchema` with populated widget data. Enable CORS for the production frontend origin; no MCP logic needs to move into the frontend. The backend must also have working agent and database configuration.

## Verification

Run `node --test tests`, `npm run lint`, and `npm run build`. For a live end-to-end check:

1. Start the configured backend and frontend, then submit a sales dashboard prompt.
2. In browser Network tools, verify the first request contains `prompt`, the response matches the schema above, and a follow-up request includes the returned `conversationId`. Confirm the returned KPI, chart, and table data and layout match the backend response.
3. Submit a second prompt and confirm the first dashboard stays visible while loading and is replaced on success. Use Refresh to regenerate the last successful prompt.
4. Stop the backend or submit a request that fails; confirm an error is shown and the previous dashboard remains visible. Restart the backend and retry.
5. Check theme, palette, widget reordering, and narrow-screen layout. Browser CORS or backend credential failures must be resolved on the backend.