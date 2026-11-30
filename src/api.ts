// Local backend client (replaces Firebase Auth + callable Functions for the offline demo).
export const configured = true;
export const database = {} as object;
const KEY = 'sunosaathi-uid';
// One identity per browser tab, so staff and customer can be two tabs of the same browser.
export function uid(): string {
  let value = sessionStorage.getItem(KEY);
  if (!value) {
    value = crypto.randomUUID();
    sessionStorage.setItem(KEY, value);
  }
  return value;
}
export async function login() {
  return { uid: uid() };
}
export async function call<T = any>(name: string, data: object): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/call/${name}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-uid': uid() },
      body: JSON.stringify({ data })
    });
  } catch {
    throw new Error('Cannot reach the server. Check your connection.');
  }
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.error?.message || 'Please try again.');
  return body.result as T;
}
