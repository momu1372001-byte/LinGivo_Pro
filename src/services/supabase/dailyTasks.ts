import { getSupabaseClient } from './client';

export type V51DailyTaskId = 'xp' | 'cd' | 'mn';
export interface V51DailyTaskResult {
  task: {
    task_id: V51DailyTaskId;
    task_date: string;
    progress: number;
    goal: number;
    status: 'available' | 'in_progress' | 'completed' | 'claimed';
    already_claimed: boolean;
    reward?: unknown;
  };
}

export async function claimV51DailyTask(
  taskId: V51DailyTaskId,
  operationId: string,
): Promise<V51DailyTaskResult> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured for daily task claims.');
  const { data, error } = await client.functions.invoke<V51DailyTaskResult>(
    'lingivo-daily-task-claim',
    { body: { task_id: taskId, operation_id: operationId } },
  );
  if (error) throw error;
  if (!data?.task || data.task.task_id !== taskId) {
    throw new Error('The server returned an invalid daily task response.');
  }
  return data;
}

export async function loadTrustedEconomyBalance(userId: string): Promise<{ xp: number; coins: number }> {
  const client = getSupabaseClient();
  if (!client) throw new Error('Supabase is not configured.');
  const [xpResult, coinResult] = await Promise.all([
    client.from('xp_ledger').select('amount').eq('user_id', userId),
    client.from('coin_ledger').select('amount').eq('user_id', userId),
  ]);
  if (xpResult.error) throw xpResult.error;
  if (coinResult.error) throw coinResult.error;
  return {
    xp: (xpResult.data ?? []).reduce((sum, row) => sum + row.amount, 0),
    coins: (coinResult.data ?? []).reduce((sum, row) => sum + Number(row.amount), 0),
  };
}
