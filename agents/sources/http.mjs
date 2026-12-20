// Small fetch helper with a timeout and one retry, shared by the source agents.
export async function getJSON(url, init = {}, { timeoutMs = 30000, retries = 2 } = {}) {
  for (let attempt = 0; ; attempt++) {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal, headers: { accept: "application/json", "user-agent": "blv-rfp-radar", ...(init.headers || {}) } });
      if (!res.ok) throw new Error(`${res.status} ${res.statusText} from ${new URL(url).host}`);
      return await res.json();
    } catch (err) {
      if (attempt >= retries) throw err;
      await new Promise((r) => setTimeout(r, 5000 * (attempt + 1)));
    } finally {
      clearTimeout(t);
    }
  }
}
export const postJSON = (url, body, opts) =>
  getJSON(url, { method: "POST", body: JSON.stringify(body), headers: { "content-type": "application/json" } }, opts);
