import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { V51_ROLEPLAY_ANSWER_KEY_PART_1 } from '../_shared/v51RoleplayAnswerKey1.ts';
import { V51_ROLEPLAY_ANSWER_KEY_PART_2 } from '../_shared/v51RoleplayAnswerKey2.ts';
import { V51_ROLEPLAY_ANSWER_KEY_PART_3 } from '../_shared/v51RoleplayAnswerKey3.ts';
import { V51_ROLEPLAY_ANSWER_KEY_PART_4 } from '../_shared/v51RoleplayAnswerKey4.ts';
import { V51_ROLEPLAY_ANSWER_KEY_PART_5 } from '../_shared/v51RoleplayAnswerKey5.ts';
import { V51_ROLEPLAY_ANSWER_KEY_PART_6 } from '../_shared/v51RoleplayAnswerKey6.ts';
import { V51_ROLEPLAY_ANSWER_KEY_PART_7 } from '../_shared/v51RoleplayAnswerKey7.ts';

type RoleplayAnswerKey = Record<string, { turns: readonly (readonly string[])[] }>;
const V51_ROLEPLAY_ANSWER_KEY: RoleplayAnswerKey = {
  ...V51_ROLEPLAY_ANSWER_KEY_PART_1,
  ...V51_ROLEPLAY_ANSWER_KEY_PART_2,
  ...V51_ROLEPLAY_ANSWER_KEY_PART_3,
  ...V51_ROLEPLAY_ANSWER_KEY_PART_4,
  ...V51_ROLEPLAY_ANSWER_KEY_PART_5,
  ...V51_ROLEPLAY_ANSWER_KEY_PART_6,
  ...V51_ROLEPLAY_ANSWER_KEY_PART_7,
};

const allowedOrigins = new Set([
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  'https://lin-givo-pro.vercel.app',
  ...(Deno.env.get('APP_ORIGIN') ?? '').split(',').map((value) => value.trim()).filter(Boolean),
]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function cors(origin: string | null): Record<string, string> {
  const result: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };
  if (origin && allowedOrigins.has(origin)) result['Access-Control-Allow-Origin'] = origin;
  return result;
}
function reply(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('Origin');
  if (origin && !allowedOrigins.has(origin)) return reply({ error: 'Origin is not allowed.' }, 403, null);
  if (request.method === 'OPTIONS') return new Response('ok', { status: 204, headers: cors(origin) });
  if (request.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405, origin);
  if (!request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return reply({ error: 'Content-Type must be application/json.' }, 415, origin);
  }
  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '');
  if (!token) return reply({ error: 'Authentication required.' }, 401, origin);
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceRoleKey) return reply({ error: 'Content completion service is not configured.' }, 503, origin);

  const auth = createClient(url, anonKey, { global: { headers: { Authorization: 'Bearer ' + token } } });
  const { data: { user }, error: authError } = await auth.auth.getUser(token);
  if (authError || !user) return reply({ error: 'Invalid session.' }, 401, origin);

  const raw = await request.text();
  if (raw.length > 2000) return reply({ error: 'Request body is too large.' }, 413, origin);
  let body: Record<string, unknown>;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return reply({ error: 'Invalid request body.' }, 400, origin);
    body = value as Record<string, unknown>;
  } catch {
    return reply({ error: 'Invalid JSON.' }, 400, origin);
  }
  if ((body.context_type !== 'story' && body.context_type !== 'dialogue')
    || typeof body.content_id !== 'string' || !body.content_id.trim() || body.content_id.length > 200
    || typeof body.session_id !== 'string' || !uuidPattern.test(body.session_id)
    || typeof body.operation_id !== 'string' || !uuidPattern.test(body.operation_id)) {
    return reply({ error: 'Invalid content completion payload.' }, 400, origin);
  }

  const isRegularDialogue = body.context_type === 'dialogue' && body.content_id.startsWith('lesson:');
  const expectedTurnCount = body.context_type === 'dialogue' && !isRegularDialogue
    ? V51_ROLEPLAY_ANSWER_KEY[body.content_id]?.turns.length ?? -1
    : 0;
  if (expectedTurnCount < 0) return reply({ error: 'Roleplay content is not supported by the v51 verifier.' }, 404, origin);

  const admin = createClient(url, serviceRoleKey);
  const { data: session, error: sessionError } = await admin
    .from('learning_sessions')
    .select('context_type, context_id, status, active_seconds, last_heartbeat_at')
    .eq('id', body.session_id)
    .eq('user_id', user.id)
    .maybeSingle();
  if (sessionError) {
    console.error('Could not inspect content learning session:', sessionError.message);
    return reply({ error: 'Unable to verify the learning session.' }, 503, origin);
  }
  if (!session || session.context_type !== body.context_type || session.context_id !== body.content_id || !['active','completed'].includes(session.status)) {
    return reply({ error: 'The learning session does not match this content.' }, 403, origin);
  }
  const elapsed = Math.floor((Date.now() - Date.parse(session.last_heartbeat_at)) / 1000);
  const pendingSeconds = session.status === 'active' && elapsed >= 15 && elapsed <= 75 ? Math.min(elapsed, 60) : 0;
  if (session.active_seconds + pendingSeconds < 15) {
    return reply({ error: 'Continue studying before completing this content.' }, 409, origin);
  }

  if (session.status === 'active') {
    const { error: endError } = await admin.rpc('end_learning_session', {
      p_user_id: user.id,
      p_session_id: body.session_id,
    });
    if (endError) {
      console.error('Could not close content learning session:', endError.message);
      return reply({ error: 'Unable to verify the learning session.' }, 503, origin);
    }
  }
  const { data, error } = await admin.rpc('grant_v51_content_completion_reward', {
    p_user_id: user.id,
    p_context_type: body.context_type,
    p_content_id: body.content_id,
    p_session_id: body.session_id,
    p_operation_id: body.operation_id,
    p_expected_turn_count: expectedTurnCount,
  });
  if (error) {
    console.error('Could not grant content completion reward:', error.message);
    return reply({ error: 'The completion could not be verified. Continue studying and retry.' }, 409, origin);
  }
  return reply({ ok: true, reward: data }, 200, origin);
});
