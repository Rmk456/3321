(() => {
  'use strict';

  const SCRIPT_URL = 'https://script.google.com/macros/s/AKfycbyvmVlZC7uF900oRrKxHFzfjjLYbBaMGAqn_O2O2zZ0-rktAZUQUI2H7AJdkzZI25Zu/exec';

  const params = new URLSearchParams(window.location.search);
  const isScreenshotMode = params.get('screenshot') === '1';
  const queryP = params.has('p') ? Math.max(0, Math.min(1, parseFloat(params.get('p')) || 0)) : null;
  const openModalOnBoot = params.get('modal') === '1';
  const prefersReducedMotion =
    params.get('reducedMotion') === '1' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hasFinePointer =
    !prefersReducedMotion &&
    window.matchMedia('(pointer: fine)').matches;

  const loaderEl = document.getElementById('stage-loader');
  const headerEl = document.getElementById('site-header');
  const brandTopBtn = document.getElementById('brand-top-btn');
  const wipeStageEl = document.getElementById('wipe-stage');
  const modalEl = document.getElementById('booking-modal');
  const modalCloseBtn = document.getElementById('modal-close-btn');
  const bookingForm = document.getElementById('booking-form');
  const formErrorEl = document.getElementById('form-error');
  const formViewEl = document.getElementById('booking-form-view');
  const successViewEl = document.getElementById('booking-success-view');
  const summaryTextEl = document.getElementById('booking-summary-text');
  const modalDoneBtn = document.getElementById('modal-done-btn');

  if (isScreenshotMode && loaderEl) {
    loaderEl.style.display = 'none';
  }

  const scenes = [1, 2, 3, 4, 5].map((n) => ({
    index: n,
    root: document.getElementById(`scene-${n}`),
    scene: document.getElementById(`img-s${n}-scene`),
    mid: document.getElementById(`img-s${n}-mid`),
    near: document.getElementById(`img-s${n}-near`),
    beat: document.getElementById(`beat-${n}`),
    titleLayer: n === 1 ? document.getElementById('cover-title-layer') : null,
  }));

  const wipes = {
    w1: document.getElementById('img-wipe-1'),
    w2: document.getElementById('img-wipe-2'),
    w3: document.getElementById('img-wipe-3'),
    w4l: document.getElementById('img-wipe-4l'),
    w4r: document.getElementById('img-wipe-4r'),
  };

  // Scroll timeline windows: 5 chapters + 4 physical one-way transitions
  const T = [
    { start: 0.16, end: 0.22 }, // T1: vertical steel column right -> left
    { start: 0.38, end: 0.44 }, // T2: horizontal lighting beam bottom -> top
    { start: 0.60, end: 0.66 }, // T3: coupe B-pillar left -> right
    { start: 0.82, end: 0.88 }, // T4: symmetrical workshop steel sliding doors
  ];

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
  const easeInOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

  function setLayerActive(el, active) {
    if (!el) return;
    if (active) {
      if (el.style.visibility !== 'visible') {
        el.style.visibility = 'visible';
        el.style.willChange = 'transform';
      }
    } else if (el.style.visibility !== 'hidden') {
      el.style.visibility = 'hidden';
      el.style.willChange = 'auto';
      el.style.transform = 'none';
      if (el.style.filter && el.style.filter !== 'none') {
        el.style.filter = 'none';
      }
    }
  }

  function setSceneVisibility(sceneObj, active, clipCss = 'none') {
    if (active) {
      if (sceneObj.root.style.visibility !== 'visible') {
        sceneObj.root.style.visibility = 'visible';
      }
      sceneObj.root.style.clipPath = clipCss;
      setLayerActive(sceneObj.scene, true);
      setLayerActive(sceneObj.mid, true);
      setLayerActive(sceneObj.near, true);
    } else {
      if (sceneObj.root.style.visibility !== 'hidden') {
        sceneObj.root.style.visibility = 'hidden';
        sceneObj.root.style.clipPath = 'none';
      }
      setLayerActive(sceneObj.scene, false);
      setLayerActive(sceneObj.mid, false);
      setLayerActive(sceneObj.near, false);
    }
  }

  function applyBeatFade(beatEl, alpha, shiftY) {
    if (!beatEl) return;
    const a = clamp(alpha, 0, 1);
    if (a <= 0.005) {
      beatEl.style.opacity = '0';
      beatEl.style.visibility = 'hidden';
      beatEl.style.pointerEvents = 'none';
    } else {
      beatEl.style.opacity = a.toFixed(3);
      beatEl.style.visibility = 'visible';
      beatEl.style.pointerEvents = a > 0.45 ? 'auto' : 'none';
      beatEl.style.transform = `translate3d(0, ${shiftY.toFixed(1)}px, 0)`;
    }
  }

  let targetP = 0;
  let currentP = 0;
  let ptrX = 0;
  let ptrY = 0;
  let curPtrX = 0;
  let curPtrY = 0;

  function readScrollProgress() {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    return clamp(window.scrollY / maxScroll, 0, 1);
  }

  function setScrollToProgress(p) {
    const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo(0, p * maxScroll);
  }

  function renderAtProgress(p, px, py) {
    const motionScale = prefersReducedMotion ? 0.18 : 1;

    // 1. Minimal corner header hidden & inert at p = 0, revealed once scrolling starts
    const showHeader = p >= 0.045;
    if (headerEl) {
      if (showHeader) {
        headerEl.classList.add('is-visible');
        headerEl.removeAttribute('inert');
      } else {
        headerEl.classList.remove('is-visible');
        headerEl.setAttribute('inert', '');
      }
    }

    // 2. Determine active scenes and strict wipe boundaries (zero pre-activation padding)
    const s1Active = p < T[0].end;
    const w1Active = p >= T[0].start && p < T[0].end;

    const s2Active = p >= T[0].start && p < T[1].end;
    const w2Active = p >= T[1].start && p < T[1].end;

    const s3Active = p >= T[1].start && p < T[2].end;
    const w3Active = p >= T[2].start && p < T[2].end;

    // T4 swaps strictly behind sealed workshop doors at midpoint p = 0.85
    const t4Mid = (T[3].start + T[3].end) * 0.5;
    const w4Active = p >= T[3].start && p < T[3].end;
    const s4Active = p >= T[2].start && p < t4Mid;
    const s5Active = p >= t4Mid;

    // Compute exact incoming clip-paths locked inside opaque wipe spines
    let s2Clip = 'none';
    if (w1Active) {
      const t1 = invLerp(T[0].start, T[0].end, p);
      const tx1 = 68 - 136 * t1; // +68% -> -68%
      const spineX = clamp(50 + tx1, 0, 100);
      s2Clip = `inset(0 0 0 ${spineX.toFixed(2)}%)`;
    }

    let s3Clip = 'none';
    if (w2Active) {
      const t2 = invLerp(T[1].start, T[1].end, p);
      const ty2 = 67 - 134 * t2; // +67% -> -67%
      const spineY = clamp(50 + ty2, 0, 100);
      s3Clip = `inset(${spineY.toFixed(2)}% 0 0 0)`;
    }

    let s4Clip = 'none';
    if (w3Active) {
      const t3 = invLerp(T[2].start, T[2].end, p);
      const tx3 = -68 + 136 * t3; // -68% -> +68%
      const spineX = clamp(50 + tx3, 0, 100);
      s4Clip = `inset(0 ${(100 - spineX).toFixed(2)}% 0 0)`;
    }

    setSceneVisibility(scenes[0], s1Active, 'none');
    setSceneVisibility(scenes[1], s2Active, s2Clip);
    setSceneVisibility(scenes[2], s3Active, s3Clip);
    setSceneVisibility(scenes[3], s4Active, s4Clip);
    setSceneVisibility(scenes[4], s5Active, 'none');

    // Keep active 4K textures <= 6 by culling near layers during active wipe seams
    if (w1Active) setLayerActive(scenes[0].near, false);
    if (w2Active) setLayerActive(scenes[1].near, false);
    if (w3Active) setLayerActive(scenes[2].near, false);

    // 3. Within-scene 3-plane parallax + asymmetric outward edge-clamping + optical blur
    // --- Scene 1 (Cover: Z-sandwiched KAZE WORKS title) ---
    if (s1Active) {
      const u = invLerp(0.0, T[0].end, p) * motionScale;
      const scScale = 1.04 + 0.04 * u;
      const scX = (-0.6 * u + px * 0.45).toFixed(2);
      const scY = (-0.8 * u + py * 0.35).toFixed(2);
      scenes[0].scene.style.transform = `translate3d(${scX}%, ${scY}%, 0) scale(${scScale.toFixed(4)})`;

      // Cover title drifts at mid-depth between z-scene and z-mid
      const titleFade = prefersReducedMotion ? (p < 0.14 ? 1 : invLerp(0.18, 0.13, p)) : (1 - invLerp(0.09, 0.175, p));
      const titleY = (-26 * u + py * -6).toFixed(1);
      const titleX = (px * -8).toFixed(1);
      scenes[0].titleLayer.style.opacity = titleFade.toFixed(3);
      scenes[0].titleLayer.style.visibility = titleFade <= 0.01 ? 'hidden' : 'visible';
      scenes[0].titleLayer.style.transform = `translate3d(${titleX}px, ${titleY}px, 0)`;

      // s1-mid anchored right + bottom -> clamp inward (-tx, -ty), allow outward (+tx, +ty)
      const midTx = Math.max(0, 4.8 * u + px * -1.15);
      const midTy = Math.max(0, 3.2 * u + py * -0.85);
      scenes[0].mid.style.transform = `translate3d(${midTx.toFixed(2)}%, ${midTy.toFixed(2)}%, 0) scale(${(1 + 0.05 * u).toFixed(4)})`;

      // s1-near anchored left + top -> push outward (-tx, -ty) as camera steps into bay
      if (!w1Active) {
        const nearTx = Math.min(0, -11.5 * u + px * -1.9);
        const nearTy = Math.min(0, -6.5 * u + py * -1.3);
        scenes[0].near.style.transform = `translate3d(${nearTx.toFixed(2)}%, ${nearTy.toFixed(2)}%, 0) scale(${(1 + 0.08 * u).toFixed(4)})`;
      }

      const b1Alpha = 1 - invLerp(0.10, 0.16, p);
      applyBeatFade(scenes[0].beat, b1Alpha, -18 * u);
    }

    // --- Scene 2 (Disassembly & blurred foreground workbench) ---
    if (s2Active) {
      const u = invLerp(T[0].start, T[1].end, p);
      const m = (u - 0.45) * motionScale;
      scenes[1].scene.style.transform = `translate3d(${(-1.2 * m + px * 0.4).toFixed(2)}%, ${(-0.8 * m + py * 0.3).toFixed(2)}%, 0) scale(1.06)`;

      // s2-mid anchored left + bottom -> outward (-tx, +ty)
      const midTx = Math.min(0, -3.5 * Math.max(0, m) + px * -0.9);
      const midTy = Math.max(0, 3.8 * (u * motionScale) + py * -0.7);
      scenes[1].mid.style.transform = `translate3d(${midTx.toFixed(2)}%, ${midTy.toFixed(2)}%, 0)`;

      // s2-near: blurred workbench bottom-right + lamp hood top-left + optical defocus rack
      if (!w2Active) {
        const nearTy = Math.max(0, 7.5 * Math.max(0, u - 0.3) * motionScale);
        scenes[1].near.style.transform = `translate3d(0%, ${nearTy.toFixed(2)}%, 0) scale(${(1.02 + 0.05 * u * motionScale).toFixed(4)})`;
        if (!prefersReducedMotion) {
          const extraBlur = u > 0.62 ? ((u - 0.62) / 0.38) * 3.5 : 0;
          scenes[1].near.style.filter = extraBlur > 0.15 ? `blur(${extraBlur.toFixed(2)}px)` : 'none';
        }
      }

      const enter2 = invLerp(0.19, 0.235, p);
      const exit2 = 1 - invLerp(0.35, 0.385, p);
      applyBeatFade(scenes[1].beat, Math.min(enter2, exit2), (1 - enter2) * 14 - (1 - exit2) * 14);
    }

    // --- Scene 3 (Polishing & inspection light) ---
    if (s3Active) {
      const u = invLerp(T[1].start, T[2].end, p);
      const m = (u - 0.45) * motionScale;
      scenes[2].scene.style.transform = `translate3d(${(1.3 * m + px * 0.4).toFixed(2)}%, ${(-1.0 * m + py * 0.35).toFixed(2)}%, 0) scale(1.06)`;

      // s3-mid anchored bottom + right -> outward (+tx, +ty)
      const midTx = Math.max(0, 4.2 * (u * motionScale) + px * -1.0);
      const midTy = Math.max(0, 4.6 * (u * motionScale) + py * -0.8);
      scenes[2].mid.style.transform = `translate3d(${midTx.toFixed(2)}%, ${midTy.toFixed(2)}%, 0)`;

      // s3-near anchored top + right -> outward (+tx, -ty)
      if (!w3Active) {
        const nearTx = Math.max(0, 7.2 * (u * motionScale) + px * -1.7);
        const nearTy = Math.min(0, -5.8 * (u * motionScale) + py * -1.2);
        scenes[2].near.style.transform = `translate3d(${nearTx.toFixed(2)}%, ${nearTy.toFixed(2)}%, 0)`;
      }

      const enter3 = invLerp(0.415, 0.455, p);
      const exit3 = 1 - invLerp(0.57, 0.605, p);
      applyBeatFade(scenes[2].beat, Math.min(enter3, exit3), (1 - enter3) * 14 - (1 - exit3) * 14);
    }

    // --- Scene 4 (Cabin leather, Alcantara & analog gauges) ---
    if (s4Active) {
      const u = invLerp(T[2].start, t4Mid, p);
      const m = (u - 0.45) * motionScale;
      scenes[3].scene.style.transform = `translate3d(${(-1.1 * m + px * 0.4).toFixed(2)}%, ${(-0.7 * m + py * 0.3).toFixed(2)}%, 0) scale(1.055)`;

      // s4-mid anchored bottom + left -> outward (-tx, +ty)
      const midTx = Math.min(0, -3.6 * (u * motionScale) + px * -0.9);
      const midTy = Math.max(0, 4.4 * (u * motionScale) + py * -0.8);
      scenes[3].mid.style.transform = `translate3d(${midTx.toFixed(2)}%, ${midTy.toFixed(2)}%, 0)`;

      // s4-near anchored right -> outward (+tx)
      const nearTx = Math.max(0, 5.5 * (u * motionScale) + px * -1.5);
      scenes[3].near.style.transform = `translate3d(${nearTx.toFixed(2)}%, 0%, 0)`;

      const enter4 = invLerp(0.635, 0.675, p);
      const exit4 = 1 - invLerp(0.79, 0.825, p);
      applyBeatFade(scenes[3].beat, Math.min(enter4, exit4), (1 - enter4) * 14 - (1 - exit4) * 14);
    }

    // --- Scene 5 (Finale: Wet night asphalt & booking CTA) ---
    if (s5Active) {
      const u = invLerp(t4Mid, 1.0, p);
      const m = (u - 0.5) * motionScale;
      scenes[4].scene.style.transform = `translate3d(${(-0.9 * m + px * 0.4).toFixed(2)}%, ${(-0.6 * m + py * 0.3).toFixed(2)}%, 0) scale(${(1.07 - 0.025 * u * motionScale).toFixed(4)})`;

      // s5-mid anchored bottom + left -> outward (-tx, +ty)
      const midTx = Math.min(0, -2.5 * (1 - u) * motionScale + px * -0.85);
      const midTy = Math.max(0, 3.0 * (1 - u) * motionScale + py * -0.75);
      scenes[4].mid.style.transform = `translate3d(${midTx.toFixed(2)}%, ${midTy.toFixed(2)}%, 0)`;

      // s5-near anchored right -> outward (+tx)
      const nearTx = Math.max(0, 6.0 * u * motionScale + px * -1.6);
      scenes[4].near.style.transform = `translate3d(${nearTx.toFixed(2)}%, 0%, 0)`;

      const enter5 = invLerp(0.865, 0.905, p);
      applyBeatFade(scenes[4].beat, enter5, (1 - enter5) * 14);
    }

    // 4. Physical one-way transition wipes
    const anyWipe = w1Active || w2Active || w3Active || w4Active;
    wipeStageEl.style.visibility = anyWipe ? 'visible' : 'hidden';

    setLayerActive(wipes.w1, w1Active);
    if (w1Active) {
      const t1 = invLerp(T[0].start, T[0].end, p);
      const tx1 = 68 - 136 * t1;
      wipes.w1.style.transform = `translate3d(${tx1.toFixed(2)}%, 0, 0)`;
    }

    setLayerActive(wipes.w2, w2Active);
    if (w2Active) {
      const t2 = invLerp(T[1].start, T[1].end, p);
      const ty2 = 67 - 134 * t2;
      wipes.w2.style.transform = `translate3d(0, ${ty2.toFixed(2)}%, 0)`;
    }

    setLayerActive(wipes.w3, w3Active);
    if (w3Active) {
      const t3 = invLerp(T[2].start, T[2].end, p);
      const tx3 = -68 + 136 * t3;
      wipes.w3.style.transform = `translate3d(${tx3.toFixed(2)}%, 0, 0)`;
    }

    setLayerActive(wipes.w4l, w4Active);
    setLayerActive(wipes.w4r, w4Active);
    if (w4Active) {
      const t4 = invLerp(T[3].start, T[3].end, p);
      let openFrac = 0;
      if (t4 < 0.46) {
        openFrac = 1 - easeInOut(t4 / 0.46);
      } else if (t4 > 0.54) {
        openFrac = easeInOut((t4 - 0.54) / 0.46);
      }
      const txL = -53 * openFrac;
      const txR = 53 * openFrac;
      wipes.w4l.style.transform = `translate3d(${txL.toFixed(2)}%, 0, 0)`;
      wipes.w4r.style.transform = `translate3d(${txR.toFixed(2)}%, 0, 0)`;
    }
  }

  // Smooth RAF loop
  let rafPending = false;
  function tick() {
    rafPending = false;
    if (isScreenshotMode || prefersReducedMotion) {
      currentP = targetP;
      curPtrX = 0;
      curPtrY = 0;
    } else {
      currentP += (targetP - currentP) * 0.18;
      if (Math.abs(targetP - currentP) < 0.00015) currentP = targetP;
      curPtrX += (ptrX - curPtrX) * 0.12;
      curPtrY += (ptrY - curPtrY) * 0.12;
    }

    renderAtProgress(currentP, curPtrX, curPtrY);

    if (
      !isScreenshotMode &&
      (Math.abs(targetP - currentP) >= 0.00015 ||
        Math.abs(ptrX - curPtrX) >= 0.002 ||
        Math.abs(ptrY - curPtrY) >= 0.002)
    ) {
      scheduleTick();
    }
  }

  function scheduleTick() {
    if (!rafPending) {
      rafPending = true;
      window.requestAnimationFrame(tick);
    }
  }

  window.addEventListener(
    'scroll',
    () => {
      if (isScreenshotMode && queryP !== null) return;
      targetP = readScrollProgress();
      scheduleTick();
    },
    { passive: true }
  );

  window.addEventListener('resize', () => {
    if (!isScreenshotMode || queryP === null) {
      targetP = readScrollProgress();
    }
    scheduleTick();
  });

  if (hasFinePointer && !isScreenshotMode) {
    window.addEventListener(
      'pointermove',
      (e) => {
        ptrX = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * 2;
        ptrY = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * 2;
        scheduleTick();
      },
      { passive: true }
    );
  }

  // Interactive controls: top wordmark & native <dialog> booking modal
  if (brandTopBtn) {
    brandTopBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: prefersReducedMotion ? 'auto' : 'smooth' });
    });
  }

  function openBookingModal() {
    if (!modalEl) return;
    formViewEl.hidden = false;
    successViewEl.hidden = true;
    formErrorEl.hidden = true;
    if (!modalEl.open) {
      modalEl.showModal();
    }
  }

  function closeBookingModal() {
    if (modalEl && modalEl.open) {
      modalEl.close();
    }
  }

  document.querySelectorAll('[data-open-booking]').forEach((btn) => {
    btn.addEventListener('click', openBookingModal);
  });

  if (modalCloseBtn) {
    modalCloseBtn.addEventListener('click', closeBookingModal);
  }
  if (modalDoneBtn) {
    modalDoneBtn.addEventListener('click', closeBookingModal);
  }
  if (modalEl) {
    modalEl.addEventListener('click', (e) => {
      if (e.target === modalEl) closeBookingModal();
    });
  }

  if (bookingForm) {
    const submitBtn = bookingForm.querySelector('button[type="submit"]');
    const defaultBtnText = submitBtn ? submitBtn.textContent : 'Отправить заявку на осмотр';
    const defaultErrorText = formErrorEl
      ? formErrorEl.textContent
      : 'Пожалуйста, укажите модель автомобиля и контакт для связи.';

    bookingForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const serviceVal = document.getElementById('service-field').value.trim();
      const carVal = document.getElementById('car-field').value.trim();
      const contactVal = document.getElementById('contact-field').value.trim();
      const websiteEl = document.getElementById('website-field');
      const honeypotVal = websiteEl ? websiteEl.value.trim() : '';

      if (!carVal || !contactVal) {
        formErrorEl.textContent = defaultErrorText;
        formErrorEl.hidden = false;
        if (!carVal) {
          document.getElementById('car-field').focus();
        } else {
          document.getElementById('contact-field').focus();
        }
        return;
      }

      const hasLetters = /[a-zA-Zа-яА-ЯёЁ@]/.test(contactVal);
      const digitsCount = contactVal.replace(/\D/g, '').length;
      const isValidContact = hasLetters ? contactVal.length >= 4 : digitsCount >= 8;

      if (!isValidContact) {
        formErrorEl.textContent = 'Укажите корректный номер телефона (минимум 8 цифр) или @username в Telegram.';
        formErrorEl.hidden = false;
        document.getElementById('contact-field').focus();
        return;
      }

      formErrorEl.hidden = true;
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.textContent = 'Отправляем...';
      }

      const payload = {
        name: 'Заявка KAZE WORKS',
        phone: contactVal,
        service: serviceVal,
        comment: `Автомобиль: ${carVal}`,
        honeypot: honeypotVal,
      };

      try {
        const res = await fetch(SCRIPT_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify(payload),
        });

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const result = await res.json();
        if (!result || !result.ok) {
          throw new Error((result && result.error) || 'Ошибка сервера');
        }

        summaryTextEl.textContent = `Автомобиль: ${carVal}. Направление: ${serviceVal}. Свяжемся по контакту ${contactVal}, чтобы согласовать время личного осмотра в мастерской.`;
        formViewEl.hidden = true;
        successViewEl.hidden = false;
        bookingForm.reset();
        modalDoneBtn.focus();
      } catch (err) {
        console.error('Ошибка отправки заявки:', err);
        formErrorEl.textContent = 'Не удалось отправить заявку. Проверьте интернет и попробуйте ещё раз.';
        formErrorEl.hidden = false;
      } finally {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = defaultBtnText;
        }
      }
    });
  }

  // Image readiness & offscreen warm-decoding
  function waitForImageReady(img, timeoutMs = 12000) {
    return new Promise((resolve) => {
      if (!img || (img.complete && img.naturalWidth > 0)) {
        resolve();
        return;
      }
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      img.addEventListener('load', done, { once: true });
      img.addEventListener('error', done, { once: true });
      setTimeout(done, timeoutMs);
    });
  }

  function warmDecodeOffscreenLayers() {
    const allImgs = Array.from(document.querySelectorAll('.layer'));
    let idx = 0;
    const step = () => {
      if (idx >= allImgs.length) return;
      const img = allImgs[idx++];
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {}).finally(() => {
          setTimeout(step, 45);
        });
      } else {
        setTimeout(step, 20);
      }
    };
    setTimeout(step, 120);
  }

  async function boot() {
    if (queryP !== null) {
      setScrollToProgress(queryP);
      targetP = queryP;
      currentP = queryP;
    } else {
      targetP = readScrollProgress();
      currentP = targetP;
    }

    renderAtProgress(currentP, 0, 0);

    if (openModalOnBoot) {
      openBookingModal();
    }

    // Gate loader strictly on currently visible layer images
    const visibleImgs = Array.from(document.querySelectorAll('.layer')).filter((img) => {
      const stack = img.closest('.scene-stack, .wipe-stage');
      return stack && stack.style.visibility === 'visible' && img.style.visibility !== 'hidden';
    });

    await Promise.all(visibleImgs.map((img) => waitForImageReady(img)));
    if (document.fonts && document.fonts.ready) {
      await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 4000))]);
    }

    if (loaderEl && !isScreenshotMode) {
      loaderEl.classList.add('is-ready');
    }

    if (isScreenshotMode) {
      window.requestAnimationFrame(() => {
        window.requestAnimationFrame(() => {
          document.body.id = 'screenshot-ready';
        });
      });
    } else {
      warmDecodeOffscreenLayers();
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot, { once: true });
  } else {
    boot();
  }
})();
