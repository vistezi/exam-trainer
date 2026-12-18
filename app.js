// Exam trainer: subject choice, quiz with green/red highlighting, explanations, progress in localStorage.
(function () {
  "use strict";

  const SUBJECTS = window.SUBJECTS || [];
  // Optional explanations: window.EXPLANATIONS = { <subjectId>: { <questionNumber>: "text" } }
  const EXPLANATIONS = window.EXPLANATIONS || {};
  const LETTERS = "ABCDEFGH";
  const STORE_KEY = "exam_trainer_progress_v1";
  const app = document.getElementById("app");

  let progress = loadProgress(); // { subjectId: { questionNumber: true|false } }
  let session = null;

  // ---------- storage ----------
  function loadProgress() {
    try { return JSON.parse(localStorage.getItem(STORE_KEY)) || {}; }
    catch (e) { return {}; }
  }
  function saveProgress() {
    try { localStorage.setItem(STORE_KEY, JSON.stringify(progress)); } catch (e) { /* ignore */ }
  }
  function subjectStats(s) {
    const p = progress[s.id] || {};
    let correct = 0, wrong = 0;
    for (const q of s.questions) {
      if (p[q.n] === true) correct++;
      else if (p[q.n] === false) wrong++;
    }
    return { correct, wrong, total: s.questions.length };
  }

  // ---------- helpers ----------
  function el(tag, attrs, ...children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (k === "class") node.className = v;
      else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
      else if (v !== false && v != null) node.setAttribute(k, v);
    }
    for (const c of children.flat()) {
      if (c == null || c === false) continue;
      node.append(c instanceof Node ? c : document.createTextNode(String(c)));
    }
    return node;
  }
  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function render(...nodes) {
    app.replaceChildren(...nodes);
    window.scrollTo(0, 0);
  }
  function plural(n, one, few, many) {
    const m10 = n % 10, m100 = n % 100;
    if (m10 === 1 && m100 !== 11) return one;
    if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
    return many;
  }

  // ---------- screens ----------
  function showHome() {
    session = null;
    if (!SUBJECTS.length) {
      render(el("p", { class: "empty" }, "Нет предметов. Добавьте файлы в папку data/."));
      return;
    }
    const cards = SUBJECTS.map((s) => {
      if (s.study) {
        return el("button", { class: "subject-card", type: "button", onclick: () => showStudy(s) },
          el("div", { class: "icon" }, s.icon || "📘"),
          el("div", { class: "name" }, s.title),
          el("div", { class: "meta" },
            `${s.questions.length} ${plural(s.questions.length, "предложение", "предложения", "предложений")} · только просмотр`));
      }
      const st = subjectStats(s);
      const pct = Math.round((st.correct / st.total) * 100);
      return el("button", { class: "subject-card", type: "button", onclick: () => showSubject(s) },
        el("div", { class: "icon" }, s.icon || "📘"),
        el("div", { class: "name" }, s.title),
        el("div", { class: "meta" },
          `${st.total} ${plural(st.total, "вопрос", "вопроса", "вопросов")} · выучено ${pct}%`),
        el("div", { class: "bar" }, el("span", { style: `width:${pct}%` })));
    });
    render(
      el("h1", {}, "Выберите предмет"),
      el("p", { class: "subtitle" }, "Отвечайте на вопросы: правильные ответы подсвечиваются зелёным, ошибки красным."),
      el("div", { class: "subjects" }, cards));
  }

  // Study-only subject: sentences with the gaps already filled in and highlighted.
  function showStudy(s) {
    session = null;
    const search = el("input", { type: "search", placeholder: "Поиск по предложениям…", class: "search" });
    const list = el("div", { class: "panel study-list" });

    function sentence(q) {
      const parts = q.q.split("_____");
      const node = el("div", { class: "study-row" }, el("span", { class: "study-n" }, q.n + "."));
      parts.forEach((p, i) => {
        node.append(p);
        if (i < q.fill.length) node.append(el("mark", { class: "fill" }, q.fill[i]));
      });
      return node;
    }
    function draw() {
      const term = search.value.trim().toLowerCase();
      const qs = s.questions.filter((q) => !term ||
        (q.q + " " + q.fill.join(" ")).toLowerCase().includes(term));
      list.replaceChildren(...(qs.length ? qs.map(sentence) : [el("p", { class: "empty" }, "Ничего не найдено")]));
    }
    search.addEventListener("input", draw);
    draw();
    render(
      el("button", { class: "link", type: "button", onclick: showHome }, "← Все предметы"),
      el("h1", {}, `${s.icon || "📘"} ${s.title}`),
      el("p", { class: "subtitle" }, "Правильные ответы вставлены в пропуски и выделены зелёным."),
      search, list);
  }

  function showSubject(s, topic) {
    if (s.study) { showStudy(s); return; }
    session = null;
    const st = subjectStats(s);
    const p = progress[s.id] || {};
    const topics = [...new Set(s.questions.map((q) => q.topic).filter(Boolean))];
    if (topic && !topics.includes(topic)) topic = null;
    const pool = topic ? s.questions.filter((q) => q.topic === topic) : s.questions;
    const wrongQs = pool.filter((q) => p[q.n] === false);
    const unseenQs = pool.filter((q) => p[q.n] === undefined);

    let topicPicker = null;
    if (topics.length > 1) {
      const select = el("select", { class: "topic-select",
        onchange: (e) => showSubject(s, e.target.value || null) },
        el("option", { value: "" }, `Все темы (${s.questions.length})`),
        topics.map((t) => el("option", { value: t, selected: t === topic },
          `${t} (${s.questions.filter((q) => q.topic === t).length})`)));
      topicPicker = el("label", { class: "topic-label" }, "Тема:", select);
    }
    const shuffleOpts = el("input", { type: "checkbox", id: "shuffleOpts" });
    const opt = () => ({ shuffleOptions: shuffleOpts.checked });

    const mode = (title, hint, qs, disabled) =>
      el("button", { class: "btn", type: "button", disabled: disabled || !qs.length,
        onclick: () => startQuiz(s, qs, title, opt()) },
        title, el("small", {}, hint));

    render(
      el("button", { class: "link", type: "button", onclick: showHome }, "← Все предметы"),
      el("div", { class: "panel" },
        el("h1", {}, `${s.icon || "📘"} ${s.title}`),
        el("p", { class: "subtitle" },
          `Всего ${st.total} · верно ${st.correct} · с ошибкой ${st.wrong} · не решали ${st.total - st.correct - st.wrong}`),
        topicPicker,
        el("div", { class: "modes" },
          mode("▶ Все вопросы по порядку", `${pool.length} вопросов, с №${pool[0].n}`, pool),
          mode("🔀 Все вопросы вперемешку", "Случайный порядок", shuffle(pool)),
          mode(`📝 Пробный тест на ${Math.min(25, pool.length)} вопросов`, "Случайные вопросы, в конце оценка", shuffle(pool).slice(0, 25)),
          mode("🆕 Только нерешённые", `${unseenQs.length} шт.`, unseenQs),
          mode("❌ Работа над ошибками", `${wrongQs.length} шт., где вы ошиблись последний раз`, shuffle(wrongQs)),
          el("button", { class: "btn", type: "button", onclick: () => showList(s) },
            "📖 Список всех вопросов с ответами", el("small", {}, "Просмотр и поиск по вопросам"))),
        el("label", { style: "display:flex;gap:8px;align-items:center;margin-top:16px;color:var(--muted)" },
          shuffleOpts, "Перемешивать варианты ответов"),
        el("div", { class: "actions" },
          el("button", { class: "btn", type: "button", onclick: () => {
            if (confirm(`Сбросить прогресс по предмету «${s.title}»?`)) {
              delete progress[s.id]; saveProgress(); showSubject(s);
            }
          } }, "Сбросить прогресс"))));
  }

  function startQuiz(subject, questions, title, opts) {
    session = {
      subject, title, opts,
      items: questions.map((q) => {
        const order = q.options.map((_, i) => i);
        return { q, order: opts.shuffleOptions ? shuffle(order) : order, chosen: null };
      }),
      index: 0,
    };
    showQuestion();
  }

  function showQuestion() {
    const { subject, items, index } = session;
    const item = items[index];
    const q = item.q;
    const answered = item.chosen !== null;
    const done = items.filter((i) => i.chosen !== null).length;
    const right = items.filter((i) => i.chosen === i.q.answer).length;

    const optionButtons = item.order.map((origIdx, pos) => {
      let cls = "option";
      if (answered) {
        if (origIdx === q.answer) cls += " correct";
        else if (origIdx === item.chosen) cls += " wrong";
      }
      return el("button", { class: cls, type: "button", disabled: answered,
        onclick: () => answer(origIdx) },
        el("span", { class: "letter" }, LETTERS[pos]),
        el("span", {}, q.options[origIdx]));
    });

    let feedback = null;
    if (answered) {
      const ok = item.chosen === q.answer;
      const correctPos = item.order.indexOf(q.answer);
      const expl = (EXPLANATIONS[subject.id] || {})[q.n] || q.explanation;
      feedback = el("div", { class: "feedback " + (ok ? "ok" : "bad") },
        el("b", {}, ok ? "✅ Верно!" : "❌ Неверно"),
        !ok && el("div", {}, `Правильный ответ: ${LETTERS[correctPos]}. ${q.options[q.answer]}`),
        expl && el("div", { style: "margin-top:6px" }, "💡 " + expl));
    }

    const isLast = index === items.length - 1;
    render(
      el("button", { class: "link", type: "button", onclick: () => showSubject(subject) }, "← " + subject.title),
      el("div", { class: "panel" },
        el("div", { class: "quiz-head" },
          el("span", {}, `${session.title} · вопрос ${index + 1} из ${items.length}`),
          el("span", {}, `верно ${right} из ${done}`)),
        el("div", { class: "bar" }, el("span", { style: `width:${(done / items.length) * 100}%;background:var(--accent)` })),
        q.topic && el("div", { class: "topic-tag" }, q.topic),
        el("div", { class: "question" }, `№${q.n}. ${q.q}`),
        el("div", { class: "options" }, optionButtons),
        feedback,
        el("div", { class: "actions" },
          el("button", { class: "btn", type: "button", disabled: index === 0,
            onclick: () => { session.index--; showQuestion(); } }, "← Назад"),
          el("button", { class: "btn", type: "button", onclick: showResult }, "Завершить"),
          el("button", { class: "btn btn-primary", type: "button",
            onclick: () => { if (isLast) showResult(); else { session.index++; showQuestion(); } } },
            isLast ? "Результат" : "Дальше →"))));
  }

  function answer(origIdx) {
    const item = session.items[session.index];
    if (item.chosen !== null) return;
    item.chosen = origIdx;
    const sid = session.subject.id;
    progress[sid] = progress[sid] || {};
    progress[sid][item.q.n] = origIdx === item.q.answer;
    saveProgress();
    showQuestion();
  }

  function showResult() {
    const { subject, items, title, opts } = session;
    const answered = items.filter((i) => i.chosen !== null);
    const right = answered.filter((i) => i.chosen === i.q.answer).length;
    const wrongItems = answered.filter((i) => i.chosen !== i.q.answer);
    const pct = answered.length ? Math.round((right / answered.length) * 100) : 0;

    render(
      el("div", { class: "panel", style: "text-align:center" },
        el("h1", {}, "Результат"),
        el("p", { class: "subtitle" }, `${subject.title} · ${title}`),
        el("div", { class: "score " + (pct >= 70 ? "good" : "bad") }, `${pct}%`),
        el("p", {}, `Правильно ${right} из ${answered.length}` +
          (answered.length < items.length ? ` (пропущено ${items.length - answered.length})` : "")),
        el("div", { class: "actions", style: "justify-content:center" },
          wrongItems.length > 0 && el("button", { class: "btn", type: "button",
            onclick: () => startQuiz(subject, wrongItems.map((i) => i.q), "Ошибки этого теста", opts) },
            `Повторить ошибки (${wrongItems.length})`),
          el("button", { class: "btn", type: "button", onclick: () => showSubject(subject) }, "К предмету"),
          el("button", { class: "btn btn-primary", type: "button", onclick: showHome }, "Все предметы"))));
    session = null;
  }

  function showList(s) {
    const search = el("input", { type: "search", placeholder: "Поиск по вопросам и ответам…",
      style: "width:100%;padding:12px 14px;border:1px solid var(--border);border-radius:10px;font:inherit;margin-bottom:16px" });
    const list = el("div", {});
    const p = progress[s.id] || {};

    function draw() {
      const term = search.value.trim().toLowerCase();
      const qs = s.questions.filter((q) => !term ||
        q.q.toLowerCase().includes(term) || q.options.some((o) => o.toLowerCase().includes(term)));
      list.replaceChildren(...(qs.length ? qs.map((q) => {
        const mark = p[q.n] === true ? " ✅" : p[q.n] === false ? " ❌" : "";
        const expl = (EXPLANATIONS[s.id] || {})[q.n] || q.explanation;
        return el("div", { class: "panel", style: "margin-bottom:12px;padding:16px 18px" },
          el("div", { style: "font-weight:600;margin-bottom:8px" }, `№${q.n}. ${q.q}${mark}`),
          q.options.map((o, i) => el("div", {
            style: i === q.answer ? "color:var(--green);font-weight:600" : "color:var(--muted)" },
            `${LETTERS[i]}. ${o}`)),
          expl && el("div", { style: "margin-top:8px" }, "💡 " + expl));
      }) : [el("p", { class: "empty" }, "Ничего не найдено")]));
    }
    search.addEventListener("input", draw);
    draw();
    render(
      el("button", { class: "link", type: "button", onclick: () => showSubject(s) }, "← " + s.title),
      el("h1", {}, `${s.icon || "📘"} ${s.title}: все вопросы`),
      el("p", { class: "subtitle" }, "Правильные ответы выделены зелёным."),
      search, list);
  }

  // ---------- keyboard: 1-6 / A-F choose, Enter / → next ----------
  document.addEventListener("keydown", (e) => {
    if (!session || e.target.tagName === "INPUT") return;
    const item = session.items[session.index];
    const key = e.key.toUpperCase();
    let pos = "123456".indexOf(key);
    if (pos < 0) pos = "ABCDEF".indexOf(key);
    if (pos < 0) pos = "ФИСВУА".indexOf(key); // A-F on Russian layout
    if (pos >= 0 && pos < item.order.length && item.chosen === null) {
      answer(item.order[pos]);
    } else if ((e.key === "Enter" || e.key === "ArrowRight") && item.chosen !== null) {
      e.preventDefault();
      if (session.index === session.items.length - 1) showResult();
      else { session.index++; showQuestion(); }
    } else if (e.key === "ArrowLeft" && session.index > 0) {
      session.index--; showQuestion();
    }
  });

  document.getElementById("homeBtn").addEventListener("click", showHome);
  showHome();
})();
