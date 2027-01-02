import { useState, type CSSProperties, type FormEvent } from 'react';
import { getLearnerStorageKeys, readScopedValue } from '@/services/storage/learnerStorage';

export interface V51Profile {
  name: string;
  goal: number;
  level: number;
  theme: string;
}

export interface V51OnboardingResult {
  name: string;
  goal: number;
  level: number;
  intro?: { lang: string; learn: string; heard: number | null; why: number[]; notified: string[] };
}

export function readV51Profile(): V51Profile {
  const fallback: V51Profile = { name: '', goal: 50, level: 0, theme: 'g' };
  try {
    const raw: unknown = JSON.parse(readScopedValue(localStorage, getLearnerStorageKeys().state, getLearnerStorageKeys().state.endsWith('.guest') ? 'he1' : undefined) ?? 'null');
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return fallback;
    const value = raw as Record<string, unknown>;
    return {
      name: typeof value.name === 'string' ? value.name.slice(0, 14) : '',
      goal: [30, 50, 100].includes(Number(value.goal)) ? Number(value.goal) : 50,
      level: [0, 2, 4, 13, 19].includes(Number(value.p) / 3) ? Number(value.p) / 3 : 0,
      theme: typeof value.th === 'string' ? value.th : 'g',
    };
  } catch {
    return fallback;
  }
}

export function persistV51Profile(profile: V51OnboardingResult, initialLearnedWords: string[] = []): V51Profile {
  const fallback = {
    xp: 0, coins: 20, streak: 0, last: '', sec: 0, p: 0, fav: [], learned: [],
    read: [], dlg: [], favD: [], name: '', goal: 50, inv: { shield: 0, hints: 3 },
    av: '🙂', th: 'g', own: ['th_g'], days: [], chest: '',
  };
  try {
    const existing: unknown = JSON.parse(readScopedValue(localStorage, getLearnerStorageKeys().state, getLearnerStorageKeys().state.endsWith('.guest') ? 'he1' : undefined) ?? 'null');
    const previous: Record<string, unknown> = existing && typeof existing === 'object' && !Array.isArray(existing)
      ? existing as Record<string, unknown>
      : fallback;
    const next = {
      ...fallback,
      ...previous,
      name: profile.name.trim().slice(0, 14),
      goal: profile.goal,
      p: profile.level * 3,
      intro: profile.intro ?? previous.intro,
      learned: [...new Set([
        ...(Array.isArray(previous.learned) ? previous.learned.filter((word): word is string => typeof word === 'string') : []),
        ...initialLearnedWords,
      ])],
      inv: {
        ...fallback.inv,
        ...(previous.inv && typeof previous.inv === 'object' ? previous.inv as Record<string, unknown> : {}),
      },
    };
    localStorage.setItem(getLearnerStorageKeys().state, JSON.stringify(next));
  } catch {
    // The onboarding remains usable for this session even when browser storage is unavailable.
  }
  return { ...profile, theme: readV51Profile().theme };
}

