export function buildAuthHeaders(): Record<string, string> {
  const apiKey = Bun.env.AGENTROPIC_API_KEY;
  return apiKey ? { Authorization: `Bearer ${apiKey}` } : {};
}
