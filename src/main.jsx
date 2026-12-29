import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  BookOpen,
  CalendarDays,
  Users,
  ChevronLeft,
  ChevronRight,
  Check,
  Plus,
  X,
  ArrowRight,
  LogOut,
  Settings,
  Type,
  Sun,
  Moon,
  Copy,
  UserRound,
  ShieldCheck,
  Pencil,
  Trash2,
} from "lucide-react";
import { dayStatus, weekDates } from "../server/domain.mjs";
import { memberSummary } from "./progress.mjs";
import { parseReadingReference, versesForReference } from "./reading.mjs";
import { api, asset, startLineLogin } from "./api.mjs";
import "./style.css";
const display = (d) =>
  new Date(d + "T12:00:00").toLocaleDateString("zh-TW", {
    month: "long",
    day: "numeric",
    weekday: "long",
  });
const fmt = (d) => d.replaceAll("-", "/");
function Icon({ label, onClick, children }) {
  return (
    <button className="icon" aria-label={label} title={label} onClick={onClick}>
      {children}
    </button>
  );
}
function Avatar({ user }) {
  return user?.avatar ? (
    <img
      className="avatar"
      src={user.avatar}
      alt=""
      referrerPolicy="no-referrer"
    />
  ) : (
    <span className="avatar">
      {user?.name?.slice(0, 1) || <UserRound size={19} />}
    </span>
  );
}
function App() {
  const [config, C] = useState(null),
    [user, U] = useState(null),
    [plan, P] = useState([]),
    [checks, K] = useState([]),
    [groups, G] = useState([]);
  const [tab, T] = useState("today"),
    [date, D] = useState("2027-01-01"),
    [month, M] = useState("2027-01"),
    [reader, R] = useState(null),
    [modal, S] = useState(null);
  const [error, E] = useState(""),
    [notice, N] = useState(""),
    [busy, B] = useState(false),
    [loaded, L] = useState(false),
    [sync, Q] = useState("已儲存");
  const [size, Z] = useState(Number(localStorage.getItem("dw-size")) || 20),
    [dark, A] = useState(localStorage.getItem("dw-dark") === "1"),
    [bibleManifest, BM] = useState(null),
    [bookTexts, BT] = useState({});
  const [member, MB] = useState(null);
  const versePress = useRef(null);
  useEffect(() => {
    Promise.all([
      api("/config"),
      api("/me"),
      fetch(asset("plan-2027.json")).then((r) => r.json()),
    ])
      .then(([c, m, p]) => {
        C(c);
        U(m.user);
        P(p);
        const day =
          c.today < "2027-01-01"
            ? "2027-01-01"
            : c.today > "2027-12-31"
              ? "2027-12-31"
              : c.today;
        D(day);
        M(day.slice(0, 7));
      })
      .catch((e) => E(e.message))
      .finally(() => L(true));
  }, []);
  useEffect(() => {
    if (!user) {
      BM(null);
      BT({});
      return;
    }
    let active = true;
    api("/bible/manifest")
      .then((manifest) => {
        if (active) BM(manifest);
      })
      .catch((e) => {
        if (active) E(e.message);
      });
    return () => { active = false; };
  }, [user?.id]);
  async function refresh() {
    const [m, k, g] = await Promise.all([
      api("/me"),
      api("/checks"),
      api("/groups"),
    ]);
    U(m.user);
    K(k);
    G(g);
  }
  useEffect(() => {
    if (user) refresh().catch((e) => E(e.message));
  }, [user?.id]);
  useEffect(() => {
    if (user && tab === "group") refresh().catch((e) => E(e.message));
  }, [tab]);
  useEffect(() => {
    const timer = setInterval(
      () =>
        api("/config")
          .then(C)
          .catch(() => {}),
      60000,
    );
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    localStorage.setItem("dw-size", String(size));
    localStorage.setItem("dw-dark", dark ? "1" : "0");
  }, [size, dark]);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => N(""), 3500);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const message = params.get("authError") ||
      (params.has("error") ? params.get("error_description") || "LINE 登入未完成，請再試一次" : "");
    if (message) E(message.slice(0, 180));
    if (params.has("error")) history.replaceState({}, "", location.pathname + location.hash);
  }, []);
  async function act(fn, message) {
    if (busy) return;
    B(true);
    E("");
    try {
      await fn();
      if (message) N(message);
    } catch (e) {
      E(e.message);
    } finally {
      B(false);
    }
  }
  async function loginDemo(role) {
    await api("/demo", { role });
    await refresh();
  }
  const day = plan.find((p) => p.date === date),
    finished = plan.filter((p) => dayStatus(p, checks) === "complete").length;
  const dayIndex = plan.findIndex((p) => p.date === date);
  const adjacent = (direction) => {
    if (!day) return;
    const nextPart = reader + direction;
    if (nextPart >= 0 && nextPart < day.references.length) R(nextPart);
    else {
      const nextDay = plan[dayIndex + direction];
      if (!nextDay) return;
      D(nextDay.date);
      M(nextDay.date.slice(0, 7));
      R(direction < 0 ? nextDay.references.length - 1 : 0);
    }
  };
  const copyVerse = async (verse, element) => {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(element);
    selection.removeAllRanges();
    selection.addRange(range);
    const text = `${readingBookName} ${verse.verse}${verse.through ? `-${verse.through}` : ""} ${verse.text}`;
    try {
      await navigator.clipboard.writeText(text);
      N("整節經文已複製");
    } catch {
      N(document.execCommand("copy") ? "整節經文已複製" : "已選取整節經文，可使用複製");
    }
  };
  const readingReference = reader === null ? null : day?.references[reader];
  const readingBookName = readingReference
    ? parseReadingReference(readingReference).bookName
    : null;
  const readingBook = bibleManifest?.books.find((book) => book.name === readingBookName);
  const readingBookState = readingBook ? bookTexts[readingBook.id] : null;
  const readingSections = readingBookState?.status === "ready"
    ? versesForReference(readingReference, readingBookState.data)
    : [];
  useEffect(() => {
    if (!readingBook || bookTexts[readingBook.id]) return;
    const id = readingBook.id;
    BT((current) => ({ ...current, [id]: { status: "loading" } }));
    api(`/bible/books/${id}`)
      .then((data) => {
        if (data.id !== id || data.name !== readingBook.name) throw Error("經文資料與書卷不符");
        BT((current) => ({ ...current, [id]: { status: "ready", data } }));
      })
      .catch((error) => BT((current) => ({ ...current, [id]: { status: "error", error: error.message } })));
  }, [readingBook?.id, bookTexts]);
  useEffect(() => {
    if (reader !== null) window.scrollTo(0, 0);
  }, [reader, date]);
  const today = config?.today,
    week = weekDates(date),
    weekDone = plan.filter(
      (p) => week.includes(p.date) && dayStatus(p, checks) === "complete",
    ).length;
  async function mark(part, done) {
    Q("儲存中");
    try {
      await api("/checks", { date, part, done }, "PUT");
      K(await api("/checks"));
      Q("已儲存");
    } catch (e) {
      Q("尚未同步");
      throw e;
    }
  }
  async function allDone() {
    Q("儲存中");
    try {
      for (let i = 0; i < day.references.length; i++)
        await api("/checks", { date, part: i, done: true }, "PUT");
      K(await api("/checks"));
      Q("已儲存");
      N("已記下今天的閱讀");
    } catch (e) {
      K(await api("/checks"));
      Q("部分尚未同步");
      throw e;
    }
  }
  function selectDate(value) {
    D(value);
    M(value.slice(0, 7));
    R(null);
    T("today");
  }
  const checked = (i) => checks.some((c) => c.date === date && c.part === i);
  const future = date > today;
  const counts = (items) =>
    plan.filter((p) => dayStatus(p, items) === "complete").length;
  if (!loaded)
    return (
      <div className="loading">
        <BookOpen />
        <p>正在打開今日的話語…</p>
      </div>
    );
  if (!user)
    return (
      <div className="welcome">
        <header>
          <img src={asset("icon.png")} alt="" />
          <div className="welcome-brand-copy">
            <b>讀經計畫</b>
            <span>只是你們要行道，不要單單聽道，自己欺哄自己。 <strong>雅各書 1:22</strong></span>
          </div>
        </header>
        <main>
          <img
            className="welcome-image"
            src={asset("reading.jpg")}
            alt="攤開的書本與晨光"
          />
          <span className="eyebrow">2027 · 照歷史讀完整本聖經</span>
          <h1>人活著，不是單靠食物，更要靠耶和華口裡所出的一切話。</h1>
          <p>願聖靈與你同行，將一切奧秘啟示你</p>
          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}
          <button
            className="line-button"
            disabled={!config?.lineEnabled}
            onClick={() => act(startLineLogin)}
          >
            使用 LINE 繼續
          </button>
          <p className="muted">
            登入後，名字與頭像會顯示在小組長名單；小組長可直接加入組員並查看其讀經進度。
          </p>
          {!config?.lineEnabled && <small>LINE 登入尚待管理者設定</small>}
          {config?.demo && (
            <div className="demo-options">
              <span>本機體驗 · 虛構小組</span>
              <button onClick={() => act(() => loginDemo("member"))}>
                體驗組員 <ArrowRight size={16} />
              </button>
              <button onClick={() => act(() => loginDemo("leader"))}>
                體驗小組長 <ArrowRight size={16} />
              </button>
            </div>
          )}
        </main>
      </div>
    );
  return (
    <div className={dark ? "app dark" : "app"}>
      <header className="top">
        <a
          className="brand"
          href="#"
          onClick={(e) => {
            e.preventDefault();
            T("today");
            R(null);
          }}
        >
          <img src={asset("icon.png")} alt="" />
          讀經計畫
        </a>
        <button
          className="profile"
          aria-label="帳號與閱讀設定"
          onClick={() => S("settings")}
        >
          <Avatar user={user} />
        </button>
      </header>
      {config.demo && (
        <div className="demo-banner">
          本機體驗 · {user.role === "leader" ? "小組長" : "組員"} ·
          資料只存此電腦{config.previewDate ? " · 展示日期 2027/01/07" : ""}
        </div>
      )}
      {error && (
        <div className="error banner" role="alert">
          {error}
          <Icon label="關閉錯誤" onClick={() => E("")}>
            <X size={16} />
          </Icon>
        </div>
      )}
      {notice && (
        <div className="toast" role="status">
          <Check size={17} />
          {notice}
        </div>
      )}
      {reader !== null && day ? (
        <section className="reader" style={{ "--read-size": size + "px" }}>
          <div className="reader-bar">
            <Icon label="返回今日讀經" onClick={() => R(null)}>
              <ChevronLeft />
            </Icon>
            <span className="reader-version">和合本</span>
            <Icon label="閱讀設定" onClick={() => S("settings")}>
              <Type size={21} />
            </Icon>
          </div>
          <div className="reading-paper">
            <small>
              {fmt(date)} · 第 {reader + 1} / {day.references.length} 段
            </small>
            <h1>{readingReference}</h1>
            {readingBookState?.status === "ready" ? (
              <div className="scripture">
                {readingSections.map((section) => (
                  <section className="scripture-chapter" key={section.chapter}>
                    <h2>{readingBookName} 第 {section.chapter} 章</h2>
                    <p className="verse-flow">
                      {section.verses.filter((verse) => !verse.mergedInto && !verse.noteAt).map((verse) => (
                        <span className={verse.text?.trim() ? "verse verse-selectable" : "verse verse-missing"} key={verse.verse}
                          onPointerDown={(event) => {
                            if (!verse.text?.trim() || event.pointerType !== "touch") return;
                            const element = event.currentTarget;
                            clearTimeout(versePress.current);
                            versePress.current = setTimeout(() => copyVerse(verse, element), 550);
                          }}
                          onPointerUp={() => clearTimeout(versePress.current)}
                          onPointerCancel={() => clearTimeout(versePress.current)}
                          onPointerLeave={() => clearTimeout(versePress.current)}
                          onContextMenu={(event) => {
                            if (!verse.text?.trim()) return;
                            event.preventDefault();
                            clearTimeout(versePress.current);
                            copyVerse(verse, event.currentTarget);
                          }}>
                          <sup>{verse.verse}{verse.through ? `-${verse.through}` : ""}</sup>
                          {verse.text?.trim() ? verse.text : "〔本來源未提供正文〕"}{" "}
                        </span>
                      ))}
                    </p>
                    {section.verses.some((verse) => verse.noteAt) && (
                      <p className="scripture-warning">
                        {section.verses.filter((verse) => verse.noteAt).map((verse) => verse.verse).join("、")}
                        節在本來源以前節註記標示，註腳文字未附。
                      </p>
                    )}
                  </section>
                ))}
              </div>
            ) : readingBookState?.status === "error" || !readingBook ? (
              <div className="content-wait" role="alert">
                <BookOpen size={36} />
                <h2>經文暫時無法載入</h2>
                <p>{readingBookState?.error || "找不到這段經文的書卷資料"}</p>
                {readingBook && <button className="secondary" onClick={() => BT((current) => {
                  const next = { ...current };
                  delete next[readingBook.id];
                  return next;
                })}>重試</button>}
              </div>
            ) : (
              <div className="content-wait" role="status">
                <BookOpen size={36} />
                <h2>正在載入經文</h2>
              </div>
            )}
          </div>
          <footer className="reader-footer">
            <button
              disabled={reader === 0 && dayIndex === 0}
              className="icon"
              aria-label="上一段"
              onClick={() => adjacent(-1)}
            >
              <ChevronLeft />
            </button>
            <button
              className={checked(reader) ? "secondary" : "primary"}
              disabled={busy || future}
              onClick={() =>
                act(
                  async () => {
                    await mark(reader, !checked(reader));
                    if (!checked(reader) && reader + 1 < day.references.length)
                      R(reader + 1);
                  },
                  checked(reader) ? "已取消這段紀錄" : "這段讀完了",
                )
              }
            >
              <Check size={18} />
              {checked(reader)
                ? "已完成 · 取消勾選"
                : future
                  ? "尚未到這一天"
                  : "這段讀完了"}
            </button>
            <button
              className="icon"
              aria-label="下一段"
              disabled={reader + 1 >= day.references.length && dayIndex === plan.length - 1}
              onClick={() => adjacent(1)}
            >
              <ChevronRight />
            </button>
          </footer>
        </section>
      ) : (
        <main className="main">
          {tab === "today" && day && (
            <>
              <div className="greeting">
                <span className="eyebrow">與話語同行</span>
                <h1>
                  {date === today
                    ? `${user.name}，今天一起讀。`
                    : "每一天，都能重新開始。"}
                </h1>
                <p>
                  {display(date)}{" "}
                  <span className="sync" role="status">
                    {sync}
                  </span>
                </p>
              </div>
              <section className="daily-feature">
                <img src={asset("reading.jpg")} alt="" />
                <div>
                  <span className="plan-label">2027 年度讀經計畫</span>
                  <h2>{day.references[0]}</h2>
                  <p>
                    {day.references.length > 1
                      ? `還有 ${day.references.length - 1} 段，慢慢讀，細細聽。`
                      : "留一段時間，安靜在話語裡。"}
                  </p>
                  <button
                    className="light-button"
                    onClick={() =>
                      R(
                        Math.max(
                          0,
                          day.references.findIndex((_, i) => !checked(i)),
                        ),
                      )
                    }
                  >
                    開始閱讀 <ArrowRight size={17} />
                  </button>
                </div>
              </section>
              <div className="section-title">
                <h2>{date === today ? "今日進度" : "當日進度"}</h2>
                <label className="date-button">
                  <CalendarDays size={17} />
                  <input
                    aria-label="選擇讀經日期"
                    type="date"
                    min="2027-01-01"
                    max="2027-12-31"
                    value={date}
                    onChange={(e) =>
                      e.target.value && selectDate(e.target.value)
                    }
                  />
                </label>
              </div>
              <div className="passages">
                {day.references.map((ref, i) => (
                  <div
                    className={"passage " + (checked(i) ? "done" : "")}
                    key={ref}
                  >
                    <button className="passage-open" onClick={() => R(i)}>
                      <span className="part">
                        {String(i + 1).padStart(2, "0")}
                      </span>
                      <span>
                        <b>{ref}</b>
                        <small>{checked(i) ? "已完成" : "閱讀這段經文"}</small>
                      </span>
                      <ChevronRight size={18} />
                    </button>
                    <button
                      className="check-button"
                      role="checkbox"
                      aria-label={`完成 ${ref}`}
                      aria-checked={checked(i)}
                      disabled={busy || future}
                      onClick={() => act(() => mark(i, !checked(i)))}
                    >
                      {checked(i) && <Check size={19} />}
                    </button>
                  </div>
                ))}
              </div>
              <button
                className="secondary full"
                disabled={
                  busy || future || dayStatus(day, checks) === "complete"
                }
                onClick={() => act(allDone)}
              >
                <Check size={17} />
                {dayStatus(day, checks) === "complete"
                  ? "今天的進度已完成"
                  : future
                    ? "可先閱讀，到當天再勾選"
                    : "全部讀完，記下完成"}
              </button>
              <section className="week">
                <div className="section-title">
                  <h2>這週的腳步</h2>
                  <span>{weekDone} / 7 天</span>
                </div>
                <div className="week-days">
                  {week.map((d, i) => (
                    <button
                      key={d}
                      disabled={!plan.some((p) => p.date === d)}
                      onClick={() => selectDate(d)}
                    >
                      <small>
                        {["一", "二", "三", "四", "五", "六", "日"][i]}
                      </small>
                      <span
                        className={
                          plan.some(
                            (p) =>
                              p.date === d &&
                              dayStatus(p, checks) === "complete",
                          )
                            ? "filled"
                            : d === date
                              ? "selected"
                              : ""
                        }
                      >
                        {plan.some(
                          (p) =>
                            p.date === d && dayStatus(p, checks) === "complete",
                        ) ? (
                          <Check size={17} />
                        ) : (
                          Number(d.slice(-2))
                        )}
                      </span>
                    </button>
                  ))}
                </div>
              </section>
            </>
          )}
          {tab === "progress" && (
            <>
              <span className="eyebrow">一步一步，走過一年</span>
              <h1>我的讀經進度</h1>
              <section className="progress-summary">
                <div>
                  <strong>{finished}</strong>
                  <span>已完成天數</span>
                </div>
                <div>
                  <strong>
                    {Math.round((finished / 365) * 100)}
                    <small>%</small>
                  </strong>
                  <span>全年進度</span>
                </div>
                <progress value={finished} max="365" />
              </section>
              <div className="month-nav">
                <Icon
                  label="上個月"
                  onClick={() =>
                    M(
                      (m) =>
                        `2027-${String(Math.max(1, Number(m.slice(-2)) - 1)).padStart(2, "0")}`,
                    )
                  }
                >
                  <ChevronLeft />
                </Icon>
                <h2>2027 年 {Number(month.slice(-2))} 月</h2>
                <Icon
                  label="下個月"
                  onClick={() =>
                    M(
                      (m) =>
                        `2027-${String(Math.min(12, Number(m.slice(-2)) + 1)).padStart(2, "0")}`,
                    )
                  }
                >
                  <ChevronRight />
                </Icon>
              </div>
              <Calendar
                plan={plan}
                checks={checks}
                month={month}
                selected={date}
                onSelect={selectDate}
              />
              <div className="legend">
                <span>
                  <i className="complete" />
                  已完成
                </span>
                <span>
                  <i className="partial" />
                  部分完成
                </span>
                <span>
                  <i />
                  尚未完成
                </span>
              </div>
              <p className="muted">
                可以回到任何一天補讀。紀錄會保留實際勾選時間。
              </p>
            </>
          )}
          {tab === "group" && (
            <>
              <span className="eyebrow">一起讀，也彼此陪伴</span>
              <h1>我的小組</h1>
              <div className="group-actions">
                <button className="primary" onClick={() => S("join")}>
                  <Plus size={17} />
                  加入小組
                </button>
                {user.role === "leader" && (
                  <button className="secondary" onClick={() => S("create")}>
                    建立小組
                  </button>
                )}
              </div>
              {!groups.length && (
                <div className="empty">
                  <Users size={36} />
                  <h2>讓讀經多一份陪伴。</h2>
                  <p>
                    向小組長取得邀請碼，
                    <br />
                    加入後，他將能查看你的讀經完成狀況。
                  </p>
                </div>
              )}
              {groups.map((g) => (
                <section className="group" key={g.id}>
                  <div className="section-title group-heading">
                    <h2>{g.name}</h2>
                    <span className="badge">
                      {g.isLeader
                        ? "小組長"
                        : g.status === "pending"
                          ? "等待核准"
                          : "已加入"}
                    </span>
                    {g.isLeader && (
                      <div className="group-tools">
                        <Icon label={`更改 ${g.name} 名稱`} onClick={() => S({ kind: "renameGroup", group: g })}><Pencil size={17} /></Icon>
                        <Icon label={`刪除 ${g.name}`} onClick={() => S({ kind: "deleteGroup", group: g })}><Trash2 size={17} /></Icon>
                      </div>
                    )}
                  </div>
                  {g.isLeader ? (
                    <>
                      <details className="invite-details">
                        <summary>顯示邀請碼</summary>
                        <button className="invite" onClick={() => act(async () => {
                          await navigator.clipboard.writeText(g.code);
                        }, "邀請碼已複製")}>
                          <span>邀請碼 <b>{g.code}</b></span><Copy size={16} />
                        </button>
                      </details>
                      {!g.members.length && (
                        <p className="muted">
                          從使用者名單直接加入組員，也可以分享邀請碼。
                        </p>
                      )}
                      <button
                        className="secondary full"
                        style={{ marginTop: 12 }}
                        onClick={() => S({ kind: "directory", group: g })}
                      >
                        <Plus size={17} />
                        加入組員
                      </button>
                      {g.members.map((m) => (
                        <div className="member" key={m.id}>
                          <Avatar user={m} />
                          <div>
                            <b>{m.name}</b>
                            <small>
                              {m.status === "pending"
                                ? "申請加入小組"
                                : "已加入 · 查看閱讀紀錄"}
                            </small>
                          </div>
                          {m.status === "pending" ? (
                            <button
                              className="small-button"
                              disabled={busy}
                              onClick={() =>
                                act(async () => {
                                  await api(
                                    `/groups/${g.id}/members/${m.id}`,
                                    { status: "active" },
                                    "PUT",
                                  );
                                  await refresh();
                                }, "已核准加入")
                              }
                            >
                              核准
                            </button>
                          ) : (
                            <Icon
                              label={`查看 ${m.name} 的進度`}
                              onClick={() =>
                                act(async () =>
                                  MB({
                                    person: m,
                                    checks: await api(
                                      `/groups/${g.id}/progress/${m.id}`,
                                    ),
                                    group: g,
                                  }),
                                )
                              }
                            >
                              <ChevronRight />
                            </Icon>
                          )}
                          <Icon
                            label={`移除 ${m.name}`}
                            onClick={() => {
                              if (
                                confirm("移除此成員？他的個人讀經紀錄會保留。")
                              )
                                act(async () => {
                                  await api(
                                    `/groups/${g.id}/members/${m.id}`,
                                    { status: "remove" },
                                    "PUT",
                                  );
                                  await refresh();
                                });
                            }}
                          >
                            <X size={16} />
                          </Icon>
                        </div>
                      ))}
                    </>
                  ) : (
                    <>
                      <p className="muted">
                        {g.status === "pending"
                          ? "小組長核准後，才會開放查看你的完成進度。"
                          : "你已加入此小組；小組長可以直接加入成員並查看完成進度，不會取得你的密碼。"}
                      </p>
                      <button
                        className="text-button"
                        onClick={() => {
                          if (confirm("確定退出？個人進度會保留。"))
                            act(async () => {
                              await api(
                                `/groups/${g.id}/membership`,
                                null,
                                "DELETE",
                              );
                              await refresh();
                            });
                        }}
                      >
                        退出小組
                      </button>
                    </>
                  )}
                </section>
              ))}
            </>
          )}
          {tab === "group" && groups.some((g) => g.isLeader) && (
            <section className="group">
              <h2>本週同行狀況</h2>
              {groups
                .filter((g) => g.isLeader)
                .flatMap((g) =>
                  g.members
                    .filter((m) => m.status === "active")
                    .map((m) => (
                      <div className="member" key={g.id + m.id}>
                        <Avatar user={m} />
                        <div>
                          <b>{m.name}</b>
                          <small>{g.name}</small>
                        </div>
                        <div>
                          <b>
                            {m.todayStatus === "complete"
                              ? "今日已完成"
                              : m.todayStatus === "partial"
                                ? "今日部分完成"
                                : "今日尚未勾選"}
                          </b>
                          <small>
                            本週 {m.weekDone} / {m.weekTotal} 天（加入後至今日）
                          </small>
                        </div>
                      </div>
                    )),
                )}
            </section>
          )}
        </main>
      )}
      {reader === null && (
        <nav className="bottom" aria-label="主要導覽">
          {[
            ["today", "今日", BookOpen],
            ["progress", "進度", CalendarDays],
            ["group", "小組", Users],
          ].map(([key, label, Icon]) => (
            <button
              key={key}
              className={tab === key ? "active" : ""}
              onClick={() => {
                if (key === "today") {
                  const target =
                    today < "2027-01-01"
                      ? "2027-01-01"
                      : today > "2027-12-31"
                        ? "2027-12-31"
                        : today;
                  D(target);
                  M(target.slice(0, 7));
                }
                T(key);
                window.scrollTo({ top: 0, behavior: "instant" });
              }}
            >
              <Icon size={23} />
              <span>{label}</span>
            </button>
          ))}
        </nav>
      )}
      {modal === "settings" && (
        <Modal title="帳號與閱讀設定" close={() => S(null)}>
          <div className="account">
            <Avatar user={user} />
            <b>{user.name}</b>
            <span>{user.role === "leader" ? "小組長" : "同行者"}</span>
          </div>
          <label>
            字體大小 <span>{size}px</span>
            <input
              aria-label="閱讀字體大小"
              type="range"
              min="16"
              max="30"
              value={size}
              onChange={(e) => Z(Number(e.target.value))}
            />
          </label>
          <button className="secondary full" onClick={() => A(!dark)}>
            {dark ? <Sun size={18} /> : <Moon size={18} />}{" "}
            {dark ? "切換明亮模式" : "切換深色模式"}
          </button>
          {user.role !== "leader" && (
            <button className="secondary full" onClick={() => S("leader")}>
              <ShieldCheck size={17} />
              啟用小組長資格
            </button>
          )}
          <button
            className="secondary full"
            onClick={() =>
              act(async () => {
                await api("/logout", {});
                U(null);
                K([]);
                G([]);
                S(null);
                R(null);
                MB(null);
              })
            }
          >
            <LogOut size={17} />
            登出
          </button>
        </Modal>
      )}
      {modal?.kind === "directory" && (
        <MemberDirectory
          group={modal.group}
          close={() => S(null)}
          onAdded={refresh}
        />
      )}
      {modal?.kind === "renameGroup" && (
        <Modal title="更改小組名稱" close={() => S(null)}>
          <form onSubmit={(event) => {
            event.preventDefault();
            const name = new FormData(event.currentTarget).get("name");
            act(async () => {
              await api(`/groups/${modal.group.id}`, { name }, "PUT");
              await refresh();
              S(null);
            }, "小組名稱已更新");
          }}>
            <label>小組名稱<input name="name" defaultValue={modal.group.name} maxLength={60} required autoFocus /></label>
            <button className="primary full" disabled={busy}>儲存名稱</button>
          </form>
        </Modal>
      )}
      {modal?.kind === "deleteGroup" && (
        <Modal title="刪除小組" close={() => S(null)}>
          <p>確定刪除「{modal.group.name}」？小組與成員關係會移除，邀請碼也會失效；每個人的讀經紀錄會保留。</p>
          <div className="confirm-actions">
            <button className="secondary" onClick={() => S(null)}>取消</button>
            <button className="danger-button" disabled={busy} onClick={() => act(async () => {
              await api(`/groups/${modal.group.id}`, null, "DELETE");
              await refresh();
              S(null);
            }, "小組已刪除")}>刪除小組</button>
          </div>
        </Modal>
      )}
      {["join", "create"].includes(modal) && (
        <Modal
          title={modal === "join" ? "加入小組" : "建立小組"}
          close={() => S(null)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const v = new FormData(e.currentTarget).get("value");
              act(
                async () => {
                  await api(
                    modal === "join" ? "/groups/join" : "/groups",
                    modal === "join" ? { code: v } : { name: v },
                  );
                  await refresh();
                  S(null);
                },
                modal === "join" ? "已送出申請" : "小組已建立",
              );
            }}
          >
            <label>
              {modal === "join" ? "小組邀請碼" : "小組名稱"}
              <input required name="value" maxLength={60} autoFocus />
            </label>
            {modal === "join" && (
              <p className="muted">
                送出代表你同意：核准後，小組長可以查看你的讀經完成日期與段落。
              </p>
            )}
            <button className="primary full" disabled={busy}>
              確認
            </button>
          </form>
        </Modal>
      )}
      {modal === "leader" && (
        <Modal title="啟用小組長資格" close={() => S(null)}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const code = new FormData(e.currentTarget).get("code");
              act(async () => {
                await api("/leader", { code });
                await refresh();
                S(null);
              }, "小組長資格已啟用");
            }}
          >
            <label>
              管理者提供的授權碼
              <input name="code" type="password" required autoComplete="off" />
            </label>
            <button className="primary full" disabled={busy}>
              確認授權
            </button>
          </form>
        </Modal>
      )}
      {member && (
        <Modal title={member.person.name + "的閱讀紀錄"} close={() => MB(null)}>
          <MemberProgressSummary plan={plan} checks={member.checks} today={today} joined={member.person.joined} />
          <input
            aria-label="組員進度月份"
            type="month"
            min="2027-01"
            max="2027-12"
            value={month}
            onChange={(e) => e.target.value && M(e.target.value)}
          />
          <Calendar
            plan={plan}
            checks={member.checks}
            month={month}
            onSelect={(d) => MB({ ...member, selected: d })}
          />
          {member.selected && (
            <section className="member-detail">
              <h3>{fmt(member.selected)}</h3>
              {plan
                .find((p) => p.date === member.selected)
                ?.references.map((ref, i) => (
                  <p key={ref}>
                    {member.checks.some(
                      (c) => c.date === member.selected && c.part === i,
                    )
                      ? "✓"
                      : "○"}{" "}
                    {ref}
                  </p>
                ))}
            </section>
          )}
          <p className="muted">
            僅供關懷參考；尚未勾選不代表沒有閱讀。個人紀錄僅能由本人修改。
          </p>
        </Modal>
      )}
    </div>
  );
}
function MemberProgressSummary({ plan, checks, today, joined }) {
  const summary = memberSummary(plan, checks, today, joined);
  return (
    <section className="progress-summary" aria-label="組員讀經摘要">
      <div><strong>{summary.completed}</strong><span>已完成天數</span></div>
      <div><strong>{summary.partial}</strong><span>部分完成</span></div>
      <div><strong>{summary.recentCompleted}/{summary.recentTotal}</strong><span>最近七個計畫日</span></div>
      <div><strong>{summary.streak}</strong><span>連續完成天數</span></div>
      <p>最近勾選：{summary.last ? fmt(summary.last) : "尚無紀錄"} · 已到日期 {summary.eligible} 天</p>
    </section>
  );
}
function Modal({ title, close, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const old = document.body.style.overflow;
    const previous = document.activeElement;
    document.body.style.overflow = "hidden";
    ref.current?.querySelector("button, input, select")?.focus();
    const key = (e) => {
      if (e.key === "Escape") close();
      if (e.key === "Tab") {
        const elements = [
          ...ref.current.querySelectorAll(
            "button:not(:disabled), input:not(:disabled), select:not(:disabled), summary, a[href]",
          ),
        ].filter((el) => el.getClientRects().length);
        const first = elements[0],
          last = elements.at(-1);
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last?.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first?.focus();
        }
      }
    };
    window.addEventListener("keydown", key);
    return () => {
      document.body.style.overflow = old;
      window.removeEventListener("keydown", key);
      previous?.focus?.();
    };
  }, []);
  return (
    <div
      className="backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        ref={ref}
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header>
          <h2>{title}</h2>
          <Icon label="關閉" onClick={close}>
            <X />
          </Icon>
        </header>
        {children}
      </section>
    </div>
  );
}
function MemberDirectory({ group, close, onAdded }) {
  const [query, setQuery] = useState(""),
    [page, setPage] = useState(1),
    [result, setResult] = useState({ users: [], total: 0 }),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [adding, setAdding] = useState(null),
    [message, setMessage] = useState("");
  const revision = useRef(0);
  useEffect(() => {
    const current = ++revision.current;
    setLoading(true);
    setError("");
    const timer = setTimeout(
      () =>
        api(
          `/groups/${group.id}/directory?q=${encodeURIComponent(query)}&page=${page}`,
        )
          .then((data) => {
            if (current === revision.current) setResult(data);
          })
          .catch((e) => {
            if (current === revision.current) setError(e.message);
          })
          .finally(() => {
            if (current === revision.current) setLoading(false);
          }),
      200,
    );
    return () => {
      clearTimeout(timer);
      revision.current++;
    };
  }, [group.id, query, page]);
  async function add(person) {
    setAdding(person.id);
    setError("");
    try {
      await api(`/groups/${group.id}/members`, { userId: person.id });
      setResult((old) => ({
        ...old,
        users: old.users.map((u) =>
          u.id === person.id ? { ...u, membership: "active" } : u,
        ),
      }));
      setMessage(`已將 ${person.name} 加入 ${group.name}`);
      await onAdded();
    } catch (e) {
      setError(e.message);
    } finally {
      setAdding(null);
    }
  }
  return (
    <Modal title={`加入組員 · ${group.name}`} close={close}>
      <label>
        搜尋已註冊使用者
        <input
          aria-label="搜尋使用者名字"
          type="search"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
          placeholder="輸入名字，或瀏覽下方名單"
        />
      </label>
      <p className="muted">
        加入後即可查看此人的讀經進度，不需等待組員核准。名單僅顯示名字與頭像；同名者請先確認，避免加錯人。
      </p>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {message && (
        <p className="muted" role="status">
          {message}
        </p>
      )}
      {loading ? (
        <p role="status" className="muted">
          讀取使用者名單…
        </p>
      ) : (
        <>
          <p className="muted">共 {result.total} 位使用者</p>
          {result.users.map((person) => (
            <div className="member" key={person.id}>
              <Avatar user={person} />
              <div>
                <b>{person.name}</b>
                <small>
                  {person.membership === "active"
                    ? "已在小組"
                    : person.membership === "pending"
                      ? "已申請加入"
                      : "尚未加入此小組"}
                </small>
              </div>
              <button
                className="small-button"
                disabled={!!adding || person.membership === "active"}
                onClick={() => add(person)}
              >
                {adding === person.id
                  ? "加入中…"
                  : person.membership === "active"
                    ? "已加入"
                    : "加入"}
              </button>
            </div>
          ))}
          {!result.users.length && (
            <p className="muted">找不到相符的使用者。</p>
          )}
          <div className="directory-pages">
            <button
              className="secondary"
              disabled={page <= 1 || !!adding}
              onClick={() => setPage(page - 1)}
            >
              上一頁
            </button>
            <span>
              {page} / {Math.max(1, Math.ceil(result.total / 20))}
            </span>
            <button
              className="secondary"
              disabled={page * 20 >= result.total || !!adding}
              onClick={() => setPage(page + 1)}
            >
              下一頁
            </button>
          </div>
        </>
      )}
    </Modal>
  );
}
function Calendar({ plan, checks, month, selected, onSelect }) {
  const days = plan.filter((p) => p.date.startsWith(month));
  const offset = (new Date(month + "-01T12:00:00").getDay() + 6) % 7;
  return (
    <div className="calendar">
      <div className="calendar-grid">
        {["一", "二", "三", "四", "五", "六", "日"].map((w) => (
          <small key={w}>{w}</small>
        ))}
        {Array.from({ length: offset }, (_, i) => (
          <span key={"blank" + i} />
        ))}
        {days.map((d) => (
          <button
            aria-label={`${fmt(d.date)} ${dayStatus(d, checks) === "complete" ? "已完成" : dayStatus(d, checks) === "partial" ? "部分完成" : "尚未完成"}`}
            key={d.date}
            className={
              dayStatus(d, checks) + (d.date === selected ? " current" : "")
            }
            onClick={() => onSelect(d.date)}
          >
            {Number(d.date.slice(-2))}
            {dayStatus(d, checks) === "complete" && <Check size={12} />}
          </button>
        ))}
      </div>
    </div>
  );
}
createRoot(document.getElementById("root")).render(<App />);