export function V51Owl({ mood = '' }: { mood?: '' | 'happy' | 'wave' | 'talk' | 'sad' | 'phones' | 'laugh' }) {
  return (
    <svg className={`v51-owl ${mood}`} viewBox="0 0 120 130" role="img" aria-label="بومة Lingivo">
      <defs>
        <radialGradient id="v51-owl-body" cx=".35" cy=".25" r=".9">
          <stop offset="0" stopColor="#b7a2ff" /><stop offset=".55" stopColor="#7c5cff" /><stop offset="1" stopColor="#4b2fc4" />
        </radialGradient>
        <radialGradient id="v51-owl-belly" cx=".4" cy=".3" r=".9">
          <stop offset="0" stopColor="#fffdf7" /><stop offset="1" stopColor="#eadcc0" />
        </radialGradient>
        <radialGradient id="v51-owl-eye" cx=".4" cy=".35" r=".8">
          <stop offset="0" stopColor="#fff" /><stop offset="1" stopColor="#d8cdf5" />
        </radialGradient>
      </defs>
      <ellipse cx="60" cy="124" rx="34" ry="5" fill="#0003" />
      <ellipse cx="47" cy="121" rx="9" ry="5" fill="#ff9f1a" />
      <ellipse cx="73" cy="121" rx="9" ry="5" fill="#ff9f1a" />
      <g className="v51-owl-body">
        <path d="M22 44L16 14L44 32ZM98 44L104 14L76 32Z" fill="#5a3fe0" />
        <ellipse cx="60" cy="74" rx="44" ry="46" fill="url(#v51-owl-body)" />
        <g className="v51-owl-left-wing"><ellipse cx="17" cy="78" rx="10" ry="23" fill="#5a3fe0" transform="rotate(8 17 78)" /></g>
        <g className="v51-owl-right-wing"><ellipse cx="103" cy="78" rx="10" ry="23" fill="#5a3fe0" transform="rotate(-8 103 78)" /></g>
        <ellipse cx="60" cy="90" rx="26" ry="27" fill="url(#v51-owl-belly)" />
        <path d="M46 82q5 5 10 0q5 5 10 0q5 5 10 0M48 96q5 5 10 0q5 5 10 0" stroke="#d4b98e" strokeWidth="2" fill="none" strokeLinecap="round" />
        <path d="M32 102Q60 116 88 102L86 111Q60 125 34 111Z" fill="#00d68f" />
        <ellipse cx="27" cy="72" rx="6" ry="4" fill="#ff8fc4" opacity=".6" />
        <ellipse cx="93" cy="72" rx="6" ry="4" fill="#ff8fc4" opacity=".6" />
        <g className="v51-owl-eyes">
          <circle cx="42" cy="58" r="16" fill="url(#v51-owl-eye)" stroke="#ffc933" strokeWidth="3" />
          <circle cx="78" cy="58" r="16" fill="url(#v51-owl-eye)" stroke="#ffc933" strokeWidth="3" />
          <g className="v51-owl-pupils">
            <circle cx="44" cy="60" r="7.5" fill="#1f1245" /><circle cx="80" cy="60" r="7.5" fill="#1f1245" />
            <circle cx="47" cy="57" r="2.6" fill="#fff" /><circle cx="83" cy="57" r="2.6" fill="#fff" />
          </g>
        </g>
        <g className="v51-owl-smile"><path d="M31 62Q42 49 53 62M67 62Q78 49 89 62" stroke="#1f1245" strokeWidth="4" fill="none" strokeLinecap="round" /></g>
        <g className="v51-owl-brows"><path d="M27 49L55 40M93 49L65 40" stroke="#1f1245" strokeWidth="4" strokeLinecap="round" /></g>
        <path className="v51-owl-tear" d="M33 70q-5 8 0 11q5-3 0-11z" fill="#5ec8ff" />
        <path className="v51-owl-tear v51-owl-tear-right" d="M87 70q5 8 0 11q-5-3 0-11z" fill="#5ec8ff" />
        <path d="M54 66Q60 62 66 66L60 79Z" fill="#ffa726" />
        <ellipse className="v51-owl-beak" cx="60" cy="72" rx="5.5" ry="4.5" fill="#8c1d3f" />
        <path d="M40 30V40Q60 50 80 40V30Z" fill="#2c2260" />
        <path d="M20 28L60 11L100 28L60 45Z" fill="#3d2f8f" />
        <path d="M60 11L100 28L60 28Z" fill="#fff" opacity=".1" />
        <path d="M92 29V50" stroke="#ffc933" strokeWidth="2.5" /><circle cx="92" cy="52" r="3.5" fill="#ffc933" />
        <g className="v51-owl-headphones">
          <path d="M12 64C8 -2 112 -2 108 64" stroke="#ffb300" strokeWidth="6" fill="none" strokeLinecap="round" />
          <rect className="v51-owl-cup" x="4" y="52" width="17" height="32" rx="8.5" fill="#ff9f1a" />
          <rect className="v51-owl-cup" x="99" y="52" width="17" height="32" rx="8.5" fill="#ff9f1a" />
          <rect x="8" y="58" width="5" height="20" rx="2.5" fill="#fff" opacity=".4" />
          <rect x="103" y="58" width="5" height="20" rx="2.5" fill="#fff" opacity=".4" />
        </g>
      </g>
    </svg>
  );
}

