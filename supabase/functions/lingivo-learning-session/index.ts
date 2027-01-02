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
  if (!url || !anonKey || !serviceRoleKey) return reply({ error: 'Learning session service is not configured.' }, 503, origin);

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
  const action = body.action;
  const admin = createClient(url, serviceRoleKey);

  if (action === 'roleplay_hint') {
    if (typeof body.session_id !== 'string' || !uuidPattern.test(body.session_id)
      || typeof body.dialogue_id !== 'string' || !body.dialogue_id.trim() || body.dialogue_id.length > 200
      || !Number.isInteger(body.turn_index) || (body.turn_index as number) < 0 || (body.turn_index as number) > 100) {
      return reply({ error: 'Invalid roleplay hint request.' }, 400, origin);
    }
    if (!V51_ROLEPLAY_ANSWER_KEY[body.dialogue_id]?.turns[body.turn_index as number]) {
      return reply({ error: 'Roleplay turn is not supported by the v51 verifier.' }, 404, origin);
    }
    const { data, error } = await admin.rpc('record_v51_roleplay_hint', {
      p_user_id: user.id,
      p_session_id: body.session_id,
      p_dialogue_id: body.dialogue_id,
      p_turn_index: body.turn_index,
    });
    if (error) {
      console.error('Could not record roleplay hint usage:', error.message);
      return reply({ error: 'Unable to record this roleplay hint.' }, 409, origin);
    }
    return reply({ ok: true, hint: data }, 200, origin);
  }

  if (action === 'roleplay_turn') {
    if (typeof body.session_id !== 'string' || !uuidPattern.test(body.session_id)
      || typeof body.dialogue_id !== 'string' || !body.dialogue_id.trim() || body.dialogue_id.length > 200
      || !Number.isInteger(body.turn_index) || (body.turn_index as number) < 0 || (body.turn_index as number) > 100
      || typeof body.response_text !== 'string' || !body.response_text.trim() || body.response_text.length > 1000) {
      return reply({ error: 'Invalid roleplay turn evidence.' }, 400, origin);
    }
    const answerKey = V51_ROLEPLAY_ANSWER_KEY[body.dialogue_id];
    const patterns = answerKey?.turns[body.turn_index as number];
    if (!answerKey || !patterns) return reply({ error: 'Roleplay content is not supported by the v51 verifier.' }, 404, origin);

    const { data: session, error: sessionError } = await admin.from('learning_sessions')
      .select('id, context_type, context_id, status')
      .eq('id', body.session_id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (sessionError) return reply({ error: 'Unable to verify the roleplay session.' }, 503, origin);
    if (!session || session.context_type !== 'dialogue' || session.context_id !== body.dialogue_id || session.status !== 'active') {
      return reply({ error: 'An active owned roleplay session is required.' }, 403, origin);
    }

    const responseText = body.response_text.trim();
    const wordCount = responseText.split(/\s+/).filter(Boolean).length;
    const matched = patterns.some((pattern) => {
      try { return new RegExp(pattern, 'i').test(responseText); } catch { return false; }
    });
    const { data, error } = await admin.rpc('record_v51_roleplay_turn_evidence', {
      p_user_id: user.id,
      p_session_id: body.session_id,
      p_dialogue_id: body.dialogue_id,
      p_turn_index: body.turn_index,
      p_word_count: wordCount,
      p_matched: matched,
    });
    if (error) {
      console.error('Could not record verified roleplay turn:', error.message);
      return reply({ error: 'Unable to record this verified roleplay turn.' }, 409, origin);
    }
    return reply({ ok: true, evidence: data, matched, word_count: wordCount }, 200, origin);
  }

  if (action === 'event') {
    const eventTypes = ['story_page','dialogue_line','dialogue_quiz_answer','dialogue_turn'];
    if (typeof body.session_id !== 'string' || !uuidPattern.test(body.session_id)
      || typeof body.event_type !== 'string' || !eventTypes.includes(body.event_type)
      || typeof body.event_key !== 'string' || !body.event_key.trim() || body.event_key.length > 200
      || !Number.isInteger(body.event_index) || (body.event_index as number) < 0 || (body.event_index as number) > 1000) {
      return reply({ error: 'Invalid learning session event.' }, 400, origin);
    }
    const { data, error } = await admin.rpc('record_learning_session_event', {
      p_user_id: user.id,
      p_session_id: body.session_id,
      p_event_type: body.event_type,
      p_event_key: body.event_key,
      p_event_index: body.event_index,
    });
    if (error) {
      console.error('Could not record learning session event:', error.message);
      return reply({ error: 'Unable to record this learning event.' }, 409, origin);
    }
    return reply({ ok: true, event: data }, 200, origin);
  }

  if (action === 'start') {
    if (typeof body.context_type !== 'string' || !['lesson','story','dialogue','review'].includes(body.context_type)
      || typeof body.context_id !== 'string' || !body.context_id.trim() || body.context_id.length > 200) {
      return reply({ error: 'Invalid learning session context.' }, 400, origin);
    }
    const sessionId = crypto.randomUUID();
    const { data, error } = await admin.rpc('start_learning_session', {
      p_user_id: user.id,
      p_session_id: sessionId,
      p_context_type: body.context_type,
      p_context_id: body.context_id,
    });
    if (error) {
      console.error('Could not start learning session:', error.message);
      return reply({ error: 'Unable to start the learning session.' }, 503, origin);
    }
    return reply({ ok: true, session: data }, 200, origin);
  }

  if ((action === 'heartbeat' || action === 'end')
    && typeof body.session_id === 'string' && uuidPattern.test(body.session_id)) {
    const rpc = action === 'heartbeat' ? 'heartbeat_learning_session' : 'end_learning_session';
    const { data, error } = await admin.rpc(rpc, {
      p_user_id: user.id,
      p_session_id: body.session_id,
    });
    if (error) {
      console.error('Could not update learning session:', error.message);
      return reply({ error: 'Unable to update the learning session.' }, 503, origin);
    }
    return reply({ ok: true, session: data }, 200, origin);
  }
  return reply({ error: 'Invalid learning session action.' }, 400, origin);
});
