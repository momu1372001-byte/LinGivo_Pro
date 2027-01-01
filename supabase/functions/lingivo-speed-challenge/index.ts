import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { V51_TRAINING_WORDS } from '../_shared/v51TrainingVocabulary.ts';

const allowedOrigins = new Set([
  'capacitor://localhost',
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  'https://lin-givo-pro.vercel.app',
  ...(Deno.env.get('APP_ORIGIN') ?? '').split(',').map((value) => value.trim()).filter(Boolean),
]);
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type StoredQuestion = { id: string; prompt: string; options: string[]; answer: string };
function cors(origin: string | null): Record<string, string> {
  const headers: Record<string, string> = {
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    'Vary': 'Origin',
  };
  if (origin && allowedOrigins.has(origin)) headers['Access-Control-Allow-Origin'] = origin;
  return headers;
}
function reply(body: unknown, status: number, origin: string | null): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors(origin), 'Content-Type': 'application/json' },
  });
}
function shuffled<T>(values: T[]): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}
function publicQuestions(questions: StoredQuestion[]) {
  return questions.map(({ id, prompt, options }) => ({ id, prompt, options }));
}

Deno.serve(async (request: Request) => {
  const origin = request.headers.get('Origin');
  if (origin && !allowedOrigins.has(origin)) return reply({ error: 'Origin is not allowed.' }, 403, null);
  if (request.method === 'OPTIONS') return new Response('ok', { status: 204, headers: cors(origin) });
  if (request.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405, origin);
  if (!request.headers.get('content-type')?.toLowerCase().includes('application/json')) {
    return reply({ error: 'Content-Type must be application/json.' }, 415, origin);
  }
  const token = (request.headers.get('Authorization') ?? '').replace(/^Bearer\\s+/i, '');
  if (!token) return reply({ error: 'Authentication required.' }, 401, origin);
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anonKey || !serviceRoleKey) return reply({ error: 'Speed challenge service is not configured.' }, 503, origin);

  const auth = createClient(url, anonKey, { global: { headers: { Authorization: 'Bearer ' + token } } });
  const { data: { user }, error: authError } = await auth.auth.getUser(token);
  if (authError || !user) return reply({ error: 'Invalid session.' }, 401, origin);

  const raw = await request.text();
  if (raw.length > 12000) return reply({ error: 'Request body is too large.' }, 413, origin);
  let body: Record<string, unknown>;
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== 'object' || Array.isArray(value)) return reply({ error: 'Invalid request body.' }, 400, origin);
    body = value as Record<string, unknown>;
  } catch {
    return reply({ error: 'Invalid JSON.' }, 400, origin);
  }

  const admin = createClient(url, serviceRoleKey);
  if (body.action === 'start') {
    if (typeof body.operation_id !== 'string' || !uuidPattern.test(body.operation_id)) {
      return reply({ error: 'A valid operation id is required.' }, 400, origin);
    }
    const { data: existing, error: lookupError } = await admin
      .from('v51_training_challenge_attempts')
      .select('id, expires_at, status, question_set, result')
      .eq('user_id', user.id)
      .eq('operation_id', body.operation_id)
      .maybeSingle();
    if (lookupError) return reply({ error: 'Unable to load the speed challenge.' }, 503, origin);
    if (existing) {
      const questions = existing.question_set as StoredQuestion[];
      return reply({
        challenge: {
          id: existing.id,
          status: existing.status,
          expires_at: existing.expires_at,
          questions: publicQuestions(questions),
          ...(existing.result ? { result: existing.result } : {}),
        },
      }, 200, origin);
    }

    const selected = shuffled([...V51_TRAINING_WORDS]).slice(0, 10);
    const questionSet: StoredQuestion[] = selected.map((word) => {
      const distractors = shuffled(V51_TRAINING_WORDS.filter((item) => item.id !== word.id && item.english.toLowerCase() !== word.english.toLowerCase())).slice(0, 3);
      return {
        id: crypto.randomUUID(),
        prompt: word.translation,
        options: shuffled([word, ...distractors].map((item) => item.english)),
        answer: word.english,
      };
    });
    const challengeId = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 60_000).toISOString();
    const { error: insertError } = await admin.from('v51_training_challenge_attempts').insert({
      id: challengeId,
      user_id: user.id,
      operation_id: body.operation_id,
      challenge_type: 'speed',
      question_set: questionSet,
      expires_at: expiresAt,
    });
    if (insertError) {
      const { data: raced } = await admin.from('v51_training_challenge_attempts')
        .select('id, expires_at, status, question_set, result')
        .eq('user_id', user.id).eq('operation_id', body.operation_id).maybeSingle();
      if (!raced) return reply({ error: 'Unable to start the speed challenge.' }, 409, origin);
      const racedQuestions = raced.question_set as StoredQuestion[];
      return reply({ challenge: { id: raced.id, status: raced.status, expires_at: raced.expires_at, questions: publicQuestions(racedQuestions) } }, 200, origin);
    }
    return reply({
      challenge: { id: challengeId, status: 'active', expires_at: expiresAt, duration_seconds: 60, questions: publicQuestions(questionSet) },
    }, 200, origin);
  }

  if (body.action === 'complete') {
    if (typeof body.challenge_id !== 'string' || !uuidPattern.test(body.challenge_id)
      || !Array.isArray(body.answers) || body.answers.length > 10) {
      return reply({ error: 'Invalid speed challenge submission.' }, 400, origin);
    }
    const { data: attempt, error: attemptError } = await admin
      .from('v51_training_challenge_attempts')
      .select('id, status, expires_at, question_set, result')
      .eq('id', body.challenge_id)
      .eq('user_id', user.id)
      .maybeSingle();
    if (attemptError) return reply({ error: 'Unable to verify the speed challenge.' }, 503, origin);
    if (!attempt) return reply({ error: 'Speed challenge not found.' }, 404, origin);
    if (attempt.status === 'completed' && attempt.result) {
      return reply({ result: { ...(attempt.result as Record<string, unknown>), already_completed: true } }, 200, origin);
    }
    if (attempt.status !== 'active' || Date.now() > Date.parse(attempt.expires_at) + 15_000) {
      if (attempt.status === 'active') {
        await admin.from('v51_training_challenge_attempts').update({ status: 'expired' })
          .eq('id', attempt.id).eq('user_id', user.id).eq('status', 'active');
      }
      return reply({ error: 'The speed challenge has expired.' }, 409, origin);
    }

    const questions = attempt.question_set as StoredQuestion[];
    const answers = new Map<string, string>();
    for (const item of body.answers) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) return reply({ error: 'Invalid answer item.' }, 400, origin);
      const answer = item as Record<string, unknown>;
      if (typeof answer.question_id !== 'string' || typeof answer.answer !== 'string'
        || answer.answer.length > 120 || answers.has(answer.question_id)) {
        return reply({ error: 'Invalid or repeated challenge answer.' }, 400, origin);
      }
      if (!questions.some((question) => question.id === answer.question_id)) {
        return reply({ error: 'Answer does not belong to this challenge.' }, 400, origin);
      }
      answers.set(answer.question_id, answer.answer.trim());
    }

    let score = 0;
    let combo = 0;
    let correctCount = 0;
    for (const question of questions) {
      const submitted = answers.get(question.id);
      const correct = submitted !== undefined && submitted.toLowerCase() === question.answer.toLowerCase();
      if (correct) {
        correctCount++;
        combo++;
        score += 10 + Math.min(5, combo >> 1);
      } else {
        combo = 0;
      }
    }

    const { data: result, error: rewardError } = await admin.rpc('record_v51_speed_challenge_result', {
      p_user_id: user.id,
      p_challenge_id: attempt.id,
      p_score: score,
    });
    if (rewardError) {
      console.error('Could not record trusted speed challenge reward:', rewardError.message);
      return reply({ error: 'The speed challenge result could not be verified.' }, 409, origin);
    }
    return reply({ result: { ...result, correct_count: correctCount, question_count: questions.length } }, 200, origin);
  }

  return reply({ error: 'Invalid speed challenge action.' }, 400, origin);
});
