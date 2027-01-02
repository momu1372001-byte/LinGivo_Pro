import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const allowedOrigins = new Set([
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  ...(Deno.env.get('APP_ORIGIN') ?? '').split(',').map((value) => value.trim()).filter(Boolean),
]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function headers(origin: string | null): Record<string, string> {
  const value: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };
  if (origin && allowedOrigins.has(origin)) value['Access-Control-Allow-Origin'] = origin;
  return value;
}
function reply(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...headers(origin), 'Content-Type': 'application/json' },
  });
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('Origin');
  if (origin && !allowedOrigins.has(origin)) return reply({ error: 'Origin is not allowed.' }, 403, null);
  if (request.method === 'OPTIONS') return new Response('ok', { status: 204, headers: headers(origin) });
  if (request.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405, origin);
  if (!request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return reply({ error: 'Content-Type must be application/json.' }, 415, origin);
  }

  const authorization = request.headers.get('Authorization') ?? '';
  const token = authorization.replace(/^Bearer\s+/i, '');
  if (!token) return reply({ error: 'Authentication required.' }, 401, origin);

  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceRoleKey) return reply({ error: 'Learning activity service is not configured.' }, 503, origin);

  const authClient = createClient(url, anonKey, { global: { headers: { Authorization: 'Bearer ' + token } } });
  const { data: { user }, error: authError } = await authClient.auth.getUser(token);
  if (authError || !user) return reply({ error: 'Invalid session.' }, 401, origin);

  const raw = await request.text();
  if (raw.length > 4000) return reply({ error: 'Request body is too large.' }, 413, origin);
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return reply({ error: 'Invalid request body.' }, 400, origin);
    body = parsed as Record<string, unknown>;
  } catch {
    return reply({ error: 'Invalid JSON.' }, 400, origin);
  }

  // Only a review already committed by apply_vocabulary_review is accepted.
  // Lesson completions and economy rewards stay disabled until answer-level
  // validation is implemented; a browser-supplied completion claim is not proof.
  const wordId = body.word_id;
  const revision = body.content_revision;
  const reviewOperationId = body.review_operation_id;
  if (typeof wordId !== 'string' || wordId.length < 1 || wordId.length > 200
    || revision !== 'v51'
    || typeof reviewOperationId !== 'string' || !uuidPattern.test(reviewOperationId)) {
    return reply({ error: 'Only a valid v51 review event can be recorded.' }, 400, origin);
  }

  const admin = createClient(url, serviceRoleKey);
  const { data: event, error: eventError } = await admin
    .from('vocabulary_review_events')
    .select('id,grade')
    .eq('user_id', user.id)
    .eq('word_id', wordId)
    .eq('content_revision', revision)
    .eq('client_operation_id', reviewOperationId)
    .maybeSingle();
  if (eventError) {
    console.error('Could not verify review event:', eventError.message);
    return reply({ error: 'Unable to verify the saved review.' }, 503, origin);
  }
  if (!event) return reply({ error: 'The review event does not exist for this account.' }, 404, origin);

  const { data, error } = await admin.rpc('record_learning_activity', {
    p_user_id: user.id,
    p_activity_type: 'review_completed',
    p_source_id: wordId,
    p_operation_id: reviewOperationId,
    p_active_seconds: 0,
    p_xp_earned: 0,
  });
  if (error) {
    console.error('Could not record verified review activity:', error.message);
    return reply({ error: 'Unable to record learning activity.' }, 503, origin);
  }
  return reply({ ok: true, activity: data, review_grade: event.grade }, 200, origin);
});
