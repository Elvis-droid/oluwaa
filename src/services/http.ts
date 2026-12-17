export class NetworkError extends Error {}

/** fetch + JSON with a timeout. Throws NetworkError when the request can't complete. */
export async function getJson(url: string, timeoutMs = 8000): Promise<any> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } catch (e: any) {
    if (e?.name === "AbortError" || e instanceof TypeError) {
      throw new NetworkError(e?.message ?? "network");
    }
    throw e;
  } finally {
    clearTimeout(timer);
  }
}