export function V51BootScreen({ exiting = false }: { exiting?: boolean }) {
  return (
    <div className={`v51-boot ${exiting ? "exiting" : ""}`} role="status" aria-label="جارٍ تشغيل Lingivo">
      <div className="v51-boot-orbs" aria-hidden="true">
        <i /><i /><i /><i /><i /><i /><i /><i />
      </div>
      <div className="v51-boot-owl"><V51Owl /></div>
      <h1 className="v51-wordmark" aria-label="Lingivo">
        {'Lingivo'.split('').map((letter, index) => <span key={letter + index} style={{ '--letter-index': index } as CSSProperties}>{letter}</span>)}
      </h1>
      <div className="v51-boot-progress" aria-hidden="true"><i /></div>
    </div>
  );
}

export function V51Onboarding({ onComplete }: { onComplete: (profile: V51OnboardingResult) => void }) {
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState(50);
  const [level, setLevel] = useState(0);
  const [error, setError] = useState('');

  function next(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    if (step === 0 && !name.trim()) {
      setError('اكتب اسمك أولًا');
      return;
    }
    setError('');
    if (step < 2) setStep((current) => current + 1);
    else onComplete({ name: name.trim().slice(0, 14), goal, level });
  }

  return (
    <section className="v51-onboarding" dir="rtl" aria-label="إعداد حسابك في Lingivo">
      <div className="v51-onboarding-progress">
        {step > 0
          ? <button type="button" className="v51-icon-button" onClick={() => { setStep((current) => current - 1); setError(''); }} aria-label="رجوع"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" /></svg></button>
          : <span className="v51-icon-placeholder" />}
        <div className="v51-dots" aria-label={`الخطوة ${step + 1} من 3`}>
          {[0, 1, 2].map((index) => <i key={index} className={index <= step ? 'active' : ''} />)}
        </div>
        <span className="v51-icon-placeholder" />
      </div>
      <form className="v51-onboarding-form" onSubmit={next}>
        {step === 0 ? (
          <div className="v51-onboarding-welcome">
            <div className="v51-onboarding-mascot" role="img" aria-label="بومة Lingivo">🦉</div>
            <h1>Lingivo</h1>
            <p>تعلّم الإنجليزية بطريقة ممتعة وبسيطة!</p>
            <label className="v51-sr-only" htmlFor="v51-name">ما اسمك؟</label>
            <input id="v51-name" autoComplete="given-name" maxLength={14} value={name} onChange={(event) => { setName(event.target.value); setError(''); }} placeholder="ما اسمك؟" />
            {error && <p className="v51-form-error" role="alert">{error}</p>}
          </div>
        ) : step === 1 ? (
          <div className="v51-choice-step">
            <h2>كم تريد أن تتعلم يوميًا؟</h2>
            {[
              { value: 30, title: 'عادي', detail: '5 دقائق' },
              { value: 50, title: 'جاد', detail: '10 دقائق' },
              { value: 100, title: 'مكثّف', detail: '20 دقيقة' },
            ].map((option) => (
              <button key={option.value} type="button" aria-pressed={goal === option.value} onClick={() => setGoal(option.value)} className={`v51-choice-card ${goal === option.value ? 'selected' : ''}`}>
                <b>{option.title}</b><span>{option.detail} · {option.value} XP</span>
              </button>
            ))}
          </div>
        ) : (
          <div className="v51-choice-step">
            <h2>ما مستواك الحالي؟</h2>
            {[
              { value: 0, title: 'مبتدئ', detail: 'أبدأ من الصفر' },
              { value: 4, title: 'أساسي', detail: 'كلمات وجمل بسيطة · الوحدة 5' },
              { value: 13, title: 'متوسط', detail: 'أكتب وأتحدث · الوحدة 14' },
              { value: 19, title: 'متقدم', detail: 'أقرأ وأناقش · الوحدة 20' },
            ].map((option) => (
              <button key={option.value} type="button" aria-pressed={level === option.value} onClick={() => setLevel(option.value)} className={`v51-choice-card ${level === option.value ? 'selected' : ''}`}>
                <b>{option.title}</b><span>{option.detail}</span>
              </button>
            ))}
          </div>
        )}
        <button className="v51-primary-button" type="submit">{step === 2 ? 'ابدأ التعلم 🚀' : 'متابعة'}</button>
      </form>
    </section>
  );
}
