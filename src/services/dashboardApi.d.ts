import type { GeneratePayload } from '../types/dashboard'

export function generateDashboard(prompt: string, conversationId?: string | null, signal?: AbortSignal): Promise<GeneratePayload>