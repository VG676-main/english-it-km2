var Logic = (function () {
  var FILES = "abcdefgh";

  function xy(sq) {
    return { x: sq.charCodeAt(0) - 97, y: sq.charCodeAt(1) - 49 };
  }

  function name(x, y) {
    return FILES[x] + (y + 1);
  }

  function pieceOn(chess, sq) {
    return chess.get(sq);
  }

  function attacks(chess, from, target) {
    var p = pieceOn(chess, from);
    if (!p || from === target) return false;
    var a = xy(from);
    var b = xy(target);
    var df = b.x - a.x;
    var dr = b.y - a.y;
    if (p.type === "p") {
      var dir = p.color === "w" ? 1 : -1;
      return dr === dir && Math.abs(df) === 1;
    }
    if (p.type === "n") {
      return (Math.abs(df) === 1 && Math.abs(dr) === 2) || (Math.abs(df) === 2 && Math.abs(dr) === 1);
    }
    if (p.type === "k") return Math.max(Math.abs(df), Math.abs(dr)) === 1;
    var diagonal = Math.abs(df) === Math.abs(dr) && df !== 0;
    var straight = df === 0 || dr === 0;
    if (p.type === "b" && !diagonal) return false;
    if (p.type === "r" && !straight) return false;
    if (p.type === "q" && !diagonal && !straight) return false;
    if (p.type !== "b" && p.type !== "r" && p.type !== "q") return false;
    var sx = Math.sign(df);
    var sy = Math.sign(dr);
    var x = a.x + sx;
    var y = a.y + sy;
    while (x !== b.x || y !== b.y) {
      if (pieceOn(chess, name(x, y))) return false;
      x += sx;
      y += sy;
    }
    return true;
  }

  function attackers(chess, target, color) {
    var out = [];
    for (var x = 0; x < 8; x++) {
      for (var y = 0; y < 8; y++) {
        var sq = name(x, y);
        var p = pieceOn(chess, sq);
        if (p && p.color === color && attacks(chess, sq, target)) out.push(sq);
      }
    }
    return out;
  }

  function squares(chess, color) {
    var out = [];
    for (var x = 0; x < 8; x++) {
      for (var y = 0; y < 8; y++) {
        var sq = name(x, y);
        var p = pieceOn(chess, sq);
        if (p && (!color || p.color === color)) out.push({ sq: sq, type: p.type, color: p.color });
      }
    }
    return out;
  }

  function hanging(chess, color) {
    var enemy = color === "w" ? "b" : "w";
    return squares(chess, color).filter(function (p) {
      if (p.type === "k") return false;
      var atk = attackers(chess, p.sq, enemy);
      var def = attackers(chess, p.sq, color);
      return atk.length > 0 && def.length === 0;
    }).map(function (p) {
      return {
        sq: p.sq,
        type: p.type,
        by: attackers(chess, p.sq, enemy)
      };
    });
  }

  var NAME = { p: "пешка", n: "конь", b: "слон", r: "ладья", q: "ферзь", k: "король" };
  var NAME_CAP = { p: "Пешка", n: "Конь", b: "Слон", r: "Ладья", q: "Ферзь", k: "Король" };

  function phrase(type, sq) {
    return NAME[type] + " " + sq;
  }

  function words(move) {
    if (!move) return "";
    if (move.flags.indexOf("k") !== -1) {
      return move.color === "w"
        ? "Короткая рокировка: король на g1, ладья на f1"
        : "Короткая рокировка: король на g8, ладья на f8";
    }
    if (move.flags.indexOf("q") !== -1) {
      return move.color === "w"
        ? "Длинная рокировка: король на c1, ладья на d1"
        : "Длинная рокировка: король на c8, ладья на d8";
    }
    var who = NAME_CAP[move.piece];
    if (move.flags.indexOf("c") !== -1) return who + " с " + move.from + " бьёт на " + move.to;
    return who + " с " + move.from + " на " + move.to;
  }

  function bare(san) {
    return String(san || "").replace(/[+#]/g, "");
  }

  function playAll(setup) {
    var chess = new Chess();
    var last = null;
    for (var i = 0; i < setup.length; i++) {
      var m = chess.move(setup[i]);
      if (!m) throw new Error("Нелегальный ход " + setup[i]);
      last = m;
    }
    return { chess: chess, last: last };
  }

  function fenOf(setup) {
    return playAll(setup).chess.fen();
  }

  function describeHanging(chess, color) {
    var list = hanging(chess, color);
    if (!list.length) return "Ничего твоего не висит.";
    return list.map(function (item) {
      var by = item.by.map(function (sq) {
        var p = pieceOn(chess, sq);
        return phrase(p.type, sq);
      }).join(", ");
      var sentence = phrase(item.type, item.sq) + " без защиты, бьёт " + by;
      return sentence.charAt(0).toUpperCase() + sentence.slice(1);
    }).join(". ");
  }

  function describeLast(chess, last, myColor) {
    if (!last) return "Партия ещё не началась.";
    var mine = squares(chess, myColor).filter(function (p) {
      return attacks(chess, last.to, p.sq);
    });
    if (!mine.length) return words(last) + ". Твои фигуры этот ход не бьёт.";
    return words(last) + ". Под боем: " + mine.map(function (p) { return phrase(p.type, p.sq); }).join(", ") + ".";
  }

  return {
    NAME: NAME,
    words: words,
    bare: bare,
    phrase: phrase,
    attacks: attacks,
    attackers: attackers,
    hanging: hanging,
    playAll: playAll,
    fenOf: fenOf,
    describeHanging: describeHanging,
    describeLast: describeLast,
    squares: squares
  };
})();
