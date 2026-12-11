/* Голос у режимі готування — лише вбудовані можливості браузера, без сторонніх сервісів:
   - speechSynthesis: читає кроки вголос (голос пристрою);
   - SpeechRecognition: слухає короткі команди «далі», «назад», «повтори», «таймер»… */

/* ---------- озвучування ---------- */

export const canSpeak = typeof window !== 'undefined' && 'speechSynthesis' in window;

let voices: SpeechSynthesisVoice[] = [];
function loadVoices() {
  if (!canSpeak) return;
  voices = speechSynthesis.getVoices();
}
if (canSpeak) {
  loadVoices();
  speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}

/** український голос, якщо є на пристрої */
export function ukVoice(): SpeechSynthesisVoice | undefined {
  if (!voices.length) loadVoices();
  return voices.find((v) => v.lang?.toLowerCase().startsWith('uk'));
}

/** Скорочення з рецептів → як їх вимовляти. */
const SAY: [RegExp, string][] = [
  [/(\d)\s*°\s*C?/gi, '$1 градусів'],
  [/(^|[^а-яіїєґ])ст\.\s*л\./gi, '$1столові ложки'],
  [/(^|[^а-яіїєґ])ч\.\s*л\./gi, '$1чайні ложки'],
  [/(\d)\s*хв(?![а-яіїєґ])/gi, '$1 хвилин'],
  [/(\d)\s*год(?![а-яіїєґ])/gi, '$1 годин'],
  [/(\d)\s*сек(?![а-яіїєґ])/gi, '$1 секунд'],
  [/(\d)\s*кг(?![а-яіїєґ])/gi, '$1 кілограм'],
  [/(\d)\s*г(?![а-яіїєґ])/gi, '$1 грам'],
  [/(\d)\s*мл(?![а-яіїєґ])/gi, '$1 мілілітрів'],
  [/(\d)\s*л(?![а-яіїєґ])/gi, '$1 літри'],
  [/(\d)\s*шт(?![а-яіїєґ])/gi, '$1 штуки'],
  [/(\d)\s*см(?![а-яіїєґ])/gi, '$1 сантиметрів'],
  [/(\d)\s*[–—-]\s*(\d)/g, '$1 до $2'],
];
export function speakable(text: string): string {
  return SAY.reduce((s, [re, to]) => s.replace(re, to), text);
}

let speaking = false;
let speakingUntil = 0;
/** чи щойно звучав голос застосунку (щоб мікрофон не сприйняв його як команду) */
export const isSpeaking = () => speaking || Date.now() < speakingUntil;

export function speak(text: string, onEnd?: () => void) {
  if (!canSpeak) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(speakable(text));
  const v = ukVoice();
  if (v) u.voice = v;
  u.lang = v?.lang ?? 'uk-UA';
  u.rate = 0.95;
  u.onstart = () => (speaking = true);
  const done = () => {
    speaking = false;
    speakingUntil = Date.now() + 600;
    onEnd?.();
  };
  u.onend = done;
  u.onerror = done;
  speaking = true;
  speechSynthesis.speak(u);
}

export function stopSpeaking() {
  if (!canSpeak) return;
  speechSynthesis.cancel();
  speaking = false;
}

/* ---------- голосові команди ---------- */

type Recognition = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};

const RecognitionCtor: (new () => Recognition) | undefined =
  typeof window !== 'undefined'
    ? ((window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition }).SpeechRecognition ??
      (window as unknown as { webkitSpeechRecognition?: new () => Recognition }).webkitSpeechRecognition)
    : undefined;
export const canListen = !!RecognitionCtor;

export type Command =
  | { type: 'next' }
  | { type: 'prev' }
  | { type: 'repeat' }
  | { type: 'ingredients' }
  | { type: 'timer'; text: string }
  | { type: 'stop' }
  | { type: 'step'; n: number };

const WORDS: [Command['type'], RegExp][] = [
  ['stop', /(^|\s)(стоп|тихо|замовкни|досить|stop)(\s|$)/],
  ['timer', /(таймер|засічи|засікай|timer)/],
  ['ingredients', /(інгредієнт|продукт|що потрібно)/],
  ['repeat', /(повтор|ще раз|repeat|again)/],
  ['prev', /(назад|попередн|back|previous)/],
  ['next', /(далі|дальше|наступн|вперед|next)/],
];

const NUM_WORDS: Record<string, number> = {
  перший: 1, один: 1, другий: 2, два: 2, третій: 3, три: 3, четвертий: 4, чотири: 4, "п'ятий": 5, "п’ятий": 5, "п'ять": 5,
  шостий: 6, шість: 6, сьомий: 7, сім: 7, восьмий: 8, вісім: 8, "дев'ятий": 9, "дев'ять": 9, десятий: 10, десять: 10,
};

export function parseCommand(raw: string): Command | null {
  const t = raw.toLowerCase().replace(/[.,!?]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t) return null;
  const step = t.match(/крок\s+(\d+|[а-яіїєґ'’]+)/);
  if (step) {
    const n = /^\d+$/.test(step[1]) ? Number(step[1]) : NUM_WORDS[step[1]];
    if (n) return { type: 'step', n };
  }
  for (const [type, re] of WORDS) {
    if (!re.test(t)) continue;
    return type === 'timer' ? { type, text: t } : ({ type } as Command);
  }
  return null;
}

export type ListenError = 'denied' | 'network' | 'other';

/** Слухає команди, поки не викличуть stop(). Браузер сам зупиняється після тиші — перезапускаємо. */
export function listen(onCommand: (c: Command, heard: string) => void, onError: (e: ListenError) => void) {
  if (!RecognitionCtor) return () => undefined;
  let active = true;
  let rec: Recognition | null = null;
  let lastHandled = '';
  /** швидкі збої поспіль (браузер одразу закриває розпізнавання) — після багатьох здаємося */
  let restarts = 0;
  let startedAt = 0;

  const start = () => {
    if (!active) return;
    startedAt = Date.now();
    rec = new RecognitionCtor!();
    rec.lang = 'uk-UA';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      restarts = 0;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        const text = r[0]?.transcript ?? '';
        // власний голос застосунку не сприймаємо як команду
        if (isSpeaking() && !/(стоп|тихо|досить|stop)/i.test(text)) continue;
        const cmd = parseCommand(text);
        // проміжний результат дає швидку реакцію; той самий фрагмент двічі не виконуємо
        const key = `${i}:${cmd?.type}`;
        if (cmd && key !== lastHandled) {
          lastHandled = key;
          onCommand(cmd, text.trim());
        }
        if (r.isFinal) lastHandled = '';
      }
    };
    rec.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
        active = false;
        onError('denied');
      } else if (e.error === 'network') {
        active = false;
        onError('network');
      }
      // no-speech / aborted — просто перезапуститься в onend
    };
    rec.onend = () => {
      if (!active) return;
      // звичайна зупинка після тиші — перезапускаємо без ліку; рахуємо лише миттєві збої
      restarts = Date.now() - startedAt < 1500 ? restarts + 1 : 0;
      if (restarts > 8) {
        active = false;
        onError('other');
        return;
      }
      setTimeout(start, 250);
    };
    try {
      rec.start();
    } catch {
      setTimeout(start, 500);
    }
  };
  start();

  return () => {
    active = false;
    try {
      rec?.abort();
    } catch {
      /* ignore */
    }
  };
}
