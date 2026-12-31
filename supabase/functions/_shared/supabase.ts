import { createClient, type SupabaseClient, type User } from 'npm:@supabase/supabase-js@2';

export function createServiceClient(): SupabaseClient {
  const url = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !serviceRoleKey) {
    throw new Error('SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY belum diset.');
  }
  return createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function getBearerToken(request: Request): string | null {
  const header = request.headers.get('Authorization') || '';
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  return match ? match[1].trim() : null;
}

/**
 * Memvalidasi JWT pengguna memakai Supabase Auth (server-side).
 */
export async function getAuthenticatedUser(
  request: Request,
): Promise<{ user: User | null; error: string | null }> {
  const token = getBearerToken(request);
  if (!token) {
    return { user: null, error: 'Sesi tidak ditemukan. Silakan login ulang.' };
  }
  const client = createServiceClient();
  const { data, error } = await client.auth.getUser(token);
  if (error || !data?.user) {
    return { user: null, error: 'Sesi tidak valid atau sudah kedaluwarsa.' };
  }
  return { user: data.user, error: null };
}

export function getAppUrl(): string {
  const raw = Deno.env.get('APP_URL') || 'http://localhost:3000';
  return raw.replace(/\/+$/, '');
}

export function getFunctionUrl(name: string): string {
  const base = (Deno.env.get('SUPABASE_URL') || '').replace(/\/+$/, '');
  return `${base}/functions/v1/${name}`;
}
