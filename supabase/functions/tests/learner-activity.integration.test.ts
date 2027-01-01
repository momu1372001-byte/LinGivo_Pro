import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const url = Deno.env.get('SUPABASE_URL');
const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
const functionsUrl = Deno.env.get('SUPABASE_FUNCTIONS_URL') ?? url?.replace(/\/$/, '') + '/functions/v1';
if (!url || !anonKey || !serviceRoleKey || !functionsUrl) {
  throw new Error('Local Supabase integration-test environment is incomplete.');
}

const admin = createClient(url, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
const anon = createClient(url, anonKey, { auth: { autoRefreshToken: false, persistSession: false } });

async function createSignedInUser(label: string) {
  const email = `lingivo-edge-${label}-${crypto.randomUUID()}@example.test`;
  const password = 'Lingivo-Integration-' + crypto.randomUUID() + '-Aa1!';
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error || !data.user) throw new Error('Could not create integration-test user: ' + error?.message);
  const { data: session, error: signInError } = await anon.auth.signInWithPassword({ email, password });
  if (signInError || !session.session) throw new Error('Could not sign in integration-test user: ' + signInError?.message);
  return { userId: data.user.id, token: session.session.access_token };
}

async function invoke(name: string, token: string | null, body: unknown, origin?: string) {
  const response = await fetch(`${functionsUrl}/${name}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...(origin ? { Origin: origin } : {}),
      apikey: anonKey,
    },
    body: JSON.stringify(body),
  });
  const payload = await response.json().catch(() => ({}));
  return { status: response.status, payload };
}

Deno.test('learner Edge Functions enforce authentication, owner isolation, measured sessions and idempotent rewards', async () => {
  const userA = await createSignedInUser('a');
  const userB = await createSignedInUser('b');
  try {
    const unauthenticated = await invoke('lingivo-learning-session', null, {
      action: 'start', context_type: 'story', context_id: 'edge-story',
    });
    if (unauthenticated.status !== 401) throw new Error('Unauthenticated session start was not rejected.');

    const forbiddenOrigin = await invoke('lingivo-learning-session', userA.token, {
      action: 'start', context_type: 'story', context_id: 'edge-story',
    }, 'https://untrusted.example');
    if (forbiddenOrigin.status !== 403) throw new Error('Untrusted browser origin was not rejected.');

    const started = await invoke('lingivo-learning-session', userA.token, {
      action: 'start', context_type: 'story', context_id: 'edge-story',
    });
    const sessionId = started.payload?.session?.session_id;
    if (started.status !== 200 || typeof sessionId !== 'string') {
      throw new Error('Authenticated learner could not start a measured story session: ' + JSON.stringify(started));
    }

    const storyPageEvent = await invoke('lingivo-learning-session', userA.token, {
      action: 'event', session_id: sessionId, event_type: 'story_page',
      event_key: 'page-1', event_index: 0,
    });
    if (storyPageEvent.status !== 200) throw new Error('Story page evidence was not recorded.');

    const crossAccount = await invoke('lingivo-content-completion', userB.token, {
      context_type: 'story',
      content_id: 'edge-story',
      session_id: sessionId,
      operation_id: crypto.randomUUID(),
    });
    if (crossAccount.status !== 403) throw new Error('A second account could access another learner session.');

    const malformed = await invoke('lingivo-content-completion', userA.token, {
      context_type: 'story', content_id: 'edge-story', session_id: 'not-a-uuid',
      operation_id: crypto.randomUUID(),
    });
    if (malformed.status !== 400) throw new Error('Malformed completion payload was not rejected.');

    const { error: elapsedError } = await admin.from('learning_sessions')
      .update({ last_heartbeat_at: new Date(Date.now() - 30000).toISOString() })
      .eq('id', sessionId)
      .eq('user_id', userA.userId);
    if (elapsedError) throw new Error('Could not prepare measured session integration fixture: ' + elapsedError.message);

    const heartbeat = await invoke('lingivo-learning-session', userA.token, {
      action: 'heartbeat', session_id: sessionId,
    });
    if (heartbeat.status !== 200 || heartbeat.payload?.session?.active_seconds_total < 15) {
      throw new Error('Server did not accumulate elapsed active time: ' + JSON.stringify(heartbeat));
    }

    const operationId = crypto.randomUUID();
    const completionBody = {
      context_type: 'story', content_id: 'edge-story', session_id: sessionId,
      operation_id: operationId,
    };
    const completed = await invoke('lingivo-content-completion', userA.token, completionBody);
    if (completed.status !== 200 || completed.payload?.reward?.xp !== 15 || completed.payload?.reward?.coins !== 5) {
      throw new Error('Trusted story completion did not grant the expected reward: ' + JSON.stringify(completed));
    }

    const replay = await invoke('lingivo-content-completion', userA.token, completionBody);
    if (replay.status !== 200 || replay.payload?.reward?.already_claimed !== true) {
      throw new Error('Completion replay was not idempotent: ' + JSON.stringify(replay));
    }

    const balance = await admin.from('xp_ledger').select('amount').eq('user_id', userA.userId).eq('source_type', 'story');
    if (balance.error || balance.data?.reduce((sum, row) => sum + row.amount, 0) !== 15) {
      throw new Error('Story completion replay minted duplicate XP.');
    }

    const dialogueStarted = await invoke('lingivo-learning-session', userA.token, {
      action: 'start', context_type: 'dialogue', context_id: 'lesson:edge-dialogue',
    });
    const dialogueSessionId = dialogueStarted.payload?.session?.session_id;
    if (dialogueStarted.status !== 200 || typeof dialogueSessionId !== 'string') {
      throw new Error('Authenticated learner could not start a regular dialogue session.');
    }
    const { error: dialogueElapsedError } = await admin.from('learning_sessions')
      .update({ last_heartbeat_at: new Date(Date.now() - 30000).toISOString() })
      .eq('id', dialogueSessionId)
      .eq('user_id', userA.userId);
    if (dialogueElapsedError) throw new Error('Could not prepare dialogue session fixture.');
    const dialogueLineEvent = await invoke('lingivo-learning-session', userA.token, {
      action: 'event', session_id: dialogueSessionId, event_type: 'dialogue_line',
      event_key: 'line-1', event_index: 0,
    });
    const dialogueAnswerEvent = await invoke('lingivo-learning-session', userA.token, {
      action: 'event', session_id: dialogueSessionId, event_type: 'dialogue_quiz_answer',
      event_key: 'quiz-1', event_index: 0,
    });
    if (dialogueLineEvent.status !== 200 || dialogueAnswerEvent.status !== 200) {
      throw new Error('Regular dialogue line and quiz evidence were not recorded.');
    }
    const dialogueHeartbeat = await invoke('lingivo-learning-session', userA.token, {
      action: 'heartbeat', session_id: dialogueSessionId,
    });
    if (dialogueHeartbeat.status !== 200) throw new Error('Regular dialogue time was not measured.');
    const dialogueReward = await invoke('lingivo-content-completion', userA.token, {
      context_type: 'dialogue',
      content_id: 'lesson:edge-dialogue',
      session_id: dialogueSessionId,
      operation_id: crypto.randomUUID(),
    });
    if (dialogueReward.status !== 200 || dialogueReward.payload?.reward?.xp !== 0 || dialogueReward.payload?.reward?.coins !== 5) {
      throw new Error('Regular dialogue did not preserve its v51 five-coin reward policy.');
    }

    const roleplayStarted = await invoke('lingivo-learning-session', userA.token, {
      action: 'start', context_type: 'dialogue', context_id: 'edge-roleplay',
    });
    const roleplaySessionId = roleplayStarted.payload?.session?.session_id;
    if (roleplayStarted.status !== 200 || typeof roleplaySessionId !== 'string') {
      throw new Error('Authenticated learner could not start a roleplay session.');
    }
    const roleplayTurn = await invoke('lingivo-learning-session', userA.token, {
      action: 'event', session_id: roleplaySessionId, event_type: 'dialogue_turn',
      event_key: 'turn-1', event_index: 0,
    });
    if (roleplayTurn.status !== 200) throw new Error('Roleplay dialogue turn evidence was not recorded.');
    const { error: roleplayElapsedError } = await admin.from('learning_sessions')
      .update({ last_heartbeat_at: new Date(Date.now() - 30000).toISOString() })
      .eq('id', roleplaySessionId).eq('user_id', userA.userId);
    if (roleplayElapsedError) throw new Error('Could not prepare roleplay session fixture.');
    const roleplayHeartbeat = await invoke('lingivo-learning-session', userA.token, {
      action: 'heartbeat', session_id: roleplaySessionId,
    });
    if (roleplayHeartbeat.status !== 200) throw new Error('Roleplay session time was not measured.');
    const roleplayReward = await invoke('lingivo-content-completion', userA.token, {
      context_type: 'dialogue', content_id: 'edge-roleplay', session_id: roleplaySessionId,
      operation_id: crypto.randomUUID(),
    });
    if (roleplayReward.status !== 200 || roleplayReward.payload?.reward?.xp !== 20) {
      throw new Error('Roleplay completion did not require and grant its trusted base reward.');
    }

    const fixtureClaims = [1, 2, 3, 4].map((number) => ({
      user_id: userA.userId,
      reward_type: 'lesson_completion',
      reward_id: 'edge-fixture-lesson-' + number,
      idempotency_key: crypto.randomUUID(),
    }));
    const { error: fixtureError } = await admin.from('reward_claims').insert(fixtureClaims);
    if (fixtureError) throw new Error('Could not prepare verified lesson fixtures for mystery chest: ' + fixtureError.message);
    const chestOperationId = crypto.randomUUID();
    const chestBody = { operation_id: chestOperationId };
    const chest = await invoke('lingivo-mystery-chest-claim', userA.token, chestBody);
    if (chest.status !== 200 || chest.payload?.chest?.status !== 'claimed') {
      throw new Error('Four trusted lesson completions did not unlock the mystery chest: ' + JSON.stringify(chest));
    }
    const chestReplay = await invoke('lingivo-mystery-chest-claim', userA.token, chestBody);
    if (chestReplay.status !== 200 || chestReplay.payload?.chest?.already_claimed !== true) {
      throw new Error('Mystery chest replay was not idempotent: ' + JSON.stringify(chestReplay));
    }
  } finally {
    await admin.auth.admin.deleteUser(userA.userId);
    await admin.auth.admin.deleteUser(userB.userId);
  }
});
