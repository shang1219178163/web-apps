'use strict';

/*
 * 1024 · 音效层
 * 用 Web Audio 合成玻璃质感的合并音，无需外部音频文件。
 */

(function (root) {
  const STORAGE_MUTED = 'game1024.muted';
  const BASE_FREQ = 392;              // G4
  const SCALE = [0, 2, 4, 7, 9];      // 大调五声音阶
  const MAX_STEP = 10;
  const NOTE_GAP = 0.045;             // 多次合并时的琶音间隔（秒）
  const MASTER_GAIN = 0.55;

  let ctx = null;
  let master = null;
  let muted = readMuted();

  function readMuted() {
    try {
      return root.localStorage.getItem(STORAGE_MUTED) === '1';
    } catch (error) {
      return false;
    }
  }

  function writeMuted(value) {
    try {
      root.localStorage.setItem(STORAGE_MUTED, value ? '1' : '0');
    } catch (error) {
      /* 隐私模式等场景下忽略写入失败 */
    }
  }

  function ensureContext() {
    if (ctx) return ctx;

    const AudioCtx = root.AudioContext || root.webkitAudioContext;
    if (!AudioCtx) return null;

    ctx = new AudioCtx();
    master = ctx.createGain();
    master.gain.value = MASTER_GAIN;
    master.connect(ctx.destination);
    return ctx;
  }

  /** 在用户手势中调用，解除浏览器对自动播放的限制 */
  function unlock() {
    if (muted) return;

    const audio = ensureContext();
    if (audio && audio.state === 'suspended') {
      audio.resume().catch(() => {});
    }
  }

  /** 合并数值映射到五声音阶：数值越大，音越高 */
  function noteFreq(value) {
    const step = Math.max(0, Math.min(MAX_STEP, Math.round(Math.log2(value)) - 1));
    const octave = Math.floor(step / SCALE.length);
    const semitone = SCALE[step % SCALE.length] + octave * 12;
    return BASE_FREQ * Math.pow(2, semitone / 12);
  }

  function playNote(audio, freq, when, velocity) {
    // 基音
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, when);
    gain.gain.setValueAtTime(0, when);
    gain.gain.linearRampToValueAtTime(velocity, when + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.55);
    osc.connect(gain).connect(master);
    osc.start(when);
    osc.stop(when + 0.6);

    // 高八度泛音，带来玻璃般的亮泽
    const overtone = audio.createOscillator();
    const overtoneGain = audio.createGain();
    overtone.type = 'sine';
    overtone.frequency.setValueAtTime(freq * 2.01, when);
    overtoneGain.gain.setValueAtTime(0, when);
    overtoneGain.gain.linearRampToValueAtTime(velocity * 0.28, when + 0.008);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, when + 0.3);
    overtone.connect(overtoneGain).connect(master);
    overtone.start(when);
    overtone.stop(when + 0.35);
  }

  /** 播放一次合并音；values 是本步合并后得到的数值数组 */
  function playMerge(values) {
    if (muted || !Array.isArray(values) || values.length === 0) return;

    const audio = ensureContext();
    if (!audio) return;
    if (audio.state === 'suspended') {
      audio.resume().catch(() => {});
    }

    const now = audio.currentTime + 0.01;
    const notes = values
      .filter(value => Number.isFinite(value) && value >= 2)
      .slice(0, 4)
      .sort((a, b) => a - b);

    notes.forEach((value, index) => {
      const velocity = Math.max(0.06, 0.22 - index * 0.03);
      playNote(audio, noteFreq(value), now + index * NOTE_GAP, velocity);
    });
  }

  function setMuted(value) {
    muted = Boolean(value);
    writeMuted(muted);

    if (muted) {
      if (ctx && ctx.state === 'running') {
        ctx.suspend().catch(() => {});
      }
    } else {
      unlock();
    }
    return muted;
  }

  function toggleMuted() {
    return setMuted(!muted);
  }

  function isMuted() {
    return muted;
  }

  root.Game1024Sound = {
    noteFreq,
    unlock,
    playMerge,
    isMuted,
    setMuted,
    toggleMuted,
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
