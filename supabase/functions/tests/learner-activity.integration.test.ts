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
      apikey: anonKey!,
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
    if (unauthenticated.status < 400) throw new Error('Unauthenticated session start was not rejected: ' + JSON.stringify(unauthenticated));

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
      action: 'start', context_type: 'dialogue', context_id: 'immersion-air',
    });
    const roleplaySessionId = roleplayStarted.payload?.session?.session_id;
    if (roleplayStarted.status !== 200 || typeof roleplaySessionId !== 'string') {
      throw new Error('Authenticated learner could not start a roleplay session.');
    }
    const roleplayAnswers = [
      'My suitcase is lost',
      'It is a large black suitcase',
      'There are clothes and gifts',
      'Send it to my hotel',
      'I need compensation',
    ];
    const roleplayHint = await invoke('lingivo-learning-session', userA.token, {
      action: 'roleplay_hint', session_id: roleplaySessionId,
      dialogue_id: 'immersion-air', turn_index: 1,
    });
    if (roleplayHint.status !== 200) throw new Error('Server did not record roleplay hint usage.');
    for (let index = 0; index < roleplayAnswers.length; index++) {
      const turn = await invoke('lingivo-learning-session', userA.token, {
        action: 'roleplay_turn',
        session_id: roleplaySessionId,
        dialogue_id: 'immersion-air',
        turn_index: index,
        response_text: roleplayAnswers[index],
      });
      if (turn.status !== 200 || turn.payload?.matched !== true) {
        throw new Error('Server did not validate roleplay turn ' + index + ': ' + JSON.stringify(turn));
      }
    }
    const changedRoleplayReplay = await invoke('lingivo-learning-session', userA.token, {
      action: 'roleplay_turn',
      session_id: roleplaySessionId,
      dialogue_id: 'immersion-air',
      turn_index: 0,
      response_text: 'My suitcase is lost at the airport today',
    });
    if (changedRoleplayReplay.status !== 409) {
      throw new Error('A roleplay turn replay with changed evidence was not rejected.');
    }
    const roleplayEvidence = await admin.from('roleplay_turn_evidence')
      .select('turn_index, word_count, matched, used_hint')
      .eq('session_id', roleplaySessionId).eq('user_id', userA.userId)
      .order('turn_index', { ascending: true });
    if (roleplayEvidence.error || roleplayEvidence.data?.length !== 5
      || roleplayEvidence.data.filter((row) => row.matched).length !== 5
      || roleplayEvidence.data.filter((row) => row.used_hint).length !== 1) {
      throw new Error('Roleplay scoring evidence was not stored as server-derived metrics.');
    }
    const { error: roleplayElapsedError } = await admin.from('learning_sessions')
      .update({ last_heartbeat_at: new Date(Date.now() - 30000).toISOString() })
      .eq('id', roleplaySessionId).eq('user_id', userA.userId);
    if (roleplayElapsedError) throw new Error('Could not prepare roleplay session fixture.');
    const roleplayHeartbeat = await invoke('lingivo-learning-session', userA.token, {
      action: 'heartbeat', session_id: roleplaySessionId,
    });
    if (roleplayHeartbeat.status !== 200) throw new Error('Roleplay session time was not measured.');
    const roleplayReward = await invoke('lingivo-content-completion', userA.token, {
      context_type: 'dialogue', content_id: 'immersion-air', session_id: roleplaySessionId,
      operation_id: crypto.randomUUID(),
    });
    if (roleplayReward.status !== 200 || roleplayReward.payload?.reward?.xp !== 56
      || roleplayReward.payload?.reward?.coins !== 14 || roleplayReward.payload?.reward?.stars !== 3
      || roleplayReward.payload?.reward?.trust !== 100) {
      throw new Error('Roleplay completion did not apply the server-verified v51 variable reward formula: ' + JSON.stringify(roleplayReward));
    }
    const replayRoleplaySession = await invoke('lingivo-learning-session', userA.token, {
      action: 'start', context_type: 'dialogue', context_id: 'immersion-air',
    });
    const replayRoleplaySessionId = replayRoleplaySession.payload?.session?.session_id;
    if (replayRoleplaySession.status !== 200 || typeof replayRoleplaySessionId !== 'string') {
      throw new Error('Could not start a roleplay practice replay after reward claim.');
    }
    const replayedRoleplayTurn = await invoke('lingivo-learning-session', userA.token, {
      action: 'roleplay_turn', session_id: replayRoleplaySessionId,
      dialogue_id: 'immersion-air', turn_index: 0,
      response_text: 'My luggage is lost near the airport',
    });
    if (replayedRoleplayTurn.status !== 200 || replayedRoleplayTurn.payload?.evidence?.already_recorded !== true) {
      throw new Error('A roleplay replay after a claimed reward should not be blocked by old scoring evidence.');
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

    const unauthenticatedSpeed = await invoke('lingivo-speed-challenge', null, {
      action: 'start', operation_id: crypto.randomUUID(),
    });
    if (unauthenticatedSpeed.status !== 401) throw new Error('Unauthenticated speed challenge start was not rejected.');

    const speedOperationId = crypto.randomUUID();
    const speedStartBody = { action: 'start', operation_id: speedOperationId };
    const speedStarted = await invoke('lingivo-speed-challenge', userA.token, speedStartBody);
    const speedChallenge = speedStarted.payload?.challenge;
    if (speedStarted.status !== 200 || typeof speedChallenge?.id !== 'string'
      || !Array.isArray(speedChallenge.questions) || speedChallenge.questions.length !== 10
      || speedChallenge.questions.some((question: Record<string, unknown>) => 'answer' in question)) {
      throw new Error('Speed challenge did not return ten public questions without exposing answers: ' + JSON.stringify(speedStarted));
    }
    const speedStartReplay = await invoke('lingivo-speed-challenge', userA.token, speedStartBody);
    if (speedStartReplay.status !== 200 || speedStartReplay.payload?.challenge?.id !== speedChallenge.id) {
      throw new Error('Speed challenge start replay did not return the same attempt.');
    }
    const crossAccountSpeed = await invoke('lingivo-speed-challenge', userB.token, {
      action: 'complete', challenge_id: speedChallenge.id, answers: [],
    });
    if (crossAccountSpeed.status !== 404) throw new Error('A second account accessed another learner speed challenge.');

    const { data: speedFixture, error: speedFixtureError } = await admin
      .from('v51_training_challenge_attempts')
      .select('question_set')
      .eq('id', speedChallenge.id)
      .eq('user_id', userA.userId)
      .single();
    if (speedFixtureError || !Array.isArray(speedFixture?.question_set)) {
      throw new Error('Could not load the server-only speed challenge answer fixture.');
    }
    const correctSpeedAnswers = (speedFixture.question_set as Array<{ id: string; answer: string }>).map((question) => ({
      question_id: question.id, answer: question.answer,
    }));
    const speedCompleteBody = {
      action: 'complete', challenge_id: speedChallenge.id, answers: correctSpeedAnswers,
    };
    const speedCompleted = await invoke('lingivo-speed-challenge', userA.token, speedCompleteBody);
    if (speedCompleted.status !== 200 || speedCompleted.payload?.result?.correct_count !== 10
      || speedCompleted.payload?.result?.score !== 125
      || speedCompleted.payload?.result?.achievement_unlocked !== true) {
      throw new Error('Server did not verify and reward a perfect speed challenge: ' + JSON.stringify(speedCompleted));
    }
    const speedReplay = await invoke('lingivo-speed-challenge', userA.token, {
      action: 'complete', challenge_id: speedChallenge.id, answers: [],
    });
    if (speedReplay.status !== 200 || speedReplay.payload?.result?.already_completed !== true
      || speedReplay.payload?.result?.score !== 125) {
      throw new Error('Speed challenge completion replay was not idempotent.');
    }
    const speedXp = await admin.from('xp_ledger').select('amount')
      .eq('user_id', userA.userId).eq('source_type', 'training_challenge');
    if (speedXp.error || speedXp.data?.reduce((sum, row) => sum + row.amount, 0) !== 125) {
      throw new Error('Speed challenge replay minted duplicate XP.');
    }
    const zeroSpeedStart = await invoke('lingivo-speed-challenge', userA.token, {
      action: 'start', operation_id: crypto.randomUUID(),
    });
    const zeroChallengeId = zeroSpeedStart.payload?.challenge?.id;
    if (zeroSpeedStart.status !== 200 || typeof zeroChallengeId !== 'string') {
      throw new Error('Could not start a second speed challenge for the zero-score case.');
    }
    const zeroSpeedResult = await invoke('lingivo-speed-challenge', userA.token, {
      action: 'complete', challenge_id: zeroChallengeId, answers: [],
    });
    if (zeroSpeedResult.status !== 200 || zeroSpeedResult.payload?.result?.score !== 0
      || zeroSpeedResult.payload?.result?.xp !== 0 || zeroSpeedResult.payload?.result?.coins !== 0) {
      throw new Error('A zero-score attempt should complete without issuing a reward.');
    }
    const speedXpAfterZero = await admin.from('xp_ledger').select('amount')
      .eq('user_id', userA.userId).eq('source_type', 'training_challenge');
    if (speedXpAfterZero.error || speedXpAfterZero.data?.reduce((sum, row) => sum + row.amount, 0) !== 125) {
      throw new Error('A zero-score attempt unexpectedly minted XP.');
    }
    const speedAchievement = await admin.from('user_achievements').select('achievement_id')
      .eq('user_id', userA.userId).eq('achievement_revision', 'v51').eq('achievement_id', 'sp10');
    if (speedAchievement.error || speedAchievement.data?.length !== 1) {
      throw new Error('A verified speed score of ten or more did not unlock sp10 exactly once.');
    }

    const customWords = [
      { word: 'integration-word-one', translation: 'كلمة اختبار أولى' },
      { word: 'integration-word-two', translation: 'كلمة اختبار ثانية' },
      { word: 'integration-word-three', translation: 'كلمة اختبار ثالثة' },
    ];
    let thirdCustomOperation = '';
    for (let index = 0; index < customWords.length; index++) {
      const operationId = crypto.randomUUID();
      if (index === 2) thirdCustomOperation = operationId;
      const createdWord = await invoke('lingivo-custom-vocabulary', userA.token, {
        ...customWords[index], operation_id: operationId,
      });
      if (createdWord.status !== 200 || createdWord.payload?.result?.created !== true
        || createdWord.payload?.result?.word_count !== index + 1) {
        throw new Error('Trusted custom vocabulary word was not persisted: ' + JSON.stringify(createdWord));
      }
      if (index === 2 && createdWord.payload?.result?.achievement_unlocked !== true) {
        throw new Error('The third custom word did not unlock cw3.');
      }
    }
    const customReplay = await invoke('lingivo-custom-vocabulary', userA.token, {
      ...customWords[2], operation_id: thirdCustomOperation,
    });
    if (customReplay.status !== 200 || customReplay.payload?.result?.already_applied !== true) {
      throw new Error('Custom vocabulary operation replay was not idempotent.');
    }
    const customRows = await admin.from('user_custom_vocabulary').select('word_key')
      .eq('user_id', userA.userId);
    if (customRows.error || customRows.data?.length !== 3) {
      throw new Error('Custom vocabulary replay created duplicate entries.');
    }
    const customAchievement = await admin.from('user_achievements').select('achievement_id')
      .eq('user_id', userA.userId).eq('achievement_revision', 'v51').eq('achievement_id', 'cw3');
    if (customAchievement.error || customAchievement.data?.length !== 1) {
      throw new Error('cw3 was not persisted exactly once.');
    }
    const customCoins = await admin.from('coin_ledger').select('amount')
      .eq('user_id', userA.userId).eq('source_type', 'achievement').eq('source_id', 'cw3');
    if (customCoins.error || customCoins.data?.reduce((sum, row) => sum + Number(row.amount), 0) !== 10) {
      throw new Error('The cw3 achievement bonus was not granted exactly once.');
    }
    const legacyCustomClient = createClient(url, anonKey, {
      global: { headers: { Authorization: 'Bearer ' + userB.token } },
      auth: { autoRefreshToken: false, persistSession: false },
    });
    for (const [index, word] of ['legacy-alpha', 'legacy-beta', 'legacy-gamma'].entries()) {
      const { error } = await legacyCustomClient.rpc('upsert_user_custom_vocabulary', {
        p_word_key: 'custom:' + word,
        p_english: word,
        p_translation: 'ترجمة ' + (index + 1),
        p_emoji: null,
        p_ipa: null,
      });
      if (error) throw new Error('The existing authenticated custom vocabulary RPC stopped working: ' + error.message);
    }
    const legacyAchievement = await admin.from('user_achievements').select('achievement_id')
      .eq('user_id', userB.userId).eq('achievement_revision', 'v51').eq('achievement_id', 'cw3');
    const legacyCoins = await admin.from('coin_ledger').select('amount')
      .eq('user_id', userB.userId).eq('source_type', 'achievement').eq('source_id', 'cw3');
    if (legacyAchievement.error || legacyAchievement.data?.length !== 1
      || legacyCoins.error || legacyCoins.data?.reduce((sum, row) => sum + Number(row.amount), 0) !== 10) {
      throw new Error('The legacy authenticated custom vocabulary RPC did not route through the trusted cw3 reward.');
    }
  } finally {
    await admin.auth.admin.deleteUser(userA.userId);
    await admin.auth.admin.deleteUser(userB.userId);
  }
});
