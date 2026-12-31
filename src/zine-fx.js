/**
 * Zine Hidup (v0.5): resep SFX sintetis (Web Audio API, tanpa file audio) dan
 * mesin pemutar suara yang aman dipanggil kapan saja.
 *
 * Semua suara dibuat dari osilator pendek ber-volume kecil. Mesin dibuat
 * secara lazy: AudioContext baru dibuat saat suara pertama benar-benar
 * diputar (biasanya dari gestur klik pengguna) sehingga tidak melanggar
 * kebijakan autoplay browser. Bila Web Audio tidak tersedia atau gagal,
 * pemutaran mengembalikan `false` tanpa melempar error.
 */

const NOTE_TYPES = Object.freeze(['sine', 'square', 'sawtooth', 'triangle']);

function note(freq, start, duration, options = {}) {
  return Object.freeze({
    freq,
    endFreq: options.endFreq ?? null,
    start,
    duration,
    type: options.type ?? 'triangle',
    gain: options.gain ?? 0.045,
  });
}

/**
 * Resep suara: nama event -> daftar nada { freq, endFreq, start, duration,
 * type, gain }. Total durasi tiap resep dibuat pendek (< 1 detik) dan volume
 * rendah supaya terdengar seperti "tik" zine, bukan alarm.
 */
export const SFX_RECIPES = Object.freeze({
  click: Object.freeze([note(660, 0, 0.045, { gain: 0.03 })]),
  open: Object.freeze([note(392, 0, 0.08, { endFreq: 523.25, gain: 0.035 })]),
  check: Object.freeze([
    note(659.25, 0, 0.06, { gain: 0.04 }),
    note(880, 0.055, 0.08, { gain: 0.035 }),
  ]),
  uncheck: Object.freeze([
    note(523.25, 0, 0.05, { gain: 0.032 }),
    note(392, 0.045, 0.07, { gain: 0.028 }),
  ]),
  toggleOn: Object.freeze([
    note(523.25, 0, 0.08, { gain: 0.045 }),
    note(659.25, 0.07, 0.09, { gain: 0.045 }),
    note(783.99, 0.15, 0.14, { gain: 0.045 }),
  ]),
  toggleOff: Object.freeze([
    note(440, 0, 0.07, { gain: 0.036 }),
    note(329.63, 0.06, 0.1, { gain: 0.032 }),
  ]),
  success: Object.freeze([
    note(523.25, 0, 0.075, { gain: 0.045 }),
    note(659.25, 0.075, 0.075, { gain: 0.045 }),
    note(783.99, 0.15, 0.16, { gain: 0.05 }),
    note(1046.5, 0.24, 0.18, { gain: 0.028, type: 'sine' }),
  ]),
  snapshot: Object.freeze([
    note(783.99, 0, 0.055, { type: 'square', gain: 0.018 }),
    note(1046.5, 0.06, 0.09, { gain: 0.045 }),
    note(1318.51, 0.13, 0.14, { gain: 0.035 }),
  ]),
  archive: Object.freeze([
    note(392, 0, 0.09, { gain: 0.04 }),
    note(329.63, 0.09, 0.12, { gain: 0.036 }),
  ]),
  restore: Object.freeze([
    note(329.63, 0, 0.09, { gain: 0.036 }),
    note(392, 0.09, 0.11, { gain: 0.04 }),
  ]),
  delete: Object.freeze([
    note(220, 0, 0.07, { type: 'sawtooth', endFreq: 140, gain: 0.03 }),
    note(140, 0.075, 0.1, { type: 'sawtooth', endFreq: 80, gain: 0.03 }),
  ]),
  error: Object.freeze([
    note(196, 0, 0.11, { type: 'square', gain: 0.022 }),
    note(155.56, 0.11, 0.16, { type: 'square', gain: 0.022 }),
  ]),
});

export const SFX_NAMES = Object.freeze(Object.keys(SFX_RECIPES));

export function getSfxRecipe(name) {
  return Object.prototype.hasOwnProperty.call(SFX_RECIPES, name) ? SFX_RECIPES[name] : null;
}

