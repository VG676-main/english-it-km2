var createBoard = (function () {
  function svg(type, color) {
    return PIECE_SVG[color][type];
  }

  function posOf(sq, orientation) {
    var file = sq.charCodeAt(0) - 97;
    var rank = Number(sq[1]);
    if (orientation === "w") return { x: file, y: 8 - rank };
    return { x: 7 - file, y: rank - 1 };
  }

  function sqFromPointer(board, clientX, clientY, orientation) {
    var rect = board.getBoundingClientRect();
    var x = (clientX - rect.left) / rect.width;
    var y = (clientY - rect.top) / rect.height;
    if (x < 0 || y < 0 || x >= 1 || y >= 1) return null;
    var file = Math.min(7, Math.floor(x * 8));
    var row = Math.min(7, Math.floor(y * 8));
    if (orientation === "w") return "abcdefgh"[file] + (8 - row);
    return "abcdefgh"[7 - file] + (row + 1);
  }

  return function (el, options) {
    var orientation = options.orientation || "w";
    var interactive = options.interactive !== false;
    var coords = options.coords !== false;
    var root = document.createElement("div");
    root.className = "board" + (options.mini ? " mini" : "");
    root.setAttribute("role", "group");
    var squares = document.createElement("div");
    squares.className = "squares";
    var layer = document.createElement("div");
    layer.className = "pieces";
    root.appendChild(squares);
    root.appendChild(layer);
    el.appendChild(root);

    var fen = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
    var last = null;
    var selected = null;
    var targets = [];
    var hint = null;
    var check = null;
    var drag = null;

    function paintSquares() {
      squares.innerHTML = "";
      var files = "abcdefgh";
      for (var row = 0; row < 8; row++) {
        for (var col = 0; col < 8; col++) {
          var sq = sqFromPointer(root, 0, 0, orientation);
          var file = orientation === "w" ? col : 7 - col;
          var rank = orientation === "w" ? 8 - row : row + 1;
          sq = files[file] + rank;
          var btn = document.createElement("button");
          btn.type = "button";
          btn.className = "sq " + ((file + rank) % 2 === 0 ? "dark" : "light");
          btn.dataset.sq = sq;
          btn.setAttribute("aria-label", sq);
          if (last && (sq === last.from || sq === last.to)) btn.classList.add("last");
          if (selected === sq) btn.classList.add("sel");
          if (hint === sq) btn.classList.add("hint");
          if (check === sq) btn.classList.add("check");
          var mark = targets.find(function (t) { return t.sq === sq; });
          if (mark) {
            var dot = document.createElement("i");
            dot.className = mark.capture ? "cap" : "dot";
            btn.appendChild(dot);
          }
          if (coords) {
            var visualBottom = row === 7;
            var visualLeft = col === 0;
            if (visualBottom) {
              var f = document.createElement("span");
              f.className = "coord file";
              f.textContent = files[file];
              btn.appendChild(f);
            }
            if (visualLeft) {
              var rlab = document.createElement("span");
              rlab.className = "coord rank";
              rlab.textContent = String(rank);
              btn.appendChild(rlab);
            }
          }
          squares.appendChild(btn);
        }
      }
    }

    function readPieces(nextFen) {
      var chess = new Chess(nextFen);
      var map = {};
      "abcdefgh".split("").forEach(function (f) {
        for (var r = 1; r <= 8; r++) {
          var sq = f + r;
          var p = chess.get(sq);
          if (p) map[sq] = p;
        }
      });
      return map;
    }

    function relocate(from, to, map) {
      var mover = layer.querySelector('.pc[data-sq="' + from + '"]');
      var victim = layer.querySelector('.pc[data-sq="' + to + '"]');
      if (!mover || !map[to]) return;
      if (mover.dataset.piece !== map[to].color + map[to].type) return;
      if (victim) victim.remove();
      place(mover, to);
    }

    function paintPieces() {
      var map = readPieces(fen);
      if (last) {
        relocate(last.from, last.to, map);
        if (last.from === "e1" && last.to === "g1") relocate("h1", "f1", map);
        if (last.from === "e1" && last.to === "c1") relocate("a1", "d1", map);
        if (last.from === "e8" && last.to === "g8") relocate("h8", "f8", map);
        if (last.from === "e8" && last.to === "c8") relocate("a8", "d8", map);
      }
      var seen = {};
      layer.querySelectorAll(".pc").forEach(function (node) {
        var sq = node.dataset.sq;
        var p = map[sq];
        if (!p || node.dataset.piece !== p.color + p.type) {
          node.remove();
          return;
        }
        seen[sq] = true;
        place(node, sq);
      });
      Object.keys(map).forEach(function (sq) {
        if (seen[sq]) return;
        var p = map[sq];
        var node = document.createElement("div");
        node.className = "pc " + p.color;
        node.dataset.sq = sq;
        node.dataset.piece = p.color + p.type;
        node.innerHTML = svg(p.type, p.color);
        place(node, sq);
        layer.appendChild(node);
      });
    }

    function place(node, sq) {
      var at = posOf(sq, orientation);
      node.style.setProperty("--x", at.x);
      node.style.setProperty("--y", at.y);
      node.dataset.sq = sq;
    }

    function draw() {
      paintSquares();
      paintPieces();
      var label = options.label || "Шахматная доска";
      root.setAttribute("aria-label", label);
    }

    function onDown(event) {
      if (!interactive || event.button > 0) return;
      var piece = event.target.closest(".pc");
      var squareBtn = event.target.closest(".sq");
      var sq = piece ? piece.dataset.sq : squareBtn && squareBtn.dataset.sq;
      if (!sq) return;
      if (piece && options.canDrag && options.canDrag(sq)) {
        event.preventDefault();
        piece.setPointerCapture(event.pointerId);
        var rect = piece.getBoundingClientRect();
        drag = {
          node: piece,
          sq: sq,
          id: event.pointerId,
          ox: event.clientX - rect.left,
          oy: event.clientY - rect.top
        };
        piece.classList.add("drag");
        if (options.onSelect) options.onSelect(sq);
        return;
      }
      if (options.onSquare) options.onSquare(sq);
    }

    function onMove(event) {
      if (!drag || event.pointerId !== drag.id) return;
      var boardRect = root.getBoundingClientRect();
      var left = event.clientX - drag.ox - boardRect.left;
      var top = event.clientY - drag.oy - boardRect.top;
      drag.node.style.left = left + "px";
      drag.node.style.top = top + "px";
      drag.node.style.setProperty("--x", "0");
      drag.node.style.setProperty("--y", "0");
    }

    function onUp(event) {
      if (!drag || event.pointerId !== drag.id) return;
      var from = drag.sq;
      var node = drag.node;
      var to = sqFromPointer(root, event.clientX, event.clientY, orientation);
      node.classList.remove("drag");
      node.style.left = "";
      node.style.top = "";
      drag = null;
      place(node, from);
      if (to && to !== from && options.onMove) options.onMove(from, to);
      else if (to === from && options.onSelect) options.onSelect(from);
    }

    root.addEventListener("pointerdown", onDown);
    root.addEventListener("pointermove", onMove);
    root.addEventListener("pointerup", onUp);
    root.addEventListener("pointercancel", onUp);

    draw();

    return {
      el: root,
      setFen: function (next) { fen = next; draw(); },
      setOrientation: function (next) { orientation = next; draw(); },
      setLast: function (next) { last = next; paintSquares(); },
      setSelected: function (next) { selected = next; paintSquares(); },
      setTargets: function (next) { targets = next || []; paintSquares(); },
      setHint: function (next) { hint = next; paintSquares(); },
      setCheck: function (next) { check = next; paintSquares(); },
      flash: function (sq) {
        var btn = squares.querySelector('[data-sq="' + sq + '"]');
        if (!btn) return;
        btn.classList.add("flash");
        setTimeout(function () { btn.classList.remove("flash"); }, 420);
      },
      destroy: function () {
        root.removeEventListener("pointerdown", onDown);
        root.removeEventListener("pointermove", onMove);
        root.removeEventListener("pointerup", onUp);
        root.removeEventListener("pointercancel", onUp);
        root.remove();
      }
    };
  };
})();
