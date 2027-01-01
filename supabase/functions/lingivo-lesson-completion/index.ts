import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { V51_LESSON_ANSWER_KEY } from '../_shared/v51LessonAnswerKey.ts';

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
  const value: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };
  if (origin && allowedOrigins.has(origin)) value['Access-Control-Allow-Origin'] = origin;
  return value;
}
function reply(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json' },
  });
}
function normalizeAnswer(value: string): string {
  return value.normalize('NFKC').trim().replace(/[.!?؟،,;:]+$/u, '').replace(/\s+/gu, ' ').toLocaleLowerCase();
}
async function fingerprint(value: unknown): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(value));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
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
  if (!url || !anonKey || !serviceRoleKey) return reply({ error: 'Lesson completion service is not configured.' }, 503, origin);

  const authClient = createClient(url, anonKey, { global: { headers: { Authorization: 'Bearer ' + token } } });
  const { data: { user }, error: authError } = await authClient.auth.getUser(token);
  if (authError || !user) return reply({ error: 'Invalid session.' }, 401, origin);

  const raw = await request.text();
  if (raw.length > 12000) return reply({ error: 'Request body is too large.' }, 413, origin);
  let body: Record<string, unknown>;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return reply({ error: 'Invalid request body.' }, 400, origin);
    body = parsed as Record<string, unknown>;
  } catch {
    return reply({ error: 'Invalid JSON.' }, 400, origin);
  }

  const lessonId = body.lesson_id;
  const revision = body.content_revision;
  const operationId = body.operation_id;
  const durationSeconds = body.duration_seconds;
  const answers = body.answers;
  if (revision !== 'v51' || typeof lessonId !== 'string' || !Object.hasOwn(V51_LESSON_ANSWER_KEY, lessonId)
    || typeof operationId !== 'string' || !uuidPattern.test(operationId)
    || !Number.isInteger(durationSeconds) || (durationSeconds as number) < 0 || (durationSeconds as number) > 86400
    || !Array.isArray(answers)) {
    return reply({ error: 'Invalid lesson attempt payload.' }, 400, origin);
  }

  const answerKey = V51_LESSON_ANSWER_KEY[lessonId];
  const expectedIds = Object.keys(answerKey);
  if (answers.length !== expectedIds.length) return reply({ error: 'The attempt must include every lesson exercise exactly once.' }, 400, origin);

  const submitted = new Map<string, string>();
  for (const item of answers) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) return reply({ error: 'Invalid answer item.' }, 400, origin);
    const answer = item as Record<string, unknown>;
    if (typeof answer.question_id !== 'string' || typeof answer.answer !== 'string'
      || answer.answer.length > 1000 || !Object.hasOwn(answerKey, answer.question_id)
      || submitted.has(answer.question_id)) {
      return reply({ error: 'Unknown, duplicate, or malformed lesson answer.' }, 400, origin);
    }
    submitted.set(answer.question_id, answer.answer);
  }
  if (expectedIds.some((id) => !submitted.has(id))) return reply({ error: 'A lesson answer is missing.' }, 400, origin);

  let correctCount = 0;
  let currentCombo = 0;
  let bestCombo = 0;
  let comboBonus = 0;
  for (const id of expectedIds) {
    const isCorrect = normalizeAnswer(submitted.get(id) ?? '') === normalizeAnswer(answerKey[id]);
    if (isCorrect) {
      correctCount += 1;
      currentCombo += 1;
      bestCombo = Math.max(bestCombo, currentCombo);
      comboBonus += Math.min(5, Math.max(0, currentCombo - 2));
    } else {
      currentCombo = 0;
    }
  }
  const questionCount = expectedIds.length;
  const score = Math.round((correctCount / questionCount) * 100);
  const canonicalAnswers = expectedIds.map((id) => ({ question_id: id, answer: submitted.get(id) ?? '' }));
  const requestFingerprint = await fingerprint({
    lesson_id: lessonId,
    content_revision: revision,
    duration_seconds: durationSeconds,
    answers: canonicalAnswers,
  });

  const admin = createClient(url, serviceRoleKey);
  const { data: existing, error: existingError } = await admin
    .from('lesson_attempts')
    .select('id, score, correct_count, question_count, duration_seconds, request_fingerprint')
    .eq('user_id', user.id)
    .eq('client_operation_id', operationId)
    .maybeSingle();
  if (existingError) {
    console.error('Could not check lesson attempt idempotency:', existingError.message);
    return reply({ error: 'Unable to verify the lesson attempt.' }, 503, origin);
  }
  if (existing && existing.request_fingerprint !== requestFingerprint) {
    return reply({ error: 'This operation id was already used for a different lesson submission.' }, 409, origin);
  }

  let attempt = existing;
  if (!attempt) {
    const { count, error: countError } = await admin
      .from('lesson_attempts')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', user.id)
      .eq('lesson_id', lessonId);
    if (countError) {
      console.error('Could not determine lesson attempt number:', countError.message);
      return reply({ error: 'Unable to save the lesson attempt.' }, 503, origin);
    }
    const now = new Date();
    const startedAt = new Date(now.getTime() - (durationSeconds as number) * 1000).toISOString();
    const { data: inserted, error: insertError } = await admin
      .from('lesson_attempts')
      .insert({
        user_id: user.id,
        lesson_id: lessonId,
        content_revision: 'v51',
        attempt_no: (count ?? 0) + 1,
        score,
        correct_count: correctCount,
        question_count: questionCount,
        duration_seconds: durationSeconds as number,
        started_at: startedAt,
        finished_at: now.toISOString(),
        client_operation_id: operationId,
        request_fingerprint: requestFingerprint,
      })
      .select('id, score, correct_count, question_count, duration_seconds, request_fingerprint')
      .single();
    if (insertError) {
      console.error('Could not persist validated lesson attempt:', insertError.message);
      return reply({ error: 'Unable to save the lesson attempt.' }, 503, origin);
    }
    attempt = inserted;
  }

  // The activity RPC is idempotent and uses this same operation id. Calling it
  // on retries repairs a transient failure after the attempt row was inserted.
  const { data: activity, error: activityError } = await admin.rpc('record_learning_activity', {
    p_user_id: user.id,
    p_activity_type: 'lesson_completed',
    p_source_id: lessonId,
    p_operation_id: operationId,
    p_active_seconds: 0,
    p_xp_earned: 0,
  });
  if (activityError) {
    console.error('Could not record validated lesson activity:', activityError.message);
    return reply({ error: 'The attempt was saved but activity synchronization is pending. Retry safely.' }, 503, origin);
  }

  const { data: reward, error: rewardError } = await admin.rpc('grant_v51_lesson_completion_reward', {
    p_user_id: user.id,
    p_lesson_id: lessonId,
    p_correct_count: correctCount,
    p_question_count: questionCount,
    p_best_combo: bestCombo,
    p_combo_bonus: comboBonus,
    p_operation_id: crypto.randomUUID(),
  });
  if (rewardError) {
    console.error('Could not grant trusted lesson completion reward:', rewardError.message);
    return reply({ error: 'The attempt was saved but its reward is pending. Retry safely.' }, 503, origin);
  }

  return reply({
    ok: true,
    attempt: {
      id: attempt.id,
      lesson_id: lessonId,
      score: attempt.score,
      correct_count: attempt.correct_count,
      question_count: attempt.question_count,
      duration_seconds: attempt.duration_seconds,
      already_saved: Boolean(existing),
    },
    activity,
    reward,
  }, 200, origin);
});