export function isValidSfxRecipe(recipe) {
  if (!Array.isArray(recipe) || recipe.length === 0) {
    return false;
  }

  return recipe.every(
    (entry) =>
      entry &&
      Number.isFinite(entry.freq) &&
      entry.freq >= 40 &&
      entry.freq <= 4000 &&
      (entry.endFreq === null ||
        (Number.isFinite(entry.endFreq) && entry.endFreq >= 40 && entry.endFreq <= 4000)) &&
      Number.isFinite(entry.start) &&
      entry.start >= 0 &&
      entry.start <= 1 &&
      Number.isFinite(entry.duration) &&
      entry.duration > 0 &&
      entry.duration <= 0.6 &&
      NOTE_TYPES.includes(entry.type) &&
      Number.isFinite(entry.gain) &&
      entry.gain > 0 &&
      entry.gain <= 0.12,
  );
}

function defaultContextFactory() {
  const scope = typeof globalThis !== 'undefined' ? globalThis : {};
  return scope.AudioContext || scope.webkitAudioContext || null;
}

/**
 * Membuat mesin SFX. `contextFactory` dapat diisi untuk pengujian atau bila
 * aplikasi ingin menyuplai konstruktor AudioContext sendiri.
 */
export function createSfxEngine({ contextFactory = null } = {}) {
  let context = null;
  let master = null;
  let unsupported = false;

  const resolveContext = () => {
    try {
      if (typeof contextFactory === 'function') {
        return contextFactory();
      }
      return defaultContextFactory();
    } catch {
      return null;
    }
  };

  const ensureContext = () => {
    if (context) {
      return context;
    }
    if (unsupported) {
      return null;
    }

    const AudioContextImpl = resolveContext();
    if (typeof AudioContextImpl !== 'function') {
      unsupported = true;
      return null;
    }

    try {
      context = new AudioContextImpl();
      master = context.createGain();
      if (master && master.gain) {
        master.gain.value = 0.6;
      }
      if (master && typeof master.connect === 'function') {
        master.connect(context.destination);
      }
      if (context.state === 'suspended' && typeof context.resume === 'function') {
        try {
          const resumed = context.resume();
          if (resumed && typeof resumed.catch === 'function') {
            resumed.catch(() => {});
          }
        } catch {
          // Abaikan; sebagian browser menolak resume tanpa gestur.
        }
      }
      return context;
    } catch {
      unsupported = true;
      context = null;
      master = null;
      return null;
    }
  };

  function play(name) {
    const recipe = getSfxRecipe(name);
    if (!recipe || !isValidSfxRecipe(recipe)) {
      return false;
    }

    const audio = ensureContext();
    if (!audio) {
      return false;
    }

    try {
      const base = Number.isFinite(audio.currentTime) ? audio.currentTime : 0;

      for (const entry of recipe) {
        const oscillator = audio.createOscillator();
        const gainNode = audio.createGain();
        const startAt = base + entry.start;
        const endAt = startAt + entry.duration;

        oscillator.type = entry.type;
        if (oscillator.frequency && typeof oscillator.frequency.setValueAtTime === 'function') {
          oscillator.frequency.setValueAtTime(entry.freq, startAt);
          if (
            entry.endFreq !== null &&
            typeof oscillator.frequency.exponentialRampToValueAtTime === 'function'
          ) {
            oscillator.frequency.exponentialRampToValueAtTime(entry.endFreq, endAt);
          }
        }

        if (gainNode.gain) {
          const gainParam = gainNode.gain;
          if (typeof gainParam.setValueAtTime === 'function') {
            gainParam.setValueAtTime(0.0001, startAt);
          }
          if (typeof gainParam.exponentialRampToValueAtTime === 'function') {
            gainParam.exponentialRampToValueAtTime(entry.gain, startAt + 0.012);
            gainParam.exponentialRampToValueAtTime(0.0001, endAt);
          } else {
            gainParam.value = entry.gain;
          }
        }

        if (typeof oscillator.connect === 'function') {
          oscillator.connect(gainNode);
        }
        if (typeof gainNode.connect === 'function') {
          gainNode.connect(master);
        }
        if (typeof oscillator.start === 'function') {
          oscillator.start(startAt);
        }
        if (typeof oscillator.stop === 'function') {
          oscillator.stop(endAt + 0.03);
        }
      }
      return true;
    } catch {
      return false;
    }
  }

  function isSupported() {
    if (unsupported) {
      return false;
    }
    return Boolean(context) || typeof resolveContext() === 'function';
  }

  function dispose() {
    if (context && typeof context.close === 'function') {
      try {
        context.close();
      } catch {
        // Abaikan error saat menutup AudioContext.
      }
    }
    context = null;
    master = null;
  }

  return Object.freeze({ play, isSupported, dispose });
}
