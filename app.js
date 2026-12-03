(() => {
  const DATA = window.KM2_DATA;
  const STORE_KEY = "km2-lex-progress-v1";

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  const state = {
    mode: "home",
    cat: "all",
    weakOnly: false,
    queue: load(),
    flash: { i: 0, queue: [], flipped: false },
    type: { i: 0, queue: [], revealed: false },
    defs: { i: 0, queue: [], revealed: false },
    quiz: { i: 0, queue: [], locked: false },
    stress: { i: 0, queue: [] },
    exam: null
  };

  function load() {
    try {
      return JSON.parse(localStorage.getItem(STORE_KEY)) || { terms: {}, defs: {}, seen: 0, correct: 0, exams: [] };
    } catch {
      return { terms: {}, defs: {}, seen: 0, correct: 0, exams: [] };
    }
  }
  function save() {
    localStorage.setItem(STORE_KEY, JSON.stringify(state.progress));
    renderStats();
  }

  function normalize(s) {
    return String(s || "")
      .toLowerCase()
      .replace(/[“”"']/g, "")
      .replace(/\s+/g, " ")
      .replace(/[.,;:!?()]/g, "")
      .replace(/\b(an|a|the)\b/g, "")
      .trim();
  }

  function softMatch(user, answer) {
    const u = normalize(user);
    const variants = String(answer)
      .split("/")
      .map((x) => normalize(x));
    if (variants.some((v) => v === u || v.includes(u) || u.includes(v))) return true;
    // allow acronym-only answers when present in parentheses
    const acr = answer.match(/\(([A-Z0-9/-]+)\)/);
    if (acr && normalize(acr[1]) === u) return true;
    // tolerate missing leading article in definitions
    const bare = normalize(answer.replace(/^(a|an|the)\s+/i, ""));
    return u === bare || bare.includes(u) || u.includes(bare.slice(0, Math.min(bare.length, 40)));
  }

  function score(itemKey, ok, bucket = "terms") {
    const map = state.progress[bucket];
    const cur = map[itemKey] || { wrong: 0, right: 0, streak: 0 };
    if (ok) {
      cur.right += 1;
      cur.streak += 1;
      state.progress.correct += 1;
    } else {
      cur.wrong += 1;
      cur.streak = 0;
    }
    state.progress.seen += 1;
    map[itemKey] = cur;
    save();
  }

  function weakness(itemKey, bucket = "terms") {
    const cur = state.progress[bucket][itemKey];
    if (!cur) return 0;
    return cur.wrong * 2 - cur.right + (cur.streak > 2 ? -2 : 0);
  }

  function filteredTerms() {
    let list = DATA.terms.map((t, idx) => ({ ...t, key: `t:${idx}`, idx }));
    if (state.cat !== "all") list = list.filter((t) => t.cat === state.cat);
    if (state.weakOnly) {
      list = list
        .map((t) => ({ ...t, w: weakness(t.key) }))
        .filter((t) => t.w > 0 || (state.progress.terms[t.key]?.wrong > 0))
        .sort((a, b) => b.w - a.w);
    }
    return list;
  }

  function filteredDefs() {
    let list = DATA.definitions.map((d, idx) => ({ ...d, key: `d:${idx}`, idx }));
    if (state.cat !== "all") list = list.filter((d) => d.cat === state.cat);
    if (state.weakOnly) {
      list = list
        .map((d) => ({ ...d, w: weakness(d.key, "defs") }))
        .filter((d) => d.w > 0 || (state.progress.defs[d.key]?.wrong > 0))
        .sort((a, b) => b.w - a.w);
    }
    return list;
  }

  function shuffle(arr) {
    const a = [...arr];
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function speak(text) {
    if (!window.speechSynthesis) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text.replace(/·/g, ""));
    u.lang = "en-GB";
    u.rate = 0.92;
    const voices = window.speechSynthesis.getVoices();
    const prefer = voices.find((v) => /en-GB|British|UK/i.test(`${v.lang} ${v.name}`))
      || voices.find((v) => /^en/i.test(v.lang));
    if (prefer) u.voice = prefer;
    window.speechSynthesis.speak(u);
  }

  function setMode(mode) {
    state.mode = mode;
    $$(".mode-btn").forEach((b) => b.classList.toggle("active", b.dataset.mode === mode));
    $$(".view").forEach((v) => v.classList.toggle("hidden", v.id !== ("view-" + mode)));
    try {
      if (mode === "flash") startFlash();
      else if (mode === "type") startType();
      else if (mode === "defs") startDefs();
      else if (mode === "quiz") startQuiz();
      else if (mode === "stress") startStress();
      else if (mode === "exam") startExam();
      else if (mode === "weak") renderWeak();
      else if (mode === "home") renderHome();
    } catch (err) {
      console.error("KM2 mode error", mode, err);
      const panel = document.getElementById("view-" + mode) || $(".panel");
      if (panel) {
        panel.innerHTML = '<div class="empty">Ошибка режима «' + mode + '»: ' + err.message + "</div>";
      }
    }
  }

  function renderStats() {
    const termKeys = Object.keys(state.progress.terms);
    const learned = termKeys.filter((k) => (state.progress.terms[k].right || 0) >= 2 && (state.progress.terms[k].streak || 0) >= 2).length;
    const weak = termKeys.filter((k) => weakness(k) > 0).length;
    const acc = state.progress.seen ? Math.round((state.progress.correct / state.progress.seen) * 100) : 0;
    $("#stat-learned").textContent = learned;
    $("#stat-weak").textContent = weak;
    $("#stat-acc").textContent = `${acc}%`;
    $("#stat-seen").textContent = state.progress.seen;
  }

  function fillCategories() {
    const sel = $("#cat-filter");
    sel.innerHTML = `<option value="all">Все темы</option>` +
      Object.entries(DATA.categories).map(([k, v]) => `<option value="${k}">${v}</option>`).join("");
  }

  function renderHome() {
    const root = document.getElementById("home-summary");
    if (!root) return;
    const weakCount = Object.keys(state.progress.terms).filter((k) => weakness(k) > 0).length
      + Object.keys(state.progress.defs).filter((k) => weakness(k, "defs") > 0).length;
    const focusText = weakCount
      ? ("У тебя " + weakCount + " слабых единиц — начни с них.")
      : "Слабых мест пока нет. Пройди карточки, потом симулятор.";
    const focusMode = weakCount ? "weak" : "flash";
    const focusLabel = weakCount ? "Слабые места" : "Карточки";
    root.innerHTML = [
      '<div class="home-card">',
      "<h3>Формат КМ 2</h3>",
      "<p>8 предложений RU→EN + 4 определения на английском. Эталон: Cambridge / Oxford. Считают и ударение.</p>",
      '<button class="btn accent" data-go="exam">Симулятор КР</button>',
      "</div>",
      '<div class="home-card">',
      "<h3>Сегодняшний фокус</h3>",
      "<p>" + focusText + "</p>",
      '<button class="btn" data-go="' + focusMode + '">' + focusLabel + "</button>",
      "</div>",
      '<div class="home-card">',
      "<h3>Письменный перевод</h3>",
      "<p>Печатай английский термин по-русски. Ближе всего к реальной КР.</p>",
      '<button class="btn secondary" data-go="type">Тренировать</button>',
      "</div>",
      '<div class="home-card">',
      "<h3>Определения</h3>",
      "<p>" + DATA.definitions.length + " определений из курса. Учи формулировку, не своими словами.</p>",
      '<button class="btn secondary" data-go="defs">Определения</button>',
      "</div>"
    ].join("");
    root.querySelectorAll("[data-go]").forEach((b) => {
      b.addEventListener("click", () => setMode(b.dataset.go));
    });
  }

  /* FLASH */
  function startFlash() {
    const list = shuffle(filteredTerms());
    state.flash = { i: 0, queue: list.length ? list : shuffle(DATA.terms.map((t, idx) => ({ ...t, key: `t:${idx}`, idx }))), flipped: false };
    renderFlash();
  }
  function renderFlash() {
    const item = state.flash.queue[state.flash.i];
    if (!item) {
      $("#flash-body").innerHTML = `<div class="empty">Нет терминов в фильтре. Сбрось «только слабые».</div>`;
      return;
    }
    const pct = ((state.flash.i) / state.flash.queue.length) * 100;
    $("#flash-progress").style.width = `${pct}%`;
    $("#flash-meta").textContent = `${state.flash.i + 1} / ${state.flash.queue.length} · ${DATA.categories[item.cat] || item.cat}`;
    $("#flash-body").innerHTML = `
      <div class="card-stage">
        <div class="flip-card ${state.flash.flipped ? "flipped" : ""}" id="flip">
          <div class="face front">
            <div class="label">Русский → тапни карточку</div>
            <div class="main">${item.ru}</div>
          </div>
          <div class="face back">
            <div class="label">English</div>
            <div class="main">${item.en}</div>
            <div class="stress">${item.stress}</div>
          </div>
        </div>
      </div>
      <div class="actions">
        <button class="btn secondary speak-btn" id="flash-speak">🔊 Произнести</button>
        <button class="btn bad" id="flash-again">Не знаю</button>
        <button class="btn good" id="flash-know">Знаю</button>
      </div>`;
    $("#flip").onclick = () => {
      state.flash.flipped = !state.flash.flipped;
      $("#flip").classList.toggle("flipped", state.flash.flipped);
    };
    $("#flash-speak").onclick = () => speak(item.en);
    $("#flash-again").onclick = () => gradeFlash(false);
    $("#flash-know").onclick = () => gradeFlash(true);
  }
  function gradeFlash(ok) {
    const item = state.flash.queue[state.flash.i];
    score(item.key, ok, "terms");
    if (!ok) state.flash.queue.push(item);
    state.flash.i += 1;
    state.flash.flipped = false;
    if (state.flash.i >= state.flash.queue.length) {
      $("#flash-body").innerHTML = `<div class="empty"><p>Колода пройдена.</p><button class="btn accent" id="flash-restart">Ещё круг</button></div>`;
      $("#flash-restart").onclick = startFlash;
      $("#flash-progress").style.width = "100%";
      return;
    }
    renderFlash();
  }

  /* TYPE */
  function startType() {
    const list = shuffle(filteredTerms());
    state.type = { i: 0, queue: list.length ? list : shuffle(DATA.terms.map((t, idx) => ({ ...t, key: `t:${idx}`, idx }))), revealed: false };
    renderType();
  }
  function renderType() {
    const item = state.type.queue[state.type.i];
    if (!item) {
      $("#type-body").innerHTML = `<div class="empty">Нет терминов.</div>`;
      return;
    }
    $("#type-progress").style.width = `${(state.type.i / state.type.queue.length) * 100}%`;
    $("#type-meta").textContent = `${state.type.i + 1} / ${state.type.queue.length}`;
    $("#type-body").innerHTML = `
      <div class="hint">Переведи на английский. Можно писать акроним, если он в термине.</div>
      <div class="prompt">${item.ru}</div>
      <input class="answer-box" id="type-input" placeholder="English term..." autocomplete="off" />
      <div id="type-feedback"></div>
      <div class="actions">
        <button class="btn accent" id="type-check">Проверить</button>
        <button class="btn secondary" id="type-show">Показать</button>
        <button class="btn" id="type-next" ${state.type.revealed ? "" : "disabled"}>Дальше</button>
      </div>`;
    const input = $("#type-input");
    input.focus();
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") (state.type.revealed ? nextType() : checkType());
    });
    $("#type-check").onclick = checkType;
    $("#type-show").onclick = () => {
      state.type.revealed = true;
      score(item.key, false, "terms");
      $("#type-feedback").innerHTML = `<div class="feedback info">Ответ: <b>${item.en}</b>\nУдарение: ${item.stress}</div>`;
      $("#type-next").disabled = false;
      speak(item.en);
    };
    $("#type-next").onclick = nextType;
  }
  function checkType() {
    const item = state.type.queue[state.type.i];
    const val = $("#type-input").value;
    const ok = softMatch(val, item.en);
    score(item.key, ok, "terms");
    state.type.revealed = true;
    $("#type-feedback").innerHTML = ok
      ? `<div class="feedback ok">Верно. ${item.en}\n${item.stress}</div>`
      : `<div class="feedback no">Почти/неверно.\nПравильно: <b>${item.en}</b>\n${item.stress}</div>`;
    $("#type-next").disabled = false;
    if (ok) speak(item.en);
  }
  function nextType() {
    state.type.i += 1;
    state.type.revealed = false;
    if (state.type.i >= state.type.queue.length) {
      $("#type-body").innerHTML = `<div class="empty"><p>Готово.</p><button class="btn accent" id="type-restart">Ещё</button></div>`;
      $("#type-restart").onclick = startType;
      $("#type-progress").style.width = "100%";
      return;
    }
    renderType();
  }

  /* DEFS */
  function startDefs() {
    const list = shuffle(filteredDefs());
    state.defs = { i: 0, queue: list.length ? list : shuffle(DATA.definitions.map((d, idx) => ({ ...d, key: `d:${idx}`, idx }))), revealed: false };
    renderDefs();
  }
  function renderDefs() {
    const item = state.defs.queue[state.defs.i];
    if (!item) {
      $("#defs-body").innerHTML = `<div class="empty">Нет определений.</div>`;
      return;
    }
    $("#defs-progress").style.width = `${(state.defs.i / state.defs.queue.length) * 100}%`;
    $("#defs-meta").textContent = `${state.defs.i + 1} / ${state.defs.queue.length} · ${DATA.categories[item.cat] || ""}`;
    $("#defs-body").innerHTML = `
      <div class="hint">Дай определение на английском. Начни с “is …” — как в курсе.</div>
      <div class="prompt">${item.term}</div>
      <div class="hint">Ударение: <span class="stress" style="font-family:var(--font-mono);color:var(--warn)">${item.stress}</span>
        <button class="btn ghost speak-btn" id="defs-speak" style="margin-left:.4rem">🔊</button>
      </div>
      <textarea class="answer-box" id="defs-input" rows="3" placeholder="${item.term} is ..."></textarea>
      <div id="defs-feedback"></div>
      <div class="actions">
        <button class="btn accent" id="defs-check">Сверить</button>
        <button class="btn secondary" id="defs-show">Эталон</button>
        <button class="btn good" id="defs-know">Знал</button>
        <button class="btn bad" id="defs-again">Не знал</button>
      </div>`;
    $("#defs-speak").onclick = () => speak(item.term);
    $("#defs-check").onclick = () => {
      const val = $("#defs-input").value;
      const ok = softMatch(val, item.def) || softMatch(val, `${item.term} is ${item.def}`);
      score(item.key, ok, "defs");
      $("#defs-feedback").innerHTML = ok
        ? `<div class="feedback ok">Хорошо. Эталон:\n${item.term} is ${item.def}.</div>`
        : `<div class="feedback no">Сверь с эталоном:\n${item.term} is ${item.def}.</div>`;
    };
    $("#defs-show").onclick = () => {
      $("#defs-feedback").innerHTML = `<div class="feedback info">${item.term} is ${item.def}.</div>`;
      speak(`${item.term} is ${item.def}`);
    };
    $("#defs-know").onclick = () => { score(item.key, true, "defs"); nextDef(); };
    $("#defs-again").onclick = () => { score(item.key, false, "defs"); state.defs.queue.push(item); nextDef(); };
  }
  function nextDef() {
    state.defs.i += 1;
    if (state.defs.i >= state.defs.queue.length) {
      $("#defs-body").innerHTML = `<div class="empty"><p>Определения пройдены.</p><button class="btn accent" id="defs-restart">Ещё</button></div>`;
      $("#defs-restart").onclick = startDefs;
      $("#defs-progress").style.width = "100%";
      return;
    }
    renderDefs();
  }

  /* QUIZ */
  function startQuiz() {
    const list = shuffle(filteredTerms()).slice(0, 30);
    state.quiz = { i: 0, queue: list.length ? list : shuffle(DATA.terms).slice(0, 30).map((t, idx) => ({ ...t, key: `t:${idx}`, idx })), locked: false };
    renderQuiz();
  }
  function renderQuiz() {
    const item = state.quiz.queue[state.quiz.i];
    if (!item) {
      $("#quiz-body").innerHTML = `<div class="empty">Нет вопросов.</div>`;
      return;
    }
    $("#quiz-progress").style.width = `${(state.quiz.i / state.quiz.queue.length) * 100}%`;
    $("#quiz-meta").textContent = `${state.quiz.i + 1} / ${state.quiz.queue.length}`;
    const pool = shuffle(DATA.terms.filter((t) => t.en !== item.en)).slice(0, 3).map((t) => t.en);
    const choices = shuffle([item.en, ...pool]);
    $("#quiz-body").innerHTML = `
      <div class="hint">Выбери правильный английский термин</div>
      <div class="prompt">${item.ru}</div>
      <div class="choice-grid" id="quiz-choices">
        ${choices.map((c) => `<button class="choice" data-c="${encodeURIComponent(c)}">${c}</button>`).join("")}
      </div>
      <div id="quiz-feedback"></div>`;
    state.quiz.locked = false;
    $$("#quiz-choices .choice").forEach((btn) => {
      btn.onclick = () => {
        if (state.quiz.locked) return;
        state.quiz.locked = true;
        const pick = decodeURIComponent(btn.dataset.c);
        const ok = pick === item.en;
        score(item.key, ok, "terms");
        $$("#quiz-choices .choice").forEach((b) => {
          const val = decodeURIComponent(b.dataset.c);
          if (val === item.en) b.classList.add("correct");
          if (val === pick && !ok) b.classList.add("wrong");
        });
        $("#quiz-feedback").innerHTML = ok
          ? `<div class="feedback ok">Верно · ${item.stress}</div>`
          : `<div class="feedback no">Нужно: ${item.en}</div>`;
        speak(item.en);
        setTimeout(() => {
          state.quiz.i += 1;
          if (state.quiz.i >= state.quiz.queue.length) {
            $("#quiz-body").innerHTML = `<div class="empty"><p>Квиз завершён.</p><button class="btn accent" id="quiz-restart">Ещё 30</button></div>`;
            $("#quiz-restart").onclick = startQuiz;
            $("#quiz-progress").style.width = "100%";
          } else renderQuiz();
        }, 850);
      };
    });
  }

  /* STRESS */
  function startStress() {
    const source = filteredDefs().length ? filteredDefs() : DATA.definitions.map((d, idx) => ({ ...d, key: `d:${idx}`, idx }));
    state.stress = { i: 0, queue: shuffle(source) };
    renderStress();
  }
  function renderStress() {
    const item = state.stress.queue[state.stress.i];
    if (!item) return;
    $("#stress-progress").style.width = `${(state.stress.i / state.stress.queue.length) * 100}%`;
    $("#stress-meta").textContent = `${state.stress.i + 1} / ${state.stress.queue.length}`;
    $("#stress-body").innerHTML = `
      <div class="hint">Произнеси вслух, потом сверь ударение. CAPS / · = ударный слог.</div>
      <div class="prompt">${item.term}</div>
      <div class="feedback info" style="font-family:var(--font-mono);font-size:1.15rem">${item.stress}</div>
      <div class="actions">
        <button class="btn accent speak-btn" id="stress-speak">🔊 UK voice</button>
        <button class="btn secondary" id="stress-def">Определение</button>
        <button class="btn" id="stress-next">Дальше</button>
      </div>
      <div id="stress-extra"></div>`;
    $("#stress-speak").onclick = () => speak(item.term);
    $("#stress-def").onclick = () => {
      $("#stress-extra").innerHTML = `<div class="feedback info">${item.term} is ${item.def}.</div>`;
    };
    $("#stress-next").onclick = () => {
      state.stress.i += 1;
      if (state.stress.i >= state.stress.queue.length) startStress();
      else renderStress();
    };
  }

  /* EXAM */
  function startExam() {
    const termPool = shuffle(DATA.terms);
    const sentPool = shuffle(DATA.sentences);
    const defPool = shuffle(DATA.definitions);
    // 8 translation items: mix sentence tasks + term prompts
    const translations = [
      ...sentPool.slice(0, 5).map((s) => ({ kind: "sentence", ru: s.ru, en: s.en })),
      ...termPool.slice(0, 3).map((t) => ({ kind: "term", ru: t.ru, en: t.en }))
    ];
    const defs = defPool.slice(0, 4);
    state.exam = { translations, defs, submitted: false };
    renderExam();
  }
  function renderExam() {
    const ex = state.exam;
    if (ex.submitted) return renderExamResult();
    $("#exam-body").innerHTML = `
      <div class="hint">Симулятор КМ 2: 8 переводов + 4 определения. Пиши как на паре. Потом получишь разбор.</div>
      <div class="exam-grid" id="exam-form">
        <h3 style="margin:0;font-family:var(--font-display)">I. Translate into English (8)</h3>
        ${ex.translations.map((t, i) => `
          <div class="exam-item">
            <label>Task ${i + 1} · ${t.kind === "sentence" ? "sentence" : "term"}</label>
            <div class="q">${t.ru}</div>
            <input class="answer-box" data-ex="tr-${i}" placeholder="Your English..." />
          </div>`).join("")}
        <h3 style="margin:.6rem 0 0;font-family:var(--font-display)">II. Define in English (4)</h3>
        ${ex.defs.map((d, i) => `
          <div class="exam-item">
            <label>Definition ${i + 1}</label>
            <div class="q">${d.term}</div>
            <textarea class="answer-box" rows="3" data-ex="df-${i}" placeholder="${d.term} is ..."></textarea>
          </div>`).join("")}
      </div>
      <div class="actions" style="margin-top:1rem">
        <button class="btn accent" id="exam-submit">Сдать работу</button>
        <button class="btn secondary" id="exam-new">Новый вариант</button>
      </div>`;
    $("#exam-submit").onclick = submitExam;
    $("#exam-new").onclick = startExam;
  }
  function submitExam() {
    const ex = state.exam;
    let scoreTr = 0;
    let scoreDf = 0;
    const review = [];
    ex.translations.forEach((t, i) => {
      const val = $(`[data-ex="tr-${i}"]`).value;
      const ok = softMatch(val, t.en);
      if (ok) scoreTr += 1;
      review.push({ part: "tr", ok, prompt: t.ru, user: val, right: t.en });
    });
    ex.defs.forEach((d, i) => {
      const val = $(`[data-ex="df-${i}"]`).value;
      const ok = softMatch(val, d.def) || softMatch(val, `${d.term} is ${d.def}`);
      if (ok) scoreDf += 1;
      review.push({ part: "df", ok, prompt: d.term, user: val, right: `${d.term} is ${d.def}.` });
      score(d.key || `d-exam-${i}`, ok, "defs");
    });
    const total = scoreTr + scoreDf;
    state.progress.exams.push({ at: Date.now(), total, scoreTr, scoreDf });
    save();
    state.exam.submitted = true;
    state.exam.result = { scoreTr, scoreDf, total, review };
    renderExamResult();
  }
  function renderExamResult() {
    const { scoreTr, scoreDf, total, review } = state.exam.result;
    $("#exam-body").innerHTML = `
      <div class="score-banner">
        <div>Результат симулятора</div>
        <div class="big">${total}/12</div>
        <div>Перевод ${scoreTr}/8 · Определения ${scoreDf}/4</div>
      </div>
      <div class="exam-grid">
        ${review.map((r, i) => `
          <div class="exam-item">
            <label>${r.part === "tr" ? "Перевод" : "Определение"} ${i + 1} · ${r.ok ? "✅" : "❌"}</label>
            <div class="q">${r.prompt}</div>
            <div class="feedback ${r.ok ? "ok" : "no"}">Твой ответ: ${r.user || "—"}
Эталон: ${r.right}</div>
          </div>`).join("")}
      </div>
      <div class="actions" style="margin-top:1rem">
        <button class="btn accent" id="exam-retry">Новый вариант</button>
        <button class="btn secondary" data-go="weak">К слабым местам</button>
      </div>`;
    $("#exam-retry").onclick = startExam;
    $$("#exam-body [data-go]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.go)));
  }

  /* WEAK */
  function renderWeak() {
    const terms = Object.entries(state.progress.terms)
      .map(([key, val]) => {
        const idx = Number(key.replace("t:", ""));
        const t = DATA.terms[idx];
        if (!t) return null;
        return { ...t, key, w: weakness(key), ...val };
      })
      .filter(Boolean)
      .filter((t) => t.wrong > 0)
      .sort((a, b) => b.w - a.w)
      .slice(0, 40);

    const defs = Object.entries(state.progress.defs)
      .map(([key, val]) => {
        const idx = Number(key.replace("d:", ""));
        const d = DATA.definitions[idx];
        if (!d) return null;
        return { ...d, key, w: weakness(key, "defs"), ...val };
      })
      .filter(Boolean)
      .filter((d) => d.wrong > 0)
      .sort((a, b) => b.w - a.w)
      .slice(0, 40);

    if (!terms.length && !defs.length) {
      $("#weak-body").innerHTML = `<div class="empty">Пока пусто — сначала порешай карточки, перевод или симулятор.</div>`;
      return;
    }
    $("#weak-body").innerHTML = `
      <div class="actions" style="justify-content:flex-start;margin-bottom:1rem">
        <button class="btn accent" id="weak-drill">Тренировать слабые термины</button>
        <button class="btn secondary" id="weak-defs">Слабые определения</button>
        <button class="btn ghost" id="weak-reset">Сбросить прогресс</button>
      </div>
      <h3 style="font-family:var(--font-display);margin:.2rem 0">Термины</h3>
      <div class="weak-list">
        ${terms.map((t) => `<div class="weak-item"><div><b>${t.en}</b><div style="color:var(--ink-soft);font-size:.9rem">${t.ru}</div></div><span>❌${t.wrong} · ✅${t.right}</span></div>`).join("") || "<div class='empty'>Нет</div>"}
      </div>
      <h3 style="font-family:var(--font-display);margin:1rem 0 .2rem">Определения</h3>
      <div class="weak-list">
        ${defs.map((d) => `<div class="weak-item"><div><b>${d.term}</b></div><span>❌${d.wrong} · ✅${d.right}</span></div>`).join("") || "<div class='empty'>Нет</div>"}
      </div>`;
    $("#weak-drill").onclick = () => { state.weakOnly = true; $("#weak-only").classList.add("on"); setMode("type"); };
    $("#weak-defs").onclick = () => { state.weakOnly = true; $("#weak-only").classList.add("on"); setMode("defs"); };
    $("#weak-reset").onclick = () => {
      if (confirm("Сбросить весь прогресс?")) {
        state.progress = { terms: {}, defs: {}, seen: 0, correct: 0, exams: [] };
        save();
        renderWeak();
      }
    };
  }

  function bind() {
    $$(".mode-btn").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
    $("#go-stress").addEventListener("click", () => setMode("stress"));
    $("#go-weak").addEventListener("click", () => setMode("weak"));
    $("#cat-filter").addEventListener("change", (e) => {
      state.cat = e.target.value;
      if (["flash", "type", "defs", "quiz", "stress"].includes(state.mode)) setMode(state.mode);
    });
    $("#weak-only").addEventListener("click", () => {
      state.weakOnly = !state.weakOnly;
      $("#weak-only").classList.toggle("on", state.weakOnly);
      if (["flash", "type", "defs", "quiz", "stress"].includes(state.mode)) setMode(state.mode);
    });
    $("#shuffle-btn").addEventListener("click", () => {
      if (["flash", "type", "defs", "quiz", "stress", "exam"].includes(state.mode)) setMode(state.mode);
    });
    if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = () => {};
  }

  fillCategories();
  bind();
  renderStats();
  setMode("home");
})();
