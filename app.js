(() => {
  const positions = {
    6: ["UTG", "MP", "CO", "BTN", "SB", "BB"],
    7: ["UTG", "LJ", "HJ", "CO", "BTN", "SB", "BB"],
    8: ["UTG", "U1", "LJ", "HJ", "CO", "BTN", "SB", "BB"],
    9: ["UTG", "U1", "U2", "LJ", "HJ", "CO", "BTN", "SB", "BB"],
    10: ["UTG", "U1", "U2", "U3", "LJ", "HJ", "CO", "BTN", "SB", "BB"],
  };
  const colors = {
    bg: "#0d1512",
    panel: "#141f1b",
    felt: "#0f2a20",
    feltEdge: "#1d3b30",
    line: "#24312b",
    text: "#e7efe9",
    dim: "#7f948b",
    raise: "#e0a53b",
    call: "#3f9c6d",
    aggro: "#cf4a45",
    jam: "#e2632c",
    fold: "#182420",
    gold: "#e0a53b",
    tierW: "#5a9bd4",
  };
  const deepSpots = ["open", "vsopen", "vs3bet", "vs4bet"],
    shortSpots = ["jam", "jamcall"],
    labels = {
      open: "오픈",
      vsopen: "vs 오픈",
      vs3bet: "vs 3벳",
      vs4bet: "vs 4벳",
      jam: "잼",
      jamcall: "잼 콜",
    };
  const APP_VERSION = "10",
    DATA_VERSION = "1";
  const { createElement: el, useState } = React;
  function combos(hand) {
    return hand.length === 2 ? 6 : hand.endsWith("s") ? 4 : 12;
  }
  function stats(hands) {
    const total = [...hands].reduce((sum, hand) => sum + combos(hand), 0);
    return {
      total,
      hands: hands.size,
      pct: (total / 1326) * 100,
    };
  }
  function lookup(data, players, spot, pos, vs, bb, ante) {
    const key = [players, spot, pos, vs].filter(Boolean).join("/");
    const series = data.series[data.rows[key][Number(ante)]];
    let step = series[0];
    for (const change of series) {
      if (change[0] > bb) break;
      step = change;
    }
    return step
      .slice(1)
      .map((id) => new Set(data.sets[id].map((index) => data.hands[index])));
  }

  // 기존 vs 3벳 겹쳐보기 전용. 기준 판정은 조회표의 집합을 그대로 쓴다.
  const displayOrder =
    "AA KK QQ JJ TT 99 88 AKs 77 AQs AJs AKo ATs AQo AJo KQs 66 A9s ATo KJs KTs A8s KQo A7s A9o KJo 55 A6s K9s QJs A5s A8o KTo QTs A4s A7o A3s K8s QJo K9o A5o A6o Q9s JTs K7s QTo A2s 44 A4o K6s Q8s K5s K8o A3o J9s JTo K7o Q9o A2o K4s Q7s K3s J8s K6o T9s 33 Q6s Q8o J9o K5o K2s Q5s T8s J7s K4o Q4s J8o Q7o T9o K3o Q3s Q6o T7s 98s J6s K2o Q5o 22 J5s Q2s J7o T8o Q4o J4s 97s T6s Q3o 98o J3s T7o 87s J6o 96s J2s Q2o T5s J5o T4s 97o 86s J4o T6o T3s 95s J3o 76s T2s 87o 96o 85s J2o T5o 75s 94s T4o 86o 93s 65s 95o 84s T3o 92s 76o 74s T2o 54s 85o 64s 83s 94o 75o 82s 73s 93o 65o 53s 63s 84o 92o 43s 74o 64o 72s 54o 52s 62s 83o 42s 82o 73o 53o 63o 32s 43o 72o 52o 62o 42o 32o".split(
      " ",
    );
  function overlay(raises, calls) {
    const gto = new Set([...raises, ...calls]);
    const tightCalls = new Set(calls);
    for (const hand of ["AKs", "AKo"])
      if (raises.has(hand)) tightCalls.add(hand);
    for (const hand of ["A5s", "A4s", "A3s", "A2s"]) tightCalls.delete(hand);
    let remove = stats(tightCalls).total * 0.45;
    for (const hand of [...displayOrder].reverse()) {
      if (remove <= 0) break;
      if (tightCalls.delete(hand)) remove -= combos(hand);
    }
    const tight = new Set([
      ...tightCalls,
      ...["AA", "KK"].filter((hand) => raises.has(hand)),
    ]);
    const wide = new Set([...gto, "QQ", "AQs", "AJs"]);
    let add = 1326 * 0.16;
    for (const hand of displayOrder) {
      if (add <= 0) break;
      if (!wide.has(hand)) {
        wide.add(hand);
        add -= combos(hand);
      }
    }
    return {
      kind: 3,
      tight,
      gto,
      wide,
      tightStats: stats(tight),
      gtoStats: stats(gto),
      wideStats: stats(wide),
    };
  }
  function describe(spot, [primary, secondary]) {
    if (spot === "vs3bet") return overlay(primary, secondary);
    const [primaryLabel, primaryColor] = {
      open: ["레이즈", colors.raise],
      vsopen: ["3벳", colors.aggro],
      vs4bet: ["5벳잼", colors.jam],
      jam: ["잼(올인)", colors.jam],
      jamcall: ["콜", colors.call],
    }[spot];
    return {
      kind: secondary ? 2 : 1,
      primary,
      primaryLabel,
      primaryColor,
      secondary,
      secondaryLabel: "콜",
      secondaryColor: colors.call,
      summary: stats(new Set([...primary, ...(secondary || [])])),
      sub: secondary && stats(primary),
    };
  }
  const STORAGE = "preflop-usage/1";
  // 8,000 rows at the maximum field lengths fit the 1 MiB export limit.
  const buckets = ["5-10", "11-15", "16-20", "21-40", "41-60", "61-100"];
  function stackBucket(bb) {
    return buckets[[10, 15, 20, 40, 60, 100].findIndex((limit) => bb <= limit)];
  }
  function readCounters(data) {
    const rows = JSON.parse(localStorage.getItem(STORAGE) ?? "[]");
    if (!Array.isArray(rows) || rows.length > 8000) throw Error();
    return rows.map(({ spot, players, pos, vs, stack, ante, hand, n }) => {
      if (
        ![...deepSpots, ...shortSpots].includes(spot) ||
        !Number.isInteger(players) ||
        !positions[players]?.includes(pos) ||
        (vs !== null && !positions[players].includes(vs)) ||
        !buckets.includes(stack) ||
        typeof ante !== "boolean" ||
        !data.hands.includes(hand) ||
        !Number.isInteger(n) ||
        n < 1 ||
        n > 100000
      )
        throw Error();
      return {
        spot,
        players,
        pos,
        vs,
        stack,
        ante,
        hand,
        n,
      };
    });
  }
  function record(data, query) {
    const counters = readCounters(data);
    const row = counters.find((item) =>
      Object.keys(query).every((key) => item[key] === query[key]),
    );
    if (row && row.n < 100000) row.n++;
    else if (!row && counters.length < 8000)
      counters.push({
        ...query,
        n: 1,
      });
    else return "기록 한도에 도달했습니다. 내보낸 후 기록을 지워 주세요.";
    localStorage.setItem(STORAGE, JSON.stringify(counters));
    return "";
  }
  function Usage({ data, warning, reset }) {
    const [json, show] = useState("");
    const [message, notify] = useState("");
    function exportUsage() {
      try {
        const today = new Date();
        const date = new Date(
          today.getTime() - today.getTimezoneOffset() * 60000,
        )
          .toISOString()
          .slice(0, 10);
        show(
          JSON.stringify({
            schema: STORAGE,
            app_ver: APP_VERSION,
            data_ver: DATA_VERSION,
            date,
            counters: readCounters(data),
          }),
        );
        notify("");
      } catch {
        notify("기록을 읽을 수 없습니다.");
      }
    }
    function clear() {
      if (!confirm("이 기기의 조회 기록을 지울까요?")) return;
      try {
        localStorage.removeItem(STORAGE);
        show("");
        reset("");
        notify("기록을 지웠습니다.");
      } catch {
        notify("기록을 지울 수 없습니다.");
      }
    }
    async function copy() {
      try {
        await navigator.clipboard.writeText(json);
        notify("복사했습니다.");
      } catch {
        notify("아래 내용을 직접 복사해 주세요.");
      }
    }
    const style = {
      padding: "8px 12px",
      borderRadius: 8,
      border: "none",
      background: colors.panel,
      color: colors.text,
      cursor: "pointer",
      fontSize: 13,
    };
    return el(
      "section",
      {
        style: {
          color: colors.dim,
          fontSize: 12,
        },
      },
      el("p", null, "셀 선택 횟수는 이 기기에만 저장됩니다."),
      el(
        "button",
        {
          style,
          onClick: exportUsage,
        },
        "내보내기",
      ),
      " ",
      el(
        "button",
        {
          style,
          onClick: clear,
        },
        "기록 지우기",
      ),
      el(
        "p",
        {
          role: "status",
        },
        warning || message,
      ),
      json &&
        el(
          React.Fragment,
          null,
          el(
            "button",
            {
              style,
              onClick: copy,
            },
            "복사",
          ),
          " ",
          el(
            "a",
            {
              style,
              href:
                "data:application/json;charset=utf-8," +
                encodeURIComponent(json),
              download: "preflop-usage.json",
            },
            "파일 다운로드",
          ),
          " ",
          el(
            "button",
            {
              style,
              onClick: () => show(""),
            },
            "닫기",
          ),
          el(
            "pre",
            {
              style: {
                whiteSpace: "pre-wrap",
                wordBreak: "break-all",
                maxHeight: 200,
                overflow: "auto",
              },
            },
            json,
          ),
        ),
    );
  }
  function postflopOrder(seat, count) {
    return seat === "SB"
      ? 0
      : seat === "BB"
        ? 1
        : 2 + positions[count].indexOf(seat);
  }
  function laterSeats(seat, count) {
    return positions[count].slice(positions[count].indexOf(seat) + 1);
  }
  function App({ data }) {
    const [warning, setWarning] = useState("");
    const [players, setPlayers] = useState(6),
      [bb, setBB] = useState(12),
      [mode, setMode] = useState("jam"),
      [seatChoice, setSeat] = useState("BTN"),
      [heroChoice, setHero] = useState("BB"),
      [opponentChoice, setOpponent] = useState(null),
      [ante, setAnte] = useState(false),
      [selected, selectHand] = useState(null),
      seats = positions[players],
      short = bb <= 20,
      spots = short ? shortSpots : deepSpots,
      spot = spots.includes(mode) ? mode : spots[0];
    const seat =
        seats.includes(seatChoice) && (seatChoice !== "BB" || spot === "vs4bet")
          ? seatChoice
          : "CO",
      opener = seat,
      behind = laterSeats(seat, players),
      hero = behind.includes(heroChoice) ? heroChoice : "BB",
      direction = (other) =>
        postflopOrder(seat, players) > postflopOrder(other, players)
          ? "ip"
          : "oop",
      side = behind.includes(opponentChoice)
        ? direction(opponentChoice)
        : opponentChoice === "ip" || opponentChoice === "oop"
          ? opponentChoice
          : direction(behind[0]),
      opponents = behind.filter((seat) => direction(seat) === side),
      opponent = opponents.includes(opponentChoice)
        ? opponentChoice
        : opponents[0],
      pos = spot === "vsopen" ? hero : spot === "jamcall" ? "BB" : seat,
      vs =
        spot === "vsopen" || spot === "jamcall"
          ? seat
          : spot === "vs3bet"
            ? opponent
            : null,
      changePlayers = (count) => {
        setPlayers(count);
        if (!positions[count].includes(seatChoice) || seatChoice === "BB")
          setSeat("CO");
        setHero("BB");
        setOpponent(null);
        selectHand(null);
      },
      range = describe(spot, lookup(data, players, spot, pos, vs, bb, ante)),
      cellColor = (hand) =>
        range.kind === 3
          ? range.tight.has(hand)
            ? colors.gold
            : range.gto.has(hand)
              ? colors.call
              : range.wide.has(hand)
                ? colors.tierW
                : colors.fold
          : range.kind === 1
            ? range.primary.has(hand)
              ? range.primaryColor
              : colors.fold
            : range.primary.has(hand)
              ? range.primaryColor
              : range.secondary.has(hand)
                ? range.secondaryColor
                : colors.fold,
      textColor = (hand) =>
        range.kind === 3
          ? range.wide.has(hand)
            ? "#0e1512"
            : colors.dim
          : cellColor(hand) !== colors.fold
            ? "#12100a"
            : colors.dim,
      verdict = (hand) =>
        range.kind === 1
          ? range.primary.has(hand)
            ? {
                t: range.primaryLabel,
                c: range.primaryColor,
              }
            : {
                t: "폴드",
                c: colors.dim,
              }
          : range.primary.has(hand)
            ? {
                t: range.primaryLabel,
                c: range.primaryColor,
              }
            : range.secondary.has(hand)
              ? {
                  t: range.secondaryLabel,
                  c: range.secondaryColor,
                }
              : {
                  t: "폴드",
                  c: colors.dim,
                },
      seatRole = (position) =>
        spot === "vsopen"
          ? position === opener
            ? "sel"
            : position === hero
              ? "hero"
              : position === "BB"
                ? "off"
                : "on"
          : spot === "jamcall"
            ? position === seat
              ? "sel"
              : position === "BB"
                ? "hero"
                : "on"
            : position === seat
              ? "sel"
              : position === "BB" && spot !== "vs4bet"
                ? "off"
                : "on",
      chooseSeat = (position) => {
        if (spot === "vsopen") {
          if (position !== "BB") {
            setSeat(position);
            const m = laterSeats(position, players);
            setHero(m[m.length - 1]);
          }
          return;
        }
        if (spot === "jamcall") {
          position !== "BB" && setSeat(position);
          return;
        }
        (position !== "BB" || spot === "vs4bet") &&
          (setSeat(position), setOpponent(null));
      },
      angleStep = 360 / players,
      radius = Math.max(14, 22 - (players - 6) * 1.4),
      seatPoint = (index) => {
        const angle =
          ((90 - (players - 1 - index) * angleStep) * Math.PI) / 180;
        return [
          160 + 130 * 1.16 * Math.cos(angle),
          106 + 80 * 1.16 * Math.sin(angle),
        ];
      },
      hint = {
        open: "선택: 내 오픈 포지션",
        vsopen: "테이블=상대 오픈 · 아래 칩=내 자리",
        vs3bet: "선택: 내 오픈 포지션 (3벳 당함)",
        vs4bet: "선택: 내 자리 (3벳→4벳 당함)",
        jam: "선택: 내 위치 (첫 올인)",
        jamcall: "선택: 잼한 상대 위치 (나 = 뒤)",
      }[spot];
    return el(
      "div",
      {
        style: {
          background: colors.bg,
          color: colors.text,
          minHeight: "100%",
          fontFamily: "ui-sans-serif, system-ui, -apple-system, sans-serif",
        },
      },
      el(
        "div",
        {
          style: {
            maxWidth: 480,
            margin: "0 auto",
            padding: "18px 16px 40px",
          },
        },
        el(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "baseline",
              gap: 10,
              marginBottom: 12,
            },
          },
          el(
            "h1",
            {
              style: {
                fontSize: 21,
                fontWeight: 700,
                letterSpacing: -0.3,
                margin: 0,
              },
            },
            "프리플랍 레인지",
          ),
          el(
            "span",
            {
              style: {
                fontFamily: "ui-monospace, monospace",
                fontSize: 11,
                color: colors.dim,
              },
            },
            players,
            "-max",
          ),
        ),
        el(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 12,
            },
          },
          el(
            "span",
            {
              style: {
                fontSize: 12.5,
                color: colors.dim,
              },
            },
            "인원",
          ),
          el(
            "div",
            {
              style: {
                display: "flex",
                background: colors.panel,
                borderRadius: 10,
                padding: 3,
                gap: 3,
                flex: 1,
              },
            },
            [6, 7, 8, 9, 10].map((count) =>
              el(
                "button",
                {
                  key: count,
                  onClick: () => changePlayers(count),
                  style: {
                    flex: 1,
                    padding: "7px 0",
                    border: "none",
                    cursor: "pointer",
                    borderRadius: 7,
                    fontSize: 13,
                    fontWeight: 700,
                    fontFamily: "ui-monospace,monospace",
                    background: players === count ? colors.gold : "transparent",
                    color: players === count ? "#1a1206" : colors.dim,
                  },
                },
                count,
              ),
            ),
          ),
        ),
        el(
          "div",
          {
            style: {
              background: colors.panel,
              borderRadius: 14,
              padding: "13px 15px 15px",
              marginBottom: 12,
            },
          },
          el(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "baseline",
                justifyContent: "space-between",
                marginBottom: 8,
              },
            },
            el(
              "span",
              {
                style: {
                  fontSize: 12.5,
                  color: colors.dim,
                },
              },
              "내 스택",
            ),
            el(
              "span",
              null,
              el(
                "span",
                {
                  style: {
                    fontFamily: "ui-monospace, monospace",
                    fontSize: 26,
                    fontWeight: 700,
                    color: short ? colors.jam : colors.gold,
                  },
                },
                bb,
              ),
              el(
                "span",
                {
                  style: {
                    fontSize: 13,
                    color: colors.dim,
                    marginLeft: 3,
                  },
                },
                "bb",
              ),
              el(
                "span",
                {
                  style: {
                    fontSize: 11.5,
                    marginLeft: 10,
                    padding: "3px 8px",
                    borderRadius: 20,
                    background: short
                      ? "rgba(226,99,44,.16)"
                      : "rgba(224,165,59,.14)",
                    color: short ? colors.jam : colors.gold,
                    fontWeight: 600,
                  },
                },
                short ? "숏 · 푸시/폴드" : "딥 · 레이즈",
              ),
            ),
          ),
          el("input", {
            type: "range",
            min: 5,
            max: 100,
            step: 1,
            value: bb,
            onChange: (event) => {
              const _next = Number(event.target.value);
              if (_next <= 20 !== short) {
                setMode(_next <= 20 ? "jam" : "open");
                setOpponent(null);
              }
              setBB(_next);
            },
            style: {
              width: "100%",
              accentColor: short ? colors.jam : colors.gold,
              height: 26,
            },
          }),
          el(
            "div",
            {
              style: {
                display: "flex",
                justifyContent: "space-between",
                fontFamily: "ui-monospace, monospace",
                fontSize: 10,
                color: "#556158",
                marginTop: -2,
              },
            },
            el("span", null, "5"),
            el("span", null, "20"),
            el("span", null, "40"),
            el("span", null, "60"),
            el("span", null, "80"),
            el("span", null, "100"),
          ),
        ),
        el(
          "div",
          {
            style: {
              display: "flex",
              background: colors.panel,
              borderRadius: 11,
              padding: 4,
              marginBottom: 10,
              gap: 3,
            },
          },
          spots.map((option) =>
            el(
              "button",
              {
                key: option,
                onClick: () => {
                  (setMode(option), selectHand(null), setOpponent(null));
                },
                style: {
                  flex: 1,
                  padding: "9px 0",
                  border: "none",
                  cursor: "pointer",
                  borderRadius: 8,
                  fontSize: 12.5,
                  fontWeight: 600,
                  background: spot === option ? colors.gold : "transparent",
                  color: spot === option ? "#1a1206" : colors.dim,
                },
              },
              labels[option],
            ),
          ),
        ),
        spot === "vs3bet" &&
          el(
            "div",
            {
              style: {
                display: "flex",
                gap: 6,
                marginBottom: 10,
              },
            },
            ["oop", "ip"]
              .filter((side) => behind.some((seat) => direction(seat) === side))
              .map((option) =>
                el(
                  "button",
                  {
                    key: option,
                    onClick: () => setOpponent(option),
                    style: {
                      flex: 1,
                      padding: "7px 0",
                      borderRadius: 8,
                      border: `1px solid ${side === option ? colors.gold : colors.line}`,
                      background:
                        side === option
                          ? "rgba(224,165,59,.12)"
                          : "transparent",
                      color: side === option ? colors.gold : colors.dim,
                      fontSize: 12,
                      fontWeight: 600,
                      cursor: "pointer",
                    },
                  },
                  option === "ip"
                    ? "상대=블라인드 (내 IP)"
                    : "상대=뒷자리 (내 OOP)",
                ),
              ),
          ),
        spot === "vs3bet" &&
          el(
            "div",
            {
              style: {
                display: "flex",
                alignItems: "center",
                gap: 6,
                flexWrap: "wrap",
                marginBottom: 10,
                fontSize: 12,
                color: colors.dim,
              },
            },
            "상대 자리",
            ...opponents.map((seat) =>
              el(
                "button",
                {
                  key: seat,
                  onClick: () => setOpponent(seat),
                  style: {
                    padding: "5px 10px",
                    borderRadius: 16,
                    color: seat === opponent ? colors.gold : colors.dim,
                    background: colors.panel,
                    border: "none",
                    cursor: "pointer",
                  },
                },
                seat,
              ),
            ),
          ),
        el(
          "div",
          {
            onClick: () => setAnte(!ante),
            style: {
              display: "flex",
              alignItems: "center",
              gap: 8,
              marginBottom: 10,
              cursor: "pointer",
              userSelect: "none",
            },
          },
          el(
            "span",
            {
              style: {
                width: 38,
                height: 22,
                borderRadius: 20,
                background: ante ? colors.jam : colors.line,
                position: "relative",
              },
            },
            el("span", {
              style: {
                position: "absolute",
                top: 2,
                left: ante ? 18 : 2,
                width: 18,
                height: 18,
                borderRadius: "50%",
                background: "#fff",
              },
            }),
          ),
          el(
            "span",
            {
              style: {
                fontSize: 12.5,
                color: ante ? colors.jam : colors.dim,
                fontWeight: 600,
              },
            },
            "앤티 ",
            ante ? "ON" : "OFF",
          ),
          el(
            "span",
            {
              style: {
                fontSize: 11,
                color: "#556158",
              },
            },
            "토너먼트: 레인지 넓어짐",
          ),
        ),
        el(
          "div",
          {
            style: {
              background: colors.panel,
              borderRadius: 14,
              padding: "6px 6px 2px",
              marginBottom: 6,
            },
          },
          el(
            "svg",
            {
              viewBox: "0 0 320 212",
              style: {
                width: "100%",
                display: "block",
              },
            },
            el(
              "defs",
              null,
              el(
                "radialGradient",
                {
                  id: "felt",
                  cx: "50%",
                  cy: "42%",
                  r: "75%",
                },
                el("stop", {
                  offset: "0%",
                  stopColor: "#164534",
                }),
                el("stop", {
                  offset: "100%",
                  stopColor: colors.felt,
                }),
              ),
            ),
            el("ellipse", {
              cx: "160",
              cy: "106",
              rx: "130",
              ry: "80",
              fill: "url(#felt)",
              stroke: colors.feltEdge,
              strokeWidth: "3",
            }),
            el("ellipse", {
              cx: "160",
              cy: "106",
              rx: "114",
              ry: "66",
              fill: "none",
              stroke: "#1a3a2c",
              strokeWidth: "1",
            }),
            seats.map((position, index) => {
              const [centerX, centerY] = seatPoint(index),
                role = seatRole(position);
              const [fill, stroke, ink, strokeWidth] = {
                sel: [colors.gold, colors.gold, "#1a1206", 2.5],
                hero: ["#1e3226", colors.call, colors.call, 2.5],
                on: ["#1b2a24", "#2c3f37", colors.text, 1.5],
                off: [colors.bg, colors.line, colors.dim, 1.5],
              }[role];
              return el(
                "g",
                {
                  key: position,
                  onClick: () => chooseSeat(position),
                  style: {
                    cursor:
                      role === "off" || role === "hero" ? "default" : "pointer",
                  },
                },
                el("circle", {
                  cx: centerX,
                  cy: centerY,
                  r: radius,
                  fill: fill,
                  stroke: stroke,
                  strokeWidth: strokeWidth,
                }),
                el(
                  "text",
                  {
                    x: centerX,
                    y: centerY + radius * 0.34,
                    textAnchor: "middle",
                    fontSize: radius * 0.62,
                    fontWeight: "700",
                    fontFamily: "ui-monospace, monospace",
                    fill: ink,
                  },
                  position,
                ),
                role === "hero" &&
                  el(
                    "text",
                    {
                      x: centerX,
                      y: centerY + radius * 0.34 + 11,
                      textAnchor: "middle",
                      fontSize: "7",
                      fontWeight: "700",
                      fill: colors.call,
                    },
                    "나",
                  ),
                position === "BTN" &&
                  el(
                    "g",
                    null,
                    el("circle", {
                      cx: centerX + radius * 0.9,
                      cy: centerY - radius * 0.7,
                      r: radius * 0.38,
                      fill: "#f2f2f2",
                      stroke: "#c9c9c9",
                    }),
                    el(
                      "text",
                      {
                        x: centerX + radius * 0.9,
                        y: centerY - radius * 0.7 + radius * 0.16,
                        textAnchor: "middle",
                        fontSize: radius * 0.42,
                        fontWeight: "800",
                        fill: "#111",
                      },
                      "D",
                    ),
                  ),
              );
            }),
          ),
        ),
        el(
          "p",
          {
            style: {
              fontSize: 11.5,
              color: colors.dim,
              margin: "0 0 8px",
              textAlign: "center",
            },
          },
          hint,
        ),
        spot === "vsopen" &&
          el(
            "div",
            {
              style: {
                display: "flex",
                gap: 6,
                justifyContent: "center",
                marginBottom: 12,
                flexWrap: "wrap",
              },
            },
            el(
              "span",
              {
                style: {
                  fontSize: 12,
                  color: colors.dim,
                  alignSelf: "center",
                },
              },
              "내 자리:",
            ),
            behind.map((position) =>
              el(
                "button",
                {
                  key: position,
                  onClick: () => setHero(position),
                  style: {
                    padding: "5px 11px",
                    borderRadius: 20,
                    border: `1px solid ${hero === position ? colors.call : colors.line}`,
                    background:
                      hero === position
                        ? "rgba(63,156,109,.15)"
                        : "transparent",
                    color: hero === position ? colors.call : colors.dim,
                    fontSize: 12,
                    fontWeight: 600,
                    fontFamily: "ui-monospace,monospace",
                    cursor: "pointer",
                  },
                },
                position,
              ),
            ),
          ),
        el(
          "div",
          {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              marginBottom: 10,
            },
          },
          el(
            "div",
            {
              style: {
                fontSize: 14.5,
                fontWeight: 600,
              },
            },
            spot === "open" &&
              el(
                "span",
                null,
                el(
                  "b",
                  {
                    style: {
                      color: colors.gold,
                    },
                  },
                  seat,
                ),
                " 오픈",
              ),
            spot === "vsopen" &&
              el(
                "span",
                null,
                el(
                  "b",
                  {
                    style: {
                      color: colors.call,
                    },
                  },
                  hero,
                ),
                " ",
                el(
                  "span",
                  {
                    style: {
                      color: colors.dim,
                    },
                  },
                  "vs",
                ),
                " ",
                el(
                  "b",
                  {
                    style: {
                      color: colors.gold,
                    },
                  },
                  opener,
                ),
                " ",
                hero !== "BB"
                  ? postflopOrder(hero, players) >
                    postflopOrder(opener, players)
                    ? "· IP"
                    : "· OOP"
                  : "· BB",
              ),
            spot === "vs3bet" &&
              el(
                "span",
                null,
                el(
                  "b",
                  {
                    style: {
                      color: colors.gold,
                    },
                  },
                  seat,
                ),
                " 오픈 → 3벳 ",
                el(
                  "span",
                  {
                    style: {
                      color: colors.dim,
                    },
                  },
                  "(",
                  side.toUpperCase(),
                  " · 겹쳐보기)",
                ),
              ),
            spot === "vs4bet" &&
              el(
                "span",
                null,
                el(
                  "b",
                  {
                    style: {
                      color: colors.gold,
                    },
                  },
                  seat,
                ),
                " 3벳 → 4벳",
              ),
            spot === "jam" &&
              el(
                "span",
                null,
                el(
                  "b",
                  {
                    style: {
                      color: colors.jam,
                    },
                  },
                  seat,
                ),
                " ",
                bb,
                "bb 잼",
                ante ? " +앤티" : "",
              ),
            spot === "jamcall" &&
              el(
                "span",
                null,
                el(
                  "b",
                  {
                    style: {
                      color: colors.gold,
                    },
                  },
                  seat,
                ),
                " 잼에 콜",
                ante ? " +앤티" : "",
              ),
          ),
          el(
            "div",
            {
              style: {
                fontFamily: "ui-monospace, monospace",
                fontSize: 12,
                color: colors.dim,
                textAlign: "right",
              },
            },
            range.kind === 3
              ? el(
                  "span",
                  null,
                  "좁 ",
                  range.tightStats.pct.toFixed(0),
                  "% · ",
                  el(
                    "b",
                    {
                      style: {
                        color: colors.text,
                      },
                    },
                    "GTO ",
                    range.gtoStats.pct.toFixed(0),
                    "%",
                  ),
                  " · 넓 ",
                  range.wideStats.pct.toFixed(0),
                  "%",
                )
              : el(
                  "span",
                  null,
                  el(
                    "b",
                    {
                      style: {
                        color: colors.text,
                      },
                    },
                    range.summary.pct.toFixed(1),
                    "%",
                  ),
                  " · ",
                  range.summary.hands,
                  "핸드",
                  range.sub &&
                    el(
                      "span",
                      null,
                      " · ",
                      range.primaryLabel,
                      " ",
                      range.sub.pct.toFixed(1),
                      "%",
                    ),
                ),
          ),
        ),
        selected &&
          range.kind === 3 &&
          (() => {
            const decision = (hands) =>
                hands.has(selected)
                  ? {
                      t: "계속",
                      c: colors.call,
                    }
                  : {
                      t: "폴드",
                      c: colors.dim,
                    },
              tiers = [
                ["좁", range.tight],
                ["GTO", range.gto],
                ["넓", range.wide],
              ];
            return el(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  background: colors.panel,
                  borderRadius: 11,
                  padding: "10px 14px",
                  marginBottom: 10,
                  borderLeft: `4px solid ${colors.jam}`,
                  flexWrap: "wrap",
                },
              },
              el(
                "span",
                {
                  style: {
                    fontFamily: "ui-monospace, monospace",
                    fontSize: 20,
                    fontWeight: 700,
                  },
                },
                selected,
              ),
              tiers.map(([label, hands]) => {
                const result = decision(hands);
                return el(
                  "span",
                  {
                    key: label,
                    style: {
                      fontSize: 12.5,
                    },
                  },
                  el(
                    "span",
                    {
                      style: {
                        color: colors.dim,
                      },
                    },
                    label,
                    " ",
                  ),
                  el(
                    "b",
                    {
                      style: {
                        color: result.c,
                      },
                    },
                    result.t,
                  ),
                );
              }),
              el(
                "span",
                {
                  onClick: () => selectHand(null),
                  style: {
                    marginLeft: "auto",
                    fontSize: 12,
                    color: colors.dim,
                    cursor: "pointer",
                  },
                },
                "✕",
              ),
            );
          })(),
        selected &&
          range.kind !== 3 &&
          (() => {
            const result = verdict(selected);
            return el(
              "div",
              {
                style: {
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  background: colors.panel,
                  borderRadius: 11,
                  padding: "10px 14px",
                  marginBottom: 10,
                  borderLeft: `4px solid ${result.c}`,
                },
              },
              el(
                "span",
                {
                  style: {
                    fontFamily: "ui-monospace, monospace",
                    fontSize: 22,
                    fontWeight: 700,
                  },
                },
                selected,
              ),
              el(
                "span",
                {
                  style: {
                    fontSize: 13,
                    color: colors.dim,
                  },
                },
                "→",
              ),
              el(
                "span",
                {
                  style: {
                    fontSize: 18,
                    fontWeight: 700,
                    color: result.c,
                  },
                },
                result.t,
              ),
              el(
                "span",
                {
                  onClick: () => selectHand(null),
                  style: {
                    marginLeft: "auto",
                    fontSize: 12,
                    color: colors.dim,
                    cursor: "pointer",
                  },
                },
                "✕",
              ),
            );
          })(),
        el(
          "div",
          {
            style: {
              display: "grid",
              gridTemplateColumns: "repeat(13,1fr)",
              gap: 2,
              background: colors.panel,
              padding: 6,
              borderRadius: 12,
            },
          },
          Array.from(
            {
              length: 13,
            },
            (_, row) =>
              Array.from(
                {
                  length: 13,
                },
                (_, column) => {
                  const hand = data.hands[row * 13 + column],
                    background = cellColor(hand),
                    active = background !== colors.fold,
                    highlighted = selected === hand;
                  return el(
                    "div",
                    {
                      key: hand,
                      onClick: () => {
                        if (selected === hand) {
                          selectHand(null);
                          return;
                        }
                        selectHand(hand);
                        try {
                          setWarning(
                            record(data, {
                              spot: spot,
                              players: players,
                              pos,
                              vs,
                              stack: stackBucket(bb),
                              ante: ante,
                              hand: hand,
                            }),
                          );
                        } catch {
                          setWarning("기기에 기록을 저장할 수 없습니다.");
                        }
                      },
                      style: {
                        aspectRatio: "1 / 1",
                        background: background,
                        borderRadius: 3,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontFamily: "ui-monospace, monospace",
                        fontSize: "clamp(6.5px, 2.1vw, 10px)",
                        fontWeight: active ? 700 : 500,
                        color: textColor(hand),
                        cursor: "pointer",
                        boxShadow: highlighted
                          ? "0 0 0 2px #fff"
                          : row === column && active
                            ? "inset 0 0 0 1px rgba(255,255,255,.25)"
                            : "none",
                      },
                    },
                    hand,
                  );
                },
              ),
          ),
        ),
        el(
          "div",
          {
            style: {
              display: "flex",
              gap: 14,
              flexWrap: "wrap",
              marginTop: 12,
              fontSize: 12,
              color: colors.dim,
            },
          },
          range.kind === 3
            ? el(
                React.Fragment,
                null,
                el(Legend, {
                  color: colors.gold,
                  label: "좁게(nit도)",
                }),
                el(Legend, {
                  color: colors.call,
                  label: "GTO 추가",
                }),
                el(Legend, {
                  color: colors.tierW,
                  label: "넓은상대만",
                }),
              )
            : range.kind === 1
              ? el(Legend, {
                  color: range.primaryColor,
                  label: range.primaryLabel,
                })
              : el(
                  React.Fragment,
                  null,
                  el(Legend, {
                    color: range.primaryColor,
                    label: range.primaryLabel,
                  }),
                  el(Legend, {
                    color: range.secondaryColor,
                    label: range.secondaryLabel,
                  }),
                ),
          el(Legend, {
            color: colors.fold,
            label: "폴드",
            border: true,
          }),
          el(
            "span",
            {
              style: {
                marginLeft: "auto",
                color: "#556158",
                fontSize: 11,
              },
            },
            "셀 탭 → 판정",
          ),
        ),
        el(
          "p",
          {
            style: {
              fontSize: 11,
              color: "#5f7169",
              marginTop: 12,
              lineHeight: 1.55,
            },
          },
          `홀덤연구소 데이터 (data_ver ${DATA_VERSION}) · 스택·앤티 반영. vs오픈·vs3벳·vs4벳은 참고용 근사.`,
        ),
        el(Usage, {
          data,
          warning,
          reset: setWarning,
          key: selected || "none",
        }),
      ),
    );
  }
  function Legend({ color, label, border }) {
    return el(
      "span",
      {
        style: {
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
        },
      },
      el("span", {
        style: {
          width: 13,
          height: 13,
          borderRadius: 3,
          background: color,
          border: border ? "1px solid #2c3f37" : "none",
          display: "inline-block",
        },
      }),
      label,
    );
  }
  const root = ReactDOM.createRoot(document.getElementById("root"));
  async function start() {
    try {
      const response = await fetch("./ranges-data.json");
      if (!response.ok) throw Error();
      const data = await response.json();
      if (
        data.data_ver !== Number(DATA_VERSION) ||
        !Array.isArray(data.hands) ||
        data.hands.length !== 169 ||
        !data.rows ||
        !data.series ||
        !data.sets
      )
        throw Error();
      lookup(data, 6, "jam", "BTN", null, 12, false);
      root.render(
        el(App, {
          data,
        }),
      );
    } catch {
      root.render(
        el(
          "p",
          {
            style: {
              padding: 20,
            },
          },
          "레인지 데이터를 불러오지 못했습니다. 연결을 확인하고 새로고침해 주세요.",
        ),
      );
    }
  }
  start();
})();
