(function () {
  var PAGES = ["today", "scheme", "train", "tasks", "habit", "games"];
  var SQUARES = ["e4", "f3", "c4", "d5", "f6", "c6", "e7", "g8", "d3", "f7", "g1", "b8", "e2", "c5"];
  var state = { page: "today", arg: null, session: null };
  var progress = loadProgress();
  var boards = [];
  var timer = null;
  var localActs = {};

  function loadProgress() {
    try {
      var raw = JSON.parse(localStorage.getItem("vg676-school-v1"));
      if (raw && raw.lines) return raw;
    } catch (e) {}
    return { lines: {}, tasks: {}, games: {}, misses: [], sessions: 0 };
  }

  function saveProgress() {
    localStorage.setItem("vg676-school-v1", JSON.stringify(progress));
  }

  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  function byId(list, id) {
    return list.filter(function (item) { return item.id === id; })[0];
  }

  function clearView() {
    boards.forEach(function (b) { b.destroy(); });
    boards = [];
    if (timer) clearTimeout(timer);
    timer = null;
    localActs = {};
  }

  function release(host) {
    if (timer) clearTimeout(timer);
    timer = null;
    boards = boards.filter(function (b) {
      if (host.contains(b.el)) {
        b.destroy();
        return false;
      }
      return true;
    });
  }

  function act(name, fn) { localActs[name] = fn; }

  function go(hash) {
    if ((location.hash || "#today") === "#" + hash) render();
    else location.hash = hash;
  }

  function shuffle(list) {
    var copy = list.slice();
    for (var i = copy.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  function miss(text) {
    progress.misses.unshift({ text: text });
    progress.misses = progress.misses.slice(0, 12);
    saveProgress();
  }

  function lineStats() {
    var clean = SCHOOL.lines.filter(function (line) {
      return progress.lines[line.id] && progress.lines[line.id].clean;
    }).length;
    return { clean: clean, total: SCHOOL.lines.length };
  }

  function taskStats() {
    var ok = SCHOOL.tasks.filter(function (task) {
      return progress.tasks[task.id] && progress.tasks[task.id].ok;
    }).length;
    return { ok: ok, total: SCHOOL.tasks.length };
  }

  function questionsHtml() {
    return "<ol class='questions'>" + SCHOOL.questions.map(function (q, i) {
      return "<li><b>" + (i + 1) + "</b>" + esc(q) + "</li>";
    }).join("") + "</ol>";
  }

  function persistSession() {
    if (!state.session) sessionStorage.removeItem("vg676-session");
    else sessionStorage.setItem("vg676-session", JSON.stringify(state.session));
  }

  function restoreSession() {
    if (state.session) return;
    try { state.session = JSON.parse(sessionStorage.getItem("vg676-session")); } catch (e) {}
  }

  function renderToday(stage) {
    restoreSession();
    if (state.session && state.session.phase !== "done") {
      renderSession(stage);
      return;
    }
    var lines = lineStats();
    var tasks = taskStats();
    var games = SCHOOL.games.filter(function (g) { return progress.games[g.id] && progress.games[g.id].fixed; }).length;
    var misses = progress.misses.slice(0, 3).map(function (m) {
      return "<li>" + esc(m.text) + "</li>";
    }).join("");
    stage.innerHTML =
      "<h2>Сегодня</h2>" +
      "<p class='sub'>Сначала клетки и задачи, потом одна линия схемы, потом одна партия 15+10. Третью партию не начинай.</p>" +
      "<div class='grid stats'>" +
        "<div class='card stat'><b>" + lines.clean + "/" + lines.total + "</b><span>линий без ошибок</span></div>" +
        "<div class='card stat'><b>" + tasks.ok + "/" + tasks.total + "</b><span>задач решено</span></div>" +
        "<div class='card stat'><b>" + games + "/" + SCHOOL.games.length + "</b><span>партий исправлено</span></div>" +
      "</div>" +
      "<div class='grid two'>" +
        "<div class='card'><h3>Занятие</h3><p>Шесть клеток, четыре задачи, одна линия. Около сорока минут, если не торопиться.</p>" +
          "<button class='btn' type='button' data-act='start-session'>" + (state.session ? "Начать заново" : "Начать занятие") + "</button></div>" +
        "<div class='card'><h3>Перед каждым ходом</h3>" + questionsHtml() + "</div>" +
      "</div>" +
      (misses ? "<div class='card' style='margin-top:14px'><h3>Последние промахи</h3><ul class='misses'>" + misses + "</ul></div>" : "") +
      "<p class='sub' style='margin-top:16px'>Прогресс хранится в этом браузере. " +
      "<button class='btn ghost small' type='button' data-act='reset-progress'>Сбросить</button></p>";
    act("start-session", startSession);
    act("reset-progress", function () {
      progress = { lines: {}, tasks: {}, games: {}, misses: [], sessions: 0 };
      saveProgress();
      state.session = null;
      persistSession();
      render();
    });
  }

  function startSession() {
    var pool = ["fork", "take-knight", "save-bishop", "scholar", "queen-nc3", "not-f6", "mate-rook", "mate-queen"];
    var ids = [];
    if (!progress.tasks["not-f6"] || !progress.tasks["not-f6"].ok) ids.push("not-f6");
    if (ids.indexOf("mate-rook") === -1 && ids.indexOf("mate-queen") === -1) {
      ids.push(Math.random() < 0.5 ? "mate-rook" : "mate-queen");
    }
    shuffle(pool).forEach(function (id) {
      if (ids.length < 4 && ids.indexOf(id) === -1) ids.push(id);
    });
    var open = SCHOOL.lines.filter(function (line) {
      return !(progress.lines[line.id] && progress.lines[line.id].clean);
    });
    if (!open.length) open = SCHOOL.lines.slice();
    state.session = {
      phase: "notation",
      notationOk: 0,
      target: SQUARES[Math.floor(Math.random() * SQUARES.length)],
      taskIds: ids,
      taskIndex: 0,
      lineId: open[Math.floor(Math.random() * open.length)].id
    };
    persistSession();
    render();
  }

  function renderSession(stage) {
    var session = state.session;
    var phaseIndex = { notation: 1, task: 2, line: 3, check: 4 }[session.phase] || 4;
    stage.innerHTML =
      "<div class='progress-top'><span>Занятие</span><span>" + phaseIndex + " из 4</span></div>" +
      "<div class='rail'><i style='width:" + (phaseIndex / 4 * 100) + "%'></i></div>" +
      "<div id='play'></div>" +
      "<p style='margin-top:12px'><button class='btn ghost small' type='button' data-act='leave-session'>Выйти</button></p>";
    var play = stage.querySelector("#play");
    act("leave-session", function () {
      state.session = null;
      persistSession();
      render();
    });
    if (session.phase === "notation") mountNotation(play);
    else if (session.phase === "task") {
      mountTask(play, byId(SCHOOL.tasks, session.taskIds[session.taskIndex]), {
        onSolved: function () {
          session.taskIndex += 1;
          if (session.taskIndex >= session.taskIds.length) session.phase = "line";
          persistSession();
          render();
        }
      });
    } else if (session.phase === "line") {
      mountLine(play, byId(SCHOOL.lines, session.lineId), {
        onDone: function () {
          session.phase = "check";
          progress.sessions += 1;
          saveProgress();
          persistSession();
          render();
        }
      });
    } else mountChecklist(play);
  }

  function mountNotation(host) {
    release(host);
    var session = state.session;
    host.innerHTML =
      "<h2>Клетка " + esc(session.target) + "</h2>" +
      "<p class='sub'>Нажми её на доске. Столбцы a–h слева направо, ряды снизу вверх. Сдано " + session.notationOk + " из 6.</p>" +
      "<div class='train'><div class='board-col'><div class='slot'></div><p class='turn-note' id='note'></p></div>" +
      "<div class='side'><p>Буква в записи хода — это фигура. Клетка пишется всегда: столбец и ряд, как f3.</p>" +
      "<ul class='letters'><li><b>N</b> конь</li><li><b>B</b> слон</li><li><b>R</b> ладья</li><li><b>Q</b> ферзь</li><li><b>K</b> король</li><li><b>O-O</b> рокировка</li></ul></div></div>";
    var board = createBoard(host.querySelector(".slot"), {
      interactive: true,
      onSquare: function (sq) {
        var note = host.querySelector("#note");
        if (sq === session.target) {
          session.notationOk += 1;
          if (session.notationOk >= 6) {
            session.phase = "task";
            persistSession();
            render();
            return;
          }
          var next = session.target;
          while (next === session.target) next = SQUARES[Math.floor(Math.random() * SQUARES.length)];
          session.target = next;
          persistSession();
          render();
        } else {
          note.textContent = "Это " + sq + ". Нужна " + session.target + ".";
          board.flash(sq);
        }
      }
    });
    boards.push(board);
  }

  function mountChecklist(host) {
    host.innerHTML =
      "<h2>Теперь одна партия</h2>" +
      "<ol class='check-list'>" +
        "<li>Рейтинговая, контроль 15+10. Не 10+0.</li>" +
        "<li>Перед своим ходом три вопроса. Если что-то бьётся, думай двадцать секунд.</li>" +
        "<li>Ход из схемы, когда соперник играет обычно, занимай десять секунд.</li>" +
        "<li>Ниже одной минуты смотри только шахи, взятия и свои висящие фигуры.</li>" +
        "<li>После партии найди первый ход, где отдал фигуру или пропустил шах. Потом включи анализ.</li>" +
      "</ol>" + questionsHtml() +
      "<div class='row'>" +
        "<a class='btn' href='https://lichess.org/?time=15&amp;increment=10'>Открыть Lichess 15+10</a>" +
        "<button class='btn ghost' type='button' data-act='finish-session'>Занятие закончено</button>" +
      "</div>";
    act("finish-session", function () {
      state.session = null;
      persistSession();
      render();
    });
  }

  function renderScheme(stage) {
    var letters = "<ul class='letters'>" +
      "<li><b>e4</b> пешка на e4</li><li><b>N</b> конь</li><li><b>B</b> слон</li><li><b>R</b> ладья</li>" +
      "<li><b>Q</b> ферзь</li><li><b>K</b> король</li><li><b>x</b> взятие</li><li><b>O-O</b> короткая рокировка</li></ul>";
    var banned = "<ul class='banned'>" + SCHOOL.banned.map(function (item) {
      return "<li><b>" + esc(item.move) + ".</b> " + esc(item.text) + "</li>";
    }).join("") + "</ul>";
    stage.innerHTML =
      "<h2>Схема</h2>" +
      "<p class='sub'>Одно и то же развитие. Белые всегда начинают с e4. Чёрные против e4 держат центр пешкой e5, против всего остального пешкой d5. Староиндийскую не учим: слон на g7 упирается в чужой центр, а своя атака начинается слишком поздно.</p>" +
      letters +
      "<div class='card'><h3>Эти ходы пока не играть</h3>" + banned + "</div>" +
      "<div class='group-title'>Белые</div><div class='grid' id='white-lines'></div>" +
      "<div class='group-title'>Чёрные</div><div class='grid' id='black-lines'></div>";
    fillLines(stage.querySelector("#white-lines"), "w");
    fillLines(stage.querySelector("#black-lines"), "b");
    act("open-line", function (btn) { go("train/" + btn.dataset.id); });
  }

  function fillLines(host, side) {
    host.innerHTML = SCHOOL.lines.filter(function (line) { return line.side === side; }).map(function (line) {
      var clean = progress.lines[line.id] && progress.lines[line.id].clean;
      return "<article class='card line-card'><div class='mini-slot' data-mini='" + line.id + "'></div><div>" +
        "<h3>" + esc(line.title) + "</h3><p>" + esc(line.blurb) + "</p>" +
        "<button class='btn small' type='button' data-act='open-line' data-id='" + line.id + "'>Учить на доске</button> " +
        (clean ? "<span class='done-mark'>сдано без ошибок</span>" : "") +
        "</div></article>";
    }).join("");
    host.querySelectorAll("[data-mini]").forEach(function (slot) {
      var line = byId(SCHOOL.lines, slot.dataset.mini);
      var played = Logic.playAll(line.moves.map(function (m) { return m.san; }));
      var board = createBoard(slot, { mini: true, interactive: false, orientation: line.side });
      var last = played.last;
      board.setLast(last ? { from: last.from, to: last.to } : null);
      board.setFen(played.chess.fen());
      boards.push(board);
    });
  }

  function renderTrain(stage) {
    if (!state.arg) {
      stage.innerHTML = "<h2>Тренер</h2><p class='sub'>Выбери линию. Ходы соперника доска делает сама. Твои ходы нужно найти. Подсказка показывает ход, но линия тогда не считается чистой.</p><div class='grid' id='pick'></div>";
      stage.querySelector("#pick").innerHTML = SCHOOL.lines.map(function (line) {
        var mark = progress.lines[line.id] && progress.lines[line.id].clean ? "без ошибок" : line.when;
        return "<button class='list-btn' type='button' data-act='open-line' data-id='" + line.id + "'><span><strong>" +
          esc(line.title) + "</strong><span>" + esc(line.when) + "</span></span><em class='tag'>" + esc(mark) + "</em></button>";
      }).join("");
      act("open-line", function (btn) { go("train/" + btn.dataset.id); });
      return;
    }
    var line = byId(SCHOOL.lines, state.arg);
    if (!line) { stage.innerHTML = "<p>Такой линии нет.</p>"; return; }
    mountLine(stage, line, {
      onDone: function () { go("train"); }
    });
  }

  function mountLine(host, line, hooks) {
    release(host);
    var chess = new Chess();
    var ply = 0;
    var log = [];
    var mistakes = 0;
    var peeked = false;
    var locked = false;
    var busy = false;
    var showBook = false;
    var selected = null;
    var stableLast = null;
    var viewLast = null;
    var feedback = null;
    var beforeFen = chess.fen();
    host.innerHTML = "<div class='train'><div class='board-col'><div class='slot'></div><p class='turn-note'></p></div><div class='side'></div></div>";
    var board = createBoard(host.querySelector(".slot"), {
      orientation: line.side,
      canDrag: function (sq) {
        if (locked || busy) return false;
        var step = line.moves[ply];
        if (!step || !step.user) return false;
        var piece = chess.get(sq);
        return piece && piece.color === line.side && chess.turn() === line.side;
      },
      onSelect: function (sq) { choose(sq); },
      onSquare: function (sq) {
        var piece = chess.get(sq);
        if (piece && piece.color === line.side && chess.turn() === line.side) { choose(sq); return; }
        if (selected) tryMove(selected, sq);
      },
      onMove: tryMove
    });
    boards.push(board);

    function expected() { return line.moves[ply]; }

    function choose(sq) {
      selected = sq;
      board.setSelected(sq);
      board.setTargets(chess.moves({ square: sq, verbose: true }).map(function (m) {
        return { sq: m.to, capture: m.flags.indexOf("c") !== -1 };
      }));
    }

    function paint() {
      board.setOrientation(line.side);
      board.setLast(viewLast);
      board.setFen(chess.fen());
      board.setSelected(selected);
      var targets = [];
      if (selected && !locked) {
        targets = chess.moves({ square: selected, verbose: true }).map(function (m) {
          return { sq: m.to, capture: m.flags.indexOf("c") !== -1 };
        });
      }
      board.setTargets(targets);
      var check = null;
      if (chess.in_check()) {
        var king = Logic.squares(chess, chess.turn()).filter(function (p) { return p.type === "k"; })[0];
        check = king && king.sq;
      }
      board.setCheck(check);
      var note = host.querySelector(".turn-note");
      note.textContent = line.side === "b" ? "Ты играешь чёрными. Доска перевёрнута, имена клеток те же." : "Ты играешь белыми.";
      var side = host.querySelector(".side");
      var done = ply >= line.moves.length;
      var step = expected();
      var rows = "";
      for (var i = 0; i < line.moves.length; i += 2) {
        var w = line.moves[i];
        var b = line.moves[i + 1];
        rows += "<div class='move-row'><span class='num'>" + (i / 2 + 1) + "</span>" +
          cell(w, i) + cell(b, i + 1) + "</div>";
      }
      side.innerHTML =
        "<p class='kicker'>" + esc(line.when) + "</p>" +
        "<h2 class='say'>" + esc(done ? "Линия сыграна" : (step && step.user ? "Твой ход" : "Ход соперника")) + "</h2>" +
        (feedback ? "<div class='note " + feedback.kind + "'>" + esc(feedback.text) + "</div>" : "") +
        "<ol class='log'>" + log.map(function (item) {
          return "<li class='" + (item.good ? "w" : "") + "'><b>" + esc(item.words) + ".</b> " + esc(item.say) + "</li>";
        }).join("") + "</ol>" +
        "<div class='moves'>" + rows + "</div>" +
        "<div class='row'>" +
          (locked ? "<button class='btn' type='button' data-act='retry'>Вернуть ход</button>" : "") +
          (!done && step && step.user && !locked ? "<button class='btn ghost' type='button' data-act='hint'>Подсказать</button>" : "") +
          "<button class='btn ghost' type='button' data-act='book'>" + (showBook ? "Скрыть схему" : "Показать схему") + "</button>" +
          (done ? "<button class='btn' type='button' data-act='line-done'>Дальше</button>" : "<button class='btn ghost' type='button' data-act='restart'>Заново</button>") +
        "</div>";
      act("retry", function () {
        chess.load(beforeFen);
        locked = false;
        selected = null;
        viewLast = stableLast;
        feedback = null;
        paint();
      });
      act("hint", function () {
        if (!expected()) return;
        peeked = true;
        var copy = new Chess(chess.fen());
        var m = copy.move(expected().san);
        board.setHint(m.to);
        feedback = { kind: "info", text: Logic.words(m) + ". " + expected().say };
        paint();
        board.setHint(m.to);
      });
      act("book", function () { showBook = !showBook; peeked = true; paint(); });
      act("restart", function () { mountLine(host, line, hooks); });
      act("line-done", function () {
        var prev = progress.lines[line.id] || {};
        var clean = mistakes === 0 && !peeked;
        progress.lines[line.id] = { tries: (prev.tries || 0) + 1, clean: clean || !!prev.clean, last: Date.now() };
        saveProgress();
        hooks.onDone(clean);
      });
    }

    function cell(step, index) {
      if (!step) return "<span></span>";
      var shown = index < ply || showBook || !step.user;
      var cls = index === ply ? "now" : "";
      return "<span class='" + cls + "'>" + (shown ? esc(step.san) : "·") + "</span>";
    }

    function tryMove(from, to) {
      var step = expected();
      if (!step || !step.user || locked || busy) return;
      beforeFen = chess.fen();
      var m = chess.move({ from: from, to: to, promotion: "q" });
      if (!m) { board.flash(from); return; }
      viewLast = { from: m.from, to: m.to };
      selected = null;
      if (Logic.bare(m.san) === Logic.bare(step.san)) {
        log.push({ words: Logic.words(m), say: step.say, good: true });
        stableLast = viewLast;
        ply += 1;
        feedback = { kind: "good", text: step.say };
        paint();
        timer = setTimeout(pump, 420);
        return;
      }
      locked = true;
      mistakes += 1;
      var trap = step.traps && step.traps[Logic.bare(m.san)];
      var hung = Logic.describeHanging(chess, line.side);
      var copy = new Chess(beforeFen);
      var right = copy.move(step.san);
      var text = trap || ("Нужно иначе: " + Logic.words(right) + ".");
      if (!trap && hung.indexOf("Ничего") !== 0) text = hung + ". " + text;
      feedback = { kind: "bad", text: text };
      miss(line.title + ": " + Logic.bare(m.san) + " вместо " + step.san);
      paint();
    }

    function pump() {
      if (ply >= line.moves.length) { feedback = { kind: "good", text: mistakes === 0 && !peeked ? "Без ошибок и без подсказки." : "Линия доиграна. Чтобы зачесть её чистой, пройди ещё раз без подсказок." }; paint(); return; }
      var step = line.moves[ply];
      if (step.user) { busy = false; paint(); return; }
      busy = true;
      timer = setTimeout(function () {
        var m = chess.move(step.san);
        log.push({ words: Logic.words(m), say: step.say, good: false });
        stableLast = { from: m.from, to: m.to };
        viewLast = stableLast;
        ply += 1;
        feedback = { kind: "info", text: step.say };
        busy = false;
        pump();
      }, 380);
    }

    pump();
  }

  function renderTasks(stage) {
    if (!state.arg) {
      stage.innerHTML = "<h2>Задачи</h2><p class='sub'>Мат в один ход, висящая фигура и ходы, на которых у тебя обычно ломается партия.</p><div class='grid' id='pick'></div>";
      stage.querySelector("#pick").innerHTML = SCHOOL.tasks.map(function (task) {
        var mark = progress.tasks[task.id] && progress.tasks[task.id].ok ? "решено" : (progress.tasks[task.id] && progress.tasks[task.id].bad ? "была ошибка" : "новое");
        return "<button class='list-btn' type='button' data-act='open-task' data-id='" + task.id + "'><span><strong>" +
          esc(task.title) + "</strong><span>" + esc(task.prompt) + "</span></span><em class='tag'>" + mark + "</em></button>";
      }).join("");
      act("open-task", function (btn) { go("tasks/" + btn.dataset.id); });
      return;
    }
    var task = byId(SCHOOL.tasks, state.arg);
    if (!task) { stage.innerHTML = "<p>Такой задачи нет.</p>"; return; }
    mountTask(stage, task, { onSolved: function () { go("tasks"); } });
  }

  function mountTask(host, task, hooks) {
    release(host);
    var setup = task.setup || [];
    var fen = task.fen || Logic.fenOf(setup);
    var chess = new Chess(fen);
    var last = null;
    if (setup.length) {
      var played = Logic.playAll(setup);
      last = played.last ? { from: played.last.from, to: played.last.to } : null;
    }
    var solved = false;
    var feedback = null;
    var selected = null;
    host.innerHTML = "<div class='train'><div class='board-col'><div class='slot'></div><p class='turn-note'></p></div><div class='side'></div></div>";
    var board = createBoard(host.querySelector(".slot"), {
      orientation: task.orientation,
      canDrag: function (sq) {
        if (solved || task.goal === "click") return false;
        var piece = chess.get(sq);
        return piece && piece.color === chess.turn();
      },
      onSelect: function (sq) { choose(sq); },
      onSquare: function (sq) {
        if (task.goal === "click") return answerClick(sq);
        var piece = chess.get(sq);
        if (piece && piece.color === chess.turn()) { choose(sq); return; }
        if (selected) answerMove(selected, sq);
      },
      onMove: function (from, to) { answerMove(from, to); }
    });
    boards.push(board);

    function choose(sq) {
      selected = sq;
      board.setSelected(sq);
      board.setTargets(chess.moves({ square: sq, verbose: true }).map(function (m) {
        return { sq: m.to, capture: m.flags.indexOf("c") !== -1 };
      }));
    }

    function paint() {
      board.setOrientation(task.orientation);
      board.setLast(last);
      board.setFen(chess.fen());
      board.setSelected(selected);
      board.setTargets(selected ? chess.moves({ square: selected, verbose: true }).map(function (m) {
        return { sq: m.to, capture: m.flags.indexOf("c") !== -1 };
      }) : []);
      var note = host.querySelector(".turn-note");
      note.textContent = task.orientation === "b" ? "Чёрные снизу. Имена клеток те же." : "Белые снизу.";
      host.querySelector(".side").innerHTML =
        "<p class='kicker'>Задача</p><h2 class='say'>" + esc(task.title) + "</h2>" +
        "<p>" + esc(task.prompt) + "</p>" +
        (feedback ? "<div class='note " + feedback.kind + "'>" + esc(feedback.text) + "</div>" : "") +
        "<div class='row'>" +
          (solved ? "<button class='btn' type='button' data-act='task-next'>Дальше</button>" : "<button class='btn ghost' type='button' data-act='task-retry'>Заново</button>") +
        "</div>";
      act("task-retry", function () { mountTask(host, task, hooks); });
      act("task-next", function () { hooks.onSolved(); });
    }

    function succeed(text) {
      solved = true;
      progress.tasks[task.id] = progress.tasks[task.id] || { ok: false, bad: 0 };
      progress.tasks[task.id].ok = true;
      saveProgress();
      feedback = { kind: "good", text: text || task.explain };
      paint();
    }

    function fail(text) {
      progress.tasks[task.id] = progress.tasks[task.id] || { ok: false, bad: 0 };
      if (!progress.tasks[task.id].ok) progress.tasks[task.id].bad += 1;
      saveProgress();
      miss(task.title + ": " + text);
      feedback = { kind: "bad", text: text };
      paint();
    }

    function answerClick(sq) {
      if (solved) return;
      if (task.squares.indexOf(sq) !== -1) succeed(task.explain);
      else {
        board.flash(sq);
        fail("Это " + sq + ". " + task.explain);
      }
    }

    function answerMove(from, to) {
      if (solved) return;
      var before = chess.fen();
      var m = chess.move({ from: from, to: to, promotion: "q" });
      if (!m) return;
      last = { from: m.from, to: m.to };
      var san = Logic.bare(m.san);
      var good = false;
      if (task.goal === "mate") good = chess.in_checkmate();
      else good = (task.accept || []).some(function (a) { return Logic.bare(a) === san; });
      if (good) {
        var extra = task.best && Logic.bare(task.best) !== san ? " " + task.bestNote : "";
        succeed(task.explain + extra);
        return;
      }
      var trap = task.traps && task.traps[san];
      var why = trap || (task.goal === "mate" ? "Мата нет. " + task.explain : "Не тот ход. " + task.explain);
      chess.load(before);
      last = setup.length ? (function () {
        var p = Logic.playAll(setup).last;
        return p ? { from: p.from, to: p.to } : null;
      })() : null;
      fail(why);
    }

    paint();
  }

  function renderHabit(stage) {
    if (!state.arg) {
      stage.innerHTML = "<h2>Привычка</h2><p class='sub'>Сначала посмотри, что бьёт последний ход и что висит. Потом ходи. Доска скажет, не отдал ли ты фигуру.</p>" +
        questionsHtml() + "<div class='grid' id='pick'></div>";
      stage.querySelector("#pick").innerHTML = SCHOOL.habits.map(function (item) {
        return "<button class='list-btn' type='button' data-act='open-habit' data-id='" + item.id + "'><strong>" + esc(item.title) + "</strong></button>";
      }).join("");
      act("open-habit", function (btn) { go("habit/" + btn.dataset.id); });
      return;
    }
    var habit = byId(SCHOOL.habits, state.arg);
    if (!habit) { stage.innerHTML = "<p>Нет такой позиции.</p>"; return; }
    mountHabit(stage, habit);
  }

  function mountHabit(host, habit) {
    release(host);
    var played = Logic.playAll(habit.setup);
    var startFen = played.chess.fen();
    var chess = new Chess(startFen);
    var last = played.last ? { from: played.last.from, to: played.last.to } : null;
    var revealed = false;
    var after = null;
    host.innerHTML = "<div class='train'><div class='board-col'><div class='slot'></div><p class='turn-note'></p></div><div class='side'></div></div>";
    var board = createBoard(host.querySelector(".slot"), {
      orientation: chess.turn(),
      canDrag: function (sq) {
        var piece = chess.get(sq);
        return piece && piece.color === chess.turn() && chess.fen() === startFen;
      },
      onSquare: function (sq) {
        if (!selected) return;
        if (sq !== selected) tryMove(selected, sq);
      },
      onSelect: function (sq) { selected = sq; showTargets(); },
      onMove: tryMove
    });
    var selected = null;
    boards.push(board);

    function showTargets() {
      board.setSelected(selected);
      board.setTargets(selected ? chess.moves({ square: selected, verbose: true }).map(function (m) {
        return { sq: m.to, capture: m.flags.indexOf("c") !== -1 };
      }) : []);
    }

    function paint() {
      var sideToMove = new Chess(startFen).turn();
      board.setOrientation(sideToMove);
      board.setLast(last);
      board.setFen(chess.fen());
      showTargets();
      host.querySelector(".turn-note").textContent = sideToMove === "b" ? "Чёрные снизу." : "Белые снизу.";
      var pre = revealed ? Logic.describeLast(new Chess(startFen), played.last, sideToMove) + " " + Logic.describeHanging(new Chess(startFen), sideToMove) : "Сначала ответь себе на три вопроса.";
      host.querySelector(".side").innerHTML =
        "<p class='kicker'>" + esc(habit.title) + "</p>" +
        questionsHtml() +
        "<div class='note'>" + esc(pre) + "</div>" +
        (after ? "<div class='note " + after.kind + "'>" + esc(after.text) + "</div>" : "") +
        "<div class='row'>" +
          "<button class='btn ghost' type='button' data-act='reveal'>Сверить до хода</button>" +
          "<button class='btn ghost' type='button' data-act='habit-reset'>Заново</button>" +
          "<button class='btn ghost' type='button' data-act='habit-next'>Другая</button>" +
        "</div>";
      act("reveal", function () { revealed = true; paint(); });
      act("habit-reset", function () { mountHabit(host, habit); });
      act("habit-next", function () {
        var i = SCHOOL.habits.indexOf(habit);
        var next = SCHOOL.habits[(i + 1) % SCHOOL.habits.length];
        go("habit/" + next.id);
      });
    }

    function tryMove(from, to) {
      if (chess.fen() !== startFen) return;
      var m = chess.move({ from: from, to: to, promotion: "q" });
      if (!m) return;
      last = { from: m.from, to: m.to };
      selected = null;
      var me = m.color;
      var book = Logic.bare(m.san) === Logic.bare(habit.book);
      var hung = Logic.hanging(chess, me);
      var text = Logic.words(m) + ". ";
      if (hung.length) {
        text += "После хода висит: " + hung.map(function (item) { return Logic.phrase(item.type, item.sq); }).join(", ") + ".";
      } else text += "Свои фигуры без защиты не висят.";
      if (book) text += " " + habit.bookSay;
      else text += " Ход схемы здесь: " + habit.book + ". " + habit.bookSay;
      after = { kind: hung.length ? "bad" : (book ? "good" : "info"), text: text };
      if (hung.length) miss(habit.title + ": после " + Logic.bare(m.san) + " что-то висит");
      revealed = true;
      paint();
    }

    paint();
  }

  function renderGames(stage) {
    if (!state.arg) {
      stage.innerHTML = "<h2>Мои партии</h2><p class='sub'>Место, где партия отошла от схемы. Нужно сыграть ход, который стоило сделать тогда.</p><div class='grid' id='pick'></div>";
      stage.querySelector("#pick").innerHTML = SCHOOL.games.map(function (game) {
        var fixed = progress.games[game.id] && progress.games[game.id].fixed;
        return "<button class='list-btn' type='button' data-act='open-game' data-id='" + game.id + "'><span><strong>" +
          esc(game.opp) + " · " + esc(game.date) + "</strong><span>" + esc(game.story) + "</span></span><em class='tag'>" +
          (fixed ? "исправлено" : esc(game.result)) + "</em></button>";
      }).join("");
      act("open-game", function (btn) { go("games/" + btn.dataset.id); });
      return;
    }
    var game = byId(SCHOOL.games, state.arg);
    if (!game) { stage.innerHTML = "<p>Нет такой партии.</p>"; return; }
    mountGame(stage, game);
  }

  function mountGame(host, game) {
    release(host);
    var played = Logic.playAll(game.moves.slice(0, game.stop));
    var startFen = played.chess.fen();
    var chess = new Chess(startFen);
    var last = played.last ? { from: played.last.from, to: played.last.to } : null;
    var solved = false;
    var feedback = null;
    var selected = null;
    host.innerHTML = "<div class='train'><div class='board-col'><div class='slot'></div><p class='turn-note'></p></div><div class='side'></div></div>";
    var board = createBoard(host.querySelector(".slot"), {
      orientation: game.color,
      canDrag: function (sq) {
        if (solved) return false;
        var piece = chess.get(sq);
        return piece && piece.color === game.color && chess.turn() === game.color;
      },
      onSelect: function (sq) { choose(sq); },
      onSquare: function (sq) {
        var piece = chess.get(sq);
        if (piece && piece.color === game.color && chess.turn() === game.color) { choose(sq); return; }
        if (selected) playUser(selected, sq);
      },
      onMove: function (from, to) { playUser(from, to); }
    });
    boards.push(board);

    function choose(sq) {
      selected = sq;
      board.setSelected(sq);
      board.setTargets(chess.moves({ square: sq, verbose: true }).map(function (m) {
        return { sq: m.to, capture: m.flags.indexOf("c") !== -1 };
      }));
    }

    function playUser(from, to) {
      if (solved) return;
      var m = chess.move({ from: from, to: to, promotion: "q" });
      if (!m) return;
      selected = null;
      last = { from: m.from, to: m.to };
      if (game.better.some(function (san) { return Logic.bare(san) === Logic.bare(m.san); })) {
        solved = true;
        progress.games[game.id] = { fixed: true };
        saveProgress();
        feedback = { kind: "good", text: game.after };
      } else {
        chess.load(startFen);
        last = played.last ? { from: played.last.from, to: played.last.to } : null;
        feedback = { kind: "bad", text: "В партии было " + game.moves[game.stop] + ". Схема играет иначе: " + game.better[0] + "." };
        miss(game.opp + ": снова не " + game.better[0]);
      }
      paint();
    }
    function paint() {
      board.setOrientation(game.color);
      board.setLast(last);
      board.setFen(chess.fen());
      host.querySelector(".turn-note").textContent = game.color === "b" ? "Ты чёрными, доска перевёрнута." : "Ты белыми.";
      host.querySelector(".side").innerHTML =
        "<p class='kicker'>" + esc(game.opp) + " · " + esc(game.date) + " · " + esc(game.result) + "</p>" +
        "<h2 class='say'>Найди ход схемы</h2><p>" + esc(game.story) + "</p>" +
        (feedback ? "<div class='note " + feedback.kind + "'>" + esc(feedback.text) + "</div>" : "") +
        "<div class='row'><button class='btn ghost' type='button' data-act='game-back'>К списку</button>" +
        (solved ? "" : "<button class='btn ghost' type='button' data-act='game-retry'>Заново</button>") + "</div>";
      act("game-back", function () { go("games"); });
      act("game-retry", function () { mountGame(host, game); });
    }
    paint();
  }

  function render() {
    clearView();
    var raw = (location.hash || "#today").slice(1);
    var parts = raw.split("/");
    state.page = PAGES.indexOf(parts[0]) === -1 ? "today" : parts[0];
    state.arg = parts[1] || null;
    document.querySelectorAll("[data-nav]").forEach(function (btn) {
      btn.classList.toggle("on", btn.dataset.nav === state.page);
    });
    var stage = document.getElementById("stage");
    if (state.page === "today") renderToday(stage);
    else if (state.page === "scheme") renderScheme(stage);
    else if (state.page === "train") renderTrain(stage);
    else if (state.page === "tasks") renderTasks(stage);
    else if (state.page === "habit") renderHabit(stage);
    else renderGames(stage);
    stage.focus && stage.setAttribute("tabindex", "-1");
  }

  document.body.addEventListener("click", function (e) {
    var nav = e.target.closest("[data-nav]");
    if (nav) { go(nav.dataset.nav); return; }
    var button = e.target.closest("[data-act]");
    if (!button) return;
    var name = button.dataset.act;
    if (localActs[name]) localActs[name](button);
  });

  window.addEventListener("hashchange", render);
  render();
})();
