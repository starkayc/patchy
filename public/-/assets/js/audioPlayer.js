import { translate } from "./translations.js";

document.addEventListener('DOMContentLoaded', () => {
  const audio    = document.getElementById('audio-el');
  const playBtn  = document.getElementById('ap-play');
  const elapsed  = document.getElementById('ap-elapsed');
  const dur      = document.getElementById('ap-duration');
  const progress = document.getElementById('ap-progress');
  const fill     = document.getElementById('ap-fill');
  const thumb    = document.getElementById('ap-thumb');
  const volSlider = document.getElementById('ap-vol');
  const volFill  = document.getElementById('ap-vol-fill');
  const volThumb = document.getElementById('ap-vol-thumb');
  const artImg   = document.getElementById('ap-art');
  const artWrap  = document.getElementById('ap-art-placeholder');
  const canvas   = document.getElementById('ap-canvas');
  const player   = document.getElementById('audio-player');
  player.classList.add('is-live');
  const embeddedArt = player.dataset.thumbnail;
  const waveCanvas = document.getElementById('ap-waveform');
  const wctx = waveCanvas ? waveCanvas.getContext('2d') : null;
  const reduceMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
  let prefersReducedMotion = reduceMotionQuery.matches;
  let analyser = null, audioCtx = null, waveRaf = null, waveRunning = false, waveBins = null;
  let artSeq = 0;
  let cachedAccent = null;

  const ariaPlay = translate('aria_play', 'Play');
  const ariaPause = translate('aria_pause', 'Pause');

  function resumeAudioContext() {
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
  }

  function setupAnalyser() {
    if (analyser) return;
    try {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = audioCtx.createMediaElementSource(audio);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 64;
      analyser.smoothingTimeConstant = 0.82;
      waveBins = new Uint8Array(analyser.frequencyBinCount);
      src.connect(analyser);
      analyser.connect(audioCtx.destination);
      resumeAudioContext();
    } catch(_e) {}
  }

  // Read the accent from a resolved `color` value: the custom property itself
  // can be `light-dark(...)`, which canvas cannot parse as a fill color.
  function accentColor() {
    if (cachedAccent === null) {
      cachedAccent = getComputedStyle(waveCanvas).color || '#7848b8';
    }
    return cachedAccent;
  }

  const CANVAS_RESIZE_SLACK = 1;

  function fitCanvasToDevicePixels(canvas, dpr) {
    const W = Math.round(canvas.offsetWidth * dpr);
    const H = Math.round(canvas.offsetHeight * dpr);
    if (W <= 0 || H <= 0) return null;
    if (Math.abs(canvas.width - W) > CANVAS_RESIZE_SLACK || Math.abs(canvas.height - H) > CANVAS_RESIZE_SLACK) {
      canvas.width = W;
      canvas.height = H;
    }
    return { W, H };
  }

  function drawWaveform(playing) {
    if (!wctx || !waveCanvas) return;
    waveCanvas.classList.add('is-ready');
    const dpr = window.devicePixelRatio || 1;
    const size = fitCanvasToDevicePixels(waveCanvas, dpr);
    if (!size) return;
    const { W, H } = size;
    wctx.clearRect(0, 0, W, H);
    const N = 36;
    const accent = accentColor();
    const animated = waveRunning && !prefersReducedMotion;
    let bins;
    if (analyser && playing) {
      analyser.getByteFrequencyData(waveBins);
      bins = waveBins;
    }
    const gap = 2.5 * dpr;
    const barW = (W - gap * (N - 1)) / N;
    wctx.fillStyle = accent;
    for (let i = 0; i < N; i++) {
      let amp;
      const shape =
        Math.sin(i * 0.62 + 0.4) * 0.55 +
        Math.sin(i * 1.73 + 1.1) * 0.3 +
        Math.sin(i * 3.1) * 0.15;
      if (bins) {
        const idx = Math.floor((i / N) * bins.length * 0.75);
        const floor = 0.1 + 0.3 * Math.abs(shape);
        amp = Math.min(1, (bins[idx] / 255) * 0.75 + floor);
      } else if (playing) {
        const t = animated ? Date.now() / 360 : 0;
        amp = Math.max(
          0.1,
          0.2 + 0.14 * Math.sin(i * 0.72 + t) + 0.1 * Math.sin(i * 1.9 - t * 0.7),
        );
      } else {
        amp = Math.max(0.08, 0.12 + 0.42 * Math.abs(shape));
      }
      const h = Math.max(2 * dpr, amp * H);
      const x = i * (barW + gap);
      const y = (H - h) / 2;
      wctx.globalAlpha = playing ? Math.max(0.3, amp * 0.85 + 0.15) : 0.42;
      const r = Math.min(barW / 2, 1 * dpr);
      wctx.beginPath();
      if (wctx.roundRect) { wctx.roundRect(x, y, barW, h, r); }
      else { wctx.rect(x, y, barW, h); }
      wctx.fill();
    }
  }

  function tickWave() {
    if (!waveRunning) return;
    drawWaveform(true);
    waveRaf = requestAnimationFrame(tickWave);
  }

  function startWaveAnim() {
    if (prefersReducedMotion) { drawWaveform(!audio.paused); return; }
    waveRunning = true;
    if (!waveRaf) tickWave();
  }

  function pauseWaveAnim() {
    waveRunning = false;
    if (waveRaf) { cancelAnimationFrame(waveRaf); waveRaf = null; }
    drawWaveform(false);
  }

  function reflectPlaying(playing) {
    setPlayState(playing);
    player.classList.toggle('playing', playing);
    artImg.classList.toggle('playing', playing);
    artWrap.classList.toggle('playing', playing);
    if (playing) { startWaveAnim(); } else { pauseWaveAnim(); }
  }

  drawWaveform(false);
  audio.addEventListener('play',  () => { resumeAudioContext(); reflectPlaying(true); });
  audio.addEventListener('pause', () => { reflectPlaying(false); });
  window.addEventListener('resize', () => { if (!waveRunning) drawWaveform(!audio.paused); });

  const onReducedMotionChange = (e) => {
    prefersReducedMotion = e.matches;
    if (prefersReducedMotion) {
      waveRunning = false;
      if (waveRaf) { cancelAnimationFrame(waveRaf); waveRaf = null; }
      drawWaveform(!audio.paused);
    } else if (!audio.paused) {
      startWaveAnim();
    }
  };
  reduceMotionQuery.addEventListener('change', onReducedMotionChange);

  const schemeQuery = window.matchMedia('(prefers-color-scheme: dark)');
  const onSchemeChange = () => {
    cachedAccent = null;
    if (!waveRunning) drawWaveform(!audio.paused);
  };
  schemeQuery.addEventListener('change', onSchemeChange);

  const SVG_PLAY  = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>';
  const SVG_PAUSE = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6v14zm8-14v14h4V5h-4z"/></svg>';

  function setPlayState(playing) {
    playBtn.innerHTML = playing ? SVG_PAUSE : SVG_PLAY;
    playBtn.setAttribute('aria-label', playing ? ariaPause : ariaPlay);
  }
  setPlayState(false);

  function fmt(s) {
    if (!Number.isFinite(s)) return '0:00';
    return `${Math.floor(s/60)}:${String(Math.floor(s%60)).padStart(2,'0')}`;
  }

  function extractColor(img) {
    try {
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, 20, 20);
      const d = ctx.getImageData(0, 0, 20, 20).data;
      let bH=0, bS=0;
      for (let i=0; i<d.length; i+=4) {
        const r=d[i]/255, g=d[i+1]/255, b=d[i+2]/255;
        const mx=Math.max(r,g,b), mn=Math.min(r,g,b), l=(mx+mn)/2;
        if (mx!==mn) {
          const s = l>0.5 ? (mx-mn)/(2-mx-mn) : (mx-mn)/(mx+mn);
          if (s>bS) {
            bS=s;
            bH = mx===r ? ((g-b)/(mx-mn)+6)%6 : mx===g ? (b-r)/(mx-mn)+2 : (r-g)/(mx-mn)+4;
          }
        }
      }
      return bS > 0.15 ? `hsl(${bH*60},${Math.min(bS*100+15,85)}%,60%)` : null;
    } catch(_e) { return null; }
  }

  function applyArt(url) {
    const seq = ++artSeq;
    artImg.onload = () => {
      if (seq !== artSeq) return;
      artImg.style.display = 'block';
      artWrap.style.display = 'none';
      const color = extractColor(artImg);
      if (color) {
        player.style.setProperty('--ap-accent', color);
        cachedAccent = null;
        if (!waveRunning) drawWaveform(!audio.paused);
      }
    };
    artImg.src = url;
  }

  if (embeddedArt) applyArt(embeddedArt);

  function updateDuration() {
    if (Number.isFinite(audio.duration) && audio.duration > 0) dur.textContent = `-${fmt(audio.duration)}`;
    elapsed.textContent = fmt(audio.currentTime);
    updateProgressAria();
  }
  audio.addEventListener('loadedmetadata', updateDuration);
  audio.addEventListener('durationchange', updateDuration);
  audio.addEventListener('canplay', updateDuration);
  if (audio.readyState >= HTMLMediaElement.HAVE_METADATA) updateDuration();

  function updateProgressAria() {
    const pct = audio.duration ? Math.round((audio.currentTime / audio.duration) * 100) : 0;
    progress.setAttribute('aria-valuenow', String(pct));
    progress.setAttribute('aria-valuetext', `${fmt(audio.currentTime)} / ${fmt(audio.duration)}`);
  }

  audio.addEventListener('timeupdate', () => {
    elapsed.textContent = fmt(audio.currentTime);
    dur.textContent = audio.duration ? `-${fmt(audio.duration - audio.currentTime)}` : '--:--';
    const pct = audio.duration ? (audio.currentTime / audio.duration) * 100 : 0;
    fill.style.width = `${pct}%`;
    thumb.style.left = `${pct}%`;
    updateProgressAria();
    if (prefersReducedMotion) drawWaveform(!audio.paused);
  });

  audio.addEventListener('ended', () => { reflectPlaying(false); });

  playBtn.addEventListener('click', () => {
    setupAnalyser();
    resumeAudioContext();
    if (audio.paused) {
      audio.play().catch(() => setPlayState(false));
    } else {
      audio.pause();
    }
  });

  let scrubbing = false;
  function scrubTo(e) {
    if (!audio.duration) return;
    const rect = progress.getBoundingClientRect();
    const x = (e.touches ? e.touches[0].clientX : e.clientX) - rect.left;
    fill.style.transition = 'none';
    audio.currentTime = Math.max(0, Math.min(1, x / rect.width)) * audio.duration;
    updateProgressAria();
  }
  progress.addEventListener('mousedown',  e => { scrubbing = true; scrubTo(e); });
  progress.addEventListener('touchstart', e => { scrubbing = true; scrubTo(e); }, { passive: true });
  window.addEventListener('mousemove',  e => { if (scrubbing) scrubTo(e); });
  window.addEventListener('touchmove',  e => { if (scrubbing) scrubTo(e); }, { passive: true });
  window.addEventListener('mouseup',  () => { scrubbing = false; fill.style.transition = ''; });
  window.addEventListener('touchend', () => { scrubbing = false; fill.style.transition = ''; });

  progress.addEventListener('keydown', (e) => {
    if (!audio.duration) return;
    let target;
    switch (e.key) {
      case 'ArrowLeft':  target = audio.currentTime - 5; break;
      case 'ArrowRight': target = audio.currentTime + 5; break;
      case 'Home':       target = 0; break;
      case 'End':        target = audio.duration; break;
      default: return;
    }
    e.preventDefault();
    audio.currentTime = Math.max(0, Math.min(audio.duration, target));
    updateProgressAria();
  });

  function updateVolumeUi(value) {
    const pct = Math.max(0, Math.min(100, value * 100));
    volFill.style.width = `${pct}%`;
    if (volThumb) volThumb.style.left = `${pct}%`;
  }
  volSlider.addEventListener('input', () => {
    audio.volume = volSlider.value;
    updateVolumeUi(volSlider.value);
  });
  updateVolumeUi(volSlider.value);

  if (player.dataset.autoplay === 'true') {
    audio.play().then(() => setPlayState(true)).catch(() => {});
  }
});
