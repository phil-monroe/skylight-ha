import { request } from 'undici';

const SKYLIGHT_BASE = 'https://app.ourskylight.com';

interface AuthResponse {
  data: {
    attributes: {
      token: string;
    };
  };
}

let cachedToken: string | null = null;

export async function getToken(): Promise<string> {
  if (cachedToken) return cachedToken;
  return authenticate();
}

export async function authenticate(): Promise<string> {
  const email = process.env.SKYLIGHT_EMAIL!;
  const password = process.env.SKYLIGHT_PASSWORD!;

  const res = await request(`${SKYLIGHT_BASE}/api/v3/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });

  if (res.statusCode >= 400) {
    const body = await res.body.text();
    throw new Error(`Skylight auth failed: ${res.statusCode} ${body}`);
  }

  const data = (await res.body.json()) as AuthResponse;
  cachedToken = data.data.attributes.token;
  return cachedToken;
}

export function invalidateToken(): void {
  cachedToken = null;
}
