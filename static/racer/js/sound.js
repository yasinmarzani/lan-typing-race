/*
 * RetroSound: lightweight Web Audio API sound synthesizer for retro mechanical key clicks,
 * error buzz, countdown beeps, start chime, and finish fanfare. Zero external audio assets.
 */
(function (root) {
  "use strict";

  let ctx = null;
  let enabled = true;

  function getCtx() {
    if (!enabled) return null;
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      ctx = new Ctor();
    }
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type, gainVal, delay = 0) {
    const audio = getCtx();
    if (!audio) return;
    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type || "square";
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(gainVal, now);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  const RetroSound = {
    isEnabled() { return enabled; },
    setEnabled(val) { enabled = Boolean(val); },
    keyOk() {
      const pitch = 520 + (Math.random() * 60 - 30);
      tone(pitch, 0.028, "triangle", 0.04);
    },
    keyError() {
      tone(175, 0.075, "sawtooth", 0.05);
    },
    countdownTick() {
      tone(440, 0.09, "square", 0.045);
    },
    raceGo() {
      tone(660, 0.1, "square", 0.055, 0);
      tone(880, 0.16, "square", 0.055, 0.09);
    },
    raceFinish() {
      tone(523.25, 0.11, "triangle", 0.06, 0);
      tone(659.25, 0.11, "triangle", 0.06, 0.1);
      tone(783.99, 0.11, "triangle", 0.06, 0.2);
      tone(1046.5, 0.24, "triangle", 0.07, 0.3);
    }
  };

  root.RetroSound = RetroSound;
})(window);
