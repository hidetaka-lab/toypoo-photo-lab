(function () {
  'use strict';
  const SCENES = window.SCENES;
  const byId = (id) => SCENES.find((s) => s.id === id);
  const $ = (sel, el = document) => el.querySelector(sel);
  const clamp = (v, a = 0, b = 100) => Math.max(a, Math.min(b, v));
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const CATS = [
    { key: 'exposure', label: '露出', w: 20 },
    { key: 'sharp', label: 'ピント', w: 20 },
    { key: 'depth', label: 'ボケ・被写界深度', w: 15 },
    { key: 'comp', label: '構図', w: 15 },
    { key: 'color', label: '色・WB', w: 10 },
    { key: 'noise', label: '画質・ノイズ', w: 10 },
    { key: 'settings', label: '設定の適切さ', w: 10 }
  ];
  const LEVELS = [
    { min: 88, name: '上級', desc: '技術面はほぼ完成。表現の幅を広げる段階' },
    { min: 76, name: '中級＋', desc: 'ほとんどの場面で安定。苦手シーンを詰める段階' },
    { min: 64, name: '中級', desc: '基本は身についている。設定の使い分けを磨く段階' },
    { min: 50, name: '初級', desc: '撮れる場面と失敗する場面の差が大きい段階' },
    { min: 0, name: '入門', desc: '露出とピントの基本を固める段階' }
  ];
  const levelOf = (s) => LEVELS.find((l) => s >= l.min);
  const session = []; // 診断記録（メモリのみ）

  /* ---------------- Tabs ---------------- */
  document.querySelectorAll('.tab').forEach((t) => t.addEventListener('click', () => showTab(t.dataset.tab)));
  function showTab(name) {
    document.querySelectorAll('.tab').forEach((t) => {
      const on = t.dataset.tab === name;
      t.classList.toggle('is-active', on);
      t.setAttribute('aria-selected', on);
    });
    document.querySelectorAll('.panel').forEach((p) => {
      const on = p.id === 'panel-' + name;
      p.hidden = !on;
      p.classList.toggle('is-active', on);
    });
    if (name === 'summary') renderSummary();
    window.scrollTo({ top: 0 });
  }

  /* ---------------- Guide ---------------- */
  const chips = $('#sceneChips');
  chips.innerHTML = SCENES.map((s, i) => `<button class="chip${i === 0 ? ' is-active' : ''}" role="radio" aria-checked="${i === 0}" data-id="${s.id}" data-testid="chip-scene-${s.id}"><span class="dot" style="background:${s.color}"></span>${esc(s.name)}</button>`).join('');
  chips.addEventListener('click', (e) => {
    const b = e.target.closest('.chip'); if (!b) return;
    chips.querySelectorAll('.chip').forEach((c) => { c.classList.toggle('is-active', c === b); c.setAttribute('aria-checked', c === b); });
    renderScene(b.dataset.id);
  });
  function renderScene(id) {
    const s = byId(id);
    $('#sceneDetail').innerHTML = `
      <div class="scene-head">
        <div class="kicker">${esc(s.kicker)}</div>
        <h2>${esc(s.name)}</h2>
        <p>${esc(s.lead)}</p>
        <div>${s.lens.map((l) => `<span class="lens-badge">${esc(l)}</span>`).join('')}</div>
      </div>
      <div class="scene-body">
        <div><table class="spec"><tbody>${s.specs.map(([k, v]) => `<tr><th>${esc(k)}</th><td>${v}</td></tr>`).join('')}</tbody></table></div>
        <div class="tips">
          <h3>撮り方のコツ</h3><ul>${s.tips.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          <h3>よくある失敗</h3><ul class="warn">${s.pitfalls.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>
          <button class="btn-ghost" data-goto="${s.id}" data-testid="button-diagnose-${s.id}">このシーンの写真を診断する</button>
        </div>
      </div>`;
    $('#sceneDetail [data-goto]').addEventListener('click', (e) => { sceneSelect.value = e.target.dataset.goto; showTab('diagnose'); });
  }
  renderScene(SCENES[0].id);

  /* ---------------- Diagnose: input ---------------- */
  const sceneSelect = $('#sceneSelect');
  sceneSelect.innerHTML = SCENES.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('');
  const fileInput = $('#fileInput');
  const drop = $('#drop');
  fileInput.addEventListener('change', () => { handleFiles(fileInput.files); fileInput.value = ''; });
  ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
  ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
  drop.addEventListener('drop', (e) => handleFiles(e.dataTransfer.files));

  let uid = 0;
  async function handleFiles(list) {
    const files = Array.from(list || []).filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
    if (!files.length) { toast('画像ファイルを選んでください'); return; }
    $('#emptyState').hidden = true;
    for (const f of files) {
      const id = ++uid;
      const el = document.createElement('article');
      el.className = 'result'; el.dataset.testid = 'card-result-' + id; el.setAttribute('data-testid', 'card-result-' + id);
      el.innerHTML = `<div class="loading">「${esc(f.name)}」を解析しています…</div>`;
      $('#results').prepend(el);
      try {
        const sceneId = sceneSelect.value;
        const res = await analyze(f, byId(sceneId));
        res.id = id; res.file = f.name; res.sceneId = sceneId;
        session.push(res);
        renderResult(el, res);
      } catch (err) {
        console.error(err);
        el.innerHTML = `<div class="loading">「${esc(f.name)}」を読み込めませんでした。HEICやRAWはJPEGに変換してから選んでください。</div>`;
      }
    }
  }

  /* ---------------- Analysis ---------------- */
  async function analyze(file, scene) {
    let exif = null;
    try {
      exif = await window.exifr.parse(file, { tiff: true, exif: true, gps: false, interop: false, translateValues: true, reviveValues: true });
    } catch (e) { exif = null; }

    const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const W0 = bmp.width, H0 = bmp.height;
    const scale = Math.min(1, 1200 / Math.max(W0, H0));
    const W = Math.round(W0 * scale), H = Math.round(H0 * scale);
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0, W, H);
    const img = ctx.getImageData(0, 0, W, H);

    // native-resolution center crop for noise
    const cs = Math.min(800, W0, H0);
    const nc = document.createElement('canvas'); nc.width = cs; nc.height = cs;
    const nctx = nc.getContext('2d', { willReadFrequently: true });
    nctx.drawImage(bmp, Math.round((W0 - cs) / 2), Math.round((H0 - cs) / 2), cs, cs, 0, 0, cs, cs);
    const nimg = nctx.getImageData(0, 0, cs, cs);
    bmp.close && bmp.close();

    const dsNoise = noiseSigma(img, W, H) || 0;
    const m = measure(img, W, H, dsNoise);
    m.noiseSigma = noiseSigma(nimg, cs, cs);
    m.nativeW = W0; m.nativeH = H0;
    const thumb = (() => { const t = document.createElement('canvas'); const s = 180 / Math.max(W, H); t.width = Math.round(W * s); t.height = Math.round(H * s); t.getContext('2d').drawImage(cv, 0, 0, t.width, t.height); return t.toDataURL('image/jpeg', 0.8); })();
    const ex = readExif(exif);
    const scored = score(m, ex, scene);
    return { canvas: cv, imgData: img, W, H, m, ex, thumb, ...scored };
  }

  function measure(img, W, H, dsNoise) {
    const noiseVar = 20 * dsNoise * dsNoise;
    const d = img.data, N = W * H;
    const Y = new Float32Array(N);
    const hist = new Uint32Array(256);
    let sum = 0, hi = 0, lo = 0, satSum = 0, satN = 0;
    let nR = 0, nG = 0, nB = 0, nN = 0;
    for (let i = 0, p = 0; i < N; i++, p += 4) {
      const r = d[p], g = d[p + 1], b = d[p + 2];
      const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
      Y[i] = y; sum += y; hist[Math.min(255, y | 0)]++;
      if (y >= 250) hi++; if (y <= 5) lo++;
      const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
      const v = mx / 255, s = mx === 0 ? 0 : (mx - mn) / mx;
      if (v > 0.15) { satSum += s; satN++; }
      if (s < 0.18 && v > 0.25 && v < 0.92) { nR += r; nG += g; nB += b; nN++; }
    }
    const mean = sum / N;
    // percentiles
    const pct = (q) => { let c = 0, t = q * N; for (let i = 0; i < 256; i++) { c += hist[i]; if (c >= t) return i; } return 255; };
    let varSum = 0; for (let i = 0; i < N; i++) { const dd = Y[i] - mean; varSum += dd * dd; }
    const contrast = Math.sqrt(varSum / N);

    // sharpness grid (laplacian variance)
    const cols = W >= H ? 12 : 8, rows = W >= H ? 8 : 12;
    const cw = W / cols, ch = H / rows;
    const cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const x0 = Math.max(1, Math.floor(c * cw)), x1 = Math.min(W - 1, Math.floor((c + 1) * cw));
      const y0 = Math.max(1, Math.floor(r * ch)), y1 = Math.min(H - 1, Math.floor((r + 1) * ch));
      let s1 = 0, s2 = 0, n = 0, l1 = 0, l2 = 0;
      for (let y = y0; y < y1; y++) {
        const row = y * W;
        for (let x = x0; x < x1; x++) {
          const i = row + x;
          const lap = Y[i - 1] + Y[i + 1] + Y[i - W] + Y[i + W] - 4 * Y[i];
          s1 += lap; s2 += lap * lap; l1 += Y[i]; l2 += Y[i] * Y[i]; n++;
        }
      }
      const lm = s1 / n, lv = s2 / n - lm * lm;
      const ym = l1 / n, ys = Math.sqrt(Math.max(0, l2 / n - ym * ym));
      cells.push({ r, c, v: Math.max(0.5, lv - noiseVar), lumStd: ys, lum: ym });
    }
    const vs = cells.map((c) => c.v).sort((a, b) => a - b);
    const q = (arr, p) => arr[Math.min(arr.length - 1, Math.max(0, Math.round(p * (arr.length - 1))))];
    const p95 = q(vs, 0.95), p50 = q(vs, 0.5);

    // subject centroid = sharpest cells
    const thr = p95 * 0.45;
    let sx = 0, sy = 0, sw = 0;
    cells.forEach((c) => { if (c.v >= thr) { const w = Math.log10(c.v); sx += (c.c + 0.5) / cols * w; sy += (c.r + 0.5) / rows * w; sw += w; } });
    const centroid = sw ? { x: sx / sw, y: sy / sw } : { x: 0.5, y: 0.5 };
    const sharpShare = cells.filter((c) => c.v >= thr).length / cells.length;

    // textured cells for depth-of-field
    const tex = cells.filter((c) => c.lumStd > 7).map((c) => c.v).sort((a, b) => a - b);

    // horizon
    const horizon = findHorizon(Y, W, H);

    return {
      mean, contrast, hist, hiClip: hi / N * 100, loClip: lo / N * 100,
      p1: pct(0.01), p99: pct(0.99), sat: satN ? satSum / satN : 0,
      cast: nN > N * 0.01 ? { r: nR / nN, g: nG / nN, b: nB / nN } : null,
      cells, cols, rows, p95, p50, centroid, sharpShare,
      texP95: tex.length >= 6 ? q(tex, 0.95) : null, texP40: tex.length >= 6 ? q(tex, 0.4) : null, texN: tex.length,
      horizon
    };
  }

  function findHorizon(Y, W, H) {
    const smooth = (p) => { const k = Math.max(2, Math.round(H / 120)); const o = new Float32Array(H);
      for (let y = 0; y < H; y++) { let s = 0, n = 0; for (let j = -k; j <= k; j++) { const yy = y + j; if (yy >= 0 && yy < H) { s += p[yy]; n++; } } o[y] = s / n; } return o; };
    const prof = (x0, x1) => { const p = new Float32Array(H);
      for (let y = 0; y < H; y++) { let s = 0, n = 0; const row = y * W; for (let x = x0; x < x1; x += 2) { s += Y[row + x]; n++; } p[y] = s / n; } return smooth(p); };
    const gap = Math.max(3, Math.round(H / 60));
    const best = (p, lo, hi) => { let by = -1, bd = 0;
      for (let y = Math.max(gap, Math.round(lo)); y < Math.min(H - gap, hi); y++) { const dd = Math.abs(p[y + gap] - p[y - gap]); if (dd > bd) { bd = dd; by = y; } } return { y: by, d: bd }; };
    const A = best(prof(0, W), H * 0.08, H * 0.92);
    if (A.d < 14) return null;
    // 8 vertical strips near the global edge -> linear fit
    const S = 8, pts = [];
    for (let i = 0; i < S; i++) { const x0 = Math.floor(i * W / S), x1 = Math.floor((i + 1) * W / S);
      const b = best(prof(x0, x1), A.y - H * 0.1, A.y + H * 0.1); if (b.d > 10) pts.push([(x0 + x1) / 2, b.y]); }
    let tilt = null;
    if (pts.length >= 6) {
      const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
      let sxy = 0, sxx = 0; pts.forEach(([x, y]) => { sxy += (x - mx) * (y - my); sxx += (x - mx) ** 2; });
      const k = sxy / sxx; const res = Math.sqrt(pts.reduce((a, [x, y]) => a + (y - (my + k * (x - mx))) ** 2, 0) / n);
      if (res < H * 0.012) tilt = Math.atan(k) * 180 / Math.PI; // only when the edge is a straight line
    }
    return { y: A.y / H, strength: A.d, tilt };
  }

  // Immerkær noise estimation on low-gradient pixels
  function noiseSigma(img, W, H) {
    const d = img.data; const Y = new Float32Array(W * H);
    for (let i = 0, p = 0; i < W * H; i++, p += 4) Y[i] = 0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2];
    let s = 0, n = 0;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) {
      const i = y * W + x;
      const gx = Y[i + 1] - Y[i - 1], gy = Y[i + W] - Y[i - W];
      if (gx * gx + gy * gy > 400) continue; // skip edges
      const v = Y[i - W - 1] - 2 * Y[i - W] + Y[i - W + 1] - 2 * Y[i - 1] + 4 * Y[i] - 2 * Y[i + 1] + Y[i + W - 1] - 2 * Y[i + W] + Y[i + W + 1];
      s += Math.abs(v); n++;
    }
    if (n < 1000) return null;
    return Math.sqrt(Math.PI / 2) * s / (6 * n);
  }

  function readExif(e) {
    if (!e) return null;
    const num = (v) => (typeof v === 'number' && isFinite(v) ? v : (Array.isArray(v) ? v[0] : (v != null && !isNaN(+v) ? +v : null)));
    const out = {
      model: e.Model || null, lens: e.LensModel || e.Lens || null,
      f: num(e.FNumber), t: num(e.ExposureTime), iso: num(e.ISO) || num(e.ISOSpeedRatings) || num(e.RecommendedExposureIndex) || num(e.PhotographicSensitivity),
      focal: num(e.FocalLength), ev: num(e.ExposureCompensation) ?? num(e.ExposureBiasValue),
      program: e.ExposureProgram || null, wb: e.WhiteBalance || null, date: e.DateTimeOriginal || null
    };
    if (out.f == null && out.t == null && out.iso == null) return null;
    return out;
  }
  const fmtT = (t) => t == null ? '—' : (t >= 1 ? `${+t.toFixed(1)}秒` : `1/${Math.round(1 / t)}秒`);
  const fmtTtxt = (t) => (t >= 1 ? `${+t.toFixed(1)}秒` : `1/${Math.round(1 / t)}秒`);

  /* ---------------- Scoring ---------------- */
  function score(m, ex, s) {
    const R = s.rule; const sc = {}; const good = []; const fix = []; const notes = {};
    const isTele = ex && ex.focal && ex.focal > 100;

    // Exposure
    {
      const [lo, hi] = R.lum; let v = 100;
      const dev = m.mean < lo ? lo - m.mean : m.mean > hi ? m.mean - hi : 0;
      v -= dev * 1.5;
      const hiTol = R.night || R.stars ? 3 : 0.6, loTol = R.night || R.stars ? 30 : 3;
      if (m.hiClip > hiTol) v -= Math.min(35, (m.hiClip - hiTol) * 6);
      if (m.loClip > loTol) v -= Math.min(30, (m.loClip - loTol) * 2.5);
      sc.exposure = clamp(Math.round(v));
      if (m.mean < lo - 8) fix.push({ cat: 'exposure', w: dev, text: `全体が暗めです（平均輝度 ${Math.round(m.mean)}、目安 ${lo}〜${hi}）。露出補正を+${dev > 30 ? '1.0' : dev > 15 ? '0.7' : '0.3'}ほど上げてください。` + (s.id === 'season' || s.id === 'bokeh' || s.id === 'action' ? '黒や茶の毛の犬は、カメラが明るく見誤って暗く写りがちです。' : '') });
      else if (m.mean > hi + 8) fix.push({ cat: 'exposure', w: dev, text: `全体が明るすぎます（平均輝度 ${Math.round(m.mean)}、目安 ${lo}〜${hi}）。露出補正を-${dev > 30 ? '1.0' : dev > 15 ? '0.7' : '0.3'}ほど下げてください。` });
      if (m.hiClip > hiTol) fix.push({ cat: 'exposure', w: m.hiClip * 4, text: `白飛びが画面の${m.hiClip.toFixed(1)}%あります。白い毛や空の階調が消えています。ゼブラ表示（MENU→ゼブラ表示→100+）を入れ、縞が出たら露出を下げましょう。` });
      if (m.loClip > loTol) fix.push({ cat: 'exposure', w: m.loClip, text: `黒つぶれが画面の${m.loClip.toFixed(1)}%あります。DROをオートかLv3にするか、露出を少し上げてください。` });
      if (sc.exposure >= 85) good.push('露出がシーンに合っていて、白飛び・黒つぶれも抑えられています。');
      notes.exposure = `平均輝度 ${Math.round(m.mean)}／白飛び ${m.hiClip.toFixed(1)}%／黒つぶれ ${m.loClip.toFixed(1)}%`;
    }

    // Sharpness
    {
      const lv = Math.log10(m.p95);
      let v = clamp((lv - 1.6) / (2.75 - 1.6) * 100);
      if (R.stars) v = clamp((lv - 1.2) / (2.4 - 1.2) * 100);
      sc.sharp = Math.round(v);
      if (v < 55) {
        let why = '';
        if (ex && ex.t && s.rule.ssSlow && ex.t > s.rule.ssSlow * 1.01) why = `シャッター速度が${fmtTtxt(ex.t)}と遅く、ブレの可能性が高いです。`;
        else if (ex && ex.t && ex.focal && !R.tripod && !R.stars && ex.t > 1 / Math.max(15, ex.focal / 2)) why = `手持ちで${fmtTtxt(ex.t)}は、${Math.round(ex.focal)}mmだと手ブレしやすい速度です。`;
        const how = R.stars ? 'MFにしてピント拡大（拡大表示）で明るい星が最も小さな点になる位置に合わせてください。'
          : R.tripod || R.night ? '三脚＋2秒セルフタイマーで撮り、手ブレ補正は切にしてください。'
          : '動物瞳AFが緑の枠で目を捉えているかを確認し、連写で複数枚撮っておきましょう。';
        fix.push({ cat: 'sharp', w: 60 - v, text: `一番シャープな部分でも解像感が不足しています。${why}${how}` });
      } else if (v >= 80) good.push(R.stars ? '星が点でシャープに写っています。' : '主役部分のピントがしっかり来ています。');
      notes.sharp = `最大シャープネス ${Math.round(m.p95)}（目安 300以上）`;
    }

    // Depth / bokeh
    {
      const ratio = m.p95 / Math.max(0.5, m.p50);
      const lr = Math.log10(ratio);
      let v = null;
      if (R.bokeh === 'high') {
        v = clamp((lr - 0.35) / (1.35 - 0.35) * 100);
        if (v < 65) {
          const parts = [];
          if (ex && ex.f && ex.f > (isTele ? (R.fTeleMax || 4) + 0.1 : 3.2)) parts.push(`絞りがF${ex.f}です。F2.8まで開けてください`);
          if (ex && ex.focal && ex.focal < 60) parts.push(`焦点距離が${Math.round(ex.focal)}mmです。TAMRONなら75mm、SEL24240なら200mm以上にしてください`);
          parts.push('犬と背景の距離を10m以上離し、カメラは犬に近づきます');
          fix.push({ cat: 'depth', w: 70 - v, text: `背景のボケが弱く、犬が背景から浮き上がっていません。${parts.join('。')}。` });
        } else if (v >= 80) good.push('背景がしっかりボケて、主役が浮き上がっています。');
        notes.depth = `主役と背景のシャープネス差 ${ratio.toFixed(1)}倍（目安 10倍以上）`;
      } else if (R.bokeh === 'mid') {
        // ideal 4-15x
        v = lr < 0.6 ? clamp(100 - (0.6 - lr) * 140) : lr > 1.4 ? clamp(100 - (lr - 1.4) * 90) : 100;
        if (lr < 0.5) fix.push({ cat: 'depth', w: 60 - v, text: `画面全体のシャープさが均一で、主役が背景に埋もれ気味です（差 ${ratio.toFixed(1)}倍）。絞りを1段開ける（例：F5.6→F4）か、望遠側にして主役を際立たせましょう。` });
        else if (lr > 1.5 && s.id === 'season') fix.push({ cat: 'depth', w: 50, text: `背景がボケすぎて、紅葉や銀杏の形が分かりにくくなっています（差 ${ratio.toFixed(1)}倍）。F4〜F5.6まで絞り、季節感を残しましょう。` });
        else if (lr > 1.5 && s.id === 'food') fix.push({ cat: 'depth', w: 50, text: `ピントの合っている範囲がとても狭く、料理の奥がボケすぎています。F4〜F5.6に絞ってみてください。` });
        if (v >= 85) good.push('主役と背景のバランスが良く、ボケすぎず埋もれすぎない描写です。');
        notes.depth = `主役と背景のシャープネス差 ${ratio.toFixed(1)}倍（目安 4〜25倍）`;
      } else if (R.bokeh === 'deep') {
        if (m.texP95) {
          const rr = m.texP95 / Math.max(0.5, m.texP40);
          v = clamp(100 - Math.max(0, Math.log10(rr) - 0.45) * 110);
          if (v < 65) fix.push({ cat: 'depth', w: 65 - v, text: `手前から奥までのシャープさにばらつきがあります。F8〜F11まで絞り、画面の手前から1/3あたりにピントを合わせてください。` });
          else if (v >= 85) good.push('手前から奥まで均一に解像していて、風景写真として理想的な被写界深度です。');
          notes.depth = `質感のある部分のシャープネスのばらつき ${rr.toFixed(1)}倍（目安 3倍以下）`;
        } else { notes.depth = '霧や空が多く、ばらつきを判定できる模様が少ないため評価を省略'; }
      } else { notes.depth = '星空では評価しません'; }
      sc.depth = v == null ? null : Math.round(v);
    }

    // Composition
    {
      let v = null;
      if (R.comp === 'subject') {
        const { x, y } = m.centroid;
        const pts = [[1 / 3, 1 / 3], [2 / 3, 1 / 3], [1 / 3, 2 / 3], [2 / 3, 2 / 3]];
        const dThird = Math.min(...pts.map(([a, b]) => Math.hypot(x - a, y - b)));
        const dCenter = Math.hypot(x - 0.5, y - 0.5);
        const edge = Math.min(x, y, 1 - x, 1 - y);
        if (dThird < 0.09) v = 95 - dThird * 100;
        else if (dCenter < 0.08) v = 70;
        else v = 88 - (dThird - 0.09) * 180;
        if (edge < 0.12) v -= 20;
        v = clamp(Math.round(v));
        if (dCenter < 0.08 && s.id !== 'food') fix.push({ cat: 'comp', w: 25, text: '主役（一番ピントが合っている部分）がほぼ画面中央にあります。「日の丸構図」は安定しますが単調になりがちです。グリッドライン（MENU→グリッドライン→3分割）を表示し、犬の目を交点に置いてみましょう。' });
        else if (edge < 0.12) fix.push({ cat: 'comp', w: 35, text: '主役が画面の端に寄りすぎて窮屈です。犬の顔の向いている側に空間を空けてください。' });
        else if (dThird < 0.09) good.push('主役が三分割の交点付近に置かれ、バランスの良い構図です。');
        notes.comp = `主役の位置 横${Math.round(x * 100)}%・縦${Math.round(y * 100)}%（ピントの重心から推定）`;
      } else {
        const h = m.horizon;
        if (h) {
          const dThird = Math.min(Math.abs(h.y - 1 / 3), Math.abs(h.y - 2 / 3));
          const dMid = Math.abs(h.y - 0.5);
          v = dThird < 0.06 ? 95 : dMid < 0.05 ? (s.id === 'mist' ? 85 : 72) : 85 - dThird * 120;
          if (h.tilt != null && Math.abs(h.tilt) > 0.8) {
            v -= Math.min(35, Math.abs(h.tilt) * 10);
            fix.push({ cat: 'comp', w: Math.abs(h.tilt) * 12, text: `水平線が約${Math.abs(h.tilt).toFixed(1)}°${h.tilt > 0 ? '右下がり' : '右上がり'}に傾いて見えます。DISPボタンで電子水準器を表示し、三脚の水平を合わせてください。` });
          } else if (h.tilt != null) good.push('水平線がまっすぐで、安定感があります。');
          if (dMid < 0.05 && s.id !== 'mist') fix.push({ cat: 'comp', w: 20, text: '水平線が画面のちょうど真ん中にあります。空を見せたいなら水平線を下1/3、地上や水面を見せたいなら上1/3に置くとメリハリが出ます。' });
          if (dThird < 0.06) good.push('水平線が三分割線の上にあり、空と地上の比率が整っています。');
          v = clamp(Math.round(v));
          notes.comp = `水平線の位置 上から${Math.round(h.y * 100)}%` + (h.tilt != null ? `／傾き ${h.tilt.toFixed(1)}°` : '');
        } else { notes.comp = 'はっきりした水平線が見つからないため評価を省略'; }
      }
      sc.comp = v;
    }

    // Color
    {
      let v = 100; const [slo, shi] = R.sat;
      if (m.sat < slo) v -= (slo - m.sat) * 160; if (m.sat > shi) v -= (m.sat - shi) * 200;
      let castTxt = '中立';
      if (m.cast) {
        const rb = m.cast.r - m.cast.b, gm = m.cast.g - (m.cast.r + m.cast.b) / 2;
        const warmTol = R.warmOK ? 28 : 12, coolTol = R.stars || R.night ? 40 : 14;
        if (rb > warmTol) { v -= (rb - warmTol) * 1.2; castTxt = '黄〜オレンジ寄り'; }
        else if (-rb > coolTol) { v -= (-rb - coolTol) * 1.2; castTxt = '青寄り'; }
        else castTxt = rb > 8 ? 'やや暖色' : rb < -8 ? 'やや寒色' : '中立';
        if (Math.abs(gm) > 10) { v -= (Math.abs(gm) - 10) * 1.5; castTxt += gm > 0 ? '・緑かぶり' : '・マゼンタかぶり'; }
        if (castTxt.startsWith('黄') && !R.stars) fix.push({ cat: 'color', w: rb - warmTol, text: `色が黄〜オレンジに強く傾いています。白い部分が白く見えないときは、WBを「オート（ホワイト優先）」にするか、色温度を下げてください。` });
        if (castTxt.startsWith('青') && !R.stars && !R.night) fix.push({ cat: 'color', w: -rb - coolTol, text: '色が青に傾いています。日陰の犬は青白く写りがちです。WBを「日陰」または「曇天」にすると自然な毛色になります。' });
        if (castTxt.includes('緑かぶり')) fix.push({ cat: 'color', w: 15, text: '緑かぶりがあります。木陰や芝生の照り返し、蛍光灯の下で起こりやすいので、WBの微調整（G-M軸）でM側に1〜2目盛り動かしてください。' });
      }
      if (m.sat < slo - 0.04) fix.push({ cat: 'color', w: (slo - m.sat) * 100, text: `色が淡く、${s.id === 'season' ? '紅葉や銀杏の色が' : '全体の色が'}地味に見えます。クリエイティブスタイルを${s.id === 'season' ? '「紅葉」' : '「ビビッド」'}にするか、彩度を+1〜+2してください。` });
      if (m.sat > shi + 0.05) fix.push({ cat: 'color', w: (m.sat - shi) * 100, text: `彩度が高すぎて、色が飽和気味です。${R.comp === 'subject' ? '毛の質感や細かい色の差' : '霧や空のやわらかなグラデーション'}が失われます。クリエイティブスタイルの彩度を-1してください。` });
      sc.color = clamp(Math.round(v));
      if (sc.color >= 88) good.push('色かぶりが少なく、彩度もシーンに合っています。');
      notes.color = `平均彩度 ${Math.round(m.sat * 100)}%（目安 ${Math.round(slo * 100)}〜${Math.round(shi * 100)}%）／色味 ${castTxt}`;
    }

    // Noise
    {
      if (m.noiseSigma != null) {
        const tol = R.stars ? 3.2 : R.night ? 2.4 : 1.6;
        const v = clamp(Math.round(100 - Math.max(0, m.noiseSigma - tol) * 16));
        sc.noise = v;
        if (v < 65) {
          const isoTxt = ex && ex.iso ? `ISO${ex.iso}で` : '';
          const how = R.stars ? 'ISOを3200に下げて秒数を伸ばす（上限17秒）か、RAWで現像時にノイズ低減をかけてください。'
            : R.tripod || R.night ? '三脚を使えばISO100で撮れます。'
            : 'TAMRONのF2.8を使ってISOを下げるか、ISO AUTOの上限を6400に抑えてください。暗く撮ってから明るくするとノイズが増えるので、露出はその場で合わせます。';
          fix.push({ cat: 'noise', w: 65 - v, text: `${isoTxt}ノイズが目立ちます。${how}` });
        } else if (v >= 90) good.push('ノイズが少なく、なめらかな画質です。');
        notes.noise = `ノイズ量 ${m.noiseSigma.toFixed(2)}（等倍の中央部、目安 ${tol}以下）`;
      } else { sc.noise = null; notes.noise = '平坦な部分が少なく判定できません'; }
    }

    // Settings (EXIF)
    {
      if (!ex) {
        sc.settings = null; notes.settings = '撮影情報（EXIF）がないため評価できません';
      } else {
        let v = 100; const issues = [];
        if (ex.t != null) {
          if (R.ssSlow && ex.t > R.ssSlow * 1.01) {
            const pen = Math.min(45, Math.log2(ex.t / R.ssSlow) * 18 + 10); v -= pen;
            issues.push({ w: pen, text: `シャッター速度${fmtTtxt(ex.t)}は、このシーンには遅すぎます。${fmtTtxt(R.ssIdeal || R.ssSlow)}以上にしてください。${s.id === 'action' ? 'MモードでSSを固定し、ISOはAUTOに任せるのが確実です。' : 'ISO AUTOの低速限界を「速い」に変えると、Aモードのままでも速度を保てます。'}` });
          } else if (R.ssIdeal && ex.t > R.ssIdeal * 1.01) {
            v -= 8; issues.push({ w: 8, text: `シャッター速度${fmtTtxt(ex.t)}でも撮れますが、足先や耳まで止めるなら${fmtTtxt(R.ssIdeal)}が安心です。` });
          }
          if (R.stars && ex.focal) {
            const lim = 500 / ex.focal;
            if (ex.t > lim * 1.1) { const pen = Math.min(35, (ex.t / lim - 1) * 40); v -= pen; issues.push({ w: pen, text: `${Math.round(ex.focal)}mmで${fmtTtxt(ex.t)}は長すぎ、星が線状に流れます。${Math.floor(lim)}秒以内にしてください。` }); }
            if (ex.t < 5) { v -= 20; issues.push({ w: 20, text: `${fmtTtxt(ex.t)}では光量が足りません。三脚に固定して10〜15秒にしてください。` }); }
          }
          if ((R.tripod || R.night) && ex.iso && ex.iso > 1600 && ex.t < 1 / 15) {
            v -= 10; issues.push({ w: 10, text: `手持ち（ISO${ex.iso}・${fmtTtxt(ex.t)}）で撮影したようです。三脚に固定してISO100・長秒露光にすると、画質が大きく上がります。` });
          }
        }
        if (ex.f != null) {
          const [fl, fh] = R.f; const fMaxEff = isTele && R.fTeleMax ? Math.max(fh, R.fTeleMax) : fh;
          if (ex.f < fl - 0.05) { const pen = Math.min(25, (fl - ex.f) * 6); v -= pen; issues.push({ w: pen, text: `絞りF${ex.f}は開きすぎです。F${fl}〜F${fh}が目安です。` }); }
          else if (ex.f > fMaxEff + 0.05) { const pen = Math.min(25, (ex.f - fMaxEff) * 4 + 5); v -= pen; issues.push({ w: pen, text: `絞りF${ex.f}は絞りすぎです。F${fl}〜F${fMaxEff}が目安です。` + (ex.f >= 16 ? 'F16以上は小絞りボケで画質が落ち始めます。' : '') }); }
        }
        if (ex.iso != null) {
          const [il, ih] = R.iso;
          if (ex.iso > ih) { const pen = Math.min(25, Math.log2(ex.iso / ih) * 12 + 5); v -= pen; issues.push({ w: pen, text: `ISO${ex.iso}は高すぎます。上限ISO${ih}を目安にしてください。` }); }
          if (R.stars && ex.iso < il) { v -= 10; issues.push({ w: 10, text: `ISO${ex.iso}は星空には低すぎます。ISO3200〜6400にしてください。` }); }
        }
        if (ex.focal != null) {
          const [a, b] = R.focal;
          if (ex.focal < a - 1 || ex.focal > b + 1) { v -= 8; issues.push({ w: 8, text: `焦点距離${Math.round(ex.focal)}mmは、このシーンの目安（${a}〜${b}mm）から外れています。` }); }
        }
        sc.settings = clamp(Math.round(v));
        issues.forEach((i) => fix.push({ cat: 'settings', w: i.w, text: i.text }));
        if (sc.settings >= 90) good.push('撮影設定（絞り・シャッター速度・ISO）がシーンの推奨範囲に収まっています。');
        notes.settings = [ex.f && `F${ex.f}`, ex.t && fmtT(ex.t), ex.iso && `ISO${ex.iso}`, ex.focal && `${Math.round(ex.focal)}mm`].filter(Boolean).join('／');
      }
    }

    // total
    let tw = 0, ts = 0;
    CATS.forEach((c) => { if (sc[c.key] != null) { tw += c.w; ts += sc[c.key] * c.w; } });
    const total = tw ? Math.round(ts / tw) : 0;
    fix.sort((a, b) => b.w - a.w);
    // priority = lowest scored category's top fix
    const lowest = CATS.filter((c) => sc[c.key] != null).sort((a, b) => sc[a.key] - sc[b.key])[0];
    const priority = fix.find((f) => f.cat === lowest.key) || fix[0] || null;
    return { scores: sc, total, good, fix, notes, priority };
  }

  /* ---------------- Render result ---------------- */
  function renderResult(el, r) {
    const lv = levelOf(r.total); const s = byId(r.sceneId);
    const ex = r.ex;
    const exifCells = ex ? [
      ['機種', ex.model || '—'], ['レンズ', ex.lens || '—'], ['焦点距離', ex.focal ? Math.round(ex.focal) + 'mm' : '—'], ['絞り', ex.f ? 'F' + ex.f : '—'],
      ['シャッター', fmtT(ex.t)], ['ISO', ex.iso || '—'], ['露出補正', ex.ev != null ? (ex.ev > 0 ? '+' : '') + (+ex.ev).toFixed(1) : '—'], ['モード', progJa(ex.program)]
    ] : [];
    el.innerHTML = `
      <div class="result-grid">
        <div class="viewer">
          <div class="canvas-box"><canvas data-testid="canvas-photo-${r.id}"></canvas></div>
          <div class="view-toggles" role="group" aria-label="表示">
            <button class="vt is-active" data-v="orig" data-testid="button-view-orig-${r.id}">元画像</button>
            <button class="vt" data-v="focus" data-testid="button-view-focus-${r.id}">ピントマップ</button>
            <button class="vt" data-v="grid" data-testid="button-view-grid-${r.id}">三分割・主役位置</button>
            <button class="vt" data-v="clip" data-testid="button-view-clip-${r.id}">白飛び・黒つぶれ</button>
          </div>
          <div class="legend"></div>
          <canvas class="hist" width="600" height="70" aria-label="ヒストグラム"></canvas>
          ${ex ? `<dl class="exif">${exifCells.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : '<p class="note">撮影情報（EXIF）が見つかりません。カメラから直接取り込んだJPEGを使うと、設定値も診断できます。</p>'}
        </div>
        <div class="report">
          <div class="report-head">
            <div class="score-ring" style="--p:${r.total}"><span data-testid="text-score-${r.id}">${r.total}</span></div>
            <div>
              <div class="level" data-testid="text-level-${r.id}">${lv.name}</div>
              <div class="note" style="margin:0">${esc(lv.desc)}</div>
              <div class="file-name">${esc(r.file)} ／ ${esc(s.name)}</div>
            </div>
          </div>
          ${r.priority ? `<div class="priority" data-testid="text-priority-${r.id}"><b>次の1枚で直すこと：</b>${esc(r.priority.text)}</div>` : ''}
          <div class="bars">${CATS.map((c) => { const v = r.scores[c.key]; return v == null
            ? `<div class="bar-row na" title="${esc(r.notes[c.key] || '')}"><span>${c.label}</span><div class="bar"></div><span class="v">—</span></div>`
            : `<div class="bar-row" title="${esc(r.notes[c.key] || '')}"><span>${c.label}</span><div class="bar"><i class="${v < 55 ? 'low' : v < 75 ? 'mid' : 'high'}" style="width:${v}%"></i></div><span class="v">${v}</span></div>`; }).join('')}</div>
          ${r.good.length ? `<div class="list good"><h4>良い点</h4><ul>${r.good.slice(0, 4).map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>` : ''}
          ${r.fix.length ? `<div class="list fix"><h4>改善点</h4><ul>${r.fix.slice(0, 5).map((f) => `<li>${esc(f.text)}</li>`).join('')}</ul></div>` : '<div class="list good"><h4>改善点</h4><ul><li>大きな技術的な問題は見つかりませんでした。表情・光・背景選びなど、表現面を磨いていきましょう。</li></ul></div>'}
          <details class="note"><summary>測定値の詳細</summary><ul>${CATS.map((c) => `<li>${c.label}：${esc(r.notes[c.key] || '—')}</li>`).join('')}</ul></details>
        </div>
      </div>
      <div class="result-foot"><button class="btn-ghost" data-remove data-testid="button-remove-${r.id}">この診断を削除</button></div>`;

    const cv = el.querySelector('.canvas-box canvas');
    cv.width = r.W; cv.height = r.H;
    const legend = el.querySelector('.legend');
    const draw = (mode) => drawView(cv, r, mode, legend);
    draw('orig');
    el.querySelectorAll('.vt').forEach((b) => b.addEventListener('click', () => {
      el.querySelectorAll('.vt').forEach((x) => x.classList.toggle('is-active', x === b)); draw(b.dataset.v);
    }));
    drawHist(el.querySelector('.hist'), r.m.hist);
    el.querySelector('[data-remove]').addEventListener('click', () => {
      const i = session.findIndex((x) => x.id === r.id); if (i >= 0) session.splice(i, 1);
      el.remove(); if (!session.length) $('#emptyState').hidden = false;
    });
  }
  function progJa(p) {
    if (!p) return '—';
    const map = { 'Manual': 'M', 'Normal program': 'P', 'Aperture priority': 'A', 'Shutter priority': 'S', 'Creative program': 'P', 'Action program': 'S' };
    return map[p] || String(p);
  }

  function drawView(cv, r, mode, legend) {
    const ctx = cv.getContext('2d');
    ctx.putImageData(r.imgData, 0, 0);
    const { W, H, m } = r;
    if (mode === 'focus') {
      const lvs = m.cells.map((c) => Math.log10(c.v)); const mx = Math.max(...lvs), mn = Math.min(...lvs);
      ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H);
      m.cells.forEach((c) => {
        const t = (Math.log10(c.v) - mn) / Math.max(0.01, mx - mn);
        if (t < 0.55) return;
        ctx.fillStyle = `rgba(224,173,62,${((t - 0.55) / 0.45 * 0.6).toFixed(3)})`;
        ctx.fillRect(c.c * W / m.cols, c.r * H / m.rows, W / m.cols + 1, H / m.rows + 1);
      });
      legend.textContent = '金色が濃いほどピントが合っている部分です。犬の目のあたりが一番濃ければ合格です。';
    } else if (mode === 'grid') {
      ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = Math.max(1, W / 600);
      [1 / 3, 2 / 3].forEach((f) => { ctx.beginPath(); ctx.moveTo(W * f, 0); ctx.lineTo(W * f, H); ctx.stroke(); ctx.beginPath(); ctx.moveTo(0, H * f); ctx.lineTo(W, H * f); ctx.stroke(); });
      const s = byId(r.sceneId);
      if (s.rule.comp === 'subject') {
        const x = m.centroid.x * W, y = m.centroid.y * H, rr = Math.max(10, W / 40);
        ctx.strokeStyle = '#e0ad3e'; ctx.lineWidth = Math.max(2, W / 300);
        ctx.beginPath(); ctx.arc(x, y, rr, 0, Math.PI * 2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x - rr * 1.6, y); ctx.lineTo(x + rr * 1.6, y); ctx.moveTo(x, y - rr * 1.6); ctx.lineTo(x, y + rr * 1.6); ctx.stroke();
        legend.textContent = '金色の印が推定した主役の位置です。白線の交点に近いほどバランスが良くなります。';
      } else if (m.horizon) {
        ctx.strokeStyle = '#e0ad3e'; ctx.lineWidth = Math.max(2, W / 300); ctx.setLineDash([W / 60, W / 90]);
        ctx.beginPath(); ctx.moveTo(0, m.horizon.y * H); ctx.lineTo(W, m.horizon.y * H); ctx.stroke(); ctx.setLineDash([]);
        legend.textContent = '金色の点線が検出した水平線（明暗の境目）です。白線の三分割線に重なると安定します。';
      } else legend.textContent = 'はっきりした水平線は検出できませんでした。';
    } else if (mode === 'clip') {
      const id = ctx.getImageData(0, 0, W, H); const d = id.data;
      for (let p = 0; p < d.length; p += 4) {
        const y = 0.2126 * d[p] + 0.7152 * d[p + 1] + 0.0722 * d[p + 2];
        if (y >= 250) { d[p] = 230; d[p + 1] = 40; d[p + 2] = 40; }
        else if (y <= 5) { d[p] = 40; d[p + 1] = 90; d[p + 2] = 230; }
      }
      ctx.putImageData(id, 0, 0);
      legend.textContent = '赤：白飛び（階調なし）／青：黒つぶれ。犬の毛に赤や青が出ていたら露出を見直します。';
    } else legend.textContent = '';
  }

  function drawHist(cv, hist) {
    const ctx = cv.getContext('2d'); const W = cv.width, H = cv.height;
    ctx.clearRect(0, 0, W, H);
    const mx = Math.max(...Array.from(hist).slice(2, 254)) || 1;
    ctx.fillStyle = 'rgba(239,231,216,0.08)';
    [64, 128, 192].forEach((x) => ctx.fillRect(x / 256 * W, 0, 1, H));
    ctx.fillStyle = '#e0ad3e';
    for (let i = 0; i < 256; i++) { const h = Math.min(1, hist[i] / mx) * (H - 4); ctx.fillRect(i / 256 * W, H - h, W / 256 + 0.5, h); }
  }

  /* ---------------- Summary ---------------- */
  const PRACTICE = {
    exposure: { title: '露出', task: '同じ場所で露出補正を-0.7／0／+0.7と変えて3枚撮り、ヒストグラムと見比べる練習をしましょう。黒い毛・白い毛の犬は特に補正が必要です。' },
    sharp: { title: 'ピント', task: '動物瞳AFで目に緑の枠が出るのを確認してから撮る習慣をつけましょう。1シーン5枚以上の連写で、ピントの歩留まりを数えると上達が分かります。' },
    depth: { title: 'ボケ・被写界深度', task: '犬の位置は変えずに、F2.8／F5.6／F11で撮り比べましょう。次に背景との距離を2m→10mに変えて、ボケの変化を体感します。' },
    comp: { title: '構図', task: 'グリッドライン（3分割）を常に表示し、犬の目を交点に置く練習をしましょう。水平線は電子水準器で合わせます。' },
    color: { title: '色・WB', task: 'WBをオート／太陽光／曇天／日陰で撮り比べ、犬の毛色が一番自然に見える設定を見つけましょう。' },
    noise: { title: '画質・ノイズ', task: 'ISO AUTOの上限を6400に設定し、暗い場所ではTAMRONのF2.8を使うか、三脚でISO100にしましょう。' },
    settings: { title: '設定の適切さ', task: '「撮影設定」タブの推奨値をMR1〜3に登録し、シーンに合わせてダイヤルを回すだけで切り替えられるようにしましょう。' }
  };
  function renderSummary() {
    const box = $('#summary');
    if (!session.length) { box.innerHTML = '<div class="empty">「写真診断」で写真を診断すると、ここに総合的なスキル判定が表示されます。5枚以上で精度が上がります。</div>'; return; }
    const avg = {}; CATS.forEach((c) => { const vs = session.map((r) => r.scores[c.key]).filter((v) => v != null); avg[c.key] = vs.length ? Math.round(vs.reduce((a, b) => a + b, 0) / vs.length) : null; });
    const total = Math.round(session.reduce((a, r) => a + r.total, 0) / session.length);
    const lv = levelOf(total);
    const ranked = CATS.filter((c) => avg[c.key] != null).sort((a, b) => avg[a.key] - avg[b.key]);
    const weak = ranked.slice(0, 2), strong = ranked.slice(-2).reverse();
    const byScene = {}; session.forEach((r) => { (byScene[r.sceneId] = byScene[r.sceneId] || []).push(r.total); });
    const sceneRows = Object.entries(byScene).map(([id, arr]) => ({ s: byId(id), n: arr.length, v: Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) })).sort((a, b) => b.v - a.v);
    // recurring advice
    const freq = {}; session.forEach((r) => r.fix.forEach((f) => { freq[f.cat] = (freq[f.cat] || 0) + 1; }));
    box.innerHTML = `
      <div class="sum-top">
        <div class="sum-card">
          <h3>総合判定（${session.length}枚）</h3>
          <div class="big-level">
            <div class="score-ring" style="--p:${total}"><span data-testid="text-summary-score">${total}</span></div>
            <div><div class="level" data-testid="text-summary-level">${lv.name}</div><div class="note" style="margin:0">${esc(lv.desc)}</div></div>
          </div>
          <div class="ladder">${LEVELS.map((l) => `<div class="${l === lv ? 'on' : ''}"><span>${l.name}</span><span>${l.min}点〜</span></div>`).join('')}</div>
          ${session.length < 5 ? '<p class="note">5枚以上診断すると、判定が安定します。</p>' : ''}
        </div>
        <div class="sum-card">
          <h3>項目別の平均</h3>
          <div class="bars">${CATS.map((c) => { const v = avg[c.key]; return v == null ? `<div class="bar-row na"><span>${c.label}</span><div class="bar"></div><span class="v">—</span></div>` : `<div class="bar-row"><span>${c.label}</span><div class="bar"><i class="${v < 55 ? 'low' : v < 75 ? 'mid' : 'high'}" style="width:${v}%"></i></div><span class="v">${v}</span></div>`; }).join('')}</div>
          <h3 style="margin-top:18px">シーン別の平均点</h3>
          <table class="mini"><tbody>${sceneRows.map((x) => `<tr><th>${esc(x.s.name)}</th><td>${x.v}点（${x.n}枚）</td></tr>`).join('')}</tbody></table>
        </div>
      </div>
      <div class="sum-grid">
        <div class="sum-card list good"><h4>得意なこと</h4><ul>${strong.map((c) => `<li><b>${c.label}</b>（平均${avg[c.key]}点）</li>`).join('')}</ul></div>
        <div class="sum-card list fix"><h4>次の練習課題</h4><ul>${weak.map((c) => `<li><b>${PRACTICE[c.key].title}</b>（平均${avg[c.key]}点${freq[c.key] ? `、${freq[c.key]}件の指摘` : ''}）：${esc(PRACTICE[c.key].task)}</li>`).join('')}</ul></div>
      </div>
      <div class="sum-card" style="margin-top:16px"><h3>診断した写真</h3><div class="thumbs">${session.map((r) => `<figure><img src="${r.thumb}" alt="${esc(r.file)}"><figcaption><b>${r.total}点</b><br>${esc(byId(r.sceneId).name)}</figcaption></figure>`).join('')}</div></div>`;
  }

  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove('show'), 2400); }
})();
