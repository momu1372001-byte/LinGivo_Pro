import { getSupabaseClient } from '@/services/supabase/client';

export interface TutorMessage {
  role: 'user' | 'assistant';
  content: string;
}

export async function askLingivoTutor(message: string, history: TutorMessage[] = []): Promise<string> {
  const client = getSupabaseClient();
  if (!client) throw new Error('يلزم إعداد خدمة الحسابات السحابية لتشغيل المدرّس الذكي.');
  const { data: { session } } = await client.auth.getSession();
  if (!session) throw new Error('سجّل الدخول أولًا لاستخدام المدرّس الذكي.');
  const trimmed = message.trim();
  if (!trimmed) throw new Error('اكتب سؤالك أولًا.');
  if (trimmed.length > 2000) throw new Error('يجب ألا يتجاوز السؤال 2000 حرف.');
  const safeHistory = history.slice(-8).map(({ role, content }) => ({
    role,
    content: content.slice(0, 1200),
  }));
  const { data, error } = await client.functions.invoke('lingivo-tutor', {
    body: { message: trimmed, history: safeHistory },
  });
  if (error) throw new Error('تعذّر الاتصال بالمدرّس الذكي. تحقق من إعداد الخدمة وحاول مجددًا.');
  if (!data || typeof data.answer !== 'string' || !data.answer.trim()) {
    throw new Error('لم تصل إجابة صالحة من المدرّس الذكي.');
  }
  return data.answer.trim();
}
