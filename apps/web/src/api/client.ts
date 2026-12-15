export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`/labs/api/v1/${path}`, {
    ...init,
    signal: init?.signal ?? AbortSignal.timeout(7000),
    headers: { ...(init?.body ? { "content-type": "application/json" } : {}), ...init?.headers }
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return response.json() as Promise<T>;
}
