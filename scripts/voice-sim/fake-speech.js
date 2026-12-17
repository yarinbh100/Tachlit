// iPhone-like fake speech recognition, injected before the app loads.
(() => {
  const log = (...a) => { (window.__log ||= []).push(a.join(' ')); };
  let active = null; // started and not ended
  let taint = false;
  const origPlay = HTMLMediaElement.prototype.play;
  HTMLMediaElement.prototype.play = function () { if (this.src && !this.src.startsWith('data:')) { taint = true; log('audio-element-play', this.src); } return origPlay.call(this).catch(() => {}); };
  class R {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; this.state = 'idle'; R.n = (R.n || 0) + 1; this.id = R.n; }
    start() {
      if (this.state !== 'idle') throw new DOMException('already started', 'InvalidStateError');
      const hang = (active && active !== this) || taint || window.__hangNext;
      window.__hangNext = false;
      this.state = 'started';
      log('start', this.id, hang ? 'HANG' : 'ok');
      if (hang) { this.hung = true; if (!active) active = this; return; }
      active = this;
      setTimeout(() => { if (this.state === 'started') { this.alive = true; this.onstart?.({}); this.onaudiostart?.({}); } }, 150);
    }
    _end(err) {
      if (this.state === 'ended') return;
      this.state = 'ended';
      if (active === this) active = null;
      if (this.hung) { taint = false; }
      setTimeout(() => { if (err) this.onerror?.({ error: err }); this.onend?.({}); }, err ? 30 : 150);
      log('end', this.id, err || '');
    }
    stop() { if (this.state === 'started') this._end(); }
    abort() { if (this.state === 'started') this._end('aborted'); }
    _say(text) {
      const words = text.split(' ');
      let i = 0;
      const step = () => {
        if (this.state !== 'started') return;
        i++;
        const t = words.slice(0, i).join(' ');
        const res = [Object.assign([{ transcript: t }], { isFinal: i === words.length })];
        this.onresult?.({ results: res, resultIndex: 0 });
        if (i < words.length) setTimeout(step, 120);
      };
      step();
    }
  }
  window.SpeechRecognition = R; window.webkitSpeechRecognition = R;
  window.__say = (text) => { const a = active; if (!a || a.hung || !a.alive || a.state !== 'started') return false; a._say(text); return true; };
  window.__micState = () => (active ? (active.hung ? 'hung' : active.alive ? 'listening' : 'starting') : 'off');
})();
