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
