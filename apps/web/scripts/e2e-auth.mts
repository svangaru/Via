/**
 * Throwaway signed-in users for end-to-end scripts (Dec 18, 2026). Inserts a
 * confirmed email user straight into auth.users (the via_on_auth_user_created
 * trigger adds the public.users row), signs in with the publishable key to
 * get a real session, and builds the @supabase/ssr cookie the app reads.
 * `deleteTestUser` removes the auth user; the delete trigger removes
 * public.users and everything that cascades from it.
 *
 * Emails end in @example.invalid so nothing is ever sent.
 */
import { randomBytes } from "node:crypto";
import { createClient, type Session } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import WebSocket from "ws";
import { prisma } from "@via/db/client";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
/** Node 20 has no global WebSocket; the Realtime client needs one. */
export const realtimeTransport = { transport: WebSocket as unknown as typeof globalThis.WebSocket };
const key = (process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)!;

export interface TestUser {
  id: string;
  email: string;
  name: string;
  session: Session;
  /** Cookie header that signs a request in to the app. */
  cookie: string;
}

/** The cookies @supabase/ssr would set for this session. */
async function sessionCookie(session: Session): Promise<string> {
  const jar = new Map<string, string>();
  const client = createServerClient(url, key, {
    realtime: realtimeTransport,
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  });
  const { error } = await client.auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token });
  if (error) throw error;
  return [...jar].map(([n, v]) => `${n}=${v}`).join("; ");
}

export async function createTestUser(name: string): Promise<TestUser> {
  const email = `e2e-${randomBytes(5).toString("hex")}@example.invalid`;
  const password = randomBytes(18).toString("base64url");
  const rows = await prisma.$queryRaw<{ id: string }[]>`
    INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                            raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                            confirmation_token, recovery_token, email_change_token_new, email_change)
    VALUES ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated', 'authenticated', ${email},
            extensions.crypt(${password}, extensions.gen_salt('bf')), now(),
            '{"provider":"email","providers":["email"]}'::jsonb, ${JSON.stringify({ full_name: name, name })}::jsonb, now(), now(),
            '', '', '', '')
    RETURNING id::text`;
  const id = rows[0].id;
  try {
    return await finishTestUser(id, email, password, name);
  } catch (err) {
    await deleteTestUser(id);
    throw err;
  }
}

async function finishTestUser(id: string, email: string, password: string, name: string): Promise<TestUser> {
  await prisma.$executeRaw`
    INSERT INTO auth.identities (id, user_id, provider_id, provider, identity_data, created_at, updated_at, last_sign_in_at)
    VALUES (gen_random_uuid(), ${id}::uuid, ${id}, 'email',
            ${JSON.stringify({ sub: id, email, email_verified: true })}::jsonb, now(), now(), now())`;
  // The trigger may not copy the display name for email users; set it.
  await prisma.user.update({ where: { id }, data: { name } });

  const anon = createClient(url, key, { auth: { persistSession: false }, realtime: realtimeTransport });
  const { data, error } = await anon.auth.signInWithPassword({ email, password });
  if (error || !data.session) throw error ?? new Error("No session");
  return { id, email, name, session: data.session, cookie: await sessionCookie(data.session) };
}

export async function deleteTestUser(id: string): Promise<void> {
  await prisma.$executeRaw`DELETE FROM auth.users WHERE id = ${id}::uuid`;
  await prisma.user.deleteMany({ where: { id } });
}
