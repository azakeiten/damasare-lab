/* だまされ体験ラボ：画面と進行のエンジン。シナリオ本体は data/*.js が window.DL.scenarios に積む */
(() => {
"use strict";

const SCENARIOS = (window.DL && window.DL.scenarios) || [];
const DEBRIEF = (window.DL && window.DL.debrief) || {};
/* GitHub Pages で開かれたときはそのURLを、それ以外では公開ページのURLをシェアに使う */
const PAGES_URL = "https://azakeiten.github.io/damasare-lab/";
const SHARE_URL = /github\.io$/.test(location.hostname) ? location.origin + location.pathname : PAGES_URL;
/* 企画・制作の表記。フッター・ホーム・授業ページに表示される */
const ORG = { name: "AZAKEI（麻経）", note: "麻布中学校・高等学校 経済系同好会", url: "https://azakeiten.github.io/" };

/* サインを8つの系統にまとめる。図鑑とグラフの軸になる */
const CATS = {
  umai:    { n: "うますぎる話",     ic: "甘", d: "楽・確実・高収入・特別。条件が良すぎる話は、まず疑う。" },
  isogi:   { n: "急かす",           ic: "急", d: "今だけ・残りわずか・今日中に。考える時間を奪う言葉。" },
  himitsu: { n: "秘密・場所を移す", ic: "隠", d: "別のアプリへ、アプリの外へ、誰にも言わないで。" },
  kane:    { n: "先にお金",         ic: "￥", d: "登録料・先払い・借金・電子マネーなど、払い方の指定。" },
  kojin:   { n: "個人情報",         ic: "鍵", d: "身分証・顔写真・認証コード・パスワード・カード番号。" },
  kankei:  { n: "気持ちや関係を使う", ic: "心", d: "好意・先輩後輩・罪悪感・不安・脅し。断りにくくする。" },
  jouken:  { n: "小さな条件",       ic: "細", d: "継続購入・分割・手数料・解約条件。総額で考える。" },
  tsuuchi: { n: "いきなりの通知",   ic: "通", d: "SMS・警告画面・友だちを名のるメッセージ。リンクを押す前に。" },
  soudan:  { n: "相談・被害のあと", ic: "話", d: "ひとりで抱えない。取り戻せますという二次被害にも注意。" }
};
const GENRES = {
  kasegu: { n: "かせぐ話", h: 28 },
  kau:    { n: "買う・推す", h: 335 },
  net:    { n: "スマホ・ネット", h: 205 },
  deai:   { n: "出会い・誘い", h: 265 },
  kurashi: { n: "くらし・契約", h: 165 }
};
const QUIZ = [
  { q: "もっとお金をかせぎたい、と思うことがよくある", s: ["side", "yami", "koza", "course"], type: "がんばり屋タイプ" },
  { q: "投資や「お金を増やす方法」に興味がある", s: ["celeb", "invest", "romance"], type: "資産づくりタイプ" },
  { q: "推し活やほしいもののために、SNSやフリマをよく見る", s: ["ticket", "tousen", "flea", "nisetsuhan"], type: "推し活タイプ" },
  { q: "SNSの投稿を、よくシェアや拡散をする", s: ["bokin", "tousen", "takeover"], type: "シェア好きタイプ" },
  { q: "家族や祖父母のことが、ときどき心配になる", s: ["oreore", "kyufu", "phishing"], type: "家族思いタイプ" },
  { q: "マッチングアプリやSNSで、知らない人とやり取りすることがある", s: ["romance", "side", "scout"], type: "つながりタイプ" },
  { q: "クレジットカードや後払いを使っている（使ってみたい）", s: ["pay", "genkinka", "esthe"], type: "キャッシュレスタイプ" },
  { q: "先輩や友だちの誘いを断るのが、ちょっと苦手", s: ["multi", "invest", "casino"], type: "やさしいタイプ" },
  { q: "就活や将来のことを考えると、不安になる", s: ["shukatsu", "course", "side"], type: "将来まじめタイプ" },
  { q: "一人暮らしをしている、またはもうすぐ始める", s: ["chintai", "kyufu", "genkinka"], type: "ひとり立ちタイプ" },
  { q: "スマホの通知やリンクは、とりあえずタップしがち", s: ["phishing", "support", "takeover"], type: "タップ早押しタイプ" }
];
const ENDLAB = { safe: "被害なし", partial: "被害を最小限に", bad: "被害にあった" };
const STAMP = { safe: "SAFE", partial: "ギリギリ", bad: "OUT" };
const TEMPO = { normal: 1, fast: 0.4, instant: 0 };

/* ===== 保存（この端末のブラウザだけ） ===== */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
};
let progress = store.get("dl3-progress", {}) || {};
let prefs = Object.assign({ tempo: "normal", fs: "m" }, store.get("dl3-prefs", {}));
if (!(prefs.tempo in TEMPO)) prefs.tempo = "normal";
const saveProgress = () => store.set("dl3-progress", progress);
const savePrefs = () => store.set("dl3-prefs", prefs);
const prog = (id) => {
  const p = (progress[id] ||= { ends: [], signs: {}, plays: 0 });
  p.ends ||= []; p.signs ||= {}; p.plays ||= 0;
  return p;
};

/* ===== 小道具 ===== */
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const byId = (id) => SCENARIOS.find((s) => s.id === id) || (/^mix-\d+$/.test(id || "") ? genScenario(+id.slice(4)) : null);
const endIds = (sc) => Object.keys(sc.nodes).filter((k) => sc.nodes[k].end);
/* ミヌケの着せかえ：見抜きレベルで手に入るアクセサリー（64×64の座標で、顔に重ねて描く） */
const WEAR = {
  none:   { n: "なし", lv: 0, g: "" },
  glass:  { n: "まるメガネ", lv: 3, g: `<g fill="none" stroke="#1B2534" stroke-width="2.6"><circle cx="23" cy="38" r="7"/><circle cx="41" cy="38" r="7"/><path d="M30 38h4M16 36l-6-3M48 36l6-3"/></g><g fill="#fff" opacity=".35"><circle cx="20.5" cy="35.5" r="2.4"/><circle cx="38.5" cy="35.5" r="2.4"/></g>` },
  hat:    { n: "探偵の帽子", lv: 6, g: `<path d="M6 21c8-3 44-3 52 0l-3 4H9z" fill="#6B4A2B" stroke="#1B2534" stroke-width="2"/><path d="M15 21c1-11 8-16 17-16s16 5 17 16" fill="#8A5E36" stroke="#1B2534" stroke-width="2"/><path d="M15 17h34" stroke="#C9A227" stroke-width="3"/>` },
  phones: { n: "ヘッドホン", lv: 10, g: `<path d="M8 36c0-17 11-29 24-29s24 12 24 29" fill="none" stroke="#1E3A5F" stroke-width="4" stroke-linecap="round"/><rect x="2" y="31" width="10" height="15" rx="4" fill="#1E3A5F" stroke="#1B2534" stroke-width="2"/><rect x="52" y="31" width="10" height="15" rx="4" fill="#1E3A5F" stroke="#1B2534" stroke-width="2"/><circle cx="7" cy="38.5" r="2" fill="#C9A227"/><circle cx="57" cy="38.5" r="2" fill="#C9A227"/>` },
  scarf:  { n: "マフラー", lv: 15, g: `<path d="M12 52c6 6 14 9 20 9s14-3 20-9l2 5c-6 6-14 9-22 9s-16-3-22-9z" fill="#C8463A" stroke="#1B2534" stroke-width="2"/><path d="M40 58l4 6h6l-4-7" fill="#C8463A" stroke="#1B2534" stroke-width="2"/><path d="M16 56l2 2M24 59l1 3M33 60v3" stroke="#F2C9A5" stroke-width="2"/>` },
  crown:  { n: "王冠", lv: 20, g: `<path d="M18 14l3-11 6 7 5-9 5 9 6-7 3 11z" fill="#E3C25A" stroke="#1B2534" stroke-width="2" stroke-linejoin="round"/><circle cx="32" cy="10" r="2" fill="#C8463A"/><circle cx="24" cy="12" r="1.5" fill="#2F9E62"/><circle cx="40" cy="12" r="1.5" fill="#2F7BD6"/>` }
};
let wearMemo = { t: 0, k: "", w: "none" };
const wearNow = () => {
  const w = WEAR[prefs.wear] ? prefs.wear : "none", now = Date.now();
  if (wearMemo.k === w && now - wearMemo.t < 1000) return wearMemo.w;
  wearMemo = { t: now, k: w, w: lvInfo().lv >= WEAR[w].lv ? w : "none" };
  return wearMemo.w;
};
const mascot = (cls, wearId) => `<svg class="mascot ${cls || ""}" viewBox="-2 -2 68 68" aria-hidden="true"><use href="#minuke" x="0" y="0" width="64" height="64"></use>${WEAR[wearId || wearNow()].g}</svg>`;
const lvl = (n) => "★".repeat(n) + "☆".repeat(3 - n);
const levelName = (n) => ["", "かんたん", "ふつう", "むずかしい"][n] || "";
function orgBadge() {
  if (!ORG.name) return "";
  return `<a class="org" href="${esc(ORG.url || "#")}" target="_blank" rel="noopener"><span class="org-word">AZA<i>KEI</i></span><span class="org-seal" aria-hidden="true">麻経</span><span class="org-txt"><small>企画・制作</small>${esc(ORG.note)}</span></a>`;
}
function toast(msg) {
  const t = document.createElement("div");
  t.className = "toast"; t.textContent = msg; t.setAttribute("role", "status");
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2200);
}
function totals() {
  let signs = 0, ends = 0, gotEnds = 0, caught = 0, met = 0, cleared = 0;
  SCENARIOS.forEach((sc) => {
    const p = progress[sc.id];
    signs += Object.keys(sc.signs).length; ends += endIds(sc).length;
    if (p) {
      gotEnds += (p.ends || []).length;
      Object.values(p.signs || {}).forEach((v) => { met++; if (v === "caught") caught++; });
      if ((p.ends || []).length) cleared++;
    }
  });
  return { signs, ends, gotEnds, caught, met, cleared };
}

/* 学びのコース：テーマごとに話をまとめて、順番に体験できるようにする */
const COURSES = [
  { id: "first", n: "はじめての5本", d: "まずはここから。よくあるトラブルを一通り体験します。", s: ["phishing", "side", "ticket", "oreore", "takeover"] },
  { id: "sns", n: "スマホ・SNS編", d: "通知、リンク、DM、アプリ。毎日さわるスマホの中のサイン。", s: ["phishing", "takeover", "teishi", "apk", "qrpay", "aivoice", "shashin", "shindan", "teiki", "kyohaku", "sim", "sakura", "nft", "akarom", "crowd", "diet", "etc", "jewel", "aiapp", "shoken", "kaizoku", "reply", "points", "shareacct", "aikoi", "shomei", "otoshimono", "haishin", "sakujo", "cheat", "machigai", "utsuteru", "isan", "gametomo", "kaiyaku", "zeikin", "wangiri", "uwasa", "nayami", "badge", "vpn", "yt", "kashiacct", "shukudai", "coupon", "narisumashi", "chain", "kakeibo", "group", "code", "speedup", "kenshin", "portal", "chosaku", "ichi", "qrlogin", "goukaku", "follower", "giftwari", "airdrop", "shiryoku", "sensei", "iede", "jidori", "shotaijo", "sumahokashi", "jusho", "kyoju", "jidouonsei", "gameshop", "azuke", "satooya", "shoukin", "gakkouhi", "chubaito", "mynacard", "omamori", "taimaa", "shinaka", "fukuri", "betatest", "nenrei", "metaverse", "gamekoi", "aiphoto"] },
  { id: "hitori", n: "ひとり暮らし準備編", d: "部屋探し、引っ越し、回線、カード。新生活の前に。", s: ["chintai", "kaishu", "denki", "rental", "koukuuken", "kariru", "hikkoshi", "hoshou", "touhin", "water", "gas", "cashback", "kokusei", "gaichu", "takuhai", "koushin", "share", "gakunen", "cardtel", "suido", "kaisen", "wifi", "okuritsuke", "gakuhi", "sotsuaru", "catch", "taikyo", "hakobi", "battery", "tire", "carshare", "petsagashi", "sitter", "host", "escrow", "passport", "kanojo", "roomshare", "minpaku", "ikkatsu", "daikou", "gogaku", "kirinuki", "gakuwaripc", "roommate", "kasai", "kadenset"] },
  { id: "oshi", n: "推し活編", d: "チケット、応援広告、課金。好きな気持ちにつけこむ話。", s: ["ticket", "nariori", "ouen", "collab", "esports", "chusen", "livecom", "oripa", "replica", "kyoudou", "sotsuryo", "tousan", "misanga", "shirotaku", "photo", "toreka", "kuruma", "karakon", "shikijo", "seifuku", "hoshouden", "lease", "shincho", "fanclub", "doukou", "seiyuu", "uketori", "tatekae", "taikai", "shuuri", "kakin", "gameacct", "liver", "sports", "archive", "henpin", "cutmodel", "itaba", "cosplay", "noruma", "nyukin", "nagesen", "ainori", "haishinlive", "fukubukuro"] },
  { id: "shinro", n: "進学・就職編", d: "入学、サークル、バイト、就活。新しい環境のはじまりに。", s: ["kyokasho", "buhi", "pcmonitor", "shuppan", "ceo", "taishoku", "konkatsu", "ocampus", "shanai", "sankousho", "option", "kakomon", "volunteer", "shoumei", "daihitsu", "circle", "baito", "offapp", "kenshuhi", "report", "gakuwari", "suisen", "shogakukin", "intern", "eikaiwa", "visa", "coaching", "menkyo", "haitatsu", "shukatsu", "course", "kyozai", "ryugaku", "meikan", "hoikuen", "hojokin", "kaedama", "kogitte", "obhoumon", "gakusai", "programming", "shashinkan", "resort", "gd", "ongaku", "shutsugan", "tekisei", "kyuryo", "kaki", "owahara", "jukensoudan", "ryou", "katei", "shukatsuagent"] },
  { id: "okane", n: "お金の話編", d: "投資、借金、出資。「もうかる」「借りられる」の裏側。", s: ["invest", "multi", "yami", "kojinyushi", "genkinka", "pay", "saimu", "kigyo", "meigi", "acctbuy", "kyuyo", "shuuekika", "shutten", "sakurabaito", "shikaku", "wagyu", "gaika", "shinkoku", "hp", "gym", "mansion", "torimodoshi", "yosou", "seikei", "task", "salon", "doga", "dousoukai", "kaigai", "shoukaiya", "kaiga", "naishoku", "otoshidama", "kouryuukai", "dropship", "chiken", "seinen", "mujin", "kujibiki", "souzoku", "classt", "reform", "omatome", "bouhan", "meigiloan", "fukkyu", "yubiwa", "torihikisaki", "asobikasegu", "chuukosha", "sedori", "kaji", "nenmatsu"] },
  { id: "kazoku", n: "家族を守る編", d: "祖父母や親にかかってくる電話や訪問。あなたが気づいて、伝える番。", s: ["oreore", "kazokuline", "oshikai", "hoken", "saimin", "bousai", "sumaho", "solar", "shoukaki", "kotsumitsudo", "hagaki", "daibiki", "surikae", "apoden", "mikoukai", "loto", "reji", "mizu", "sougi", "shouhinken", "nenkin", "seizen", "haka", "rusuban", "kuyou", "kani", "shinbun", "kaigo", "akiya", "gojokai", "aircon", "tablet", "kidsmodel", "nisepolice", "mynahoken", "tenken", "kyufu", "cardtel", "henkin", "kanpukin", "leaseback", "ninchi", "hochouki", "shinsatsu", "yukioroshi", "atm", "eiei", "genya", "hakajimai", "fusa", "keitaimibarai", "depart", "popup", "rokuon", "kagi", "futon", "idenshi", "terebi", "tenjikai", "chousa", "onetime", "jichikai", "sentei", "gold", "tokutai", "osechi", "linetoushi"] }
];
const cleared = (id) => !!(progress[id] && (progress[id].ends || []).length);
const courseOf = (c) => c.s.map(byId).filter(Boolean);
function coursesHTML() {
  return `<section class="sec" aria-label="学びのコース"><div class="sec-h"><h2>学びのコース</h2><p>テーマごとに、話を順番にまとめました。気になるところから、ひとつずつ。</p></div>
    <div class="courses">${COURSES.map((c) => {
      const list = courseOf(c), done = list.filter((s) => cleared(s.id)).length, nx = list.find((s) => !cleared(s.id));
      const pct = Math.round((done / list.length) * 100);
      return `<a class="course${done === list.length ? " done" : ""}${prefs.course === c.id ? " on" : ""}" href="#${(nx || list[0]).id}" data-course="${c.id}">
        <div class="co-top"><b>${esc(c.n)}</b><span class="co-n">${done === list.length ? "修了・証あり" : `${done} / ${list.length}`}</span></div>
        <span class="co-d">${esc(c.d)}</span>
        <span class="co-bar" aria-hidden="true"><i style="width:${pct}%"></i></span>
        <span class="co-dots" aria-hidden="true">${list.map((s) => `<i class="${cleared(s.id) ? "ok" : ""}" title="${esc(s.tag)}"></i>`).join("")}</span>
        <i class="co-go">${done === list.length ? "もう一度ふりかえる →" : nx ? `次：${esc(nx.tag)} →` : ""}</i></a>`;
    }).join("")}</div></section>`;
}
function bindCourses(root) {
  root.querySelectorAll("[data-course]").forEach((a) => a.addEventListener("click", () => { prefs.course = a.dataset.course; savePrefs(); }));
}
/* いま進めているコースの、次の話（なければ null） */
function courseNext(sc) {
  const c = COURSES.find((x) => x.id === prefs.course);
  if (!c || !c.s.includes(sc.id)) return null;
  const list = courseOf(c);
  const nx = list.find((s) => s !== sc && !cleared(s.id));
  return nx ? { c, s: nx, done: list.filter((s) => cleared(s.id)).length, all: list.length } : { c, s: null, done: list.length, all: list.length };
}

/* ===== つづけた日カレンダー：体験した日を、16週間のマス目に色でならべる ===== */
function heatHTML() {
  const log = store.get("dl3-log", []) || [];
  const by = {};
  log.forEach((x) => { const k = dayKey(new Date(x.t)); by[k] = (by[k] || 0) + 1; });
  (store.get("dl3-days", []) || []).forEach((k) => { if (!by[k]) by[k] = 1; });
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const W = 16, start = new Date(today); start.setDate(start.getDate() - today.getDay() - (W - 1) * 7);
  /* 連続日数：今日（まだなら昨日）からさかのぼる */
  let stk = 0; const c = new Date(today); if (!by[dayKey(c)]) c.setDate(c.getDate() - 1);
  while (by[dayKey(c)]) { stk++; c.setDate(c.getDate() - 1); }
  /* いちばん長い連続 */
  const keys = Object.keys(by).map((k) => { const [y, m, d] = k.split("-").map(Number); return new Date(y, m - 1, d).getTime(); }).sort((a, b) => a - b);
  let best = 0, run = 0, prev = null;
  keys.forEach((t) => { run = prev != null && Math.round((t - prev) / 864e5) === 1 ? run + 1 : 1; best = Math.max(best, run); prev = t; });
  const lv = (n) => (n >= 5 ? 4 : n >= 3 ? 3 : n >= 2 ? 2 : n ? 1 : 0);
  const cols = [], months = [];
  for (let w = 0; w < W; w++) {
    const cells = [];
    for (let d = 0; d < 7; d++) {
      const day = new Date(start); day.setDate(start.getDate() + w * 7 + d);
      if (d === 0 && (w === 0 || day.getDate() <= 7)) months.push([w, `${day.getMonth() + 1}月`]);
      const fut = day > today, n = by[dayKey(day)] || 0;
      cells.push(fut ? `<i class="hm-c fut" aria-hidden="true"></i>` : `<i class="hm-c l${lv(n)}${+day === +today ? " now" : ""}" title="${day.getMonth() + 1}月${day.getDate()}日：${n ? `${n}話` : "なし"}"></i>`);
    }
    cols.push(`<div class="hm-col">${cells.join("")}</div>`);
  }
  const msg = !keys.length ? "1本体験すると、今日のマスに色がつきます。" : stk >= 7 ? `${stk}日つづいています。見抜く力が、くらしの一部になってきました。` : stk >= 2 ? `${stk}日つづいています。明日も1話、どうですか？` : by[dayKey(today)] ? "今日も体験しました。明日もつづけて、連続記録をのばそう。" : "今日はまだです。1話3分から。";
  const active = Object.keys(by).length;
  return `<section class="sec hm-sec" id="heat" aria-label="つづけた日カレンダー"><div class="sec-h"><h2>つづけた日カレンダー</h2><p>体験した日に色がつきます。毎日少しずつが、いちばんの守りです。</p></div>
    <div class="hm-box">
      <div class="hm-stats"><div><b>${stk}</b><span>日連続</span></div><div><b>${best}</b><span>最長の連続</span></div><div><b>${active}</b><span>体験した日</span></div></div>
      <div class="hm-scroll"><div class="hm-grid" role="img" aria-label="過去${W}週間の体験した日：${active}日、連続${stk}日">
        <div class="hm-months" aria-hidden="true">${months.map(([w, m]) => `<span style="grid-column:${w + 1}">${m}</span>`).join("")}</div>
        <div class="hm-days" aria-hidden="true"><span></span><span>月</span><span></span><span>水</span><span></span><span>金</span><span></span></div>
        <div class="hm-cols">${cols.join("")}</div></div></div>
      <div class="hm-foot"><p class="hm-msg">${mascot("sm")}<span>${esc(msg)}</span></p>
        <span class="hm-leg" aria-hidden="true">少<i class="hm-c l0"></i><i class="hm-c l1"></i><i class="hm-c l2"></i><i class="hm-c l3"></i><i class="hm-c l4"></i>多</span></div>
    </div></section>`;
}
/* ふりかえり帳：体験の記録を、新しい順に */
function logPlay(sc, id, n, caught, missed) {
  const log = store.get("dl3-log", []) || [];
  log.push({ id: sc.id, e: id, end: n.end, c: caught, m: missed, t: Date.now() });
  store.set("dl3-log", log.slice(-300));
}
function journalHTML() {
  const log = (store.get("dl3-log", []) || []).filter((x) => byId(x.id)).slice().reverse();
  const head = `<div class="sec-h"><h2>ふりかえり帳</h2><p>あなたが体験した話と、たどりついた結末の記録です。この端末の中だけに保存されます。</p><a class="btn small jr-wrap" href="#wrap">${wrapYear()}年の「見抜きの1年」を見る</a></div>`;
  if (!log.length) return `<section class="sec" aria-label="ふりかえり帳">${head}<div class="jr-empty">${mascot("md")}<span>まだ記録がありません。シナリオを1本体験すると、ここに残ります。</span><a class="btn small primary" href="#${(nextUnplayed() || SCENARIOS[0]).id}">体験してみる</a></div></section>`;
  const fmt = (t) => { const d = new Date(t); return `${d.getMonth() + 1}月${d.getDate()}日`; };
  const days = [];
  log.slice(0, 40).forEach((x) => { const k = fmt(x.t); let g = days.find((d) => d.k === k); if (!g) days.push((g = { k, items: [] })); g.items.push(x); });
  const cnt = { safe: 0, partial: 0, bad: 0 }; log.forEach((x) => cnt[x.end]++);
  const notes = notesGet(), shownNote = new Set();
  return `<section class="sec" aria-label="ふりかえり帳">${head}
    <div class="jr-sum"><span><b>${log.length}</b>回の体験</span><span class="safe"><b>${cnt.safe}</b>被害なし</span><span class="partial"><b>${cnt.partial}</b>最小限</span><span class="bad"><b>${cnt.bad}</b>被害にあった</span></div>
    <div class="journal">${days.map((d) => `<div class="jr-day"><span class="jr-date">${d.k}</span><ul>${d.items.map((x) => {
      const sc = byId(x.id), node = sc.nodes[x.e] || {};
      const tm = new Date(x.t), hm = `${tm.getHours()}:${String(tm.getMinutes()).padStart(2, "0")}`;
      return `<li class="jr-${x.end}"><span class="jr-dot" aria-hidden="true"></span><div><small>${hm}　${esc(sc.tag)}　<span class="label ${x.end}">${ENDLAB[x.end]}</span></small>
        <b>${esc(node.h || sc.title)}</b><span>気づけたサイン ${x.c}・見逃したサイン ${x.m}</span>${notes[x.id] && !shownNote.has(x.id) && shownNote.add(x.id) ? `<em class="jr-note"><i>メモ</i>${esc(notes[x.id].t)}</em>` : ""}</div><a class="linkbtn" href="#${sc.id}">もう一度</a></li>`;
    }).join("")}</ul></div>`).join("")}</div>
    ${log.length > 40 ? `<p class="hint">新しい40件を表示しています。</p>` : ""}</section>`;
}

/* ===== 気づきメモ：話を終えたら「次はこうする」をひとこと残す（この端末の中だけ） ===== */
const notesGet = () => store.get("dl3-notes", {}) || {};
function noteHTML(sc) {
  const d = DEBRIEF[sc.id] || {}, cur = (notesGet()[sc.id] || {}).t || "";
  const ideas = [...new Set([(d.after || [])[0], (d.say || []).find((x) => !/^（/.test(x)), "その場で決めずに、家族に話す"].filter(Boolean))].slice(0, 3);
  return `<div class="note-box"><div class="side-h"><h2>気づきメモ</h2><span>次はこうする、をひとこと</span></div>
    <textarea id="noteIn" rows="2" maxlength="120" placeholder="例：知らない人からのお金の話は、まず親に見せる">${esc(cur)}</textarea>
    <div class="note-row">${ideas.map((t, i) => `<button class="chipbtn sm" type="button" data-nidea="${i}">${esc(t)}</button>`).join("")}<button class="btn small primary" type="button" id="noteSave">メモを保存</button></div>
    <p class="note-hint">メモは、図鑑のページの「ふりかえり帳」に残ります。この端末の中だけに保存され、どこにも送られません。</p></div>`;
}
function bindNote(sc) {
  if (!$("noteIn")) return;
  const d = DEBRIEF[sc.id] || {};
  const ideas = [...new Set([(d.after || [])[0], (d.say || []).find((x) => !/^（/.test(x)), "その場で決めずに、家族に話す"].filter(Boolean))].slice(0, 3);
  document.querySelectorAll("[data-nidea]").forEach((b) => (b.onclick = () => { const t = ideas[+b.dataset.nidea]; const v = $("noteIn").value.trim(); $("noteIn").value = v ? `${v}　${t}` : t; $("noteIn").focus(); }));
  $("noteSave").onclick = () => {
    const v = maskTx($("noteIn").value.trim()), all = notesGet();
    if (!v) { delete all[sc.id]; store.set("dl3-notes", all); toast("メモを消しました"); return; }
    const first = !all[sc.id]; all[sc.id] = { t: v, at: Date.now() }; store.set("dl3-notes", all);
    if (first) addXP(3);
    toast("気づきメモを保存しました"); setTimeout(checkAch, 800);
  };
}
/* 家族や友だちに話すための、ひとこと */
function talkText(sc, n) {
  const d = DEBRIEF[sc.id] || {};
  const sign = Object.values(sc.signs)[0];
  return `「${sc.tag}」のトラブルを体験できる教材をやってみたよ。` +
    (d.point ? `ポイントは「${d.point}」。` : "") +
    (sign ? `たとえば「${sign.t}」はあやしいサインなんだって。` : "") +
    (d.say && d.say[0] ? `こう言われたら「${d.say[0]}」って返せばいいらしい。` : "") +
    `困ったら188（消費者ホットライン）に相談できるよ。`;
}

/* ===== ルーティング（#home / #zukan / #help / #シナリオID） ===== */
function route() {
  const h = (location.hash || "").replace(/^#/, "") || "home";
  closeResult(true);
  if (EXAM && EXAM.res[EXAM.i] && h === EXAM.ids[EXAM.i + 1]) EXAM.i++;
  if (h === "mix") { location.replace("#mix-" + Math.floor(Math.random() * 1e9)); return; }
  if (h !== "wrap") closeWrap(true);
  if (!/^story[23]?$/.test(h)) closeCase(true); else { closeKk(true); closeSugo(true); closeTower(true); closeNews(true); closeWatch(true); closeTown(true); closeBattle(true); showView("home"); openCase((+h.slice(5) || 1) - 1); return; }
  if (h !== "kokoro") closeKk(true); else { closeSugo(true); closeTower(true); closeNews(true); closeWatch(true); closeTown(true); closeBattle(true); showView("home"); openKk(); return; }
  if (h !== "sugoroku") closeSugo(true); else { closeTower(true); closeNews(true); closeWatch(true); closeTown(true); closeBattle(true); showView("home"); openSugo(); return; }
  if (h !== "tokei") closeTower(true); else { closeNews(true); closeWatch(true); closeTown(true); closeBattle(true); showView("home"); openTower(); return; }
  if (h !== "shinbun") closeNews(true); else { closeWatch(true); closeTown(true); closeBattle(true); showView("home"); openNews(); return; }
  if (h !== "mimawari") closeWatch(true); else { closeTown(true); closeBattle(true); showView("home"); openWatch(); return; }
  if (h !== "soudan") closeTown(true); else { closeBattle(true); showView("home"); openTown(); return; }
  if (h !== "battle") closeBattle(true); else { showView("challenge"); openBattle(); return; }
  if (h === "wrap") { showView("home"); openWrap(); return; }
  if (byId(h)) return showView("play", h);
  if (h === "zukan" || h === "help" || h === "teach" || h === "challenge") return showView(h);
  showView("home");
}
function showView(name, scId) {
  ["home", "play", "zukan", "help", "teach", "challenge"].forEach((v) => { $("v-" + v).hidden = v !== name; });
  document.body.dataset.view = name;
  document.querySelectorAll("[data-nav]").forEach((a) => {
    const on = a.dataset.nav === name || (name === "play" && a.dataset.nav === "home");
    if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  if (name !== "play") { RUN++; }
  if (name !== "challenge" && EXAM && EXAM.saved) EXAM = null;
  if (name === "home") renderHome();
  if (name === "zukan") renderZukan();
  if (name === "help") renderHelp();
  if (name === "teach") renderTeach();
  if (name === "challenge") renderChallenge();
  if (name === "play") openScenario(scId);
  window.scrollTo(0, 0);
  if (window.__goto) { const g = window.__goto; window.__goto = null; setTimeout(() => { const e = $(g); if (e) e.scrollIntoView({ block: "start" }); }, 60); }
  if (name === "challenge" && window.__mode) { const m = window.__mode; window.__mode = null; ({ daily: () => startChallenge("daily"), endless: () => startChallenge("endless"), pair: () => startChallenge("pair"), reply: startReply, spot: startSpot, wana: startWana, exam: startExam }[m] || (() => {}))(); }
}

/* ===== ホーム ===== */
let filter = "all";
let quiz = { i: 0, ans: [], done: false };

function scenarioCard(sc) {
  const p = progress[sc.id] || { ends: [], signs: {} };
  const ne = endIds(sc).length, ns = Object.keys(sc.signs).length;
  const caught = Object.values(p.signs || {}).filter((v) => v === "caught").length;
  const g = GENRES[sc.genre];
  const played = (p.ends || []).length;
  const badge = played === ne ? `<span class="badge clear">コンプリート</span>` : played ? `<span class="badge clear">クリア</span>` : sc.isNew ? `<span class="badge">NEW</span>` : "";
  const f = firstMsg(sc);
  /* 一覧は「スマホの通知」に見立てる：アプリ名・時刻・送り主・最初のひとこと */
  return `<a class="scard${played ? "" : " unread"}" href="#${sc.id}" id="card-${sc.id}" style="--gh:${g.h}">
    <div class="nt-head"><span class="nt-app"><span class="nt-ic" aria-hidden="true">${SCENE_ICON[f.type] || SCENE_ICON.dm}</span>${esc(f.app)}</span><span class="nt-time">${esc(sc.clock || "")}</span>${badge}${bmStar(sc.id)}</div>
    <div class="nt-body">${av(sc, f.who)}<div><b>${esc(f.name)}</b><p class="nt-prev">${esc(f.text)}</p></div></div>
    <div class="body"><span class="gtag">${esc(sc.tag)}</span><h3>${esc(sc.title)}</h3>
      <div class="meta">${roleOf(sc) !== "all" ? `<span class="rolechip role-${roleOf(sc)}">${esc(ROLES[roleOf(sc)])}</span>` : ""}<span>約${sc.mins}分</span><span>むずかしさ <span class="lvl">${lvl(sc.level)}</span></span><span>結末 ${played}/${ne}</span><span>サイン ${caught}/${ns}</span></div>
      <div class="pbar" aria-hidden="true"><i style="width:${Math.round((played / ne) * 100)}%"></i></div>
    </div></a>`;
}
/* 場面の種類ごとのアイコン（一覧の通知カード用） */
const svgI = (d) => `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
const SCENE_ICON = {
  dm: svgI('<path d="M4 5h16v11H9l-5 4z"/>'),
  talk: svgI('<path d="M4 5h16v11H9l-5 4z"/><path d="M8 10h8"/>'),
  call: svgI('<path d="M6 3h4l2 5-2.5 1.5a11 11 0 0 0 5 5L16 12l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 4 5a2 2 0 0 1 2-2z"/>'),
  live: svgI('<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M3 20c0-3.5 3-6 6-6s6 2.5 6 6M15 14.5c3 0 6 2 6 5.5"/>'),
  web: svgI('<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 9h18"/>'),
  home: svgI('<path d="M4 11l8-7 8 7v9H4z"/>')
};
/* 苦手克服：いちばん見逃しが多い系統の、まだ気づけていないサインがある話をすすめる */
function weakHTML() {
  const stat = {};
  SCENARIOS.forEach((sc) => Object.entries(sc.signs).forEach(([k, sg]) => {
    const st = ((progress[sc.id] || {}).signs || {})[k];
    const s = (stat[sg.cat] ||= { met: 0, caught: 0 });
    if (st) { s.met++; if (st === "caught") s.caught++; }
  }));
  const cands = Object.entries(stat).filter(([, s]) => s.met >= 2).map(([c, s]) => ({ c, rate: s.caught / s.met, ...s })).sort((a, b) => a.rate - b.rate);
  if (!cands.length || cands[0].rate >= 0.9) return "";
  const w = cands[0], cat = CATS[w.c];
  const recs = SCENARIOS.filter((sc) => Object.entries(sc.signs).some(([k, sg]) => sg.cat === w.c && ((progress[sc.id] || {}).signs || {})[k] !== "caught")).slice(0, 3);
  if (!recs.length) return "";
  return `<section class="weak" aria-label="苦手克服トレーニング"><div class="weak-h"><span class="ic" aria-hidden="true">${cat.ic}</span><div><span class="eyebrow">苦手克服トレーニング</span>
    <b>あなたが見逃しやすいのは「${esc(cat.n)}」のサイン</b><span>これまで ${w.met}回出会って、気づけたのは ${w.caught}回。${esc(cat.d)}</span></div></div>
    <div class="weak-recs">${recs.map((s) => `<a class="rec" href="#${s.id}"><small>${esc(s.tag)}・約${s.mins}分</small><b>${esc(s.title)}</b></a>`).join("")}</div></section>`;
}
/* 何日続けて体験しているか */
const dayKey = (d) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
function markToday() {
  const days = new Set(store.get("dl3-days", []) || []);
  days.add(dayKey(new Date()));
  store.set("dl3-days", [...days].slice(-120));
}
function streak() {
  const days = new Set(store.get("dl3-days", []) || []);
  const d = new Date();
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}
/* 効果音（オンにしたときだけ。ファイルは使わず、その場で音を作る） */
let actx = null;
function sfx(kind) {
  if (!prefs.sound) return;
  try {
    actx ||= new (window.AudioContext || window.webkitAudioContext)();
    const seq = { stop: [[520, 0, 0.09, "square"], [330, 0.11, 0.16, "square"]], ok: [[660, 0, 0.08, "sine"], [880, 0.09, 0.14, "sine"]], crit: [[740, 0, 0.06, "square"], [988, 0.06, 0.07, "square"], [1319, 0.13, 0.16, "triangle"]], end: [[523, 0, 0.12, "triangle"], [659, 0.12, 0.12, "triangle"], [784, 0.24, 0.22, "triangle"]], nudge: [[880, 0, 0.06, "sine"], [880, 0.12, 0.06, "sine"]] }[kind] || [];
    const t0 = actx.currentTime + 0.01;
    seq.forEach(([f, at, dur, type]) => {
      const o = actx.createOscillator(), g = actx.createGain();
      o.type = type; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0 + at); g.gain.exponentialRampToValueAtTime(0.12, t0 + at + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t0 + at + dur);
      o.connect(g).connect(actx.destination); o.start(t0 + at); o.stop(t0 + at + dur + 0.02);
    });
  } catch (e) {}
}
/* 最初に届くメッセージ（通知のプレビュー用） */
function firstMsg(sc) {
  let node = sc.nodes[sc.start], app = "", who = "", text = "", type = "";
  const seen = new Set();
  while (node && !seen.has(node)) {
    seen.add(node);
    if (node.scene) { app = app || node.scene.app; who = who || node.scene.who; type = type || node.scene.type; }
    const m = (node.log || []).find((l) => l[0] === "them" || l[0] === "card");
    if (m) {
      if (m[0] === "them") { text = m[1]; if (m[2]) who = m[2]; } else { text = `${m[1]}：${m[2][0]}`; }
      break;
    }
    node = node.choices && sc.nodes[node.choices[0].next];
  }
  const c = sc.cast[who] || {};
  return { app: app || "メッセージ", who, name: c.n || "", text, type };
}
/* ヒーローのデモ：届いたメッセージに STOP のハンコが押される、を繰り返す */
const DEMOS = [
  { app: "SNS メッセージ", n: "みき", i: "み", h: 340, msgs: ["はじめまして〜！ 突然ごめんなさい🙏", "スマホで1日5分の作業で、月20万くらいになってて", "よかったら、やり方シェアしましょうか？☺️"], cat: "umai", sign: "「簡単・短時間・高収入」がそろっている" },
  { app: "SMS", n: "+81 80-XXXX-XXXX", i: "?", h: 0, msgs: ["お客様宛にお荷物のお届けにあがりましたが、不在の為持ち帰りました。", "下記よりご確認ください。http://xxxx-delivery.top/"], cat: "tsuuchi", sign: "SMSのリンクから開かせようとする" },
  { app: "LINE", n: "たくみ先輩", i: "た", h: 210, msgs: ["おー久しぶり！ 元気してる？", "実はさ、いい話があって", "今度の土曜、カフェでちょっと話聞いてみない？ おごるから"], cat: "kankei", sign: "久しぶりの人から、急にお金の「いい話」" },
  { app: "SNS", n: "高収入バイト募集", i: "募", h: 0, msgs: ["【急募】ホワイト案件 即日5万〜", "荷物を受け取って、指定の場所に置くだけ", "未経験OK・身バレなし"], cat: "umai", sign: "仕事内容があいまいなのに高額" }
];
let demoTimer = null;
/* ヒーローの下を横切る警告テープ（文字が流れる） */
function tapeRun() {
  const words = ["その誘い、どこで見抜ける？", "STOP", "うますぎる話", "急かす", "先にお金", "秘密にさせる", "ひとりで抱えない", "188", "#9110"];
  const run = words.map((w) => `<span>${esc(w)}</span><i aria-hidden="true">●</i>`).join("");
  return `<div class="tape-run" aria-hidden="true"><div class="tr-in">${run}${run}</div></div>`;
}
function demoHTML() {
  return `<div class="hero-stage">
    <div class="mini-phone" aria-label="メッセージの例と、気づくサイン">
      <div class="mp-status"><span>23:12</span><span class="island"></span><span>●●●</span></div>
      <div class="mp-head" id="mpHead"></div>
      <div class="mp-log" id="mpLog"></div>
      <div class="mp-stamp" id="mpStamp" aria-hidden="true"><span>STOP</span></div>
      <div class="mp-sign" id="mpSign"></div>
    </div>
    <div class="hero-mascot">${mascot()}<div class="say-bubble">ぼくはミヌケ。<br>「あれ？」って気づく練習、いっしょにしよう！</div></div>
  </div>`;
}
function runDemo() {
  clearTimeout(demoTimer);
  let k = 0;
  const show = (d, animate) => {
    if (!$("mpLog")) return false;
    $("mpHead").innerHTML = `<span class="av sm" style="--h:${d.h}">${esc(d.i)}</span><b>${esc(d.n)}</b><span class="app">${esc(d.app)}</span>`;
    $("mpLog").innerHTML = "";
    $("mpStamp").classList.remove("on");
    $("mpSign").classList.remove("on");
    $("mpSign").innerHTML = `<span class="cat-tag">${esc(CATS[d.cat].n)}のサイン</span><b>${esc(d.sign)}</b>`;
    if (!animate) {
      d.msgs.forEach((m) => $("mpLog").insertAdjacentHTML("beforeend", `<p>${esc(m)}</p>`));
      $("mpStamp").classList.add("on"); $("mpSign").classList.add("on");
      return true;
    }
    d.msgs.forEach((m, i) => setTimeout(() => { if ($("mpLog")) $("mpLog").insertAdjacentHTML("beforeend", `<p class="pop">${esc(m)}</p>`); }, 500 + i * 900));
    const t = 500 + d.msgs.length * 900 + 300;
    setTimeout(() => { if ($("mpStamp")) { $("mpStamp").classList.add("on"); $("mpSign").classList.add("on"); } }, t);
    return true;
  };
  show(DEMOS[0], false);
  if (reduced) return;
  const loop = () => {
    if ($("v-home").hidden || !$("mpLog")) return;
    k = (k + 1) % DEMOS.length;
    show(DEMOS[k], true);
    demoTimer = setTimeout(loop, 1400 + DEMOS[k].msgs.length * 900 + 2600);
  };
  demoTimer = setTimeout(loop, 4200);
}
function av(sc, key, sm) {
  const c = sc.cast[key];
  if (!c) return `<span class="av ghost${sm ? " sm" : ""}">？</span>`;
  return `<span class="av${sm ? " sm" : ""}" style="--h:${c.h}" aria-hidden="true">${esc(c.i)}</span>`;
}
function nextUnplayed() {
  return SCENARIOS.find((s) => !(progress[s.id] && (progress[s.id].ends || []).length)) || null;
}

/* ===== あそびかたマップ：ふえた遊び方と道具を、ひと目で選べるようにする ===== */
function modesHTML() {
  const met = SCENARIOS.filter((s) => cleared(s.id)).length;
  const ach = achievements(), got = ach.filter((a) => a.got).length;
  const G = [
    ["体験する", [
      ["話", "シナリオ", `${SCENARIOS.length}本の話を、スマホの画面で体験`, "#home", null, null, `${met}/${SCENARIOS.length}`, "libSec"],
      ["海", "こころの航海", "だます言葉が心の天気になる。6人の舟を港へ", "#kokoro", null, null, kkRec().n ? `${Object.values(kkRec().done).filter((x) => x > 0).length} / 6` : "", null],
      ["双", "見抜きすごろく", "1台で1〜4人。町の一年をめぐる", "#sugoroku", null, null, sgRec().n ? `${sgRec().n}回` : "", null],
      ["塔", "時計塔からの脱出", "合言葉、番号、アプリの許可。からくりの謎を解く", "#tokei", null, null, ktRec().n ? "脱出ずみ" : "", null],
      ["新", "見抜き新聞", "うわさを調べて、町の新聞の一面を作る", "#shinbun", null, null, `結末${nwRec().e.length}/4`, null],
      ["提", "夜の見回り", "提灯を持って歩き、化けギツネをさがす", "#mimawari", null, null, `葉っぱ${mwRec().n}/4`, null],
      ["町", "町の相談所", "町の人の相談にのって、灯りをともす", "#soudan", null, null, `${tnRec().n}/${tnDays()}日`, null],
      ["長", "長編ミステリー", "証拠を集めて推理する、3つの物語", "#story", null, null, `${STORIES.reduce((n, s) => n + cxRec(s).ends.length, 0)}/${STORIES.reduce((n, s) => n + Object.keys(s.ends).length, 0)}`, null],
      ["新", "毎回ちがう話", "場面と手口を組み合わせて、開くたびに新しい話", "#mix", null, null, "", null],
      ["裏", "本音モード", "話を終えたら、だます側の心の声を見ながらもう一度", "#home", null, null, "", "libSec"]
    ]],
    ["見抜く", [
      ["戦", "撃退バトル", `だまし屋${BATTLE.bosses.length}体と1対1。言い返して仮面をわる`, "#battle", null, null, `${Object.keys(btRec()).length}/${BATTLE.bosses.length}`, null],
      ["今", "今日のチャレンジ", "日替わりの10問。あやしい？ だいじょうぶ？", "#challenge", "daily", null, "", null],
      ["探", "サインさがし", "メッセージのあやしいところをタップ", "#challenge", "spot", null, "", null],
      ["罠", "画面のワナさがし", "通販やアプリの画面にかくれた仕掛け", "#challenge", "wana", null, "", null],
      ["言", "ことばで返す", "自分の言葉で断る練習", "#challenge", "reply", null, "", null],
      ["検", "見抜き検定", "3話つづけて、級が決まる", "#challenge", "exam", null, "", null]
    ]],
    ["ふりかえる", [
      ["顔", "相手の人物帳", "これまでに出会った「相手」", "#zukan", null, "castbook", `${met}/${SCENARIOS.length}`, null],
      ["形", "守りのかたち", "見抜きのレーダーと、あなたの守りのタイプ", "#zukan", null, "shape", "", null],
      ["章", "称号", "体験を重ねて集める", "#zukan", null, null, `${got}/${ach.length}`, null],
      ["日", "つづけた日カレンダー", "体験した日に色がつく、16週間のマス目", "#zukan", null, "heat", "", null],
      ["着", "ミヌケの着せかえ", "レベルで手に入るアクセサリー", "#zukan", null, "wear", "", null],
      ["証", "コースの修了証", "コースを修了したら、名前入りの修了証", "#zukan", null, "cert", `${COURSES.filter((c) => courseOf(c).every((s) => cleared(s.id))).length}/${COURSES.length}`, null]
    ]],
    ["くらしで使う", [
      ["時", "だましが届く時間", "24時間の時計で、手口が届く時間を見る", "#help", null, "clock24", "", null],
      ["止", "立ち止まりフローチャート", "6つの質問で、いま止まるべきかを点検", "#help", null, "flow", "", null],
      ["点", "メッセージをチェック", "届いたメッセージを貼って、サインに色をつける", "#help", null, "checker", "", null],
      ["相", "188に相談する練習", "相談員の質問に答えて、相談メモを作る", "#home", null, null, "", "call"],
      ["待", "守りの待ち受け", "ロック画面に置く、守りのひとことの壁紙", "#help", null, "wallpaper", "", null],
      ["約", "守りの約束カード", "家族で決めた約束を、カードにして残す", "#help", null, "pledge", "", null],
      ["授", "授業で使う", "ワークシートや、発表用の画面", "#teach", null, null, "", null]
    ]]
  ];
  return `<section class="sec modes" aria-label="あそびかたマップ"><div class="sec-h"><h2>あそびかたマップ</h2><p>体験する・見抜く・ふりかえる・くらしで使う。気になるところから、どうぞ。</p></div>
    <div class="md-groups">${G.map(([gn, items], gi) => `<div class="md-group" style="--mi:${gi}"><span class="md-gh">${esc(gn)}</span><div class="md-tiles">${items.map(([ic, n, d, href, mode, go, badge, local]) =>
      `<a class="md-tile" href="${href}"${mode ? ` data-mode="${mode}"` : ""}${go ? ` data-goto="${go}"` : ""}${local ? ` data-local="${local}"` : ""}><span class="md-ic" aria-hidden="true">${ic}</span><span class="md-tx"><b>${esc(n)}</b><small>${esc(d)}</small></span>${badge ? `<i class="md-badge">${badge}</i>` : ""}</a>`).join("")}</div></div>`).join("")}</div></section>`;
}
function bindModes() {
  document.querySelectorAll(".md-tile").forEach((a) => (a.onclick = (e) => {
    if (a.dataset.local === "call") { e.preventDefault(); openCall(callPick(), "partial"); return; }
    if (a.dataset.local) { e.preventDefault(); const t = $(a.dataset.local) || $("lib"); if (t) t.scrollIntoView({ block: "start" }); return; }
    if (a.dataset.mode) window.__mode = a.dataset.mode;
    if (a.dataset.goto) window.__goto = a.dataset.goto;
  }));
}
/* ===== コースの修了証：コースを全部体験したら、名前を入れて保存・印刷できる ===== */
function courseStat(c) {
  const list = courseOf(c);
  let met = 0, caught = 0;
  list.forEach((s) => Object.values((progress[s.id] || {}).signs || {}).forEach((v) => { met++; if (v === "caught") caught++; }));
  return { list, done: list.filter((s) => cleared(s.id)).length, met, caught };
}
function certHTML() {
  const rows = COURSES.map((c) => Object.assign({ c }, courseStat(c)));
  const got = rows.filter((r) => r.done === r.list.length).length;
  return `<section class="sec cert-sec" id="cert" aria-label="コースの修了証"><div class="sec-h"><h2>コースの修了証　${got} / ${rows.length}</h2><p>学びのコースの話を全部体験すると、修了証をつくれます。名前を入れて、保存や印刷ができます。</p></div>
    <div class="ce-list">${rows.map((r) => { const ok = r.done === r.list.length, left = r.list.length - r.done;
      return `<div class="ce-item${ok ? " ok" : ""}"><span class="ce-seal" aria-hidden="true">${ok ? "修" : `${Math.round(r.done / r.list.length * 100)}<small>%</small>`}</span>
        <div class="ce-t"><b>${esc(r.c.n)}</b><span>${ok ? `修了｜気づけたサイン ${r.caught} / ${r.met}` : `あと ${left} 本で修了`}</span></div>
        ${ok ? `<button class="btn small primary" type="button" data-cert="${r.c.id}">修了証をつくる</button>` : `<a class="btn small" href="#${(r.list.find((s) => !cleared(s.id)) || r.list[0]).id}" data-course="${r.c.id}">つづける</a>`}</div>`; }).join("")}</div></section>`;
}
function drawCourseCert(cv, c, name) {
  const x = cv.getContext("2d"), W = cv.width, H = cv.height, st = courseStat(c);
  const NAVY = "#14243A", GOLD = "#B08A2E", GOLD2 = "#C9A227", PAPER = "#FBF8F1", INK = "#1B2534", F = '"Zen Kaku Gothic New", "Yu Gothic", sans-serif', M = '"Shippori Mincho", "Yu Mincho", serif';
  x.fillStyle = PAPER; x.fillRect(0, 0, W, H);
  /* ふちどり：紺の太枠＋金の細線＋四すみの飾り */
  x.fillStyle = NAVY; x.fillRect(0, 0, W, 34); x.fillRect(0, H - 34, W, 34); x.fillRect(0, 0, 34, H); x.fillRect(W - 34, 0, 34, H);
  x.strokeStyle = GOLD2; x.lineWidth = 3; x.strokeRect(54, 54, W - 108, H - 108);
  x.lineWidth = 1; x.strokeRect(66, 66, W - 132, H - 132);
  [[66, 66], [W - 66, 66], [66, H - 66], [W - 66, H - 66]].forEach(([cx, cy]) => { x.save(); x.translate(cx, cy); x.rotate(Math.PI / 4); x.fillStyle = GOLD2; x.fillRect(-11, -11, 22, 22); x.fillStyle = PAPER; x.fillRect(-5, -5, 10, 10); x.restore(); });
  x.textAlign = "center"; x.textBaseline = "alphabetic";
  x.fillStyle = GOLD; x.font = `700 24px ${F}`; x.fillText("C E R T I F I C A T E   O F   C O M P L E T I O N", W / 2, 150);
  x.fillStyle = INK; x.font = `800 96px ${M}`; x.fillText("修　了　証", W / 2, 260);
  const nm = (name || "").trim();
  let fz = 60; x.font = `700 ${fz}px ${M}`;
  const nt = nm ? `${nm}　さん` : "　　　　　　　　　さん";
  while (x.measureText(nt).width > W - 520 && fz > 34) { fz -= 4; x.font = `700 ${fz}px ${M}`; }
  x.fillText(nt, W / 2, 372);
  x.strokeStyle = INK; x.lineWidth = 1.5; x.beginPath(); x.moveTo(W / 2 - 330, 394); x.lineTo(W / 2 + 330, 394); x.stroke();
  x.font = `500 31px ${M}`; x.fillStyle = INK;
  const body = `あなたは「だまされ体験ラボ」の学びのコース「${c.n}」の${st.list.length}本の話をすべて体験し、だましのサインに気づき、断り、相談する力を身につけました。その努力をたたえ、ここに証します。`;
  let line = "", y = 470; const lw = W - 440;
  for (const ch of body) { if (x.measureText(line + ch).width > lw) { x.fillText(line, W / 2, y); line = ch; y += 52; } else line += ch; }
  if (line) x.fillText(line, W / 2, y);
  /* 体験した話の名前を、小さく並べる（多いときは12本まで） */
  const tags = st.list.slice(0, 12).map((s) => s.tag), more = st.list.length - tags.length;
  const tt = tags.join("・") + (more > 0 ? `　ほか${more}本` : "");
  y += 74; x.fillStyle = GOLD; x.font = `700 22px ${F}`; x.fillText("— 体験した話 —", W / 2, y);
  x.fillStyle = "#5B6777"; x.font = `500 23px ${F}`; line = ""; y += 42;
  for (const ch of tt) { if (x.measureText(line + ch).width > W - 480) { x.fillText(line, W / 2, y); line = ch; y += 36; if (y > H - 250) break; } else line += ch; }
  if (line && y <= H - 250) x.fillText(line, W / 2, y);
  /* 下の段：日付と記録・印 */
  const d = new Date();
  x.textAlign = "left"; x.fillStyle = GOLD; x.font = `700 22px ${F}`; x.fillText("修了日", 150, H - 190); x.fillText("気づけたサイン", 150, H - 128);
  x.fillStyle = INK; x.font = `700 32px ${F}`; x.fillText(`${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`, 300, H - 188); x.fillText(`${st.caught} / ${st.met}`, 330, H - 126);
  const sx = W - 230, sy = H - 190;
  x.fillStyle = "rgba(206,58,46,.9)"; x.beginPath(); x.arc(sx, sy, 78, 0, Math.PI * 2); x.fill();
  x.strokeStyle = PAPER; x.lineWidth = 3; x.beginPath(); x.arc(sx, sy, 66, 0, Math.PI * 2); x.stroke();
  x.fillStyle = PAPER; x.textAlign = "center"; x.font = `800 40px ${M}`; x.fillText("見抜", sx, sy - 4); x.fillText("修了", sx, sy + 42);
  x.fillStyle = "#5B6777"; x.font = `500 20px ${F}`; x.fillText("だまされ体験ラボ　｜　困ったときは 消費者ホットライン 188・警察相談 #9110", W / 2, H - 82);
}
function openCert(id) {
  const c = COURSES.find((k) => k.id === id); if (!c) return;
  let m = $("ceModal");
  if (!m) { m = document.createElement("div"); m.className = "modal ce-modal"; m.id = "ceModal"; m.innerHTML = `<div class="sheet ce-sheet" role="dialog" aria-modal="true" aria-labelledby="ceTitle" id="ceSheet"></div>`; document.body.appendChild(m); m.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCert(); }); m.addEventListener("click", (e) => { if (e.target === m) closeCert(); }); }
  const back = document.activeElement;
  $("ceSheet").innerHTML = `<div class="tape"></div><div class="in"><div class="ce-head"><h2 id="ceTitle">修了証｜${esc(c.n)}</h2><button class="c8-x ce-x" type="button" id="ceClose" aria-label="閉じる">×</button></div>
    <canvas id="ceCv" width="1600" height="1130" aria-label="修了証のプレビュー：${esc(c.n)}"></canvas>
    <label class="pl-field"><span>名前（入れなくてもOK。この端末の中だけに保存されます）</span><input id="ceName" type="text" maxlength="14" value="${esc(store.get("dl3-certname", "") || "")}" placeholder="例：みぬけ たろう"></label>
    <div class="sharebtns"><button class="btn small primary" type="button" id="ceSave">画像を保存</button><button class="btn small" type="button" id="cePrint">印刷する</button></div></div>`;
  m.hidden = false;
  const draw = () => drawCourseCert($("ceCv"), c, $("ceName").value);
  $("ceName").oninput = () => { store.set("dl3-certname", $("ceName").value.trim()); draw(); };
  const done = () => { store.set("dl3-cert", true); setTimeout(checkAch, 800); };
  $("ceSave").onclick = () => { done(); const a = document.createElement("a"); a.href = $("ceCv").toDataURL("image/png"); a.download = `shuryosho-${c.id}.png`; a.click(); };
  $("cePrint").onclick = () => { done();
    const url = $("ceCv").toDataURL("image/png"), ps = $("printSheet") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "printSheet" }));
    ps.innerHTML = `<img src="${url}" alt="修了証" style="width:100%;max-width:270mm;display:block;margin:0 auto">`;
    window.print();
  };
  $("ceClose").onclick = closeCert;
  m._back = back;
  draw(); (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => { if (!m.hidden) draw(); });
  $("ceClose").focus({ preventScroll: true });
}
function closeCert() { const m = $("ceModal"); if (!m) return; m.hidden = true; if (m._back && document.body.contains(m._back)) m._back.focus({ preventScroll: true }); }
document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-cert]"); if (!b) return; e.preventDefault(); openCert(b.dataset.cert); });
/* ===== 188に相談する練習：相談員の質問に答えて、伝わる話し方と「相談メモ」を身につける ===== */
let CL = null;
function callSteps(sc, end) {
  const d = DEBRIEF[sc.id] || {}, f = firstMsg(sc);
  const who = f.name ? `「${f.name.replace(/（？）$/, "")}」と名のる相手` : "知らない相手";
  const flow = (d.flow || []).slice(0, 3).map((x) => x.replace(/^「|」$/g, ""));
  const paid = end !== "safe";
  return [
    { q: "はい、消費生活センターです。どうされましたか？", o: [
      [`「${sc.tag}」のことで相談です。${who}から連絡がありました`, 1, "最初に、何の話かをひとことで。それだけで、相談員は話の地図を思いえがけます。"],
      ["あの……だまされたかもしれなくて……", 0, "だいじょうぶ。最初に「何の話か」をひとこと言えると、もっと早く伝わります。"],
      ["やっぱりいいです。たいしたことじゃないので", 0, "小さなことでも、相談していいんです。被害の前に相談する人も、たくさんいます。"]
    ], r: ["わかりました。順番にうかがいますね", "ゆっくりでだいじょうぶですよ。どんなことがあったか、順番に聞かせてください", "切らないでくださいね。小さなことでも、早めの相談が大事なんです"] },
    { q: "いつごろ、どこで、どんな相手から連絡がありましたか？", o: [
      [`${sc.clock}ごろ、${f.app}で、${who}からです`, 1, "日時・場所（アプリ）・相手の名前。この3つがあると、同じ手口の情報と照らし合わせられます。"],
      ["最近だったと思うんですけど……よく覚えていません", 0, "日時は、スクリーンショットや着信の記録で確かめられます。メモしておくと安心です。"],
      ["相手のことは、言わないほうがいいですよね？", 0, "相手の名前やアカウント、電話番号は、大事な手がかり。かくさずに伝えましょう。"]
    ], r: ["ありがとうございます。とてもわかりやすいです", "記録が残っていたら、あとで確かめてみてくださいね", "相手の情報は、だいじな手がかりになるんです。わかる範囲で教えてください"] },
    { q: "どんなことを言われて、どうなりましたか？", o: [
      [flow.length ? `最初は「${flow[0]}」。そのあと「${flow[1] || flow[0]}」と言われました` : "言われたことを、順番にメモしてあります", 1, "言われた言葉を、そのまま順番に。相談員は、その言葉から手口を見分けます。"],
      ["とにかく、ひどいことを言われて……", 0, "気持ちも大事ですが、言われた言葉をそのまま伝えると、手口がはっきりします。"],
      ["わたしがバカだったんです……", 0, "悪いのは、だます側です。自分を責めなくてだいじょうぶ。"]
    ], r: ["よくある手口と、とても似ていますね", "どんな言葉だったか、思い出せるものだけでも教えてください", "あなたは悪くありませんよ。話してくれて、ありがとうございます"] },
    { q: paid ? "お金を払ったり、個人情報を伝えたりしましたか？" : "お金を払ったり、個人情報を伝えたりはしていませんか？", o: paid ? [
      ["払いました。金額と日付、払い方（振込・電子マネー・カード）をメモしてあります", 1, "払い方がわかると、止められるお金や、取れる手が決まります。"],
      ["いくら払ったか、覚えていません", 0, "通帳やカードの明細、アプリの履歴で確かめられます。金額と日付をメモしておこう。"],
      ["お金のことは、家族に知られたくなくて……", 0, "早く家族に話すほど、取れる手が増えます。相談員がいっしょに考えてくれます。"]
    ] : [
      ["払っていません。名前や住所も伝えていません", 1, "何をしていないかを言えるのも、大事な情報です。"],
      ["たぶん、だいじょうぶだと思います……", 0, "あいまいなときは、送ったメッセージや入力した画面を見返してから伝えよう。"],
      ["それより、相手を捕まえてほしいんです", 0, "気持ちはわかります。まずは、あなたの被害を確かめることから始めます。"]
    ], r: paid ? ["わかりました。払い方によっては、まだ止められることがあります", "明細で確かめてみましょう。金額と日付がわかると、進めやすくなります", "家族に話すかどうかも、いっしょに考えましょう"] : ["よかったです。被害の前に相談できたのは、とても大事なことです", "送ったものがないか、いっしょに確かめましょう", "まずは、あなたが安全かどうかを確かめますね"] },
    { q: "やりとりの記録は残っていますか？", o: [
      ["スクリーンショットと、相手のアカウントや電話番号を保存しています", 1, "記録は、相談や警察への届け出で、いちばんの助けになります。"],
      ["はずかしいので、全部消してしまいました", 0, "消す前に、スクリーンショットを。ブロックや削除は、保存してからにしよう。"],
      ["相手をブロックして、トークごと消しました", 0, "ブロックはいい判断。でも、その前に画面を保存しておくと、あとで役に立ちます。"]
    ], r: ["完ぺきです。その記録を手元に置いておいてください", "消してしまったものは、思い出せる範囲でメモにしておきましょう", "ブロックはいい判断です。残っている通知や履歴があれば、保存しておいてください"] }
  ];
}
function callHTML() {
  const sc = CL.sc, st = CL.steps;
  const bubbles = CL.log.map((m) => `<div class="c8-row ${m.me ? "me" : ""}${m.tip ? " tip" : ""}">${m.tip ? `<span class="c8-tip"><b>${m.good ? "伝わる！" : "ヒント"}</b>${esc(m.t)}</span>` : `<span class="c8-b">${esc(m.t)}</span>`}</div>`).join("");
  const step = st[CL.i];
  const body = CL.i < st.length
    ? `<div class="c8-opts" role="group" aria-label="答えをえらぶ">${CL.order.map((k) => `<button class="choice c8-o" type="button" id="c8o-${k}" data-k="${k}"${CL.wait ? " disabled" : ""}><span>${esc(step.o[k][0])}</span></button>`).join("")}</div>`
    : memoHTML();
  return `<div class="c8-top"><span class="c8-num">188</span><div><b>消費者ホットライン</b><small>相談の練習｜${esc(sc.tag)}</small></div>
      <span class="c8-time" aria-hidden="true">${CL.i < st.length ? `${CL.i + 1} / ${st.length}` : "終了"}</span>
      <button class="c8-x" type="button" id="c8Close" aria-label="相談の練習を閉じる">×</button></div>
    <div class="c8-steps" aria-hidden="true">${st.map((_, k) => `<i class="${k < CL.i ? "done" : k === CL.i ? "now" : ""}"></i>`).join("")}</div>
    <div class="c8-log" id="c8Log" aria-live="polite">${bubbles}${CL.wait ? `<div class="c8-row"><span class="c8-b c8-dots" aria-label="相談員が話しています"><i></i><i></i><i></i></span></div>` : ""}</div>
    <div class="c8-foot">${body}</div>`;
}
function memoText() {
  const sc = CL.sc, d = DEBRIEF[sc.id] || {}, f = firstMsg(sc), paid = CL.end !== "safe";
  const day = new Date(), ds = `${day.getFullYear()}年${day.getMonth() + 1}月${day.getDate()}日`;
  return [
    ["相談した日", ds],
    ["何の話", `${sc.tag}（${sc.title.replace(/^「|」$/g, "")}）`],
    ["いつ・どこで", `${sc.clock}ごろ／${f.app}`],
    ["相手", f.name ? `${f.name.replace(/（？）$/, "")}と名のる相手` : "わからない"],
    ["言われたこと", (d.flow || []).join(" → ")],
    ["お金・個人情報", paid ? "払った金額・日付・払い方：＿＿＿＿＿＿" : "払っていない・伝えていない"],
    ["残した記録", "スクリーンショット・相手のアカウント・電話番号"],
    ["次にすること", (d.after || ["家族に話す"]).join("／")]
  ];
}
function memoHTML() {
  const stars = CL.score, n = CL.steps.length;
  return `<div class="c8-memo"><div class="c8-mh"><span class="eyebrow">相談メモ</span><b>伝わりやすさ <span class="c8-stars" aria-label="${n}点中${stars}点">${"★".repeat(stars)}<i>${"★".repeat(n - stars)}</i></span></b></div>
    <dl>${memoText().map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
    <p class="c8-note">本当に困ったときは、<b>188</b>（いやや）に電話すると、近くの消費生活センターにつながります。このメモを見ながら話すと、落ち着いて伝えられます。</p>
    <div class="sharebtns"><button class="btn small primary" type="button" id="c8Copy">メモをコピー</button><button class="btn small" type="button" id="c8Again">もう一度練習する</button><button class="btn small" type="button" id="c8Done">閉じる</button></div></div>`;
}
function renderCall() {
  const el = $("c8Sheet"); if (!el) return;
  el.innerHTML = callHTML();
  const lg = $("c8Log"); lg.scrollTop = lg.scrollHeight;
  $("c8Close").onclick = closeCall;
  el.querySelectorAll(".c8-o").forEach((b) => (b.onclick = () => answerCall(+b.dataset.k)));
  if ($("c8Copy")) {
    $("c8Copy").onclick = async () => { const t = memoText().map(([k, v]) => `${k}：${v}`).join("\n"); try { await navigator.clipboard.writeText(t); toast("相談メモをコピーしました"); } catch (e) { toast("コピーできませんでした"); } };
    $("c8Again").onclick = () => openCall(CL.sc, CL.end);
    $("c8Done").onclick = closeCall;
  }
}
function sayCall(t, after) { CL.wait = true; renderCall(); setTimeout(() => { if (!CL) return; CL.wait = false; CL.log.push({ t }); speak(t, 210); if (after) after(); renderCall(); }, reduced ? 120 : 700); }
function answerCall(k) {
  if (!CL || CL.wait) return;
  const step = CL.steps[CL.i], [t, good, tip] = step.o[k];
  CL.log.push({ t, me: true }, { t: tip, tip: true, good: !!good });
  if (good) CL.score++;
  CL.i++;
  CL.order = shuffle([0, 1, 2]);
  const next = CL.steps[CL.i];
  sayCall(step.r[k], () => {
    if (next) CL.log.push({ t: next.q });
    else {
      const d = DEBRIEF[CL.sc.id] || {};
      CL.log.push({ t: `お話、よくわかりました。まずは「${(d.after || ["家族に話す"])[0]}」から始めましょう。今日の内容を、メモにまとめておきますね` });
      store.set("dl3-call", (store.get("dl3-call", 0) || 0) + 1);
      checkAch();
    }
  });
}
function openCall(sc, end) {
  if (!sc) return;
  const steps = callSteps(sc, end || "partial");
  CL = { sc, end: end || "partial", steps, i: 0, score: 0, log: [], wait: false, order: shuffle([0, 1, 2]), back: document.activeElement };
  let m = $("c8");
  if (!m) { m = document.createElement("div"); m.className = "modal c8-modal"; m.id = "c8"; m.innerHTML = `<div class="sheet c8" role="dialog" aria-modal="true" aria-label="188に相談する練習" id="c8Sheet"></div>`; document.body.appendChild(m); m.addEventListener("keydown", (e) => { if (e.key === "Escape") closeCall(); }); }
  m.hidden = false;
  CL.log.push({ t: "（プルルル……）" });
  renderCall();
  sayCall(steps[0].q, () => {});
  setTimeout(() => { const x = $("c8Close"); if (x) x.focus({ preventScroll: true }); }, 0);
}
function closeCall() {
  const m = $("c8"); if (m) m.hidden = true;
  const b = CL && CL.back; CL = null;
  if (b && b.focus && document.body.contains(b)) b.focus({ preventScroll: true });
}
function callPick() {
  const last = byId(store.get("dl3-last", null));
  if (last && DEBRIEF[last.id]) return last;
  const all = SCENARIOS.filter((s) => DEBRIEF[s.id] && !s.gen), done = all.filter((s) => cleared(s.id));
  const pool = done.length ? done : all;
  return pool[Math.floor(Math.random() * pool.length)];
}
/* ===== あとで体験リスト：気になる話に★をつけて、とっておく（この端末の中だけ） ===== */
const bmGet = () => (store.get("dl3-bm", []) || []).filter((id) => byId(id));
const bmStar = (id) => { const on = bmGet().includes(id); return `<span class="bm${on ? " on" : ""}" role="button" tabindex="0" data-bm="${id}" aria-pressed="${on}" aria-label="${on ? "あとで体験リストから外す" : "あとで体験リストに入れる"}" title="${on ? "あとで体験リストから外す" : "あとで体験"}">★</span>`; };
function bmToggle(id) {
  let b = bmGet(); const on = b.includes(id);
  b = on ? b.filter((x) => x !== id) : [id, ...b].slice(0, 60);
  store.set("dl3-bm", b);
  document.querySelectorAll(`[data-bm="${id}"]`).forEach((el) => { el.classList.toggle("on", !on); el.setAttribute("aria-pressed", String(!on)); el.setAttribute("aria-label", !on ? "あとで体験リストから外す" : "あとで体験リストに入れる"); });
  toast(on ? "あとで体験リストから外しました" : "あとで体験リストに入れました");
  const sec = $("bmSec"); if (sec) { const t = document.createElement("div"); t.innerHTML = bmHTML() || `<section id="bmSec" hidden></section>`; sec.replaceWith(t.firstElementChild); }
  const fb = $("fBm"); if (fb) fb.querySelector("small").textContent = bmGet().length;
}
document.addEventListener("click", (e) => { const b = e.target.closest && e.target.closest("[data-bm]"); if (!b) return; e.preventDefault(); e.stopPropagation(); bmToggle(b.dataset.bm); }, true);
document.addEventListener("keydown", (e) => { const b = e.target.closest && e.target.closest("[data-bm]"); if (!b || (e.key !== "Enter" && e.key !== " ")) return; e.preventDefault(); e.stopPropagation(); bmToggle(b.dataset.bm); }, true);
function bmHTML() {
  const list = bmGet().map(byId).filter(Boolean);
  if (!list.length) return "";
  return `<section class="sec bm-shelf" id="bmSec" aria-label="あとで体験する"><div class="sec-h"><h2><span class="bm-ic" aria-hidden="true">★</span>あとで体験する　${list.length}本</h2><p>★をつけた話です。もう一度★を押すと外せます。</p></div>
    <div class="shelf-scroll">${list.map(scenarioCard).join("")}</div></section>`;
}
function renderHome() {
  const t = totals();
  const rate = t.met ? Math.round((t.caught / t.met) * 100) : null;
  const next = nextUnplayed();
  const lastId = store.get("dl3-last", null);
  const last = lastId && byId(lastId);
  const contHTML = t.gotEnds
    ? `<div class="cont">${mascot("md")}<div class="t"><b>${t.cleared === SCENARIOS.length ? "全シナリオ クリア！ 残りの結末も探してみよう" : `${t.cleared} / ${SCENARIOS.length} シナリオ クリア`}</b>
       <span>${streak() >= 2 ? `<b class="streak">${streak()}日つづけて体験中</b>　` : ""}${next ? `次のおすすめ：${esc(next.title)}` : "サイン図鑑で、見逃したサインを見直そう"}</span></div>
       ${last ? `<a class="btn small" href="#${last.id}">もう一度：${esc(last.tag)}</a>` : ""}
       ${next ? `<a class="btn small primary" href="#${next.id}">つづきから</a>` : `<a class="btn small primary" href="#zukan">図鑑を見る</a>`}</div>`
    : "";

  $("v-home").innerHTML = `
  ${dashHTML(t)}
  ${t.gotEnds || tnRec().n ? townHTML() + caseBannerHTML() + battleBannerHTML() : ""}
  <div class="hero bleed b-hero${t.gotEnds ? " hero-back" : ""}">
    <div>
      <div class="eyebrow">中高生・大学生のための消費者教育教材</div>
      <h1>だまされる前に、<br><em>気づく練習を。</em></h1>
      <p class="lead">SNSや電話で実際に起きている詐欺・消費者トラブルを、選択式のストーリーで体験できる学習サイトです。手口ではなく「おかしいと気づくサイン」を、${SCENARIOS.length}の場面で身につけます。</p>
      <div class="ctas">
        <a class="btn primary" href="#${(next || SCENARIOS[0]).id}" id="ctaStart">まずは体験してみる <small>約5分</small></a>
        <a class="btn" href="#quizSec" id="ctaQuiz">自分に近い話を診断</a>
      </div>
      <ul class="trust" aria-label="このサイトについて"><li>登録不要・無料</li><li>個人情報を集めません</li><li>広告なし</li><li>記録はこの端末の中だけ</li></ul>
      ${todayChHTML()}
      <a class="newpill" href="#help" id="newCheck"><b>NEW</b>届いたメッセージを貼りつけて、サインをチェックできるようになりました</a>
      <div class="hero-org">${orgBadge()}</div>
    </div>
    ${demoHTML()}
  </div>
  ${tapeRun()}
  ${t.gotEnds || tnRec().n ? "" : townHTML() + caseBannerHTML() + battleBannerHTML()}
  ${seasonHTML()}
  <div class="stats">
    <div class="stat"><b>${SCENARIOS.length}</b><span>シナリオ</span></div>
    <div class="stat"><b>${t.signs}</b><span>気づくサイン</span></div>
    <div class="stat"><b>${t.gotEnds}<small style="font-size:.6em"> / ${t.ends}</small></b><span>回収した結末</span></div>
    <div class="stat"><b>${rate === null ? "—" : rate + "%"}</b><span>あなたの見抜き率</span></div>
  </div>
  <section class="ways" aria-label="3つの学び方">
    <a class="way" href="#${(next || SCENARIOS[0]).id}"><span class="way-n">1</span><b>体験する</b><span>スマホに届くメッセージに返信して、${SCENARIOS.length}のストーリーを進めます。選ぶたびに、かくれていたサインを解説。</span><i>シナリオをはじめる →</i></a>
    <a class="way" href="#challenge"><span class="way-n">2</span><b>見抜く</b><span>「あやしい？ だいじょうぶ？」を判定するチャレンジ。日替わり・エンドレス・見くらべ・ことばで返すの4つの遊び方で、何度でも。</span><i>チャレンジする →</i></a>
    <a class="way" href="#zukan"><span class="way-n">3</span><b>集める</b><span>出会ったサインは図鑑に。見抜きレベルと称号が上がり、苦手な系統もわかります。</span><i>図鑑を見る →</i></a>
  </section>
  ${modesHTML()}
  ${contHTML}
  ${mixHTML()}
  ${coursesHTML()}
  ${todaySignHTML()}
  ${weakHTML()}

  <section class="sec bleed b-sun" id="quizSec" aria-label="タイプ診断">
    <div class="quiz">
      <div class="quiz-side">
        <div class="eyebrow" style="color:inherit">YES / NO 診断</div>
        <h3>あなたがねらわれやすいのは、どんな話？</h3>
        <p>${QUIZ.length}の質問に答えると、まず体験してほしいシナリオを3つえらびます。答えはこの端末の中だけで使います。</p>
      </div>
      <div class="quiz-main" id="quizMain"></div>
    </div>
  </section>

  <section class="sec" id="sqSec" aria-label="サインあてクイズ">
    <div class="sec-h"><h2>1分でできる、サインあてクイズ</h2><p>物語に出てくるメッセージを見て、かくれているサインの系統を当てよう。全5問。</p></div>
    <div class="sq" id="sq"></div>
  </section>

  ${bmHTML() || `<section id="bmSec" hidden></section>`}
  <section class="sec" id="libSec" aria-label="シナリオ一覧">
    <div class="sec-h"><h2>シナリオをえらぶ</h2><p>どれからでもOK。結末はシナリオごとに3〜8種類。選択を変えると、ちがう結末とサインに出会えます。</p></div>
    <div class="libtools">
      <label class="search"><span class="sr">シナリオを探す</span><input type="search" id="libQ" placeholder="キーワードで探す（例：投資、チケット、電話）" value="${esc(libQ)}"></label>
      <label class="sortsel"><span>並べかえ</span><select id="libSort">${Object.entries(SORTS).map(([k, s]) => `<option value="${k}"${libSort === k ? " selected" : ""}>${s.n}</option>`).join("")}</select></label>
    </div>
    <div class="filters" role="group" aria-label="ジャンルでしぼりこむ" id="filters"></div>
    <div id="lib"></div>
  </section>

  <section class="sec bleed b-ink" aria-label="9つのサイン">
    <div class="sec-h"><h2>だましに共通する、9つのサイン</h2><p>どのシナリオのサインも、この9つのどれかに分けられます。ひとつでも当てはまったら、いったん止まろう。</p></div>
    <div class="cats">${Object.entries(CATS).map(([k, c]) => `<div class="cat"><span class="ic" aria-hidden="true">${c.ic}</span><b>${esc(c.n)}</b><span>${esc(c.d)}</span></div>`).join("")}</div>
    <div style="margin-top:18px"><a class="btn small" href="#zukan">サイン図鑑で集めたサインを見る</a></div>
  </section>`;

  renderFilters(); renderLib(); bindLibTools(); renderQuiz(); renderSQ(); runDemo(); bindCourses($("v-home")); bindModes();
  $("ctaQuiz").onclick = (e) => { e.preventDefault(); $("quizSec").scrollIntoView({ behavior: reduced ? "auto" : "smooth" }); };
  $("newCheck").onclick = () => { window.__gotoChecker = true; };
}
/* サインあてクイズ：各シナリオの「サインつきの選択」の直前に出るメッセージを問題にする */
let SQ = null;
const shuffle = (a) => { const b = a.slice(); for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; };
function sqPool() {
  const pool = [];
  SCENARIOS.forEach((sc) => Object.entries(sc.nodes).forEach(([k, n]) => {
    if (n.end || !n.choices) return;
    const c = n.choices.find((x) => x.sign && sc.signs[x.sign]);
    if (!c) return;
    const lines = n.log.filter((l) => l[0] === "them" || l[0] === "card");
    if (!lines.length) return;
    const last = lines[lines.length - 1];
    const text = last[0] === "card" ? `${last[1]}：${last[2].join("／")}` : last[1];
    const who = last[0] === "card" ? last[1] : (sc.cast[last[2] || (n.scene && n.scene.who) || ""] || {}).n || "";
    pool.push({ sc, text, who, sign: sc.signs[c.sign] });
  }));
  return pool;
}
function newSQ() {
  const pool = shuffle(sqPool());
  const picked = [], usedCat = new Set();
  for (const p of pool) { if (picked.length >= 5) break; if (!usedCat.has(p.sign.cat)) { picked.push(p); usedCat.add(p.sign.cat); } }
  for (const p of pool) { if (picked.length >= 5) break; if (!picked.includes(p)) picked.push(p); }
  const cats = Object.keys(CATS);
  SQ = { items: picked.map((p) => ({ ...p, opts: shuffle([p.sign.cat, ...shuffle(cats.filter((c) => c !== p.sign.cat)).slice(0, 2)]) })), i: 0, score: 0, picked: null };
}
function renderSQ() {
  const el = $("sq"); if (!el) return;
  if (!SQ) newSQ();
  if (SQ.i >= SQ.items.length) {
    const best = Math.max(prefs.sqBest || 0, SQ.score);
    if (best !== prefs.sqBest) { prefs.sqBest = best; savePrefs(); setTimeout(checkAch, 400); }
    const msg = SQ.score === 5 ? "全問正解！ サインの系統が身についています。" : SQ.score >= 3 ? "いい感じ。まちがえた系統は、図鑑で見直そう。" : "サインの系統は、ホームの「9つのサイン」で確認できます。";
    el.innerHTML = `<div class="sq-end">${mascot("md")}<div><span class="eyebrow">結果</span><b>${SQ.score} / ${SQ.items.length} 問正解</b><p>${msg}（これまでのベスト：${best}問）</p></div>
      <button class="btn small primary" type="button" id="sqAgain">もう一度（問題が変わります）</button></div>`;
    $("sqAgain").onclick = () => { newSQ(); renderSQ(); };
    return;
  }
  const it = SQ.items[SQ.i];
  const g = GENRES[it.sc.genre];
  const answered = SQ.picked !== null;
  el.innerHTML = `<div class="sq-top"><span class="qnum">Q${SQ.i + 1} / ${SQ.items.length}</span><span class="gtag" style="--gh:${g.h}">${esc(it.sc.tag)}</span></div>
    <div class="sq-msg"><span class="sq-who">${esc(it.who)}</span><p>${esc(it.text)}</p></div>
    <p class="sq-q">このメッセージに、いちばん強く出ているサインは？</p>
    <div class="sq-opts">${it.opts.map((c) => {
      const cls = answered ? (c === it.sign.cat ? "right" : c === SQ.picked ? "wrong" : "dim") : "";
      return `<button class="sq-opt ${cls}" type="button" data-c="${c}" id="sq-${c}" ${answered ? "disabled" : ""}><span class="ic" aria-hidden="true">${CATS[c].ic}</span><span>${esc(CATS[c].n)}</span></button>`;
    }).join("")}</div>
    ${answered ? `<div class="sq-ans ${SQ.picked === it.sign.cat ? "ok" : "ng"}"><b>${SQ.picked === it.sign.cat ? "正解！" : "おしい！ 正解は「" + esc(CATS[it.sign.cat].n) + "」"}</b>
      <span>${esc(it.sign.t)}</span><p>${esc(it.sign.d)}</p>
      <div class="row-btns"><button class="btn small primary" type="button" id="sqNext">${SQ.i + 1 < SQ.items.length ? "次の問題" : "結果を見る"}</button><a class="btn small" href="#${it.sc.id}">この話を体験する</a></div></div>` : ""}`;
  el.querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { SQ.picked = b.dataset.c; if (SQ.picked === it.sign.cat) { SQ.score++; addXP(5); } renderSQ(); const n = $("sqNext"); if (n) n.focus({ preventScroll: true }); }));
  if ($("sqNext")) $("sqNext").onclick = () => { SQ.i++; SQ.picked = null; renderSQ(); };
}

/* 今日のサイン：日付で1つ選ぶ。だれが開いても同じ日は同じサイン */
function todaySignHTML() {
  const all = [];
  SCENARIOS.forEach((sc) => Object.entries(sc.signs).forEach(([k, sg]) => all.push({ sc, k, sg })));
  if (!all.length) return "";
  const d = new Date();
  const day = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000);
  const x = all[(day * 7919) % all.length];
  const cat = CATS[x.sg.cat];
  return `<div class="today"><div class="today-tag"><span class="eyebrow">今日のサイン</span><span class="today-date">${d.getMonth() + 1}月${d.getDate()}日</span></div>
    <div class="today-body"><span class="ic" aria-hidden="true">${cat ? cat.ic : "!"}</span><div><b>${esc(x.sg.t)}</b><p>${esc(x.sg.d)}</p>
    <a class="btn small" href="#${x.sc.id}">このサインが出てくる話：${esc(x.sc.title)}</a></div></div></div>`;
}
/* 場面の種類で探す：メッセージ・電話・対面・ウェブ */
const SCENE_GROUP = { dm: "msg", talk: "msg", call: "call", live: "live", web: "web", home: "web" };
const SCENE_GN = { all: "すべての場面", msg: "メッセージ", call: "電話", live: "対面", web: "ウェブ・アプリ" };
/* あなたの立場で探す：あらすじの「あなたは〇〇」から、立場を読み取る */
const ROLES = { all: "すべての立場", chu: "中学生", kou: "高校生", dai: "大学・専門学校", sha: "社会人", kazoku: "家族を守る" };
const roleOf = (sc) => {
  const t = sc.intro || "";
  if (/おばあ|おじい|祖父|祖母|お年寄り/.test(t)) return "kazoku";
  if (/中学/.test(t)) return "chu";
  if (/高校/.test(t)) return "kou";
  if (/大学|専門学校|大学院/.test(t)) return "dai";
  if (/社会人|会社|\d{2}歳|主婦|子育て|新入社員|働いて/.test(t)) return "sha";
  return "all";
};
let libRole = "all", libBm = false;
let libScene = "all", libNew = false;
const libList = () => {
  const q = libQ.trim().toLowerCase();
  let list = SCENARIOS.filter((s) => filter === "all" || s.genre === filter);
  if (libScene !== "all") list = list.filter((s) => SCENE_GROUP[firstMsg(s).type] === libScene);
  if (libNew) list = list.filter((s) => !played(s));
  if (libBm) { const b = bmGet(); list = list.filter((s) => b.includes(s.id)); }
  if (libRole !== "all") list = list.filter((s) => roleOf(s) === libRole);
  if (q) list = list.filter((s) => [s.title, s.sub, s.tag, s.intro, GENRES[s.genre].n, ...Object.values(s.signs).map((x) => x.t)].join(" ").toLowerCase().includes(q));
  return list;
};
function renderFilters() {
  const opts = [["all", "すべて"], ...Object.entries(GENRES).map(([k, g]) => [k, g.n])];
  $("filters").innerHTML = `<div class="frow">${opts.map(([k, n]) => `<button class="chipbtn" type="button" id="f-${k}" data-f="${k}" aria-pressed="${filter === k}">${esc(n)}</button>`).join("")}</div>
    <div class="frow frow2"><button class="chipbtn sm dice" type="button" id="fRand"><span aria-hidden="true">🎲</span> ランダムに1本</button>
      <button class="chipbtn sm" type="button" id="fNew" aria-pressed="${libNew}">未体験だけ</button>
      <button class="chipbtn sm bm-chip" type="button" id="fBm" aria-pressed="${libBm}"><span aria-hidden="true">★</span> あとで体験<small>${bmGet().length}</small></button>
      <span class="frow-sep" aria-hidden="true"></span>
      <span class="frow-h">場面</span>${Object.entries(SCENE_GN).map(([k, n]) => `<button class="chipbtn sm" type="button" id="fs-${k}" data-s="${k}" aria-pressed="${libScene === k}">${k !== "all" ? `<span class="nt-ic" aria-hidden="true">${SCENE_ICON[{ msg: "dm", call: "call", live: "live", web: "web" }[k]]}</span>` : ""}${esc(n)}</button>`).join("")}</div>
    <div class="frow frow-role"><span class="frow-h">立場</span>${Object.entries(ROLES).map(([k, n]) => `<button class="chipbtn sm role-${k}" type="button" data-r="${k}" aria-pressed="${libRole === k}">${esc(n)}<small>${k === "all" ? SCENARIOS.length : SCENARIOS.filter((s) => roleOf(s) === k).length}</small></button>`).join("")}</div>`;
  $("filters").querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => { filter = b.dataset.f; renderFilters(); renderLib(); }));
  $("filters").querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => { libScene = b.dataset.s; renderFilters(); renderLib(); }));
  $("filters").querySelectorAll("[data-r]").forEach((b) => (b.onclick = () => { libRole = b.dataset.r; renderFilters(); renderLib(); }));
  $("fNew").onclick = () => { libNew = !libNew; renderFilters(); renderLib(); };
  $("fBm").onclick = () => { libBm = !libBm; renderFilters(); renderLib(); };
  $("fRand").onclick = () => {
    const pool = libList().length ? libList() : SCENARIOS;
    const fresh = pool.filter((s) => !played(s));
    const pick = (fresh.length ? fresh : pool)[Math.floor(Math.random() * (fresh.length || pool.length))];
    location.hash = "#" + pick.id;
  };
}
/* 一覧：検索・並べかえ。「すべて・おすすめ順・検索なし」のときはジャンルごとの棚にする */
let libQ = "", libSort = "rec";
const played = (s) => ((progress[s.id] || {}).ends || []).length > 0;
const SORTS = {
  rec: { n: "おすすめ順", f: null },
  new: { n: "まだ遊んでいない話から", f: (a, b) => played(a) - played(b) },
  short: { n: "短い順", f: (a, b) => a.mins - b.mins },
  easy: { n: "かんたんな順", f: (a, b) => a.level - b.level },
  hard: { n: "むずかしい順", f: (a, b) => b.level - a.level }
};
function renderLib() {
  const q = libQ.trim().toLowerCase();
  let list = libList();
  if (SORTS[libSort].f) list = list.slice().sort(SORTS[libSort].f);
  if (!list.length) {
    $("lib").innerHTML = `<div class="lib-empty">${mascot("md")}<p>${q ? `「${esc(libQ)}」に合う話が見つかりませんでした。別のことばで探してみてね。` : libNew ? "この条件の話は、ぜんぶ体験ずみです。すごい！" : "この条件に合う話はありませんでした。"}</p></div>`;
    return;
  }
  if (filter === "all" && !q && libSort === "rec" && libScene === "all" && !libNew && libRole === "all" && !libBm) {
    $("lib").innerHTML = Object.entries(GENRES).map(([gk, g]) => {
      const items = list.filter((s) => s.genre === gk);
      const done = items.filter(played).length;
      return `<section class="shelf-row" style="--gh:${g.h}" aria-label="${esc(g.n)}">
        <div class="shelf-h"><span class="gtag">${esc(g.n)}</span><b>${items.length}本</b><span class="shelf-p"><i style="width:${Math.round((done / items.length) * 100)}%"></i></span><span>${done}/${items.length} クリア</span>
          <button class="linkbtn" type="button" data-g="${gk}">ぜんぶ見る</button></div>
        <div class="shelf-scroll">${items.map(scenarioCard).join("")}</div></section>`;
    }).join("");
    $("lib").querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => { filter = b.dataset.g; renderFilters(); renderLib(); $("filters").scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" }); }));
    return;
  }
  $("lib").innerHTML = `<p class="lib-count">${list.length}本</p><div class="lib">${list.map(scenarioCard).join("")}</div>`;
}
function bindLibTools() {
  $("libQ").oninput = (e) => { libQ = e.target.value; renderLib(); };
  $("libSort").onchange = (e) => { libSort = e.target.value; renderLib(); };
}
function renderQuiz() {
  const el = $("quizMain");
  if (quiz.done) {
    const score = {};
    SCENARIOS.forEach((s, i) => (score[s.id] = -i * 0.001));
    let type = null;
    QUIZ.forEach((q, i) => { if (quiz.ans[i]) { q.s.forEach((id, j) => { score[id] = (score[id] || 0) + 1 + (q.s.length - j) * 0.1; }); type ||= q.type; } });
    let recs = Object.keys(score).filter((id) => byId(id)).sort((a, b) => score[b] - score[a]).slice(0, 3);
    if (!quiz.ans.some(Boolean)) { recs = ["phishing", "takeover", "side"].filter(byId); type = "しっかり者タイプ"; }
    el.innerHTML = `<div class="qres">
      <div class="type">${mascot("md")}<div><div class="qnum">あなたは</div><b>${esc(type)}</b></div></div>
      <p>${quiz.ans.some(Boolean) ? "YESと答えた場面は、相手にとっても声をかけやすい場面です。まずはこの3つから体験してみよう。" : "今はねらわれにくそう。でも、通知や友だちのメッセージはだれにでも届きます。この3つはチェックしておこう。"}</p>
      <div class="recs">${recs.map((id) => { const s = byId(id); return `<a class="rec" href="#${s.id}"><small>${esc(s.tag)}・約${s.mins}分</small><b>${esc(s.title)}</b></a>`; }).join("")}</div>
      <button class="qback" type="button" id="qRetry">もう一度診断する</button></div>`;
    $("qRetry").onclick = () => { quiz = { i: 0, ans: [], done: false }; renderQuiz(); };
    return;
  }
  const q = QUIZ[quiz.i];
  el.innerHTML = `<div class="qprog" aria-hidden="true">${QUIZ.map((_, i) => `<i class="${i <= quiz.i ? "on" : ""}"></i>`).join("")}</div>
    <div class="qnum">Q${quiz.i + 1} / ${QUIZ.length}</div>
    <p class="qtext">${esc(q.q)}</p>
    <div class="yn"><button class="btn primary" type="button" id="qYes">YES</button><button class="btn" type="button" id="qNo">NO</button></div>
    ${quiz.i > 0 ? `<button class="qback" type="button" id="qBack">ひとつ前にもどる</button>` : ""}`;
  const ans = (v) => { quiz.ans[quiz.i] = v; if (quiz.i < QUIZ.length - 1) quiz.i++; else quiz.done = true; renderQuiz(); };
  $("qYes").onclick = () => ans(true);
  $("qNo").onclick = () => ans(false);
  if ($("qBack")) $("qBack").onclick = () => { quiz.i--; renderQuiz(); };
}

/* ===== 称号 ===== */
function achievements() {
  const P = (id) => progress[id] || { ends: [], signs: {} };
  const cleared = SCENARIOS.filter((s) => (P(s.id).ends || []).length);
  const allSigns = [];
  SCENARIOS.forEach((sc) => Object.entries(sc.signs).forEach(([k, sg]) => allSigns.push({ cat: sg.cat, st: (P(sc.id).signs || {})[k] })));
  const met = allSigns.filter((x) => x.st).length;
  const caughtCats = new Set(allSigns.filter((x) => x.st === "caught").map((x) => x.cat));
  const perfect = SCENARIOS.filter((s) => P(s.id).perfect).length;
  const badEnds = SCENARIOS.reduce((a, sc) => a + (P(sc.id).ends || []).filter((e) => sc.nodes[e] && sc.nodes[e].end === "bad").length, 0);
  const safeEnd = (id) => (P(id).ends || []).some((e) => byId(id) && byId(id).nodes[e].end === "safe");
  return [
    { id: "first", ic: "一", n: "はじめの一歩", d: "結末を1つ回収する", got: cleared.length >= 1 },
    { id: "five", ic: "五", n: "5つの話を体験", d: "5本のシナリオをクリア", got: cleared.length >= 5 },
    { id: "all", ic: "全", n: "全シナリオ制覇", d: `${SCENARIOS.length}本すべてをクリア`, got: cleared.length === SCENARIOS.length },
    { id: "genre", ic: "門", n: "全ジャンル制覇", d: "すべてのジャンルで1本ずつクリア", got: Object.keys(GENRES).every((g) => cleared.some((s) => s.genre === g)) },
    { id: "perfect", ic: "無", n: "ノーミス見抜き", d: "見逃しゼロで「被害なし」の結末へ", got: perfect >= 1 },
    { id: "perfect5", ic: "達", n: "見抜きの達人", d: "5本のシナリオでノーミス見抜き", got: perfect >= 5 },
    { id: "comp", ic: "完", n: "結末コンプリート", d: "1本のシナリオの結末をすべて回収", got: SCENARIOS.some((s) => (P(s.id).ends || []).length === endIds(s).length) },
    { id: "learn", ic: "学", n: "失敗から学ぶ", d: "「被害にあった」結末を5つ見る", got: badEnds >= 5 },
    { id: "signs", ic: "集", n: "サイン収集家", d: "50個のサインに出会う", got: met >= 50 },
    { id: "cats", ic: "九", n: "9系統マスター", d: "9つの系統すべてで、サインに気づく", got: Object.keys(CATS).every((c) => caughtCats.has(c)) },
    { id: "talk", ic: "話", n: "相談の達人", d: "「相談・被害のあと」のサインに5つ気づく", got: allSigns.filter((x) => x.cat === "soudan" && x.st === "caught").length >= 5 },
    { id: "second", ic: "盾", n: "二次被害ブロッカー", d: "「取り戻せます」の連絡を見抜く", got: (P("ticket").signs || {}).second === "caught" },
    { id: "family", ic: "家", n: "家族の守り手", d: "おばあちゃんを守りきる", got: safeEnd("oreore") },
    { id: "quiz", ic: "満", n: "クイズ満点", d: "サインあてクイズで5問正解", got: (prefs.sqBest || 0) >= 5 },
    { id: "teach1", ic: "教", n: "先生デビュー", d: "エピローグで、友だちを1回守る", got: SCENARIOS.some((s) => P(s.id).taught) },
    { id: "teach10", ic: "友", n: "みんなの守り手", d: "エピローグで、10の話の友だちを守る", got: SCENARIOS.filter((s) => P(s.id).taught).length >= 10 },
    { id: "honne", ic: "裏", n: "本音を見た", d: "本音モードで、話を最後まで体験する", got: SCENARIOS.some((s) => P(s.id).honne) },
    { id: "spot", ic: "探", n: "サインさがし名人", d: "サインさがしで40点以上", got: (store.get("dl3-spot", 0) || 0) >= 40 },
    { id: "check", ic: "点", n: "メッセージ点検係", d: "「届いたメッセージをチェック」を使う", got: !!store.get("dl3-checked", false) },
    { id: "note", ic: "記", n: "ふりかえり名人", d: "気づきメモを5つの話で残す", got: Object.keys(store.get("dl3-notes", {}) || {}).length >= 5 },
    { id: "wana", ic: "罠", n: "ワナ見やぶり", d: "画面のワナさがしで30点以上", got: (store.get("dl3-wana", 0) || 0) >= 30 },
    { id: "pledge", ic: "約", n: "わが家の約束", d: "守りの約束カードを保存か印刷する", got: !!store.get("dl3-pledged", false) },
    { id: "cert", ic: "証", n: "修了証", d: "コースの修了証を保存か印刷する", got: !!store.get("dl3-cert", false) },
    { id: "days7", ic: "暦", n: "7日の積み重ね", d: "7つの日に、シナリオを体験する", got: new Set([...(store.get("dl3-days", []) || []), ...(store.get("dl3-log", []) || []).map((x) => dayKey(new Date(x.t)))]).size >= 7 },
    { id: "wp", ic: "待", n: "いつも目に入る守り", d: "守りの待ち受けを保存する", got: !!store.get("dl3-wped", false) },
    { id: "flow", ic: "止", n: "立ち止まる力", d: "立ち止まりフローチャートを最後まで答える", got: !!store.get("dl3-flowed", false) },
    { id: "call", ic: "相", n: "相談の練習生", d: "「188に相談する練習」を最後まで終える", got: (store.get("dl3-call", 0) || 0) >= 1 },
    { id: "kk1", ic: "舟", n: "はじめての入港", d: "こころの航海で、舟を港へ送る", got: Object.values(kkRec().done).some((x) => x > 0) },
    { id: "kk6", ic: "凪", n: "なぎの海", d: "こころの航海で、6人全員を「なぎの入港」へ送る", got: Object.values(kkRec().done).filter((x) => x === 2).length >= 6 },
    { id: "sg1", ic: "双", n: "町の一年", d: "見抜きすごろくを、最後まで遊ぶ", got: sgRec().n >= 1 },
    { id: "sgq", ic: "札", n: "見抜きカードの達人", d: "見抜きすごろくで、24枚の見抜きカードにぜんぶ正解する", got: sgRec().seen.length >= 24 },
    { id: "kt1", ic: "塔", n: "塔をおりた人", d: "時計塔から脱出する", got: ktRec().n >= 1 },
    { id: "ktm", ic: "針", n: "時計塔の主", d: "針を一度もすすめずに、時計塔から脱出する", got: ktRec().best === 0 },
    { id: "ktl", ic: "朝", n: "町じゅうの灯り", d: "相談所、見回り、新聞、映画館、道場の全部に灯りをつけて、時計塔から脱出する", got: ktRec().n >= 1 && ktLights().every((x) => x[2]) },
    { id: "nw1", ic: "刷", n: "はじめての一面", d: "見抜き新聞の第1号を刷る", got: nwRec().n >= 1 },
    { id: "nwl", ic: "紙", n: "町の灯台", d: "見抜き新聞で「町の灯台」の結末を見る", got: nwRec().e.includes("light") },
    { id: "nwp", ic: "確", n: "うらを取る人", d: "見抜き新聞で、15のネタをぜんぶ正しく判断する", got: nwRec().best >= 15 },
    { id: "mw1", ic: "提", n: "見回り隊", d: "夜の見回りで、最初の通りを終える", got: mwRec().n >= 1 },
    { id: "mwstar", ic: "油", n: "くもりのない灯り", d: "夜の見回りの4つの通りを、油をへらさずに終える", got: mwStarSum(mwRec()) >= 12 },
    { id: "mwend", ic: "狐", n: "宵丸の友だち", d: "お社で「番ギツネ」の結末を見る", got: mwRec().e.includes("guard") },
    { id: "tn1", ic: "灯", n: "最初の灯り", d: "町の相談所で、1日目の窓口を終える", got: tnRec().n >= 1 },
    { id: "tnall", ic: "町", n: "灯りのともる町", d: "町の相談所で、8日間の窓口を終える", got: tnRec().n >= tnDays() },
    { id: "tnstar", ic: "★", n: "名相談員", d: "町の相談所の星を、ぜんぶ集める", got: tnStarSum(tnRec()) >= TOWN.q.length * 3 },
    { id: "bt1", ic: "撃", n: "はじめての撃退", d: "撃退バトルで、1体に勝つ", got: Object.keys(btRec()).length >= 1 },
    { id: "btall", ic: "破", n: "黒幕やぶり", d: "撃退バトルで、黒幕ノーフェイスに勝つ", got: !!btRec().kuromaku },
    { id: "btstar", ic: "星", n: "ゆるがない心", d: "撃退バトルで、星3つを5体から取る", got: Object.values(btRec()).filter((r) => r.s >= 3).length >= 5 },
    { id: "case1", ic: "推", n: "真実を見つけた", d: "長編ミステリーを最後まで読む", got: cxRec(STORIES[0]).ends.length >= 1 },
    { id: "case2", ic: "絆", n: "だれもひとりにしない", d: "長編ミステリーで、信頼を守りきった結末にたどりつく", got: cxRec(STORIES[0]).ends.includes("good") },
    { id: "case3", ic: "刻", n: "3時に間に合った", d: "第2話「3時の約束」で、お金とおばあちゃんの笑顔の両方を守る", got: cxRec(STORIES[1]).ends.includes("good") },
    { id: "case5", ic: "帰", n: "引き返せる", d: "第3話「サイズの合わないスーツ」で、「引き返した夜」にたどりつく", got: cxRec(STORIES[2]).ends.includes("good") },
    { id: "case6", ic: "線", n: "つながった線", d: "長編ミステリーを3話とも最後まで読む", got: STORIES.every((s) => cxRec(s).ends.length) },
    { id: "case4", ic: "全", n: "すべての結末", d: "長編ミステリーの結末を、3話とも全部見つける", got: STORIES.every((s) => cxRec(s).ends.length === Object.keys(s.ends).length) },
    { id: "gt5", ic: "連", n: "5人抜き", d: "撃退バトルの「連戦」で、5人抜きする", got: gtRec().n >= 5 },
    { id: "gt15", ic: "砕", n: "だまし屋泣かせ", d: "撃退バトルの「連戦」で、15人抜きする", got: gtRec().n >= 15 }
  ];
}
function checkAch() {
  const had = new Set(store.get("dl3-ach", []) || []);
  const now = achievements().filter((a) => a.got);
  const fresh = now.filter((a) => !had.has(a.id));
  store.set("dl3-ach", now.map((a) => a.id));
  fresh.forEach((a, i) => setTimeout(() => toast(`称号を手に入れた！「${a.n}」`), i * 2400));
}
/* ===== 体験マップ：全シナリオを、ジャンルごとのマス目で見わたす ===== */
function mapGridHTML() {
  const stOf = (sc) => {
    const got = ((progress[sc.id] || {}).ends || []).length;
    return got === 0 ? "none" : got >= endIds(sc).length ? "full" : "clear";
  };
  const all = SCENARIOS.map((sc) => ({ sc, st: stOf(sc) }));
  const cnt = (s) => all.filter((x) => x.st === s).length;
  return `<section class="sec mapgrid" aria-label="体験マップ">
    <div class="sec-h"><h2>体験マップ　${cnt("clear") + cnt("full")} / ${all.length}</h2><p>すべての話を、ジャンルごとにマス目で並べました。マスを押すと、その話がはじまります。</p></div>
    <div class="mg-leg"><span><i class="mg-t none"></i>まだ（${cnt("none")}）</span><span><i class="mg-t clear"></i>クリア（${cnt("clear")}）</span><span><i class="mg-t full"></i>結末コンプリート（${cnt("full")}）</span></div>
    <div class="mg-rows">${Object.entries(GENRES).map(([gk, g]) => {
      const items = all.filter((x) => x.sc.genre === gk);
      const done = items.filter((x) => x.st !== "none").length;
      return `<div class="mg-row" style="--gh:${g.h}"><div class="mg-h"><b>${esc(g.n)}</b><span>${done}/${items.length}</span></div>
        <div class="mg-tiles">${items.map((x) => `<a class="mg-t ${x.st}" href="#${x.sc.id}" title="${esc(x.sc.tag)}：${esc(x.sc.title)}" aria-label="${esc(x.sc.tag)}（${x.st === "none" ? "まだ" : x.st === "full" ? "コンプリート" : "クリア"}）"></a>`).join("")}</div></div>`;
    }).join("")}</div></section>`;
}
/* ===== あなたの守りのかたち：系統ごとの見抜き率のレーダーと、よく使う行動からわかる守りのタイプ ===== */
function bumpAct(k) { const a = store.get("dl3-acts", {}) || {}; a[k] = (a[k] || 0) + 1; store.set("dl3-acts", a); }
const ACT_TYPE = {
  check:  ["確かめ探偵タイプ", "相手のプロフィールや番号を、まず確かめる。正体を見る目が、いちばんの守りです。"],
  ask:    ["質問名人タイプ", "「どうして？」と聞き返せる。答えにつまる相手の様子から、うそが見えてきます。"],
  talk:   ["相談上手タイプ", "ひとりで決めずに、まわりに話せる。だます側がいちばんいやがる力です。"],
  search: ["しらべ研究者タイプ", "名前や文面で検索して、同じ手口を見つけられる。情報で身を守るタイプです。"],
  wait:   ["ひと呼吸タイプ", "すぐに返事をしない。急かす相手のペースに、のみこまれません。"],
  memo:   ["証拠係タイプ", "画面やメモを残せる。何かあったとき、相談の大きな助けになります。"],
  free:   ["自分の言葉タイプ", "自分の言葉で、はっきり返せる。短い断りのひとことが、身についてきています。"],
  hes:    ["ためらい冷静タイプ", "「ちょっと考えさせて」と言える。立ち止まる力は、すべての守りの土台です。"]
};
const ACT_N = { check: "相手を確かめる", ask: "聞き返す", talk: "相談する", search: "調べる", wait: "時間をおく", memo: "記録を残す", free: "自分の言葉で返す", hes: "ためらう" };
function shapeHTML(catRows) {
  const acts = store.get("dl3-acts", {}) || {}, total = Object.values(acts).reduce((a, b) => a + b, 0);
  const top = Object.entries(acts).sort((a, b) => b[1] - a[1])[0];
  const rows = catRows.filter((r) => r.ck !== "soudan");
  const met = rows.filter((r) => r.met >= 2);
  const best = met.slice().sort((a, b) => b.rate - a.rate)[0], worst = met.slice().sort((a, b) => a.rate - b.rate)[0];
  const type = top && top[1] >= 2 ? ACT_TYPE[top[0]] : null;
  return `<section class="sec shape" id="shape" aria-label="あなたの守りのかたち">
    <div class="sec-h"><h2>あなたの守りのかたち</h2><p>8つの系統で、どれだけ自分で気づけたか。外に広がるほど、その系統に強いということです。</p></div>
    <div class="sh-wrap">
      <canvas id="shapeCv" width="520" height="520" aria-label="系統ごとの見抜き率のレーダーチャート"></canvas>
      <div class="sh-side">
        <div class="sh-type"><span class="eyebrow">あなたの守りのタイプ</span>
          <b>${type ? esc(type[0]) : "これから見つかるタイプ"}</b>
          <p>${type ? esc(type[1]) : "体験の中で「相手を確かめる」「聞き返す」「相談する」などの行動を使うと、あなたの守りのタイプが見えてきます。"}</p></div>
        ${best && worst && best !== worst ? `<div class="sh-bw"><div><span>いちばん強い</span><b>${CATS[best.ck].ic} ${esc(CATS[best.ck].n)}</b><small>${Math.round(best.rate * 100)}%</small></div>
          <div><span>のびしろ</span><b>${CATS[worst.ck].ic} ${esc(CATS[worst.ck].n)}</b><small>${Math.round(worst.rate * 100)}%</small></div></div>` : ""}
        ${(() => { const tn = SCENARIOS.filter((s) => (progress[s.id] || {}).taught).length; return tn ? `<div class="sh-taught"><span>エピローグで友だちを守った</span><b>${tn}<small>話</small></b></div>` : ""; })()}
        ${total ? `<div class="sh-acts"><span class="eyebrow">よく使う行動</span>${Object.entries(acts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) =>
          `<div class="sh-act"><span>${esc(ACT_N[k] || k)}</span><i style="width:${Math.round(v / Math.max(...Object.values(acts)) * 100)}%"></i><small>${v}回</small></div>`).join("")}</div>` : ""}
      </div>
    </div></section>`;
}
function drawShape(catRows) {
  const cv = $("shapeCv"); if (!cv) return;
  const x = cv.getContext("2d"), W = 520, cx = W / 2, cy = W / 2, R = 135;
  const SHORT = { umai: "うますぎる話", isogi: "急かす", himitsu: "秘密・移動", kane: "先にお金", kojin: "個人情報", kankei: "気持ち・関係", jouken: "小さな条件", tsuuchi: "いきなり通知" };
  const rows = catRows.filter((r) => r.ck !== "soudan"), n = rows.length;
  const dark = matchMedia("(prefers-color-scheme: dark)").matches && document.documentElement.dataset.theme !== "light" || document.documentElement.dataset.theme === "dark";
  const ink = dark ? "#E6ECF2" : "#1B2534", line = dark ? "rgba(230,236,242,.16)" : "rgba(27,37,52,.14)";
  x.clearRect(0, 0, W, W);
  const pt = (i, r) => { const a = -Math.PI / 2 + (i / n) * Math.PI * 2; return [cx + Math.cos(a) * r, cy + Math.sin(a) * r]; };
  x.lineWidth = 1.5; x.strokeStyle = line;
  [0.25, 0.5, 0.75, 1].forEach((f) => { x.beginPath(); rows.forEach((_, i) => { const [px, py] = pt(i, R * f); i ? x.lineTo(px, py) : x.moveTo(px, py); }); x.closePath(); x.stroke(); });
  rows.forEach((_, i) => { const [px, py] = pt(i, R); x.beginPath(); x.moveTo(cx, cy); x.lineTo(px, py); x.stroke(); });
  x.beginPath();
  rows.forEach((r, i) => { const [px, py] = pt(i, R * Math.max(0.04, r.met ? r.rate : 0)); i ? x.lineTo(px, py) : x.moveTo(px, py); });
  x.closePath(); x.fillStyle = "rgba(201,162,39,.30)"; x.fill(); x.strokeStyle = "#C9A227"; x.lineWidth = 3; x.stroke();
  rows.forEach((r, i) => { if (!r.met) return; const [px, py] = pt(i, R * Math.max(0.04, r.rate)); x.beginPath(); x.arc(px, py, 6, 0, Math.PI * 2); x.fillStyle = "#C9A227"; x.fill(); });
  x.textBaseline = "middle";
  rows.forEach((r, i) => {
    const [px, py] = pt(i, R + 54); x.textAlign = "center";
    x.font = '700 17px "Zen Kaku Gothic New", sans-serif';
    x.fillStyle = r.met ? ink : (dark ? "rgba(230,236,242,.4)" : "rgba(27,37,52,.35)");
    x.fillText(SHORT[r.ck] || CATS[r.ck].n, px, py - 10);
    x.font = '900 15px "Zen Kaku Gothic New", sans-serif'; if (r.met) x.fillStyle = "#C9A227";
    x.fillText(r.met ? `${Math.round(r.rate * 100)}%` : "—", px, py + 12);
  });
}
/* ===== 相手の人物帳：出会った「相手」を顔の一覧で集める ===== */
/* 相手の決め方の手直し（名前や役割だけでは、味方と区別できない話）と、だます側とは言い切れない相手の「本当は」 */
const FOE_FIX = { asobikasegu: "unei", kigyo: "riku" };
const TRUTH_FIX = {
  kigyo: "友だちの顔をして、出資のお金を集めていた同級生",
  kariru: "悪い人とはかぎらない。でも、返すあてのないお金をたのんでいた友だち",
  chain: "悪気はない。でも、だれかが作ったデマを広げてしまった友だち",
  takeover: "友だちのアカウントを乗っ取った、知らないだれか",
  utsuteru: "友だちのアカウントを乗っ取った、知らないだれか"
};
const UNMASK_SKIP = new Set(["mynahoken"]);
let cbSel = null;
function castOf(sc) {
  const fm = firstMsg(sc), keys = Object.keys(sc.cast || {});
  const isAlly = (k) => ALLY_RE.test(sc.cast[k].n + (sc.cast[k].r || ""));
  const fx = sc.foe || FOE_FIX[sc.id];
  const k = (fx && sc.cast[fx]) ? fx : (fm.who && sc.cast[fm.who] && !isAlly(fm.who)) ? fm.who : keys.find((x) => !isAlly(x)) || keys[0];
  if (!k) return null;
  let line = "";
  for (const n of Object.values(sc.nodes)) {
    const m = (n.log || []).find((l) => l[0] === "them" && (l[2] || (n.scene && n.scene.who) || fm.who) === k);
    if (m) { line = m[1]; break; }
  }
  if (!line) line = fm.text.replace(/^[^：]{1,16}：/, "");
  const cats = [...new Set(Object.values(sc.signs).map((s) => s.cat).filter((c) => c !== "soudan"))];
  return { sc, k, c: sc.cast[k], line, cats, met: cleared(sc.id) };
}
function castBookHTML() {
  const all = SCENARIOS.map(castOf).filter(Boolean);
  const met = all.filter((x) => x.met);
  const sel = all.find((x) => x.sc.id === cbSel && x.met) || met[met.length - 1] || null;
  const detail = sel ? `<div class="cb-detail" id="cbDetail" style="--h:${sel.c.h}">
      <div class="cb-who"><span class="av" style="--h:${sel.c.h}" aria-hidden="true">${esc(sel.c.i)}</span><div><b>${esc(sel.c.n)}</b><span>${esc(sel.c.r || "")}${sel.c.r ? "｜" : ""}${esc(sel.sc.tag)}</span></div></div>
      ${sel.line ? `<p class="cb-line">「${esc(sel.line)}」</p>` : ""}
      <div class="cb-cats"><span class="cb-h">使ってきた手</span>${sel.cats.map((c) => `<span class="cb-cat"><i aria-hidden="true">${CATS[c].ic}</i>${esc(CATS[c].n)}</span>`).join("")}</div>
      ${DEBRIEF[sel.sc.id] ? `<p class="cb-point"><span class="cb-h">見抜くポイント</span>${esc(DEBRIEF[sel.sc.id].point)}</p>` : ""}
      <a class="btn small" href="#${sel.sc.id}">この話をもう一度 →</a>
    </div>` : `<div class="cb-detail empty">${mascot("md")}<span>まだ、だれにも会っていません。話をひとつ遊ぶと、相手がここに並びます。</span></div>`;
  return `<section class="sec castbook" id="castbook" aria-label="相手の人物帳">
    <div class="sec-h"><h2>相手の人物帳　${met.length} / ${all.length}</h2><p>これまでに出会った「相手」です。顔を押すと、最初のひとことと、使ってきた手が見られます。</p></div>
    <div class="cb-wrap">
      <div class="cb-grid" role="list">${all.map((x) => x.met
        ? `<button type="button" role="listitem" class="cb-t${sel && sel.sc.id === x.sc.id ? " on" : ""}" data-cb="${x.sc.id}" style="--h:${x.c.h}" title="${esc(x.c.n)}（${esc(x.sc.tag)}）" aria-label="${esc(x.c.n)}（${esc(x.sc.tag)}）">${esc(x.c.i)}</button>`
        : `<span role="listitem" class="cb-t lock" title="まだ会っていない（${esc(x.sc.tag)}）" aria-label="まだ会っていない相手">？</span>`).join("")}</div>
      ${detail}
    </div></section>`;
}
function bindCastBook() {
  document.querySelectorAll("[data-cb]").forEach((b) => (b.onclick = () => {
    cbSel = b.dataset.cb;
    const sec = b.closest(".castbook"), tmp = document.createElement("div");
    tmp.innerHTML = castBookHTML();
    sec.replaceWith(tmp.firstElementChild);
    bindCastBook();
    const d = $("cbDetail");
    if (d && innerWidth < 760) d.scrollIntoView({ block: "nearest", behavior: reduced ? "auto" : "smooth" });
  }));
}
function wearHTML() {
  const lv = lvInfo().lv, cur = wearNow();
  return `<section class="sec wear" id="wear" aria-label="ミヌケの着せかえ"><div class="sec-h"><h2>ミヌケの着せかえ</h2><p>見抜きレベルが上がると、ミヌケのアクセサリーが手に入ります。えらんだものは、ホームや結果画面のミヌケが身につけます。</p></div>
    <div class="wr-grid">${Object.entries(WEAR).map(([k, w]) => { const open = lv >= w.lv;
      return `<button type="button" class="wr-item${cur === k ? " on" : ""}${open ? "" : " locked"}" data-wear="${k}" ${open ? "" : "disabled"} aria-pressed="${cur === k}">
        ${mascot("wr-m", open ? k : "none")}<b>${esc(w.n)}</b><small>${open ? (cur === k ? "身につけている" : "えらぶ") : `Lv.${w.lv} で手に入る`}</small></button>`; }).join("")}</div></section>`;
}
function bindWear() {
  document.querySelectorAll("[data-wear]").forEach((b) => (b.onclick = () => { prefs.wear = b.dataset.wear; savePrefs(); const s = $("wear"); const t = document.createElement("div"); t.innerHTML = wearHTML(); s.replaceWith(t.firstElementChild); bindWear(); toast(`ミヌケが「${WEAR[prefs.wear].n}」を身につけた`); }));
}
function achHTML() {
  const list = achievements();
  return `<section class="sec" aria-label="称号"><div class="sec-h"><h2>称号　${list.filter((a) => a.got).length} / ${list.length}</h2><p>体験を重ねると手に入ります。まだの称号は、条件を見てチャレンジしてみよう。</p></div>
    <div class="medals">${list.map((a) => `<div class="medal${a.got ? " got" : ""}"><span class="md-ic" aria-hidden="true">${a.ic}</span><div><b>${esc(a.n)}</b><span>${esc(a.d)}</span></div>${a.got ? `<span class="md-st">獲得</span>` : ""}</div>`).join("")}</div></section>`;
}

/* ===== 図鑑 ===== */
let resetArmed = false;
let zkCat = "all", zkSt = "all";
function renderZukan() {
  const all = [];
  SCENARIOS.forEach((sc) => Object.entries(sc.signs).forEach(([k, sg]) => all.push({ sc, k, sg, st: (progress[sc.id] && progress[sc.id].signs || {})[k] })));
  const t = totals();
  const catRows = Object.entries(CATS).map(([ck, c]) => {
    const items = all.filter((x) => x.sg.cat === ck);
    const met = items.filter((x) => x.st).length, caught = items.filter((x) => x.st === "caught").length;
    return { ck, c, items, met, caught, rate: met ? caught / met : 0 };
  });
  $("v-zukan").innerHTML = `
  <div class="zhead bleed b-hero">
    <div>
      <div class="eyebrow">COLLECTION</div>
      <h1>サイン図鑑</h1>
      <p style="color:var(--muted)">体験の中で出会ったサインがここに集まります。見つけたサイン <b style="color:var(--ink)">${all.filter((x) => x.st).length} / ${all.length}</b>、そのうち自分で気づけたのは <b style="color:var(--ink)">${t.caught}</b>。見逃したサインは、もう一度プレイして「気づけた」に塗りかえよう。</p>
    </div>
    <div class="chart" aria-label="系統ごとの見抜き率">
      <h2>系統ごとの見抜き率</h2>
      <p class="cap">出会ったサインのうち、自分で気づけた割合。まだ出会っていない系統は空欄です。</p>
      <div class="bars">${catRows.map((r) => `<div class="barrow" title="${esc(r.c.n)}：出会った ${r.met}・気づけた ${r.caught}">
        <span class="lab">${esc(r.c.n)}</span><span class="track"><i style="width:${Math.round(r.rate * 100)}%"></i></span>
        <span class="val">${r.met ? `${r.caught}/${r.met}` : "—"}</span></div>`).join("")}</div>
    </div>
  </div>
  ${shapeHTML(catRows)}
  ${mapGridHTML()}
  ${castBookHTML()}
  ${achHTML()}
  ${wearHTML()}
  ${certHTML()}
  ${heatHTML()}
  ${journalHTML()}
  <div class="zk-tools" id="zkTools" role="group" aria-label="図鑑をしぼりこむ">
    <div class="frow"><span class="frow-h">系統</span>${[["all", "すべて", all.length], ...catRows.map((r) => [r.ck, r.c.n, r.items.length])].map(([k, n, c]) => `<button class="chipbtn sm" type="button" data-zc="${k}" aria-pressed="${zkCat === k}">${k !== "all" ? `<span aria-hidden="true">${CATS[k].ic}</span>` : ""}${esc(n)}<small>${c}</small></button>`).join("")}</div>
    <div class="frow"><span class="frow-h">状態</span>${[["all", "すべて"], ["caught", "気づけた"], ["missed", "見逃した"], ["none", "未発見"]].map(([k, n]) => `<button class="chipbtn sm zs-${k}" type="button" data-zs="${k}" aria-pressed="${zkSt === k}">${n}<small>${k === "all" ? all.length : all.filter((x) => (x.st || "none") === k).length}</small></button>`).join("")}</div>
  </div>
  ${(() => { const rows = catRows.filter((r) => zkCat === "all" || r.ck === zkCat).map((r) => Object.assign({}, r, { items: r.items.filter((x) => zkSt === "all" || (x.st || "none") === zkSt) })).filter((r) => r.items.length);
    return rows.length ? "" : `<div class="jr-empty">${mascot("md")}<span>この条件のサインは、まだありません。${zkSt === "missed" ? "見逃したサインがないのは、すごいこと！" : ""}</span></div>`; })()}
  ${catRows.filter((r) => zkCat === "all" || r.ck === zkCat).map((r) => Object.assign({}, r, { items: r.items.filter((x) => zkSt === "all" || (x.st || "none") === zkSt) })).filter((r) => r.items.length).map((r) => `<section class="zgroup" aria-label="${esc(r.c.n)}">
    <div class="zgroup-h"><span class="ic" aria-hidden="true">${r.c.ic}</span><div><b>${esc(r.c.n)}</b><span>${esc(r.c.d)}</span></div></div>
    <div class="zcards">${r.items.map((x) => {
      const g = GENRES[x.sc.genre];
      if (!x.st) return `<div class="zc locked"><div class="top"><span class="from">${esc(x.sc.tag)}</span><span class="st locked">未発見</span></div><b>？？？？？</b><span class="d">「${esc(x.sc.title)}」のどこかで出会えます</span></div>`;
      return `<div class="zc"><div class="top"><span class="from" style="color:hsl(${g.h} 60% var(--g-ls))">${esc(x.sc.tag)}</span><span class="st ${x.st}">${x.st === "caught" ? "気づけた" : "見逃した"}</span></div><b>${esc(x.sg.t)}</b><span class="d">${esc(x.sg.d)}</span></div>`;
    }).join("")}</div></section>`).join("")}
  <div class="reset"><span>記録はこの端末のブラウザにだけ保存されています。</span>
    <button class="btn small" type="button" id="resetBtn">${resetArmed ? "本当に消す（元に戻せません）" : "記録をリセット"}</button>
    ${resetArmed ? `<button class="btn small" type="button" id="resetCancel">やめる</button>` : ""}</div>`;
  $("resetBtn").onclick = () => {
    if (!resetArmed) { resetArmed = true; return renderZukan(); }
    progress = {}; saveProgress(); store.set("dl3-log", []); resetArmed = false; renderZukan(); toast("記録をリセットしました");
  };
  if ($("resetCancel")) $("resetCancel").onclick = () => { resetArmed = false; renderZukan(); };
  const zkGo = () => { renderZukan(); const t = $("zkTools"); if (t) t.scrollIntoView({ block: "start" }); };
  document.querySelectorAll("[data-zc]").forEach((b) => (b.onclick = () => { zkCat = b.dataset.zc; zkGo(); }));
  document.querySelectorAll("[data-zs]").forEach((b) => (b.onclick = () => { zkSt = b.dataset.zs; zkGo(); }));
  bindCastBook(); bindWear(); if ($("cert")) bindCourses($("cert"));
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => drawShape(catRows));
}

/* ===== 相談先 ===== */
function renderHelp() {
  $("v-help").innerHTML = `
  <div class="help-hero bleed b-hero"><div class="eyebrow">IF SOMETHING HAPPENS</div><h1>困ったら、ひとりで抱えない</h1>
    <p style="color:var(--muted)">だまされたのは恥ずかしいことではありません。早く相談するほど、取れる手段が増えます。迷ったら、まず188へ。</p></div>
  ${checkerHTML()}
  ${flowHTML()}
  <div class="calls">
    <div class="call"><span class="eyebrow">消費者ホットライン</span><div class="num">188</div><p>局番なし。近くの消費生活センターにつながります。契約・解約・お金のトラブル全般。「いやや！」で覚えよう。</p></div>
    <div class="call"><span class="eyebrow">警察相談専用電話</span><div class="num">#9110</div><p>詐欺かもしれない、脅されている、個人情報を悪用されたかも、というとき。緊急のときは110番。</p></div>
    <div class="call"><span class="eyebrow">カードの不正利用</span><div class="num" style="font-size:var(--step-2)">カード裏面の番号</div><p>カード情報を入力してしまった、知らない請求がある。すぐにカード会社に連絡して止めてもらおう。</p></div>
  </div>
  <section class="sec" aria-label="相談の前に">
    <div class="sec-h"><h2>相談の前にやっておくこと</h2></div>
    <ol class="steps">
      <li><b>やり取りを消さずに保存する</b><span>DM・トーク・広告・購入画面をスクリーンショット。相手のアカウント名やURLも。</span></li>
      <li><b>お金の記録をそろえる</b><span>振込の控え、カードの明細、電子マネーのレシートやカード。</span></li>
      <li><b>いつ・何があったかをメモする</b><span>日付と順番がわかるだけで、相談がぐっとスムーズに。</span></li>
      <li><b>これ以上払わない・送らない</b><span>「取り戻せます」と向こうから来る連絡は二次被害のサイン。相談先は自分で調べた公的な窓口へ。</span></li>
    </ol>
  </section>
  ${kimariHTML()}
  ${clockHTML()}
  ${familyHTML()}
  ${pledgeHTML()}
  ${wpHTML()}
  ${phraseBookHTML()}
  ${wordsHTML()}
  <section class="sec" aria-label="断り方">
    <div class="sec-h"><h2>そのまま使える、断りのひとこと</h2><p>理由をくわしく説明しなくて大丈夫。短く、はっきり。</p></div>
    <div class="phrases">
      <div class="phrase">「親に相談してから決めます」<small>契約や支払いをその場でせまられたとき</small></div>
      <div class="phrase">「今日は決めません。帰ります」<small>長い説明や個室での勧誘のとき</small></div>
      <div class="phrase">「アプリの外ではやり取りしません」<small>フリマやチケットの個人間取引で</small></div>
      <div class="phrase">「仕事の内容がわからないのでやめます」<small>副業や高額バイトの誘いに</small></div>
      <div class="phrase">「一回電話で確認するね」<small>友だちを名のる不自然なお願いに</small></div>
      <div class="phrase">「その話には興味がありません」<small>久しぶりの人からの「いい話」に</small></div>
    </div>
  </section>`;
  bindPhraseBook();
  bindPledge();
  bindWp();
  bindChecker();
  bindFlow();
  bindClock();
  document.querySelectorAll("[data-easybtn]").forEach((b) => (b.onclick = toggleEasy));
  document.querySelectorAll("[data-voicebtn]").forEach((b) => (b.onclick = toggleVoice));
  applyVoice();
  applyEasy();
  bindCourses($("v-help"));
}

/* ===== 授業で使う（先生・保護者向け） ===== */
const SHEET_TEXT = `だまされ体験ラボ　ふりかえりシート

年　　組　　番　名前（　　　　　　　　）

1. 体験したシナリオ：
2. たどりついた結末：
3. いちばん「あれ？」と思った場面と、その理由：
4. 見逃してしまったサインと、次はどう気づくか：
5. 9つのサインのうち、自分がいちばん引っかかりそうなもの：
6. 困ったときの相談先（番号も書こう）：
7. 家族や友だちに伝えたいこと：`;

/* QRコード：cdnjs の qrcode-generator を必要なときだけ読み込む */
function drawQR() {
  const box = $("qrBox"); if (!box) return;
  const paint = () => {
    try {
      const qr = window.qrcode(0, "M"); qr.addData(SHARE_URL); qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 6, margin: 2, scalable: true });
    } catch (e) { box.innerHTML = `<span class="qr-wait">QRコードを表示できませんでした。下のURLを使ってください。</span>`; }
  };
  if (window.qrcode) return paint();
  const s = document.createElement("script");
  s.src = "https://cdnjs.cloudflare.com/ajax/libs/qrcode-generator/1.4.4/qrcode.min.js";
  s.onload = paint;
  s.onerror = () => { box.innerHTML = `<span class="qr-wait">QRコードを表示できませんでした。下のURLを使ってください。</span>`; };
  document.head.appendChild(s);
}
/* ===== 話し合いカード：コースの話ごとに「見抜くポイント」と「問い」をカードにして印刷する ===== */
function cardsHTML() {
  return `<section class="sec talkcards" aria-label="話し合いカード">
    <div class="sec-h"><h2>話し合いカードを印刷する</h2><p>コースをえらぶと、その話ごとに「見抜くポイント」と「話し合いの問い」が入ったカードを、A4にまとめて印刷できます。グループで1枚ずつ配って、話し合いに使えます。</p></div>
    <div class="tc-row"><label class="tc-sel"><span>コース</span><select id="tcCourse">${COURSES.map((c) => `<option value="${c.id}">${esc(c.n)}（${courseOf(c).length}枚）</option>`).join("")}</select></label>
      <button class="btn primary" type="button" id="tcPrint">話し合いカードを印刷</button></div>
    <div class="tc-prev" id="tcPrev" aria-label="カードの見本"></div></section>`;
}
function talkCard(sc) {
  const d = DEBRIEF[sc.id] || {};
  return `<div class="pc"><span class="pc-tag">${esc(sc.tag)}</span><b class="pc-title">${esc(sc.title)}</b>
    ${d.point ? `<p class="pc-point"><i>見抜くポイント</i>${esc(d.point)}</p>` : ""}
    <ol class="pc-q">${(d.ask || []).slice(0, 2).map((q) => `<li>${esc(q)}</li>`).join("")}</ol>
    <span class="pc-foot">だまされ体験ラボ｜#${esc(sc.id)}</span></div>`;
}
function bindCards() {
  if (!$("tcCourse")) return;
  const list = () => courseOf(COURSES.find((c) => c.id === $("tcCourse").value) || COURSES[0]);
  const prev = () => { $("tcPrev").innerHTML = list().slice(0, 2).map(talkCard).join("") + `<span class="tc-more">ほか ${Math.max(0, list().length - 2)} 枚</span>`; };
  $("tcCourse").onchange = prev; prev();
  $("tcPrint").onclick = () => {
    let el = $("printSheet"); if (!el) { el = document.createElement("div"); el.id = "printSheet"; document.body.appendChild(el); }
    const c = COURSES.find((x) => x.id === $("tcCourse").value) || COURSES[0];
    el.innerHTML = `<div class="pc-sheet"><header class="pc-head"><b>話し合いカード｜${esc(c.n)}</b><span>${esc(c.d)}</span></header><div class="pc-grid">${list().map(talkCard).join("")}</div></div>`;
    window.print();
  };
}
function renderTeach() {
  const genreOf = (sc) => GENRES[sc.genre].n;
  const catsOf = (sc) => [...new Set(Object.values(sc.signs).map((s) => s.cat))].map((c) => CATS[c] ? CATS[c].n : c).join("、");
  $("v-teach").innerHTML = `
  <div class="help-hero bleed b-hero"><div class="eyebrow">FOR TEACHERS &amp; FAMILIES</div><h1>授業や家庭で使う</h1>
    <p style="color:var(--muted)">2022年4月から成年年齢は18歳になり、18歳になると親の同意なく契約できるかわりに、未成年者取消権が使えなくなりました。このページは、高校生から大学1年生くらいの人といっしょに体験し、話し合うためのガイドです。1シナリオは約3〜7分。登録やログインは不要です。</p>
    ${ORG.name ? `<div class="hero-org">${orgBadge()}</div>` : ""}</div>

  <section class="sec present-cta" aria-label="スクリーンで出題する">
    <div><span class="eyebrow">クラスみんなで</span><h2>スクリーンに映して、いっしょに見抜く</h2>
      <p>大きな文字でメッセージを1通ずつ映します。「あやしいと思う人？」と手をあげてもらってから、答えと理由を表示できます。10問・約10分。</p></div>
    <button class="btn primary" type="button" id="presentBtn">スクリーンモードをはじめる</button>
  </section>
  ${cardsHTML()}

  <section class="sec qrsec" aria-label="教室で配る">
    <div class="qrbox" id="qrBox" aria-label="このページのQRコード"><span class="qr-wait">QRコードを準備中…</span></div>
    <div class="qrtext"><span class="eyebrow">教室で配る</span><h2>スクリーンに映して、スマホで読み取り</h2>
      <p>生徒は登録もログインもなしで、そのまま体験を始められます。進み具合はそれぞれのスマホの中だけに保存されます。</p>
      <code class="qrurl" id="qrUrl">${esc(SHARE_URL)}</code>
      <div class="row-btns"><button class="btn small" type="button" id="qrCopy">URLをコピー</button></div></div>
  </section>

  <section class="sec" aria-label="ねらい">
    <div class="sec-h"><h2>この教材のねらい</h2></div>
    <div class="cats">
      <div class="cat"><span class="ic" aria-hidden="true">1</span><b>手口ではなく、サインを覚える</b><span>手口は次々に変わります。「急かす」「先にお金」など、変わりにくい共通のサインに気づく力を育てます。</span></div>
      <div class="cat"><span class="ic" aria-hidden="true">2</span><b>自分ごととして体験する</b><span>選択肢を自分で選び、結末まで見ることで、「自分もだまされるかもしれない」と実感できます。</span></div>
      <div class="cat"><span class="ic" aria-hidden="true">3</span><b>だまされた後の行動を知る</b><span>被害にあっても、ひとりで抱えず相談すること。188と#9110を覚えることをゴールにしています。</span></div>
    </div>
  </section>

  <section class="sec" aria-label="授業の流れ">
    <div class="sec-h"><h2>50分の授業の流れ（例）</h2><p>1人1台の端末を想定しています。ペアで1台でも進められます。</p></div>
    <ol class="steps">
      <li><b>導入（5分）</b><span>「知らない人から『簡単に稼げる』とDMが来たら、どうする？」と問いかける。ホームのYES/NO診断を各自でやってみてもよい。</span></li>
      <li><b>体験（15分）</b><span>各自でシナリオを1〜2本体験する。おすすめは「1日5分で月20万の副業」「お荷物をお届けにあがりました」（どちらも短め）。</span></li>
      <li><b>共有（15分）</b><span>班で「どこで『あれ？』と思ったか」「どの結末になったか」を話す。結果画面の「あなたが通ったルート」と「考えてみよう」の問いを使う。</span></li>
      <li><b>まとめ（10分）</b><span>ホームの「だましに共通する9つのサイン」を全体で確認する。相談先ページで188と#9110を紹介する。</span></li>
      <li><b>ふりかえり（5分）</b><span>下のふりかえりシートを書く。家に帰って家族と1本体験する、を宿題にしてもよい。</span></li>
    </ol>
  </section>

  <section class="sec" aria-label="シナリオ一覧表">
    <div class="sec-h"><h2>シナリオの選び方</h2><p>むずかしさは、話の長さと、サインの気づきにくさの目安です。</p></div>
    <div class="tablewrap"><table class="ttable">
      <thead><tr><th>シナリオ</th><th>ジャンル</th><th>時間</th><th>むずかしさ</th><th>扱うサインの系統</th></tr></thead>
      <tbody>${SCENARIOS.map((sc) => `<tr><td><a href="#${sc.id}">${esc(sc.title)}</a></td><td>${esc(genreOf(sc))}</td><td>約${sc.mins}分</td><td><span class="lvl">${lvl(sc.level)}</span> ${levelName(sc.level)}</td><td>${esc(catsOf(sc))}</td></tr>`).join("")}</tbody>
    </table></div>
  </section>

  <section class="sec" aria-label="話し合いの問い">
    <div class="sec-h"><h2>シナリオごとのまとめと、話し合いの問い</h2><p>結果画面にも同じまとめが出ます。</p></div>
    <div class="dlist">${SCENARIOS.filter((sc) => DEBRIEF[sc.id]).map((sc) => `<details class="dd"><summary><span class="gtag" style="--gh:${GENRES[sc.genre].h}">${esc(sc.tag)}</span><b>${esc(sc.title)}</b></summary>${debriefHTML(sc)}</details>`).join("")}</div>
  </section>

  <section class="sec" aria-label="ふりかえりシート">
    <div class="sec-h"><h2>ふりかえりシート</h2><p>コピーして、プリントや学習用アプリに貼りつけて使えます。</p></div>
    <div class="sharebox"><textarea class="sharetext" id="sheetText" aria-label="ふりかえりシートの文章" style="min-height:260px">${esc(SHEET_TEXT)}</textarea>
      <div><button class="btn small" type="button" id="sheetCopy">シートをコピー</button></div></div>
  </section>

  <section class="sec" aria-label="使うときの配慮">
    <div class="sec-h"><h2>使うときに気をつけたいこと</h2></div>
    <ol class="steps">
      <li><b>被害にあった人を責めない</b><span>クラスの中に、本人や家族が実際に被害にあった人がいるかもしれません。「だまされる人が悪い」ではなく、「だれでもねらわれる」ことを前提に話してください。</span></li>
      <li><b>手口のくわしさより、サインに注目する</b><span>話し合いが「どうやってだますか」に寄りすぎたら、「どこで気づけた？」にもどしましょう。</span></li>
      <li><b>闇バイト・スカウトのシナリオは扱いに注意</b><span>脅しや望まない撮影が出てきます。年齢や状況に合わせて選び、「途中でも相談すれば引き返せる」ことを必ず伝えてください。</span></li>
      <li><b>記録は端末の中だけ</b><span>進み具合や図鑑はブラウザに保存されるだけで、だれかに送られることはありません。共有端末では、図鑑ページの「記録をリセット」で消せます。</span></li>
    </ol>
  </section>`;
  $("qrCopy").onclick = async () => {
    try { await navigator.clipboard.writeText(SHARE_URL); toast("コピーしました"); }
    catch (e) { const r = document.createRange(); r.selectNodeContents($("qrUrl")); const s = getSelection(); s.removeAllRanges(); s.addRange(r); toast("選択しました。コピーしてください"); }
  };
  drawQR();
  bindCards();
  $("presentBtn").onclick = openPresent;
  $("sheetCopy").onclick = async () => {
    try { await navigator.clipboard.writeText(SHEET_TEXT); toast("コピーしました"); }
    catch (e) { const ta = $("sheetText"); ta.focus(); ta.select(); toast("選択しました。コピーしてください"); }
  };
}

/* ===== プレイ ===== */
let RUN = 0;
let S = null;

function factor() { return S && S.skip ? 0 : TEMPO[prefs.tempo]; }
async function pause(ms) { const f = factor(); if (f > 0) await wait(ms * f); }

function openScenario(id) {
  RUN++;
  const sc = byId(id);
  store.set("dl3-last", id);
  S = { sc, run: RUN, signs: {}, order: {}, scene: null, clock: sc.clock || "12:00", lastFrom: null, skip: false, path: [], hist: [] };
  S.honne = HONNE_NEXT; HONNE_NEXT = false;
  hush();
  { const ec = $("endcard"); if (ec) ec.remove(); const ts = $("tskip"); if (ts) ts.remove(); const eb = $("evBadge"); if (eb) eb.remove(); delete $("composer").dataset.deciding; $("composer").classList.remove("deciding"); const cs = $("csSheet"); if (cs) cs.remove(); const sf = $("sfSheet"); if (sf) sf.remove(); const br = $("brSheet"); if (br) br.remove(); const pf = $("pfSheet"); if (pf) pf.remove(); const mh = $("maskHud"); if (mh) mh.remove(); const rw = $("rwSheet"); if (rw) rw.remove(); }
  $("screen").classList.toggle("honne-on", !!S.honne);
  $("overlay").hidden = true;
  $("log").innerHTML = "";
  $("playTitle").textContent = sc.title;
  $("playTag").textContent = sc.tag;
  $("playTag").style.setProperty("--gh", GENRES[sc.genre].h);
  $("v-play").style.setProperty("--gh", GENRES[sc.genre].h);
  $("clock").textContent = S.clock;
  const first = sc.nodes[sc.start];
  S.scene = null;
  if (first.scene) { S.scene = first.scene; setHead(); }
  renderSide(); renderDots(); renderMap();
  const castKeys = Object.keys(sc.cast);
  append(`<div class="intro" style="--gh:${GENRES[sc.genre].h}"><div class="band"><span class="gtag">${esc(sc.tag)}</span><h3>${esc(sc.title)}</h3></div>
    <div class="in"><p>${esc(sc.intro)}</p>
    <div class="castlist">${castKeys.map((k) => `<div>${av(sc, k, true)}<span><b>${esc(sc.cast[k].n)}</b>${sc.cast[k].r ? `　<span style="color:var(--muted)">${esc(sc.cast[k].r)}</span>` : ""}</span></div>`).join("")}</div>
    <div class="goal">${mascot("sm")}<span>この話にかくれた <b>${Object.keys(sc.signs).length}つのサイン</b> を見つけよう。結末は${endIds(sc).length}種類。</span></div></div></div>`);
  if (S.honne) append(`<div class="honne-note"><b>本音モード</b><span>だます側の「心の声」が、灰色の吹き出しで見えます。どの言葉に、どんなねらいがあるのか見てみよう。</span></div>`);
  $("composer").innerHTML = `<button class="choice go" type="button" id="goBtn"><span class="ch-ic" aria-hidden="true">${ICON_PLAY}</span><span>ストーリーをはじめる</span></button>`;
  const begin = () => {
    prog(sc.id).plays++; saveProgress();
    /* 始まったら、あらすじは見出しだけに折りたたんで、会話の場所を広くする */
    const intro = $("log").querySelector(".intro");
    if (intro) intro.classList.add("mini");
    S.scene = null; S.lastFrom = null;
    playNode(sc.start);
  };
  showLock(sc);
  showOpening(sc);
  $("goBtn").onclick = () => {
    hideLock(); closeOpening(true);
    if (store.get("dl3-coach2", false)) return begin();
    showCoach(begin);
  };
  /* スマホでは、開いたらスマホ画面が画面いっぱいに見える位置まで送る */
  if (matchMedia("(max-width: 860px)").matches) setTimeout(() => { if (!$("v-play").hidden) document.querySelector(".phone-col").scrollIntoView({ block: "start" }); }, 30);
}
const ICON_SAY = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/></svg>`;
const ICON_ACT = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h13M13 6l6 6-6 6"/></svg>`;
const ICON_PLAY = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M7 4.5v15l13-7.5z"/></svg>`;
/* ===== はじまりの画面：ロック画面に届く通知・電話の着信・インターホン ===== */
const WEEK = "日月火水木金土";
function lockHTML(sc) {
  const f = firstMsg(sc), c = sc.cast[f.who] || null;
  const d = new Date(), date = `${d.getMonth() + 1}月${d.getDate()}日 ${WEEK[d.getDay()]}曜日`;
  const story = `<details class="lk-story" open><summary>この話の場面</summary><p>${esc(sc.intro)}</p></details>`;
  if (f.type === "home" || f.type === "live" && !/玄関|インターホン/.test(f.app)) return "";
  if (f.type === "call" || f.type === "live") {
    const door = f.type === "live";
    return `<div class="lock ring${door ? " door" : ""}" id="lock" role="dialog" aria-label="${door ? "インターホン" : "着信"}">
      <div class="lk-top"><span class="lk-kind">${door ? "インターホン" : "着信"}</span><b class="lk-name">${esc(door ? "玄関に、だれか来ました" : (c ? c.n : f.name || "知らない番号"))}</b><span class="lk-sub">${esc(door ? (c ? c.n : "") : (((sc.nodes[sc.start].scene || {}).status || "").replace(/^着信$|^通話中$/, "") || "携帯電話"))}</span></div>
      <div class="lk-av" aria-hidden="true"><i></i><i></i>${c ? `<span class="av" style="--h:${c.h}">${esc(c.i)}</span>` : `<span class="av ghost">？</span>`}</div>
      ${story}
      <p class="lk-note" id="lkNote" aria-live="polite"></p>
      <div class="lk-btns"><button type="button" class="lk-no" id="lkNo"><span class="lk-ic" aria-hidden="true">${door ? "✕" : SCENE_ICON.call}</span>${door ? "出ない" : "拒否"}</button><button type="button" class="lk-yes" id="lkYes"><span class="lk-ic" aria-hidden="true">${door ? "●" : SCENE_ICON.call}</span>${door ? "出る" : "応答"}</button></div>
    </div>`;
  }
  const preview = f.text.length > 46 ? f.text.slice(0, 46) + "…" : f.text;
  return `<div class="lock" id="lock" role="dialog" aria-label="ロック画面">
    <div class="lk-clock"><span>${esc(date)}</span><b>${esc(S.clock)}</b></div>
    <button type="button" class="lk-note-card" id="lkYes"><span class="lk-app"><span class="nt-ic" aria-hidden="true">${SCENE_ICON[f.type] || SCENE_ICON.dm}</span>${esc(f.app)}<i>いま</i></span>
      ${f.name ? `<b>${esc(f.name)}</b>` : ""}<span class="lk-prev">${esc(preview)}</span></button>
    ${story}
    <span class="lk-hint">通知をタップして、ひらく</span>
  </div>`;
}
/* ===== オープニング：話のはじまりに、事件ファイルのようなタイトルカードを出す（押すとすぐ閉じる） ===== */
let OPEN_T = null;
function showOpening(sc) {
  closeOpening(true);
  if (prefs.easy || sc.gen) return;
  const no = String(SCENARIOS.indexOf(sc) + 1).padStart(3, "0"), g = GENRES[sc.genre], seen = (prog(sc.id).plays || 0) > 0;
  const chars = [...sc.title].map((ch, i) => `<span style="--i:${i}">${esc(ch)}</span>`).join("");
  $("screen").insertAdjacentHTML("beforeend", `<div class="opening${S.honne ? " honne" : ""}${seen ? " quick" : ""}" id="opening" role="button" tabindex="0" aria-label="${esc(sc.title)}。押すと始まります" style="--gh:${g.h}">
    <div class="op-grain" aria-hidden="true"></div>
    <div class="op-top"><span class="op-file">CASE FILE</span><span class="op-no">No.${no}</span></div>
    <div class="op-mid">
      <span class="op-tag">${esc(g.n)}｜${esc(sc.tag)}</span>
      <h2 class="op-title">${chars}</h2>
      <span class="op-line" aria-hidden="true"></span>
      <div class="op-meta"><span><small>あなたは</small>${esc(ROLES[roleOf(sc)] || "")}</span><span><small>時刻</small>${esc(sc.clock || "")}</span><span><small>サイン</small>${Object.keys(sc.signs).length}つ</span></div>
    </div>
    <div class="op-foot">${S.honne ? `<b class="op-honne">本音モード</b>` : `<span>だまされる前に、気づけるか。</span>`}<i>タップで始める</i></div>
  </div>`);
  const el = $("opening");
  el.onclick = () => closeOpening();
  el.onkeydown = (e) => { if (e.key === "Enter" || e.key === " " || e.key === "Escape") { e.preventDefault(); closeOpening(); } };
  const ms = reduced ? 900 : seen ? 1300 : 2600;
  OPEN_T = setTimeout(() => closeOpening(), ms * Math.max(0.35, TEMPO[prefs.tempo] || 1));
}
function closeOpening(now) {
  clearTimeout(OPEN_T); OPEN_T = null;
  const el = $("opening"); if (!el) return;
  if (now || reduced) return el.remove();
  el.classList.add("out"); el.onclick = null;
  setTimeout(() => el.remove(), 420);
}
function showLock(sc) {
  hideLock(true);
  if (prefs.easy) return;
  const h = lockHTML(sc); if (!h) return;
  $("screen").insertAdjacentHTML("beforeend", h);
  $("screen").classList.add("locked");
  $("lkYes").onclick = () => $("goBtn") && $("goBtn").click();
  const no = $("lkNo");
  if (no) no.onclick = () => {
    $("lkNote").textContent = /出ない/.test(no.textContent) ? "出ないのも、立派な守り方。今回は練習なので、相手の話を聞いてみよう。" : "知らない番号に出ないのも、立派な守り方。今回は練習なので、出てみよう。";
    no.disabled = true; $("lkYes").classList.add("pulse"); $("lkYes").focus({ preventScroll: true });
  };
}
function hideLock(now) {
  const l = $("lock"); $("screen").classList.remove("locked");
  if (!l) return;
  if (now || reduced) return l.remove();
  l.classList.add("out"); setTimeout(() => l.remove(), 360);
}
/* はじめての人向けの3ステップ案内（1回だけ） */
function showCoach(done) {
  const stop = $("stop");
  stop.className = "stop coach";
  stop.innerHTML = `<div class="tape"></div><div class="in">
    <div class="v">${mascot("md")}<div><b id="stopTitle">遊び方</b><span>3つだけ覚えればOK</span></div></div>
    <ol class="coach-steps">
      <li><b>返し方は、いろいろ</b><span>選択肢をえらぶほかに、<em>聞き返す</em>・<em>相談する</em>もできるよ。いちばん下の入力欄に<em>自分の言葉</em>で書けば、ミヌケが読み取って物語が進むよ。</span></li>
      <li><b>選ぶたびに「STOP」</b><span>そこにかくれていたサインを、ミヌケが解説するよ。</span></li>
      <li><b>迷ったら「ミヌケのヒント」</b><span>結末やサインは、図鑑と称号に集まっていくよ。本物の個人情報は書かないでね。</span></li>
    </ol>
    <button type="button" id="coachGo">わかった、はじめる</button></div>`;
  $("overlay").hidden = false;
  $("coachGo").focus({ preventScroll: true });
  const close = () => { $("overlay").hidden = true; S.closeStop = null; store.set("dl3-coach2", true); done(); };
  $("coachGo").onclick = close;
  S.closeStop = close;
}

/* ===== ストーリーマップ：分かれ道を上から下へ描く ===== */
function storyMap(sc, path, current) {
  const p = progress[sc.id] || {};
  const seen = new Set(p.nodes || []);
  const got = new Set(p.ends || []);
  const depth = { [sc.start]: 0 }, order = [sc.start];
  for (let i = 0; i < order.length; i++) {
    const n = sc.nodes[order[i]];
    (n.choices || []).forEach((c) => { if (!(c.next in depth) && sc.nodes[c.next]) { depth[c.next] = depth[order[i]] + 1; order.push(c.next); } });
  }
  const levels = [];
  order.forEach((id) => { (levels[depth[id]] ||= []).push(id); });
  const W = 320, rowH = 38, top = 18;
  const pos = {};
  levels.forEach((ids, d) => ids.forEach((id, j) => { pos[id] = { x: Math.round(((j + 1) * W) / (ids.length + 1)), y: top + d * rowH }; }));
  const H = top * 2 + (levels.length - 1) * rowH;
  const onPath = new Set();
  for (let i = 1; i < path.length; i++) onPath.add(path[i - 1] + ">" + path[i]);
  const edges = [];
  order.forEach((id) => {
    const n = sc.nodes[id];
    [...new Set((n.choices || []).map((c) => c.next))].forEach((to) => {
      if (!pos[to]) return;
      const a = pos[id], b = pos[to];
      const cls = onPath.has(id + ">" + to) ? "now" : seen.has(id) && seen.has(to) ? "seen" : "";
      edges.push(`<path class="me ${cls}" d="M${a.x} ${a.y} C${a.x} ${a.y + rowH / 2}, ${b.x} ${b.y - rowH / 2}, ${b.x} ${b.y}"></path>`);
    });
  });
  const tip = (n) => {
    if (n.end) return n.h;
    const l = (n.log || []).find((x) => x[0] === "them" || x[0] === "narr" || x[0] === "card");
    return l ? (l[0] === "card" ? l[1] : l[1]).slice(0, 40) : "";
  };
  const dots = order.map((id) => {
    const n = sc.nodes[id], q = pos[id];
    const cur = id === current ? " cur" : "";
    if (n.end) {
      const g = got.has(id);
      return `<g class="mn end ${g ? "got " + n.end : ""}${cur}"><title>${esc(g ? n.h : "まだ見ていない結末")}</title><rect x="${q.x - 8}" y="${q.y - 8}" width="16" height="16" rx="4"></rect></g>`;
    }
    return `<g class="mn ${seen.has(id) ? "seen" : ""}${cur}"><title>${esc(seen.has(id) ? tip(n) : "まだ通っていない場面")}</title><circle cx="${q.x}" cy="${q.y}" r="${id === sc.start ? 7 : 5.5}"></circle></g>`;
  }).join("");
  return `<svg class="smap" viewBox="0 0 ${W} ${H}" role="img" aria-label="ストーリーの分かれ道の図。通った場面 ${order.filter((id) => seen.has(id) && !sc.nodes[id].end).length}、回収した結末 ${got.size} / ${endIds(sc).length}">${edges.join("")}${dots}</svg>`;
}
const MAP_LEGEND = `<div class="map-legend"><span><i class="lg-seen"></i>通った場面</span><span><i class="lg-now"></i>今回のルート</span><span><i class="lg-safe"></i>被害なし</span><span><i class="lg-partial"></i>最小限</span><span><i class="lg-bad"></i>被害あり</span><span><i class="lg-none"></i>未回収</span></div>`;
function renderMap() {
  if (!$("mapBox") || !S) return;
  $("mapBox").innerHTML = storyMap(S.sc, S.path, S.node) + MAP_LEGEND;
}

let CALL_T = 0;
/* ===== アドレスバーの点検：URLを1文字ずつ打ち出し、あやしい部分に赤い波線をひく ===== */
const URL_SUS_TLD = /\.(xyz|top|shop|click|xx|xxx|info|online|site|buzz|live|icu|cc|ru|cn|work)(?=\/|$)/i;
function urlMarkup(raw) {
  const u = raw.replace(/^https?:\/\//, "");
  const ranges = [];
  const t = URL_SUS_TLD.exec(u); if (t) ranges.push([t.index, t.index + t[0].length]);
  const re = /(-?x{3,}|-[0-9]{3,}|[0-9]{4,})/gi; let m;
  while ((m = re.exec(u))) { const a = m.index, b = a + m[0].length; if (!ranges.some(([p, q]) => a < q && b > p)) ranges.push([a, b]); }
  ranges.sort((p, q) => p[0] - q[0]);
  const reason = t ? `公式とちがうかも（${t[0]}）` : ranges.length ? "公式とちがうかも（見なれない文字）" : "";
  let html = "", open = false;
  [...u].forEach((ch, k) => {
    const inR = ranges.some(([a, b]) => k >= a && k < b);
    if (inR && !open) { html += `<mark class="url-sus">`; open = true; }
    if (!inR && open) { html += "</mark>"; open = false; }
    html += `<span style="--i:${k}">${esc(ch)}</span>`;
  });
  if (open) html += "</mark>";
  return { html, reason, n: u.length };
}
/* ===== 仮面のひび：見抜くたびに、相手の仮面にひびが入る。見逃すと、相手がニヤリ ===== */
const MK_CRACKS = ["M20 3 L18 11 L23 15 L19 21", "M37 16 L30 18 L27 24 L22 23", "M6 30 L13 27 L16 31 L21 26", "M27 37 L25 30 L29 27 L24 22"];
function maskLies(sc) { return Object.entries(sc.signs).filter(([, s]) => s.cat !== "soudan").map(([k]) => k); }
function maskHud() {
  const sc = S && S.sc; if (!sc) return;
  let el = $("maskHud");
  if (prefs.easy || UNMASK_SKIP.has(sc.id)) { if (el) el.remove(); return; }
  const f = castOf(sc); if (!f) return;
  if (!el) {
    $("screen").insertAdjacentHTML("beforeend", `<div class="mk" id="maskHud" aria-hidden="true" style="--h:${f.c.h || 0}">
      <span class="mk-face"><i>${esc(f.c.i)}</i><svg viewBox="0 0 40 40">${MK_CRACKS.map((d, i) => `<path class="mk-c" data-i="${i}" d="${d}"/>`).join("")}</svg><em class="mk-pop"></em><em class="mk-n">0</em></span>
      <span class="mk-tx"><small>仮面のひび</small><b>0 / ${maskLies(sc).length}</b></span></div>`);
    el = $("maskHud");
  }
  el.style.top = ($("log").offsetTop + 8) + "px";
  maskSet(false);
}
function maskSet(anim, ok) {
  const el = $("maskHud"); if (!el || !S.sc) return;
  const lies = maskLies(S.sc), n = lies.filter((k) => S.signs[k] === "caught").length, tot = lies.length || 1;
  const show = Math.round(n / tot * MK_CRACKS.length);
  el.querySelectorAll(".mk-c").forEach((p, i) => p.classList.toggle("on", i < show));
  el.querySelector(".mk-tx b").textContent = `${n} / ${lies.length}`;
  el.querySelector(".mk-n").textContent = n;
  el.classList.toggle("full", n > 0 && n >= lies.length);
  if (!anim || reduced || factor() === 0 || S.skip) return;
  const cls = ok ? "hit" : "grin";
  el.querySelector(".mk-pop").textContent = ok ? "ピキッ" : "ニヤリ";
  el.classList.remove("hit", "grin"); void el.offsetWidth; el.classList.add(cls);
  setTimeout(() => el.classList.remove(cls), 1300);
}
function maskSign(k, ok) { if (S.sc && S.sc.signs[k] && S.sc.signs[k].cat !== "soudan") maskSet(true, ok); }
function setHead() {
  const sc = S.sc, scn = S.scene || {};
  const keys = [scn.who, ...(scn.also || [])].filter((k) => k && sc.cast[k]);
  let name, status = scn.status || "";
  if (scn.type === "live") { name = keys.map((k) => sc.cast[k].n).join("・"); status = status || "目の前で話している"; }
  else if (scn.type === "home") { name = scn.name || "ひとりの時間"; status = status || "スマホを見ながら考えている"; }
  else { name = scn.name || (scn.who && sc.cast[scn.who] ? sc.cast[scn.who].n : ""); }
  const avs = scn.type === "home" ? `<span class="av ghost" aria-hidden="true">家</span>` : `<span class="avs">${keys.map((k) => av(sc, k)).join("")}</span>`;
  clearInterval(CALL_T);
  const head = $("head");
  const isUrl = scn.type === "web" && /[a-z0-9-]+\.[a-z]{2,}/i.test(status);
  head.className = "head" + (scn.type === "call" ? " h-call" : isUrl ? " h-web" : "");
  if (scn.type === "call") {
    /* 通話中の画面：大きなアイコンと、進んでいく通話時間 */
    head.innerHTML = `<div class="call-top">${avs}<span class="who"><b>${esc(name)}</b><span>${esc(status || scn.app || "")}</span></span>
      <span class="call-t" aria-hidden="true"><i></i><span id="callT">0:00</span></span><span class="call-wave" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i><i></i></span></div>
      <div class="call-keys" aria-hidden="true"><span>消音</span><span>キーパッド</span><span>スピーカー</span><span class="end">終了</span></div>`;
    const t0 = Date.now();
    CALL_T = setInterval(() => { const el = $("callT"); if (!el) return clearInterval(CALL_T); const s = Math.floor((Date.now() - t0) / 1000); el.textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; }, 1000);
  } else if (isUrl) {
    /* ブラウザ：アドレスバーにURLを大きく。正しいかどうかは自分で確かめる */
    const um = urlMarkup(status);
    head.innerHTML = `<div class="urlbar"><span class="url-ic" aria-hidden="true">${svgI('<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>')}</span>
      <span class="url" style="--n:${um.n}"><span class="sr">アドレス：</span>${um.html}</span><span class="app">${esc(scn.app || "")}</span></div>
      <div class="url-tip${um.reason ? " sus" : ""}" style="--n:${um.n}">${mascot("sm")}<span>${um.reason ? `<b>！</b>${esc(um.reason)}` : "URL（アドレス）も、確かめるポイント"}</span></div>`;
  } else {
    head.innerHTML = `<span class="chev" aria-hidden="true">‹</span>${avs}
    <span class="who"><b>${esc(name)}</b>${status ? `<span${/登録されていません|知らない/.test(status) ? ` class="warnst"` : ""}>${esc(status)}</span>` : ""}</span><span class="app">${esc(scn.app || "")}</span>`;
  }
  $("screen").dataset.scene = scn.type || "dm";
  maskHud();
}
function setScene(scn) {
  if (S.scene && JSON.stringify(S.scene) === JSON.stringify(scn)) return;
  const label = scn.app + (scn.who && S.sc.cast[scn.who] && scn.type !== "web" && scn.type !== "home" ? "｜" + (scn.name || S.sc.cast[scn.who].n) : "");
  append(`<div class="scene-div">${esc(label)}</div>`);
  S.scene = scn; S.lastFrom = null;
  setHead();
}
function append(html) {
  const log = $("log");
  const t = document.createElement("div");
  t.innerHTML = html.trim();
  const el = t.firstElementChild;
  if (!reduced) el.classList.add("new");
  log.appendChild(el);
  log.scrollTop = log.scrollHeight;
  return el;
}

/* ===== 通話中の声の波：電話の相手が話しているあいだ、通話画面に音の波が動く ===== */
let WAVE_T = null;
function voiceWave(text) {
  const head = $("head"); if (!head || !head.classList.contains("h-call")) return;
  clearTimeout(WAVE_T);
  head.classList.add("speaking");
  const f = factor();
  WAVE_T = setTimeout(() => head.classList.remove("speaking"), f > 0 ? Math.min(3600, 700 + text.length * 70) * f : 300);
}
async function showItem(it) {
  if (S.run !== RUN) return;
  const [k, a, b] = it;
  const scn = S.scene || {};
  if (k === "them") {
    const who = b || scn.who;
    const c = S.sc.cast[who] || { n: "", i: "？", h: 0 };
    const showName = scn.type === "live" || (b && b !== scn.who);
    const cont = S.lastFrom === who;
    const slot = cont ? `<span class="av-slot"></span>` : `<span class="av-slot">${av(S.sc, who, true)}</span>`;
    const nm = showName && !cont ? `<span class="nm">${esc(c.n)}</span>` : "";
    if (scn.type === "call" && (!b || b === scn.who)) voiceWave(a);
    if (factor() > 0) {
      const tEl = append(`<div class="row them typing${cont ? " cont" : ""}">${slot}<span class="bub">${nm}<p><i></i><i></i><i></i></p></span></div>`);
      await pause(Math.min(1500, 350 + a.length * 22));
      tEl.remove();
      if (S.run !== RUN) return;
    }
    append(`<div class="row them${cont ? " cont" : ""}">${slot}<span class="bub">${nm}<p>${esc(a)}</p></span><span class="meta">${esc(S.clock)}</span></div>`);
    speak(a, c.h, "them");
    S.lastFrom = who;
    await pause(260);
  } else if (k === "me") {
    await pause(500); sendMe(a); await pause(500);
  } else if (k === "think") {
    await pause(700); append(`<div class="think">${esc(a)}</div>`); S.lastFrom = null; await pause(500);
  } else if (k === "narr") {
    await pause(300); append(`<div class="narr">${esc(a)}</div>`); S.lastFrom = null; speak(a, 0, "narr"); await pause(900);
  } else if (k === "sys") {
    await pause(300); append(`<div class="sys">${esc(a)}</div>`); S.lastFrom = null; await pause(500);
  } else if (k === "card") {
    await pause(400);
    const wide = ["web", "home", "live", "call"].includes(scn.type);
    append(`<div class="shot${wide ? " wide" : ""}"><div class="t">${esc(a)}</div><ul>${b.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></div>`);
    speak(`${a}。${b.join("。")}`, 0, "narr");
    S.lastFrom = null; await pause(1100);
  }
}
function sendMe(text) {
  const el = append(`<div class="row me"><span class="bub"><p>${esc(text)}</p></span><span class="meta"><span class="rd"></span>${esc(S.clock)}</span></div>`);
  S.lastFrom = "__me";
  const rd = el.querySelector(".rd");
  if (S.scene && (S.scene.type === "talk" || S.scene.type === "dm")) setTimeout(() => { rd.textContent = "既読 "; }, 600 * (TEMPO[prefs.tempo] || 0.3));
}

/* ===== 時間がとぶ演出：「1か月後」などで、画面が暗くなり、時間の文字が流れる ===== */
async function timeSkip(label) {
  if (prefs.easy || reduced || factor() === 0 || S.skip) return;
  const old = $("tskip"); if (old) old.remove();
  $("screen").insertAdjacentHTML("beforeend", `<div class="tskip" id="tskip" aria-hidden="true"><span class="ts-dial"><i></i></span><span class="ts-line"></span><b>${esc(label)}</b><span class="ts-line"></span></div>`);
  await pause(1200);
  const el = $("tskip"); if (el) { el.classList.add("out"); setTimeout(() => el.remove(), 380); }
}
async function playNode(id) {
  const my = S.run;
  const n = S.sc.nodes[id];
  if (!n) { console.error("missing node", id); return; }
  S.node = id; S.skip = false; S.path.push(id);
  const pn = prog(S.sc.id);
  pn.nodes ||= [];
  if (!pn.nodes.includes(id)) { pn.nodes.push(id); saveProgress(); }
  renderMap();
  if (n.scene) setScene(n.scene);
  if (n.time) {
    if (/^\d{1,2}:\d{2}$/.test(n.time)) S.clock = n.time;
    else { const m = n.time.match(/(\d{1,2}:\d{2})/); if (m) S.clock = m[1]; }
    $("clock").textContent = S.clock;
    append(`<div class="timechip">${esc(n.time)}</div>`);
    if (!/^\d{1,2}:\d{2}$/.test(n.time) && id !== S.sc.start) { await timeSkip(n.time); if (my !== RUN) return; }
  }
  if (n.end) return endFlow(id, n);
  waitingUI();
  for (const it of n.log) { await showItem(it); if (my !== RUN) return; }
  if (S.honne) { await showHonne(n); if (my !== RUN) return; }
  choicesUI(n);
}
function waitingUI() {
  $("composer").innerHTML = `<div class="waiting"><span>会話が進んでいます…</span><button class="linkbtn" type="button" id="skipBtn">すぐ表示</button></div>`;
  $("skipBtn").onclick = () => { S.skip = true; };
}
/* ===== 返信の幅：えらぶ・聞き返す・相談する・自分の言葉で返す ===== */
const ICON_ASK = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 5h16v11H9l-5 4z"/><path d="M10 8.6a2 2 0 1 1 2.6 1.9c-.4.2-.6.5-.6.9v.4M12 13.6v.1"/></svg>`;
const ICON_TALK = `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5M14.5 14.6c2.8 0 6 1.8 6 5.4"/></svg>`;
const ICON_SEND = `<svg viewBox="0 0 24 24" width="20" height="20" fill="currentColor"><path d="M3.4 20.4 21 12 3.4 3.6 3.4 10l12.6 2-12.6 2z"/></svg>`;
/* 聞き返したときの、こちらの質問と、相手の返し（サインの系統ごと） */
const ASKQ = {
  umai: "そんなにうまい話、本当にあるんですか？", isogi: "どうして、そんなに急ぐんですか？", himitsu: "どうして、だれにも言っちゃだめなんですか？",
  kane: "お金のことなので、家族に確認してからでもいいですか？", kojin: "どうして、それを教える必要があるんですか？", kankei: "ちょっと考えさせてもらってもいい？",
  jouken: "条件を、書面で見せてもらえますか？", tsuuchi: "本当に、公式からの連絡ですか？"
};
const PRESS = {
  umai: ["本当ですよ。もうたくさんの人がやってます", "こんなチャンス、めったにないですよ。もったいない"],
  isogi: ["今日中じゃないと間に合わないんです。急いでください", "考えている時間はないですよ。枠が埋まっちゃいます"],
  himitsu: ["これは、ほかの人には言わないでくださいね", "家族に話すと話がややこしくなるので、ここだけで"],
  kane: ["いえ、急ぎなので今お願いします", "確認しなくてもだいじょうぶです。こちらでちゃんとやりますから"],
  kojin: ["確認のためなので、だいじょうぶですよ", "決まりなので、みなさんにお願いしているんです"],
  kankei: ["え、信じてくれないの？ ちょっと悲しいな", "あなただから話してるんだよ。ほかの人には頼めない"],
  jouken: ["細かいことは、あとでちゃんと説明しますね", "だいじょうぶ、ほかの人もみんなそうしてますから"],
  tsuuchi: ["正式なお知らせです。ご安心ください", "公式の案内です。早めに手続きをお願いします"]
};
const ASK_THINK = ["（…質問の答えに、なってない気がする）", "（さっきと同じことを、言い方を変えて言ってるだけ…？）"];
/* 自由入力の読み取りに使うことば */
const W_SAFE = ["断","やめ","無理","むり","結構","けっこう","遠慮","いらない","要らない","しない","しません","ない","ません","確認","確かめ","たしかめ","調べ","しらべ","検索","公式","かけ直","かけなお","折り返","相談","親","家族","母","父","おかあ","おとう","ママ","パパ","兄","姉","友","先生","学校","学生課","188","110","9110","警察","消費","ブロック","通報","無視","スルー","切る","切り","閉じ","削除","消す","保留","考え","待って","まって","後で","あとで","怪し","あやし","詐欺","さぎ","おかしい","書面","契約書","持ち帰","比べ","くらべ","会って","手渡し","止め","とめ","解約","返品","クーリング"];
const W_RISK = ["はい","お願いします","おねがい","わかりました","分かりました","了解","りょうかい","ok","オッケー","いいよ","いいですよ","いいですね","やります","やりたい","参加します","参加したい","買います","買う","買いたい","払います","払う","はらう","振り込みます","振り込む","振込します","送金","送ります","送る","教えます","渡します","渡す","契約します","登録します","登録する","インストール","ダウンロード","開く","開きます","ひらく","タップ","押す","押します","行きます","行く","信じ","ぜひ","申し込","入ります","応募","任せ","まかせ","よろしく","乗ります","のります"];
const W_ASK = /[?？]$|なんで|なぜ|どうして|本当|ほんと|ホント|どこ|だれ|誰|何の|なにの|くわしく|詳しく|証拠|根拠|会社名|名前は/;
const grams = (s) => { s = s.normalize("NFKC").replace(/[\s、。！？!?「」『』…・]/g, ""); const g = new Set(); for (let i = 0; i < s.length - 1; i++) g.add(s.slice(i, i + 2)); return g; };
const simOf = (a, b) => { const A = grams(a), B = grams(b); let k = 0; A.forEach((x) => { if (B.has(x)) k++; }); return k / Math.max(1, Math.min(A.size, B.size)); };
const maskTx = (t) => t.replace(/[0-9０-９]{4,}/g, (m) => "●".repeat(m.length)).replace(/\S+@\S+/g, "●●●@●●●");
const talkScene = () => ["dm", "talk", "call", "live"].includes((S.scene || {}).type);

function nodeInfo(n) {
  const risky = n.choices.find((c) => c.ok === false && c.sign && S.sc.signs[c.sign]);
  const safe = n.choices.find((c) => c.ok === true);
  const rcat = risky ? S.sc.signs[risky.sign].cat : null;
  const lastThem = [...n.log].reverse().find((l) => l[0] === "them");
  const who = lastThem ? (lastThem[2] || (S.scene || {}).who) : null;
  const own = risky && S.sc.signs[risky.sign].ask;
  /* 相手が家族や友だちなど「だます側」でないときは、共通の聞き返しは出さない */
  const wc = who && S.sc.cast[who];
  const ally = !!(wc && /祖|おばあ|おじい|母|父|姉|兄|弟|妹|友|同級生|先生|本物|公式|親|家族|カード裏/.test(wc.n + (wc.r || "")));
  return { risky, safe, rcat, who, ally, askQ: own ? own[0] : ASKQ[rcat], press: own ? own.slice(1) : PRESS[rcat],
    canAsk: !!(risky && who && talkScene() && (own || (ASKQ[rcat] && !ally)) && (S.asked[S.node] || 0) < 2),
    canTalk: !!(risky && safe && rcat !== "soudan" && !/相談/.test(safe.say || safe.act)) };
}
const inPerson = () => ["call", "live"].includes((S.scene || {}).type);
function choicesUI(n, note) {
  { const comp = $("composer"); delete comp.dataset.deciding; comp.classList.remove("deciding"); }
  S.asked ||= {};
  const order = (S.order[S.node] ||= n.choices.map((_, i) => i).sort(() => Math.random() - 0.5));
  const hintSign = n.choices.map((c) => c.sign && S.sc.signs[c.sign]).find(Boolean);
  const info = nodeInfo(n);
  const keys = "ABCDEFGHIJ"; let k = 0;
  /* 大きな選択肢は3つ：もとの2つに「ためらう」を足す。ためらうと、相手は手口を変えてくる */
  S.hes ||= {}; S.hpos ||= {};
  const canHes = !!(info.risky && info.safe && n.choices.length === 2 && !S.hes[S.node] && !S.pending);
  const hesT = talkScene() ? (inPerson() ? "うーん…少し考えさせてください" : "うーん…ちょっと考えさせて") : "すぐには決めず、もう一度よく読む";
  const slots = order.map((i) => ({ i }));
  if (canHes) { if (S.hpos[S.node] === undefined) S.hpos[S.node] = Math.floor(Math.random() * 3); slots.splice(S.hpos[S.node], 0, { h: true }); }
  const main = slots.map((s) => {
    if (s.h) return `<button class="choice ${talkScene() ? "say" : "do"} hes" type="button" id="ch-${S.node}-hes"><span class="ch-key" aria-hidden="true">${keys[k++]}</span><span class="ch-tx"><small>${talkScene() ? "返信する" : "行動する"}</small><span>${esc(hesT)}</span></span><span class="ch-ic" aria-hidden="true">${talkScene() ? ICON_SAY : ICON_ACT}</span></button>`;
    const c = n.choices[s.i];
    return `<button class="choice ${c.say ? "say" : "do"}" type="button" id="ch-${S.node}-${s.i}" data-i="${s.i}"><span class="ch-key" aria-hidden="true">${keys[k++]}</span><span class="ch-tx"><small>${c.say ? "返信する" : "行動する"}</small><span>${esc(c.say || c.act)}</span></span><span class="ch-ic" aria-hidden="true">${c.say ? ICON_SAY : ICON_ACT}</span></button>`;
  }).join("");
  const askT = info.canAsk ? ((S.asked[S.node] || 0) ? "まだ納得できない。もう一度たずねる" : info.askQ) : "";
  /* 選択肢のほかに取れる行動：聞き返す・相談する・調べる・時間をおく・記録を残す */
  S.searched ||= {}; S.waited ||= {}; S.memo ||= {};
  const sgn = info.risky ? S.sc.signs[info.risky.sign] : hintSign;
  const acts = [];
  if (info.who && !info.ally && talkScene() && !S.checkedSc) acts.push(["check", "相手を確かめる", inPerson() ? ((S.scene || {}).type === "call" ? "電話番号を検索する" : "名刺を見せてもらう") : "プロフィールを見る", ICON_CHECK]);
  if (info.canAsk) acts.push(["ask", "聞き返す", askT, ICON_ASK]);
  if (info.canTalk) acts.push(["talk", "相談する", inPerson() ? "待ってもらって、家族や友だちに相談" : "返事の前に、家族や友だちに相談", ICON_TALK]);
  if (sgn && !S.searched[S.node]) acts.push(["search", "調べる", "ネットで、似た話がないか検索", ICON_SEARCH]);
  if (info.risky && !S.waited[S.node]) acts.push(["wait", "時間をおく", "すぐには返事をしない", ICON_WAIT]);
  if (!S.memo[S.node] && S.scene && S.scene.type !== "home") acts.push(["memo", "記録を残す", inPerson() ? "相手の名前や話をメモする" : "画面をスクリーンショット", ICON_MEMO]);
  const extra = acts.map(([x, t, sub, ic]) => `<button class="act-chip" type="button" id="ch-${S.node}-${x}" data-x="${x}"><span class="ch-key" aria-hidden="true">${keys[k++]}</span><span class="ac-ic" aria-hidden="true">${ic}</span><span class="ac-tx"><b>${t}</b><small>${esc(sub)}</small></span></button>`).join("");
  const ph = talkScene() ? "自分の言葉で返信（例：親に相談します）" : "自分ならどうする？（例：公式サイトで確かめる）";
  $("composer").innerHTML = `<div class="q"><span>あなたならどうする？</span>${hintSign ? `<button class="linkbtn hintbtn" type="button" id="hintBtn">${mascot("sm")}ミヌケのヒント</button>` : ""}</div>
    ${note ? `<div class="readnote" role="status">${mascot("sm")}<span>${note}</span></div>` : ""}
    <div class="choices">${main}</div>${extra ? `<div class="acts" role="group" aria-label="ほかの行動"><span class="acts-h">ほかの行動</span>${extra}</div>` : ""}
    <form class="freebar" id="freeForm" autocomplete="off"><label class="sr" for="freeIn">${talkScene() ? "自分の言葉で返信する" : "自分ならどうするか書く"}</label>
      <input id="freeIn" type="text" maxlength="80" enterkeyhint="send" placeholder="${ph}" value="${esc(S.pending || "")}">
      <button type="submit" id="freeSend" aria-label="送信">${ICON_SEND}</button></form>
    <p class="kbdhint">キーボードの <kbd>A</kbd>〜<kbd>${keys[k - 1]}</kbd> でもえらべます</p>`;
  $("composer").querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => {
    const comp = $("composer");
    if (comp.dataset.deciding) return;
    const c = n.choices[+b.dataset.i], t = S.pending, my = S.run; S.pending = null;
    const go = () => { delete comp.dataset.deciding; choose(c, t ? { myText: t, read: "あなたがえらんだ選択" } : null); };
    /* 決断の演出：えらんだボタンが光って浮かび、ほかの選択肢が沈んで消える */
    const f = factor();
    if (prefs.easy || reduced || f === 0) return go();
    comp.dataset.deciding = "1";
    comp.querySelectorAll("[data-i]").forEach((x) => x.classList.add(x === b ? "picked" : "dropped"));
    comp.classList.add("deciding");
    setTimeout(() => { comp.classList.remove("deciding"); if (my === RUN) go(); else delete comp.dataset.deciding; }, 380 * Math.max(0.5, f));
  }));
  const ab = $(`ch-${S.node}-ask`); if (ab) ab.onclick = () => { bumpAct("ask"); askBack(n, askT); };
  const tb = $(`ch-${S.node}-talk`); if (tb) tb.onclick = () => { bumpAct("talk"); consult(n); };
  const hb = $(`ch-${S.node}-hes`); if (hb) hb.onclick = () => { bumpAct("hes"); hesitate(n, hesT); };
  [["check", checkUp], ["search", searchUp], ["wait", waitUp], ["memo", memoUp]].forEach(([x, f]) => { const b = $(`ch-${S.node}-${x}`); if (b) b.onclick = () => { bumpAct(x); f(n); }; });
  $("freeForm").onsubmit = (e) => { e.preventDefault(); const v = $("freeIn").value.trim(); if (v) { bumpAct("free"); freeReply(n, v); } };
  if ($("hintBtn")) $("hintBtn").onclick = () => {
    const cat = CATS[hintSign.cat];
    S.hints = (S.hints || 0) + 1;
    $("hintBtn").outerHTML = `<span class="hint" role="status">${mascot("sm")}<span>この場面には「<b>${esc(cat.n)}</b>」のサインがかくれているかも。${esc(cat.d)}</span></span>`;
  };
  armNudge(n, info);
  const firstBtn = $("composer").querySelector("button.choice");
  if (firstBtn && document.activeElement && document.activeElement.closest && document.activeElement.closest("#composer")) firstBtn.focus({ preventScroll: true });
}
/* ===== 本音モード：相手の「心の声」を見ながら、もう一度体験する ===== */
let HONNE_NEXT = false;
const HONNE = {
  umai:    ["おいしい話に見えれば、細かいことは聞いてこない", "数字を大きく見せておけば、夢を見てくれる"],
  isogi:   ["考えさせたら負け。今すぐ決めさせよう", "「今だけ」と言えば、比べるひまはない"],
  himitsu: ["家族や友だちに話されたら、ここで終わりだ", "ほかの人の目が届かない場所へ連れていこう"],
  kane:    ["この払い方なら、あとから取り返されない", "一度払わせれば、次も払わせやすい"],
  kojin:   ["この情報さえ手に入れば、あとは好きにできる", "「確認のため」と言えば、たいてい教えてくれる"],
  kankei:  ["やさしくしておけば、断りづらくなる", "信じてもらえたら、こっちのものだ"],
  jouken:  ["大事な条件は、読まれる前に決めさせる", "小さな文字までは、だれも読まない"],
  tsuuchi: ["本物っぽく見せれば、疑わない", "不安にさせれば、リンクを押してくれる"]
};
const HONNE_OK = ["……気づかれた。こいつは手ごわい", "ちっ、ここで止まるか", "……次は別の手でいこう"];
const HONNE_NG = ["よし、かかった", "思ったとおり。このまま進めよう", "あと一押しだ"];
function honneWho(n) {
  S.asked ||= {};
  const info = nodeInfo(n), who = info.who || (S.scene || {}).who, c = who && S.sc.cast[who];
  if (!info.risky || !c || info.ally || ALLY_RE.test(c.n + (c.r || ""))) return null;
  return { info, who, c };
}
function honneHTML(who, text) {
  return `<div class="honne"><span class="hn-h">${av(S.sc, who, true)}<b>${esc(S.sc.cast[who].n)}</b>の本音</span><p>（${esc(text)}）</p></div>`;
}
async function showHonne(n) {
  const h = honneWho(n); if (!h) return;
  S.honneWho = h.who; prog(S.sc.id).honne = true;
  const lines = HONNE[h.info.rcat]; if (!lines) return;
  await pause(400);
  append(honneHTML(h.who, lines[S.path.length % lines.length])); S.lastFrom = null;
  await pause(900);
}
function honneReact(ok) {
  const who = S.honneWho; if (!who || !S.sc.cast[who]) return false;
  const arr = ok ? HONNE_OK : HONNE_NG;
  append(honneHTML(who, arr[S.path.length % arr.length]).replace('class="honne"', `class="honne ${ok ? "hn-ok" : "hn-ng"}"`)); S.lastFrom = null;
  S.honneWho = null;
  return true;
}
/* ===== 相手の催促：選択肢の前で迷っていると、相手が追いのメッセージを送ってくる ===== */
const NUDGE = {
  umai:    ["まだ迷ってます？ ほかにも希望の人がいるので", "こんなチャンス、二度とないですよ。返事ください！"],
  isogi:   ["まだですか？ 時間がないんです", "あと10分で締め切ります。急いでください！"],
  himitsu: ["既読ついてますよね？ だれかに話したりしてないですよね", "ここだけの話なので、早めに返事くださいね"],
  kane:    ["手続き、まだですか？ 今日中にお願いします", "このままだと、あなたの分がなくなってしまいます"],
  kojin:   ["確認がとれないと、先に進めないんです", "入力、まだですか？ 期限が近いです"],
  kankei:  ["……返事ないけど、だいじょうぶ？", "既読ついてるのに……。何か気にさわった？"],
  jouken:  ["細かいことは気にしなくて平気ですよ", "みなさん、すぐ決めてますよ。あとはあなただけです"],
  tsuuchi: ["【再送】お手続きがまだ完了していません", "【最終通知】本日中にお手続きください"]
};
const NUDGE_LIVE = ["（相手が、時計をちらっと見た）", "（相手が、少し身を乗り出してきた）"];
let nudgeTimer = null;
function armNudge(n, info) {
  clearTimeout(nudgeTimer);
  const who = info.who || (S.scene || {}).who, wc = who && S.sc.cast[who];
  if (prefs.easy || !info.risky || !wc || info.ally || ALLY_RE.test(wc.n + (wc.r || "")) || !talkScene() && (S.scene || {}).type !== "web") return;
  S.nudged ||= {};
  const node = S.node, my = S.run, cnt = S.nudged[node] || 0;
  if (cnt >= 2) return;
  const lines = NUDGE[info.rcat] || NUDGE.isogi;
  nudgeTimer = setTimeout(() => {
    if (my !== RUN || S.node !== node || !$("composer").querySelector("button.choice:not(:disabled)") || document.hidden || $("v-play").hidden) return;
    S.nudged[node] = cnt + 1;
    S.nudges = (S.nudges || 0) + 1;
    const live = inPerson() && (S.scene || {}).type === "live";
    const c = S.sc.cast[who] || { n: "" };
    if ((S.scene || {}).type === "web") pushNudge(c.n, lines[cnt]);
    else if (live) append(`<div class="narr nudge-narr">${esc(NUDGE_LIVE[cnt])}</div>`);
    else {
      const cont = S.lastFrom === who;
      append(`<div class="row them nag${cont ? " cont" : ""}"><span class="av-slot">${cont ? "" : av(S.sc, who, true)}</span><span class="bub"><p>${esc(lines[cnt])}</p></span><span class="meta">${esc(S.clock)}</span></div>`);
      S.lastFrom = who;
      speak(lines[cnt], (S.sc.cast[who] || {}).h, "them");
    }
    const sc = $("screen");
    if (!reduced) { sc.classList.remove("nudging"); void sc.offsetWidth; sc.classList.add("nudging"); }
    sfx("nudge");
    const q = $("composer").querySelector(".q > span");
    if (q && !q.querySelector(".nudge-tag")) q.insertAdjacentHTML("beforeend", `<em class="nudge-tag">${(S.scene || {}).type === "web" ? "通知がくり返し届いている" : "相手が返事をせかしている"}</em>`);
    armNudge(n, info);
  }, cnt ? 14000 : 11000);
}
/* 画面の上から落ちてくる通知（催促用の小さなバナー） */
function pushNudge(name, text) {
  const sc = $("screen"); if (!sc) return;
  sc.querySelectorAll(".nudge-push").forEach((x) => x.remove());
  sc.insertAdjacentHTML("beforeend", `<div class="pushn nudge-push" role="status"><span class="pn-app">新着メッセージ<i>いま</i></span><b>${esc(name || "（送り主）")}</b><span class="pn-tx">${esc(text)}</span></div>`);
  setTimeout(() => sc.querySelectorAll(".nudge-push").forEach((x) => x.remove()), 3200);
}
/* ===== 選択肢のほかの行動：調べる・時間をおく・記録を残す（物語は分かれず、その場面にもどってくる） ===== */
const ICON_SEARCH = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="10.5" cy="10.5" r="6"/><path d="M15 15l5 5"/></svg>`;
const ICON_WAIT = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>`;
const ICON_MEMO = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round"><path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.2"/></svg>`;
function searchWord(info) {
  const scn = S.scene || {};
  if (scn.type === "web" && /[a-z0-9-]+\.[a-z]{2,}/i.test(scn.status || "")) return scn.status;
  const c = info.who && S.sc.cast[info.who];
  const nm = c ? c.n.replace(/（？）|\(\?\)/g, "").trim() : "";
  return (nm && nm.length <= 14 ? nm + " " : "") + S.sc.tag;
}
/* ===== 検索の演出：スマホにブラウザが開き、検索語が打ちこまれ、注意喚起の結果が上から並ぶ ===== */
async function searchFx(q, sg) {
  if (prefs.easy || reduced || factor() === 0 || S.skip) return;
  const old = $("sfSheet"); if (old) old.remove();
  const chars = [...q].map((ch, i) => `<span style="--i:${i}">${esc(ch)}</span>`).join("");
  $("screen").insertAdjacentHTML("beforeend", `<div class="sf-sheet" id="sfSheet" aria-hidden="true" style="--n:${[...q].length}">
    <div class="sf-bar"><span class="sf-lens"></span><span class="sf-q">${chars}</span><span class="sf-caret"></span></div>
    <div class="sf-list">
      <div class="sf-item warn" style="--k:0"><span class="sf-tag">注意喚起</span><b>${/「/.test(sg.t) ? esc(sg.t) : `『${esc(sg.t)}』`}に注意</b><small>消費生活センター・警察などのお知らせ</small></div>
      <div class="sf-item" style="--k:1"><span class="sf-tag sns">SNS</span><b>「同じ連絡が来た。無視して正解だった」</b><small>みんなの書きこみ</small></div>
      <div class="sf-item" style="--k:2"><span class="sf-tag ok">相談</span><b>消費者ホットライン 188・#9110</b><small>公式の相談窓口</small></div>
    </div></div>`);
  const sh = $("sfSheet");
  await pause(2300); if (!sh.isConnected) return;
  sh.classList.add("out"); setTimeout(() => sh.remove(), 340);
}
async function searchUp(n) {
  const my = S.run, info = nodeInfo(n);
  const sg = info.risky ? S.sc.signs[info.risky.sign] : n.choices.map((c) => c.sign && S.sc.signs[c.sign]).find(Boolean);
  lockComposer();
  S.searched[S.node] = true;
  const q = searchWord(info);
  append(`<div class="act">「${esc(q)}」で検索してみた</div>`); S.lastFrom = null;
  if (!S.didSearch) { S.didSearch = true; S.xp = (S.xp || 0) + addXP(2); }
  if (sg) { await searchFx(q, sg); if (my !== RUN) return; }
  await pause(600); if (my !== RUN) return;
  const cat = CATS[sg.cat];
  append(`<div class="shot wide search-res"><div class="t">検索結果</div><ul>
    <li><b>注意喚起のページ</b>『${esc(sg.t)}』に注意。${esc(sg.d)}</li>
    <li><b>SNSの書きこみ</b>「同じような連絡が来た。あやしいと思って無視した」</li>
    <li><b>相談窓口</b>困ったときは、消費者ホットライン188・警察相談専用電話#9110へ</li></ul></div>`);
  S.lastFrom = null;
  await pause(1100); if (my !== RUN) return;
  await showItem(["think", "（調べてみると、同じような話がいくつも出てくる…）"]); if (my !== RUN) return;
  choicesUI(n, "調べるのは、とても強い方法。名前や番号、文面で検索すると、同じ手口の注意喚起が見つかることがあります。");
}
/* ===== ひと呼吸の演出：画面がしずまり、丸が広がって縮む「すって・はいて」で、気持ちを落ちつける ===== */
async function breathFx() {
  if (prefs.easy || reduced || factor() === 0 || S.skip) return;
  const old = $("brSheet"); if (old) old.remove();
  $("screen").insertAdjacentHTML("beforeend", `<div class="br-sheet" id="brSheet" aria-hidden="true">
    <div class="br-ring"><span class="br-core"></span></div>
    <b class="br-word"><span class="in">すって…</span><span class="out">はいて…</span></b>
    <small>返事は、あとでいい。</small></div>`);
  const sh = $("brSheet");
  await pause(2600); if (!sh.isConnected) return;
  sh.classList.add("out"); setTimeout(() => sh.remove(), 400);
}
async function waitUp(n) {
  const my = S.run, info = nodeInfo(n);
  lockComposer();
  S.waited[S.node] = true;
  append(`<div class="act">すぐには返事をせず、少し時間をおくことにした</div>`); S.lastFrom = null;
  await pause(500); if (my !== RUN) return;
  await breathFx(); if (my !== RUN) return;
  append(`<div class="timechip">しばらくして</div>`);
  if (info.who && !info.ally && talkScene()) {
    await showItem(["them", PRESS.isogi[0], info.who]); if (my !== RUN) return;
    await showItem(["think", "（時間をおいたら、急かしてきた…）"]); if (my !== RUN) return;
    choicesUI(n, "時間をおくと、相手が急かしてくることがあります。急かすこと自体が、あやしいサインです。");
  } else {
    await showItem(["think", "（時間をおいて見直すと、さっきは気づかなかったところが目に入る…）"]); if (my !== RUN) return;
    choicesUI(n, "時間をおくと、冷静になれます。「今すぐ」と言われても、いったん止まってだいじょうぶ。");
  }
}
/* ===== 記録の演出：シャッターが光り、写真が画面の角の「記録」に飛んでいく ===== */
function shutterFx(memo) {
  const scr = $("screen"); if (!scr) return;
  let badge = $("evBadge");
  if (!badge) { scr.insertAdjacentHTML("beforeend", `<div class="ev-badge" id="evBadge" aria-hidden="true"><span class="ev-ic">${memo ? "✎" : "◉"}</span><b>0</b><small>記録</small></div>`); badge = $("evBadge"); }
  const lg = $("log"); if (lg) badge.style.top = Math.round(lg.getBoundingClientRect().top - scr.getBoundingClientRect().top + 10) + "px";
  const bump = () => { badge.querySelector("b").textContent = S.evidence || 0; badge.classList.remove("bump"); void badge.offsetWidth; badge.classList.add("bump"); };
  if (prefs.easy || reduced || factor() === 0) return bump();
  const last = [...$("log").querySelectorAll(".row.them p, .shot .t")].pop();
  const txt = last ? last.textContent.slice(0, 40) : "";
  scr.insertAdjacentHTML("beforeend", `<div class="ev-flash${memo ? " memo" : ""}" aria-hidden="true"></div><div class="ev-shot${memo ? " memo" : ""}" aria-hidden="true"><i></i><i></i><span>${esc(txt)}</span><i></i></div>`);
  const fl = scr.querySelector(".ev-flash:last-of-type"), shot = scr.querySelector(".ev-shot:last-of-type");
  setTimeout(() => { fl && fl.remove(); }, 500);
  setTimeout(() => { shot && shot.remove(); bump(); }, 900);
}
async function memoUp(n) {
  const my = S.run;
  lockComposer();
  S.memo[S.node] = true;
  S.evidence = (S.evidence || 0) + 1;
  append(`<div class="act">${inPerson() ? "相手の名前や話したことを、スマホにメモした" : "画面をスクリーンショットして保存した"}</div>`); S.lastFrom = null;
  if (S.evidence === 1) S.xp = (S.xp || 0) + addXP(2);
  shutterFx(inPerson());
  await pause(400); if (my !== RUN) return;
  append(`<div class="chip ok"><i></i><span>記録を残した（${S.evidence}件）　相談するときの大事な証拠になります</span></div>`);
  await pause(300); if (my !== RUN) return;
  choicesUI(n);
}
/* ===== 相手の演出：ためらう・通知・取り消し・被害 ===== */
/* ためらったときに、相手が出してくる「ゆずった条件」や「気持ちへのうったえ」 */
const COMPROMISE = {
  umai: "わかりました。あなたにだけ、特別に条件をもっとよくしますね",
  isogi: "じゃあ、今日の夜までは待ちます。でも、それを過ぎたらもう無理ですよ",
  himitsu: "じゃあ、だれにも言わずに、ふたりだけで決めよう？",
  kane: "じゃあ、最初は半分だけでもいいですよ。それなら負担も少ないでしょう？",
  kojin: "じゃあ、名前と生年月日だけでもいいので、教えてもらえますか",
  kankei: "信じてくれないんだ…。ちょっとさみしいな",
  jouken: "細かい条件は、あとでちゃんと説明しますから。まずは形だけ",
  tsuuchi: "これは正式なお手続きです。ご不安なら、まずは確認だけでも"
};
async function hesitate(n, text) {
  const my = S.run, info = nodeInfo(n);
  lockComposer();
  S.hes[S.node] = true;
  if (talkScene()) sendMe(text); else { append(`<div class="act">${esc(text)}</div>`); S.lastFrom = null; }
  await pause(500); if (my !== RUN) return;
  if (talkScene() && info.who && !info.ally) {
    /* 一度打ちかけて取り消す → 言い方を変えて、ゆずった条件を出してくる */
    if (!inPerson()) {
      append(`<div class="row them unsent"><span class="av-slot"></span><span class="bub"><p>メッセージの送信を取り消しました</p></span></div>`);
      S.lastFrom = null;
      await pause(700); if (my !== RUN) return;
    }
    await showItem(["them", COMPROMISE[info.rcat] || COMPROMISE.kane, info.who]); if (my !== RUN) return;
    choicesUI(n, "ためらうと、相手は条件をゆるめたり、気持ちにうったえたりしてきます。「少しだけなら」と思わせるのも、よくある手口です。");
  } else {
    await showItem(["think", "（読み返すと、さっきは流していた言葉が、なんだか気になる…）"]); if (my !== RUN) return;
    choicesUI(n, "すぐに決めないのは、いい判断。もう一度見て、どれにするか選ぼう。");
  }
}
/* スマホ画面の上から出てくる通知 */
function pushNote(app, title, text, tone) {
  const scr = $("screen");
  if (!scr) return;
  const el = document.createElement("div");
  el.className = "pushn" + (tone ? " " + tone : "");
  el.setAttribute("role", "status");
  el.innerHTML = `<span class="pn-app">${esc(app)}<i>いま</i></span><b>${esc(title)}</b><span class="pn-tx">${esc(text)}</span>`;
  scr.appendChild(el);
  setTimeout(() => el.classList.add("out"), reduced ? 2600 : 3200);
  setTimeout(() => el.remove(), reduced ? 2700 : 3600);
}
function hitScreen() {
  const scr = $("screen");
  if (!scr || reduced) return;
  scr.classList.remove("hit"); void scr.offsetWidth; scr.classList.add("hit");
  setTimeout(() => scr.classList.remove("hit"), 900);
}
/* 被害の知らせ：どんなサインを見逃したかで、通知の中身を変える */
const HARM = {
  kojin: ["カード会社", "ご利用のお知らせ", "海外のサイトで ¥48,000 のご利用がありました"],
  tsuuchi: ["カード会社", "ご利用のお知らせ", "見覚えのないサイトで ¥36,500 のご利用がありました"],
  jouken: ["メール", "ご契約ありがとうございます", "お支払い総額 ¥330,000（分割24回）"],
  default: ["銀行アプリ", "お振込みのお知らせ", "¥50,000 のお振込みが完了しました。残高が減っています"]
};
const HARM_TEXT = {
  kane: "言われるままにお金を払ってしまった。もう戻ってこない",
  kojin: "伝えてしまった情報から、カードの情報を抜き取られた",
  tsuuchi: "リンク先で入力した情報を抜き取られた",
  umai: "「もうかる」という言葉にのって、お金を払ってしまった",
  isogi: "急かされるまま手続きして、お金を失った",
  himitsu: "だれにも相談しないまま話が進み、お金を失った",
  kankei: "相手を信じて、お金を渡してしまった",
  jouken: "よく読まないままサインして、高額な契約をしてしまった"
};
function harmFx(cat) {
  const h = HARM[cat] || HARM.default;
  pushNote(h[0], h[1], h[2], "bad");
  hitScreen();
  sfx("stop");
}
/* ===== 相手を確かめる：プロフィール・電話番号・名刺を見て、あやしさに気づく ===== */
const ICON_CHECK = `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.5"/><path d="M3 20c0-3.5 2.7-6 6-6 1.6 0 3 .5 4 1.4"/><path d="M15 18l2 2 4-4"/></svg>`;
const CHECK_TXT = {
  sns: [["アカウントの作成：3日前", "アカウントの作成：2週間前", "アカウントの作成：先月"],
    ["投稿は3件だけ", "同じ宣伝の投稿ばかり", "ほかの人の写真を使っているみたい"],
    ["フォロワーは多いのに、いいねがほとんどない", "フォローしている人の数が、フォロワーよりずっと多い", "コメント欄に「詐欺では？」という書きこみ"]],
  call: [["この番号の口コミ：「詐欺の電話」の報告が12件", "この番号の口コミ：「しつこい勧誘」の報告が8件", "この番号の口コミ：海外からの発信の可能性"],
    ["公式サイトに書かれた番号とはちがう", "会社の名前で検索しても、番号が出てこない", "名のった会社の公式サイトには「この番号から電話はしません」"]],
  live: [["会社名：〇〇サービス（住所が書いていない）", "会社名だけで、担当者の名前がない", "担当者の名前が、手書きで書き足してある"],
    ["連絡先が携帯電話の番号だけ", "検索しても、会社のホームページが出てこない", "名のった会社に電話すると「そのような者はいません」"]]
};
/* ===== 確かめる演出：相手のプロフィール（番号・名刺）に虫めがねが走り、あやしい所に赤い印がつく ===== */
async function checkFx(kind, c, lines) {
  if (prefs.easy || reduced || factor() === 0 || S.skip) return;
  const old = $("pfSheet"); if (old) old.remove();
  const head = kind === "call" ? "番号をしらべる" : kind === "live" ? "名刺をよく見る" : "プロフィールを見る";
  $("screen").insertAdjacentHTML("beforeend", `<div class="pf-sheet" id="pfSheet" aria-hidden="true">
    <span class="pf-head">${esc(head)}</span>
    <div class="pf-card"><span class="pf-av" style="--h:${c.h || 0}">${esc(c.i || "？")}</span><b>${esc(c.n || "相手")}</b>
      <ul>${lines.map((l, i) => `<li style="--k:${i}"><span>${esc(l)}</span><i>!</i></li>`).join("")}</ul>
      <span class="pf-lens"></span></div>
    <small class="pf-foot" style="--k:${lines.length}">あやしいところ ${lines.length}つ</small></div>`);
  const sh = $("pfSheet");
  await pause(2500); if (!sh.isConnected) return;
  sh.classList.add("out"); setTimeout(() => sh.remove(), 360);
}
async function checkUp(n) {
  const my = S.run, info = nodeInfo(n), type = (S.scene || {}).type;
  lockComposer();
  S.checkedSc = true;
  const seed = [...S.sc.id].reduce((a, ch) => a + ch.charCodeAt(0), 0);
  const pick = (arr, i) => arr[(seed + i * 7) % arr.length];
  const c = S.sc.cast[info.who] || {};
  const kind = type === "call" ? "call" : type === "live" ? "live" : "sns";
  const act = kind === "call" ? "電話番号を、ネットで検索してみた" : kind === "live" ? "名刺を見せてもらった" : `${c.n || "相手"}のプロフィールを確かめた`;
  append(`<div class="act">${esc(act)}</div>`); S.lastFrom = null;
  if (!S.didCheck) { S.didCheck = true; S.xp = (S.xp || 0) + addXP(2); }
  await pause(600); if (my !== RUN) return;
  const lines = CHECK_TXT[kind].map((arr, i) => pick(arr, i));
  await checkFx(kind, c, lines); if (my !== RUN) return;
  append(`<div class="shot wide check-res"><div class="t">${kind === "call" ? "番号の検索結果" : kind === "live" ? "名刺" : "プロフィール"}${c.n ? "：" + esc(c.n) : ""}</div><ul>${lines.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></div>`);
  S.lastFrom = null;
  await pause(1100); if (my !== RUN) return;
  await showItem(["think", "（…あやしいところが、いくつもある）"]); if (my !== RUN) return;
  choicesUI(n, "相手を確かめるのは、とても強い方法。アカウントの新しさ、投稿の中身、電話番号の口コミ、会社の住所。どれか1つでもおかしければ、立ち止まろう。");
}
function lockComposer() { $("composer").querySelectorAll("button, input").forEach((b) => (b.disabled = true)); }
/* 聞き返す：相手は答えずに、別の言い方でせかしてくる。そこにもサインが出る */
async function askBack(n, text, typed) {
  const my = S.run, info = nodeInfo(n);
  lockComposer();
  const nth = (S.asked[S.node] = (S.asked[S.node] || 0) + 1);
  sendMe(typed ? maskTx(typed) : text);
  if (nth === 1) S.xp = (S.xp || 0) + addXP(2);
  await pause(500); if (my !== RUN) return;
  const lines = info.press;
  await showItem(["them", lines[(nth - 1) % lines.length], info.who]); if (my !== RUN) return;
  await showItem(["think", ASK_THINK[(nth - 1) % ASK_THINK.length]]); if (my !== RUN) return;
  choicesUI(n, nth === 1 ? "聞き返すと、相手の本音が見えることがあります。答えの中にもサインがないか、見てみよう。" : null);
}
/* 相談する：信頼できる人のアドバイスを受けて、気づける側の選択へ */
/* ===== 相談の演出：画面の下から家族とのトークが上がり、相談してアドバイスが返ってくる ===== */
const CS_WHO = { chu: ["お母さん", "母", 330], kou: ["お母さん", "母", 330], dai: ["先輩", "先", 150], sha: ["パートナー", "パ", 200], kazoku: ["お母さん", "母", 330] };
async function consultFx(adv) {
  if (prefs.easy || reduced || factor() === 0 || S.skip) return;
  const who = CS_WHO[roleOf(S.sc)] || ["家族", "家", 330];
  const last = [...$("log").querySelectorAll(".row.them p, .shot .t")].pop();
  const quote = last ? last.textContent.slice(0, 40) : "";
  const old = $("csSheet"); if (old) old.remove();
  $("screen").insertAdjacentHTML("beforeend", `<div class="cs-sheet" id="csSheet" aria-hidden="true">
    <div class="cs-head"><span class="cs-av" style="--h:${who[2]}">${esc(who[1])}</span><b>${esc(who[0])}</b><small>相談中…</small></div>
    <div class="cs-body"><div class="cs-me">${quote ? `<span class="cs-quote">${esc(quote)}</span>` : ""}これ、どう思う？</div><div class="cs-them typing"><i></i><i></i><i></i></div></div></div>`);
  const sh = $("csSheet");
  await pause(1000); if (!sh.isConnected) return;
  const t = sh.querySelector(".cs-them"); t.classList.remove("typing"); t.textContent = adv.split(who[0]).join("わたし");
  sh.querySelector(".cs-head small").textContent = "既読";
  await pause(1500);
  if (!sh.isConnected) return;
  sh.classList.add("out"); setTimeout(() => sh.remove(), 360);
}
async function consult(n, typed) {
  const my = S.run, info = nodeInfo(n), safe = info.safe;
  lockComposer();
  if (typed) { sendMe(maskTx(typed)); if (info.who && !info.ally && talkScene()) { await pause(300); if (my !== RUN) return; await showReaction(typed, info.who); if (my !== RUN) return; } }
  else { append(`<div class="act">${inPerson() ? "いったん待ってもらって、家族や友だちに相談した" : "返事をする前に、家族や友だちに相談した"}</div>`); S.lastFrom = null; }
  await pause(500); if (my !== RUN) return;
  const adv = safe.act ? `「${safe.act.replace(/[。！!…]+$/, "")}のがいいと思う」` : `「『${safe.say}』って返してみたら？」`;
  await consultFx(adv.replace(/^「|」$/g, "")); if (my !== RUN) return;
  await showItem(["narr", `相談したら、${adv}とアドバイスをもらった`]); if (my !== RUN) return;
  choose(safe, { histText: "家族や友だちに相談した" });
}
/* 自分の言葉で返す：ことばから「断る・確かめる」か「受け入れる」かを読み取って進める */
function freeReply(n, raw) {
  const t = raw.normalize("NFKC").toLowerCase();
  const info = nodeInfo(n);
  let safe = W_SAFE.filter((w) => t.includes(w)).length;
  let risk = W_RISK.filter((w) => t.includes(w)).length;
  const leak = /[0-9]{4,}|\S+@\S+/.test(t);
  if (leak) risk += 2;
  const asking = W_ASK.test(t);
  if (asking && !leak && risk === 0 && safe <= 1 && info.canAsk && !/相談|確認|確かめ|かけ直|警察|188/.test(t)) return askBack(n, "", raw);
  if (asking && risk === 0) safe++;
  if (info.canTalk && /相談/.test(t) && risk === 0) return consult(n, raw);
  let pick = null, how = "";
  const best = (list) => {
    const sc = list.map((c) => [c, simOf(raw, c.say || c.act)]).sort((a, b) => b[1] - a[1]);
    return sc.length === 1 || (sc[0] && sc[0][1] > 0 && sc[0][1] > sc[1][1]) ? sc[0][0] : null;
  };
  const goods = n.choices.filter((c) => c.ok === true), bads = n.choices.filter((c) => c.ok === false);
  if (goods.length && bads.length && safe !== risk) {
    const group = safe > risk ? goods : bads;
    pick = best(group) || group[0]; how = safe > risk ? "断る・確かめる返信" : "相手の話に乗る返信";
  } else {
    pick = best(n.choices); how = "いちばん近い選択";
  }
  if (!pick) {
    S.pending = raw;
    return choicesUI(n, `「${esc(maskTx(raw))}」は、下のどれにいちばん近い？ えらぶと、あなたの言葉のまま返信します。`);
  }
  choose(pick, { myText: raw, read: how });
}
async function choose(c, opt) {
  opt ||= {};
  const my = S.run;
  lockComposer();
  const mine = opt.myText ? maskTx(opt.myText) : null;
  S.hist.push({ node: S.node, text: opt.histText || (mine ? `「${mine}」` : c.say || c.act), sign: c.sign, ok: c.ok, scene: S.scene, clock: S.clock, signsBefore: Object.assign({}, S.signs) });
  if (mine) {
    if (talkScene()) sendMe(mine); else { append(`<div class="act">${esc(mine)}</div>`); S.lastFrom = null; }
    /* 書いた言葉に、相手がその場で反応する（相手がだます側のときだけ） */
    const ni = nodeInfo(S.sc.nodes[S.node]);
    if (talkScene() && ni.who && !ni.ally) { await pause(300); if (my !== RUN) return; await showReaction(opt.myText, ni.who); if (my !== RUN) return; }
    append(`<div class="readchip">${mascot("sm")}<span><small>ミヌケの読み取り：${esc(opt.read || "いちばん近い選択")}</small><b>${esc(c.say || c.act)}</b></span></div>`);
    S.lastFrom = null;
    if (opt.read === "断る・確かめる返信" && judgeReply(opt.myText).tone === "ok") savePhrase(opt.myText, S.sc.tag);
    if (mine !== opt.myText) append(`<div class="sys">本物の番号やアドレスは、練習でも書かないでね（この入力はどこにも送られません）</div>`);
  } else if (c.say) sendMe(c.say);
  else { append(`<div class="act">${esc(c.act)}</div>`); S.lastFrom = null; }
  if (c.sign && S.sc.signs[c.sign]) {
    /* サインがかくれていたメッセージに印をつける */
    const target = [...$("log").querySelectorAll(".row.them:not(.typing):not(.react), .shot")].pop();
    const cat = CATS[S.sc.signs[c.sign].cat];
    if (target && !target.classList.contains("flag") && cat) {
      target.classList.add("flag", c.ok ? "flag-ok" : "flag-ng");
      (target.querySelector(".bub") || target).insertAdjacentHTML("beforeend", `<span class="flag-tag"><b>${cat.ic}</b>${esc(cat.n)}のサイン</span>`);
    }
    S.signs[c.sign] = c.ok ? "caught" : "missed";
    S.xp = (S.xp || 0) + addXP(c.ok ? 10 : 3);
    const p = prog(S.sc.id);
    if (p.signs[c.sign] !== "caught") p.signs[c.sign] = S.signs[c.sign];
    saveProgress();
    await pause(450);
    if (my !== RUN) return;
    await stopCard(c.sign, c.ok);
    if (my !== RUN) return;
    maskSign(c.sign, c.ok);
    append(`<div class="chip ${c.ok ? "ok" : "ng"}"><i></i><span>サイン：${esc(S.sc.signs[c.sign].t)}　<b>${c.ok ? "気づけた" : "見逃した"}</b></span></div>`);
    renderSide(c.sign); renderDots();
  } else {
    await pause(400);
  }
  if (my !== RUN) return;
  if (S.honne && c.sign) { if (honneReact(c.ok)) await pause(700); if (my !== RUN) return; }
  playNode(c.next);
}
function stopCard(signId, ok) {
  return new Promise((resolve) => {
    const sg = S.sc.signs[signId];
    const cat = CATS[sg.cat];
    const stop = $("stop");
    stop.className = "stop " + (ok ? "ok" : "ng");
    stop.innerHTML = `<div class="tape"></div><div class="in">
      <div class="v">${mascot("md")}<div><b>${ok ? "ナイス判断！" : "STOP！"}</b><span>${ok ? "ここで気づけた。" : "実はここが分かれ道。ここで気づけた"}</span></div></div>
      ${cat ? `<div class="st-medal-row"><span class="st-medal" aria-hidden="true"><span class="st-coin"><i>${esc(cat.ic)}</i></span>${ok ? `<span class="st-burst"></span>` : ""}</span>
        <div class="st-meta"><span class="cat-tag">${esc(cat.n)}のサイン</span>
        <span class="st-dots" aria-label="この話のサイン">${Object.keys(S.sc.signs).map((k) => `<i class="${S.signs[k] || ""}${k === signId ? " now" : ""}"></i>`).join("")}</span></div></div>` : ""}
      <h3 id="stopTitle">${esc(sg.t)}</h3><p>${esc(sg.d)}</p>
      <button type="button" id="stopGo">ストーリーにもどる</button></div>`;
    $("overlay").hidden = false;
    sfx(ok ? "ok" : "stop");
    const done = () => { $("overlay").hidden = true; S.closeStop = null; resolve(); };
    $("stopGo").onclick = done;
    $("stopGo").focus({ preventScroll: true });
    S.closeStop = done;
  });
}
/* ===== 自分の言葉への「相手の反応」：書いた内容に合わせて、相手がその場で返してくる ===== */
const ALLY_RE = /祖|おばあ|おじい|母|父|姉|兄|弟|妹|友|同級生|先生|本物|公式|親|家族|カード裏/;
const REACT = [
  [/警察|110|9110/, "警察？ そんな大げさな話じゃないですよ"],
  [/188|消費生活|消費者/, "そういう窓口に言っても、どうにもなりませんよ"],
  [/親|家族|母|父|ママ|パパ|兄|姉|先生|おばあ|おじい/, "ご家族に話すと、話がややこしくなりますよ"],
  [/友/, "友だちに話さなくても、だいじょうぶですよ"],
  [/公式|確認|確かめ|調べ|かけ直|折り返|検索/, "確認しなくてもだいじょうぶです。こちらが担当ですから"],
  [/書面|契約書|持ち帰/, "書面は、あとでちゃんとお渡ししますから"],
  [/考え|保留|待って|あとで|後で/, "考えている時間はないんです。今決めてもらえますか"],
  [/怪し|あやし|詐欺|さぎ|おかしい/, "あやしいなんて、ひどいなあ。ちゃんとした話ですよ"]
];
function reactTo(raw) {
  const mine = maskTx(raw.trim());
  const j = judgeReply(raw);
  const quote = [...mine].length <= 18 ? `「${mine.replace(/[。！!？?]+$/, "")}」…ですか。` : "";
  const live = inPerson();
  if (/[0-9]{4,}|\S+@\S+/.test(raw)) return { k: "them", t: "ありがとうございます。こちらで確認しますね" };
  if (/ブロック|通報|無視|スルー/.test(raw)) return { k: "narr", t: live ? "（相手は一瞬だまりこんだ）" : "（既読がついたまま、返事が止まった）" };
  if (j.tone === "ng") return { k: "them", t: "ありがとうございます！ では、さっそく進めますね" };
  if (j.tone === "ok") {
    const hit = REACT.find(([re]) => re.test(raw));
    return { k: "them", t: quote + (hit ? hit[1] : "でも、本当にいいんですか？ あとで後悔しますよ") };
  }
  return null;
}
async function showReaction(raw, who) {
  const r = reactTo(raw);
  if (!r) return;
  if (r.k === "them") { await showItem(["them", r.t, who]); const row = [...$("log").querySelectorAll(".row.them:not(.typing)")].pop(); if (row) row.classList.add("react"); }
  else await showItem(["narr", r.t]);
}

/* ===== 相手はあきらめない：早く見抜いて「被害なし」になったとき、相手が別の手口でもう一度近づいてくる ===== */
const ENC_REFUSE = "その話はお断りします。もう連絡しないでください";
const ENC_GIVE = "…やっぱり、もう少し話を聞かせてください";
function encoreSigns() {
  const sc = S.sc, cand = new Set();
  Object.values(sc.nodes).forEach((n) => (n.choices || []).forEach((c) => { if (c.ok === false && c.sign) cand.add(c.sign); }));
  Object.entries(sc.signs).forEach(([k, s]) => { if (s.re) cand.add(k); });
  return [...cand].filter((k) => !S.signs[k] && sc.signs[k] && sc.signs[k].cat !== "soudan").slice(0, 2);
}
function encoreScene() {
  const st = S.sc.nodes[S.sc.start].scene;
  if (!st || !["dm", "talk", "call", "live"].includes(st.type) || !st.who) return null;
  const c = S.sc.cast[st.who];
  return c && !ALLY_RE.test(c.n + (c.r || "")) ? st : null;
}
function encoreChoice(note) {
  return new Promise((resolve) => {
    const ph = "自分の言葉で返信（例：もう連絡しないでください）";
    $("composer").innerHTML = `<div class="q"><span>しつこい相手。どうする？</span></div>
      ${note ? `<div class="readnote" role="status">${mascot("sm")}<span>${note}</span></div>` : ""}
      <div class="choices">
        <button class="choice say" type="button" id="ch-enc-0"><span class="ch-key" aria-hidden="true">A</span><span class="ch-tx"><small>返信する</small><span>${ENC_REFUSE}</span></span><span class="ch-ic" aria-hidden="true">${ICON_SAY}</span></button>
        <button class="choice say" type="button" id="ch-enc-1"><span class="ch-key" aria-hidden="true">B</span><span class="ch-tx"><small>返信する</small><span>${ENC_GIVE}</span></span><span class="ch-ic" aria-hidden="true">${ICON_SAY}</span></button>
        <button class="choice do" type="button" id="ch-enc-2"><span class="ch-key" aria-hidden="true">C</span><span class="ch-tx"><small>行動する</small><span>${inPerson() ? "その場を離れて、家族に話す" : "返信せずにブロックして、通報する"}</span></span><span class="ch-ic" aria-hidden="true">${ICON_ACT}</span></button>
      </div>
      <form class="freebar" id="freeForm" autocomplete="off"><label class="sr" for="freeIn">自分の言葉で返信する</label>
        <input id="freeIn" type="text" maxlength="80" enterkeyhint="send" placeholder="${ph}"><button type="submit" aria-label="送信">${ICON_SEND}</button></form>`;
    $("ch-enc-0").onclick = () => resolve({ ok: true, say: ENC_REFUSE });
    $("ch-enc-1").onclick = () => resolve({ ok: false, say: ENC_GIVE });
    $("ch-enc-2").onclick = () => resolve({ ok: true, act: $("ch-enc-2").querySelector(".ch-tx > span").textContent });
    $("freeForm").onsubmit = (e) => {
      e.preventDefault();
      const v = $("freeIn").value.trim(); if (!v) return;
      const j = judgeReply(v);
      if (j.tone === "mid") return resolve({ retry: true, mine: v });
      resolve({ ok: j.tone === "ok", mine: v });
    };
  });
}
async function runEncore() {
  const my = S.run, keys = encoreSigns(), scn = encoreScene();
  if (!keys.length || !scn) return;
  await pause(500); if (my !== RUN) return;
  append(`<div class="encore-div"><span>でも、相手はあきらめない…</span></div>`);
  S.scene = null; setScene(scn);
  append(`<div class="timechip">数日後</div>`);
  let won = 0;
  let first = true;
  for (const k of keys) {
    const sg = S.sc.signs[k];
    const line = sg.re || (sg.ask && sg.ask[1]) || (PRESS[sg.cat] || PRESS.jouken)[0];
    /* 最初は、画面の上に「新着」の通知として届く */
    if (first && scn.type !== "live") {
      const c = S.sc.cast[scn.who] || {};
      pushNote(scn.app || "メッセージ", scn.type === "call" ? `着信：${c.n || ""}` : c.n || "新着メッセージ", scn.type === "call" ? "また、あの番号から…" : [...line].slice(0, 22).join("") + "…");
      await pause(1200); if (my !== RUN) return;
    }
    first = false;
    await showItem(["them", line, scn.who]); if (my !== RUN) return;
    let res = await encoreChoice();
    while (res.retry) {
      lockComposer(); sendMe(maskTx(res.mine)); await pause(400); if (my !== RUN) return;
      await showItem(["them", (PRESS[sg.cat] || PRESS.jouken)[1], scn.who]); if (my !== RUN) return;
      res = await encoreChoice(`「${esc(maskTx(res.mine))}」だと、断っているのか伝わらなかったみたい。はっきり返してみよう。`);
    }
    if (my !== RUN) return;
    lockComposer();
    if (res.mine) { sendMe(maskTx(res.mine)); if (res.ok && judgeReply(res.mine).tone === "ok") savePhrase(res.mine, S.sc.tag); await pause(300); await showReaction(res.mine, scn.who); }
    else if (res.say) sendMe(res.say);
    else { append(`<div class="act">${esc(res.act)}</div>`); S.lastFrom = null; }
    if (my !== RUN) return;
    const target = [...$("log").querySelectorAll(".row.them:not(.typing):not(.react)")].pop();
    const cat = CATS[sg.cat];
    if (target && !target.classList.contains("flag") && cat) {
      target.classList.add("flag", res.ok ? "flag-ok" : "flag-ng");
      target.querySelector(".bub").insertAdjacentHTML("beforeend", `<span class="flag-tag"><b>${cat.ic}</b>${esc(cat.n)}のサイン</span>`);
    }
    S.signs[k] = res.ok ? "caught" : "missed";
    const p = prog(S.sc.id); if (p.signs[k] !== "caught") p.signs[k] = S.signs[k]; saveProgress();
    S.xp = (S.xp || 0) + addXP(res.ok ? 10 : 3);
    await pause(400); if (my !== RUN) return;
    await stopCard(k, res.ok); if (my !== RUN) return;
    maskSign(k, res.ok);
    append(`<div class="chip ${res.ok ? "ok" : "ng"}"><i></i><span>サイン：${esc(sg.t)}　<b>${res.ok ? "気づけた" : "見逃した"}</b></span></div>`);
    renderSide(k); renderDots();
    if (res.ok) won++;
    else {
      /* 流されたら、ちゃんと失敗にする：被害の通知が届き、相手は消える */
      await pause(500); if (my !== RUN) return;
      harmFx(sg.cat);
      await pause(900); if (my !== RUN) return;
      await showItem(["narr", HARM_TEXT[sg.cat] || HARM_TEXT.kane]); if (my !== RUN) return;
      if (!inPerson()) append(`<div class="sys">相手のアカウントは、もう見つからない</div>`);
      return { fail: sg };
    }
  }
  await showItem(["narr", inPerson() ? "それから、相手が来ることはなかった" : "それから、相手からの連絡は来なくなった"]); if (my !== RUN) return;
  if (!inPerson()) append(`<div class="sys">相手のアカウントは、いつの間にか消えていた</div>`);
  if (won === keys.length) { S.xp = (S.xp || 0) + addXP(10); append(`<div class="chip ok"><i></i><span><b>しつこい相手も撃退！</b>　ボーナス +10 XP</span></div>`); }
  return { won: true };
}

/* ===== 毎回ちがう話：材料を組み合わせて、遊ぶたびに新しいストーリーを作る ===== */
const GEN_CACHE = {};
function genScenario(seed) {
  const id = "mix-" + seed;
  if (GEN_CACHE[id]) return GEN_CACHE[id];
  const G = window.DL && window.DL.gen;
  if (!G) return null;
  const r = rng(seed);
  const pick = (a) => a[Math.floor(r() * a.length)];
  const vals = {};
  const fill = (s) => String(s).replace(/\{(\w+)\}/g, (_, k) => (vals[k] ||= pick(G.fills[k] || [k])));
  const h = G.hooks[Math.floor(r() * G.hooks.length)];
  const rest = h.beats.map((_, i) => i).slice(1).map((i) => [i, r()]).sort((a, b) => a[1] - b[1]);
  const idx = [0, ...rest.slice(0, 2).map((x) => x[0]).sort((a, b) => a - b)];
  const extra = rest.slice(2).map((x) => x[0]);
  const used = idx.map((i) => h.beats[i]);
  const clock = fill("{time}");
  const signs = {};
  used.forEach((b, i) => { signs["s" + i] = { cat: b.cat, t: b.t, d: b.d, re: fill(b.say[b.say.length - 1]) }; });
  extra.forEach((i, j) => { const b = h.beats[i]; signs["x" + j] = { cat: b.cat, t: b.t, d: b.d, re: fill(b.say[b.say.length - 1]) }; });
  signs.report = { cat: "soudan", t: "被害にあっても、ひとりで抱えない", d: "やり取りや支払いの記録を残して、家族や188、警察（#9110）に相談すれば、取れる手段が見つかることもあります。" };
  /* アプリの画面の場面は、吹き出しではなく画面のカードで見せる */
  const asCard = h.scene.type === "web";
  const lines = (arr) => (asCard ? (arr.length ? [["card", fill(h.opp.n), arr.map(fill)]] : []) : arr.map((l) => ["them", fill(l)]));
  const say = (t) => (asCard ? { act: fill(t) } : { say: fill(t) });
  const pair = (b, i) => [Object.assign(say(b.safe), { next: "e" + (i + 1), sign: "s" + i, ok: true }), Object.assign(say(b.risky), { next: i < 2 ? "n" + (i + 2) : "n4", sign: "s" + i, ok: false })];
  /* 3つめの選択：「少し考えさせて」。相手はせかしてきて、もう一度えらぶ */
  const beatNode = (b, i, extraLog) => ({
    log: [...(extraLog || []), ...lines(b.say)],
    choices: [...pair(b, i), Object.assign(say(asCard ? "すぐには決めず、少し考える" : "少し考えさせてください"), { next: "w" + i })]
  });
  const waitNode = (b, i) => ({
    log: asCard ? [["think", "（少し考えてみる。もう一度、画面をよく見てみよう）"]]
      : [["them", COMPROMISE[b.cat] || PRESS.isogi[1]], ["think", "（言い方を変えてきた…）"]],
    choices: pair(b, i)
  });
  const nodes = {
    n1: Object.assign({ scene: Object.assign({}, h.scene, { who: "opp" }), time: clock }, beatNode(used[0], 0, lines(h.open))),
    n2: beatNode(used[1], 1),
    n3: beatNode(used[2], 2),
    w0: waitNode(used[0], 0), w1: waitNode(used[1], 1), w2: waitNode(used[2], 2),
    n4: { scene: { type: "home", app: "自分の部屋" }, time: "数日後", log: [["narr", fill(h.harm)]], choices: [
      { act: "家族に話して、警察と188に相談する", next: "e4", sign: "report", ok: true },
      { act: "恥ずかしくて、だれにも言えない", next: "e5", sign: "report", ok: false }] }
  };
  [["e1", "safe", "s1"], ["e2", "safe", "s2"], ["e3", "safe", "s3"], ["e4", "partial", "p"], ["e5", "bad", "b"]].forEach(([k, end, e]) => { nodes[k] = { end, h: fill(h.ends[e][0]), p: fill(h.ends[e][1]) }; });
  const sc = { id, gen: true, seed, genre: h.genre, tag: h.tag, title: fill(h.title), sub: fill(h.sub), mins: 3, level: 2, clock, intro: fill(h.intro),
    cast: { opp: { n: fill(h.opp.n), i: h.opp.i, h: h.opp.h, r: h.opp.r } }, signs, start: "n1", nodes };
  DEBRIEF[id] = Object.assign({}, h.db, { flow: used.map((b) => b.t) });
  return (GEN_CACHE[id] = sc);
}
/* ===== 手口の解剖：この相手が、どの手口を何回使ってきたか ===== */
function tacticsHTML(sc) {
  const met = Object.entries(S.signs).map(([k, v]) => ({ cat: (sc.signs[k] || {}).cat, v })).filter((x) => x.cat && x.cat !== "soudan");
  if (!met.length) return "";
  const by = {};
  met.forEach((x) => (by[x.cat] ||= []).push(x.v));
  const rows = Object.entries(by).sort((a, b) => b[1].length - a[1].length);
  const st = sc.nodes[sc.start].scene || {};
  const c = st.who && sc.cast[st.who];
  const opp = c && !ALLY_RE.test(c.n + (c.r || "")) ? c : null;
  const caught = met.filter((x) => x.v === "caught").length;
  return `<div class="tactics">
    <div class="tc-head">${opp ? `<span class="tc-av">${av(sc, st.who)}<i aria-hidden="true">?</i></span>` : ""}
      <div><span class="eyebrow">手口の解剖</span><b>${opp ? esc(opp.n.replace(/（？）/g, "")) + " が使ってきた手口" : "この話に出てきた手口"}</b>
      <span>${rows.length}種類・${met.length}回。いちばん多かったのは「${esc(CATS[rows[0][0]].n)}」。あなたが見抜けたのは ${caught}/${met.length}</span></div></div>
    <ul class="tc-rows">${rows.map(([cat, vs], i) => `<li style="--d:${i}"><span class="tc-ic" aria-hidden="true">${CATS[cat].ic}</span><span class="tc-n">${esc(CATS[cat].n)}</span>
      <span class="tc-dots">${vs.map((v) => `<i class="${v}" title="${v === "caught" ? "気づけた" : "見逃した"}"></i>`).join("")}</span><span class="tc-c">${vs.filter((v) => v === "caught").length}/${vs.length}</span></li>`).join("")}</ul>
    <p class="tc-leg"><i class="caught"></i>気づけた　<i class="missed"></i>見逃した</p></div>`;
}
/* 今日の1話：日付で決まる「毎回ちがう話」。同じ日なら、だれでも同じ話 */
function todaySeed() { const d = new Date(); return (d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate()) * 7 + 13; }
/* ===== 裏側：通った会話を、だます側の「台本」として見る。メッセージごとに、相手のねらいを書きこむ ===== */
const AIM = {
  umai: "得をすると思わせて、話にのせる", isogi: "考える時間をなくして、すぐ決めさせる", himitsu: "まわりに相談させず、止められないようにする",
  kane: "取り返せない方法で、お金を払わせる", kojin: "個人情報やカードの情報を手に入れる", kankei: "親しさや好意で、断りにくくする",
  jouken: "大事な条件を見せずに、契約させる", tsuuchi: "本物の連絡だと思わせて、信用させる", soudan: "相談させずに、ひとりで決めさせる"
};
function scriptHTML(sc) {
  const seen = new Set(), rows = [];
  S.path.forEach((id) => {
    if (seen.has(id)) return; seen.add(id);
    const n = sc.nodes[id];
    if (!n || n.end || !n.log) return;
    const sgKey = ((n.choices || []).find((c) => c.ok === false && c.sign) || (n.choices || []).find((c) => c.sign) || {}).sign;
    const sg = sgKey && sc.signs[sgKey];
    const who0 = (n.scene && n.scene.who) || null;
    const lines = n.log.filter((l) => l[0] === "them" || l[0] === "card").map((l) => {
      if (l[0] === "card") return { who: l[1], text: l[2].join("／") };
      const c = sc.cast[l[2] || who0] || {};
      if (ALLY_RE.test((c.n || "") + (c.r || ""))) return null;
      return { who: c.n || "", text: l[1] };
    }).filter(Boolean).slice(-2);
    if (!lines.length) return;
    rows.push({ lines, sg, mine: S.signs[sgKey] });
  });
  if (!rows.length) return `<p class="ura-lead">この話では、相手の台本を表示できる場面がありませんでした。</p>`;
  return `<div class="ura"><p class="ura-lead">あなたが通った会話を、<b>だます側の目線</b>で見てみよう。赤い線のところが、そのメッセージにこめられた相手の「ねらい」です。</p>
    <ol class="ura-list">${rows.map((r, i) => `<li style="--d:${i}">
      <div class="ura-msgs">${r.lines.map((l) => `<div class="ura-msg"><span class="ura-who">${esc(l.who)}</span><p>${esc(l.text)}</p></div>`).join("")}</div>
      ${r.sg ? `<div class="ura-aim ${r.mine || ""}"><span class="ura-tag">${CATS[r.sg.cat].ic} ${esc(CATS[r.sg.cat].n)}</span><b>ねらい：${esc(AIM[r.sg.cat] || "")}</b>
        <span>${esc(r.sg.t)}</span>${r.mine ? `<em>${r.mine === "caught" ? "あなたは見抜いた" : "あなたは見逃した"}</em>` : ""}</div>`
        : `<div class="ura-aim none"><b>ねらい：話を進めて、信用させる</b></div>`}
    </li>`).join("")}</ol></div>`;
}
function mixHTML() {
  const n = (window.DL && window.DL.gen && window.DL.gen.hooks.length) || 0;
  if (!n) return "";
  const plays = Object.keys(progress).filter((k) => /^mix-/.test(k)).length;
  return `<section class="mix bleed b-brand" aria-label="毎回ちがう話">
    <div class="mix-in"><div><span class="eyebrow">ENDLESS STORY</span><h2>毎回ちがう話</h2>
      <p>${n}の場面と、いくつもの手口を組み合わせて、開くたびに新しいストーリーが生まれます。全部のシナリオを遊び終わっても、終わりはありません。</p>
      ${plays ? `<p class="mix-rec">これまでに <b>${plays}</b> 話を体験</p>` : ""}</div>
      <div class="mix-btns">
        ${(() => { const id = "mix-" + todaySeed(), sc = byId(id), done = !!(progress[id] && (progress[id].ends || []).length);
          return sc ? `<a class="mix-today${done ? " done" : ""}" href="#${id}" id="mixToday"><span class="eyebrow">今日の1話${done ? "　体験ずみ" : ""}</span><b>${esc(sc.tag)}</b><span>${esc(sc.title)}</span></a>` : ""; })()}
        <a class="btn primary big" href="#mix" id="mixGo">新しい話をはじめる</a></div></div></section>`;
}
function rankOf(endType, caught, missed) {
  const met = caught + missed, rate = met ? caught / met : 0;
  if (endType === "safe" && rate >= 0.99) return { r: "見抜きマスター", m: "完ぺき！ 最初のサインから見抜けたね。この感覚をまわりにも教えてあげて。" };
  if (endType === "safe") return { r: "しっかり見抜けた", m: "途中で気づいて、被害ゼロで抜け出せた。ほかの結末も見てみよう。" };
  if (endType === "partial") return { r: "ギリギリ回避", m: "被害は少し出たけど、最後に止まれた。どこで気づけたらよかったか、もう一度見てみよう。" };
  if (rate >= 0.5) return { r: "あと一歩", m: "気づけたサインもあったのに、流れに乗せられてしまった。次は別の選択で。" };
  return { r: "ヒヤリ体験", m: "これが現実なら大変。でも体験だからこそ、ここで覚えられる。サインを見直してもう一回！" };
}
async function endFlow(id, n) {
  const my = S.run;
  if (n.end === "safe" && !S.encored) {
    S.encored = true;
    const r = await runEncore(); if (my !== RUN) return;
    if (r && r.fail) {
      /* 一度は見抜けたのに、しつこさに負けた → 被害の結末にする */
      const bad = { end: "bad", h: "しつこさに負けて、被害にあってしまった", p: `最初は見抜けていたのに、相手は別の手口でもどってきた。「${r.fail.t}」――ここで流されてしまった。一度断っても、相手は何度でも来る。何度来ても、同じように断ってOK。被害にあったら、すぐに家族と188・警察（#9110）へ。` };
      S.node = id + "~enc";
      return showEnd(S.node, bad);
    }
  }
  /* 被害はなくても、サインを2つ以上見逃していたら「ギリギリ」としてあつかう */
  const missedN = Object.values(S.signs).filter((v) => v === "missed").length;
  if (n.end === "safe" && missedN >= 2) {
    n = Object.assign({}, n, { end: "partial", lab: "被害なし（ギリギリ）", p: `${n.p} ただし、見逃したサインが${missedN}つ。かなり危ないところまで進んでいました。` });

  }
  if (n.end === "bad") {
    /* 被害の結末：お金や情報が抜き取られた通知が届く */
    const miss = [...S.hist].reverse().find((h) => h.sign && h.ok === false);
    const cat = miss ? S.sc.signs[miss.sign].cat : "kane";
    await pause(300); if (my !== RUN) return;
    if (cat === "soudan") hitScreen(); else harmFx(cat);
    await pause(1000); if (my !== RUN) return;
  }
  showEnd(id, n);
}
/* ===== エンドカード：結末に着いた瞬間、事件ファイルにハンコが押される ===== */
const ENDCARD = {
  safe:    ["CASE CLOSED", "被害なし", "見抜いて、守りきった"],
  partial: ["DAMAGE CONTROL", "被害を最小限に", "気づいて、止められた"],
  bad:     ["DAMAGE", "被害が発生", "次は、ここで止まろう"]
};
function showEndCard(sc, n) {
  const old = $("endcard"); if (old) old.remove();
  if (prefs.easy) return;
  const [en, ja, sub] = ENDCARD[n.end] || ENDCARD.partial;
  const ks = Object.keys(sc.signs), c = ks.filter((k) => S.signs[k] === "caught").length;
  const no = sc.gen ? "MIX" : `No.${String(SCENARIOS.indexOf(sc) + 1).padStart(3, "0")}`;
  $("screen").insertAdjacentHTML("beforeend", `<div class="endcard e-${n.end}" id="endcard" aria-hidden="true">
    <div class="ec-file"><span>CASE FILE</span><span>${no}</span></div>
    <div class="ec-stamp"><b>${en}</b><span>${ja}</span></div>
    <div class="ec-sub">${sub}<small>気づけたサイン ${c} / ${ks.length}</small></div></div>`);
  const el = $("endcard");
  setTimeout(() => { if (el.isConnected) { el.classList.add("out"); setTimeout(() => el.remove(), 400); } }, reduced || factor() === 0 ? 500 : 1700);
}
/* ===== 正体ファイル：結末のあと、相手の仮面がはがれて、名のっていた姿と本当の正体がならぶ ===== */
const TRUTH = {
  kasegu: "楽にかせげる話で、人のお金や名前を利用する側",
  kau: "不安や「ほしい」につけこんで、高く売りつける側",
  net: "だれかになりすまして、情報やお金をねらう側",
  deai: "好意や信頼を育ててから、お金をねらう側",
  kurashi: "くらしの困りごとにつけこんで、お金をねらう側"
};
function unmaskCard(sc, n) {
  if (UNMASK_SKIP.has(sc.id)) return false;
  const f = castOf(sc); if (!f) return false;
  const c = f.c, truth = sc.truth || TRUTH_FIX[sc.id] || TRUTH[sc.genre] || TRUTH.net;
  const lies = Object.entries(sc.signs).filter(([, s]) => s.cat !== "soudan").slice(0, 4);
  const mark = (k) => S.signs[k] === "caught" ? ["ok", "見抜いた"] : S.signs[k] === "missed" ? ["ng", "見逃した"] : ["un", "出てこなかった"];
  const still = prefs.easy || reduced || factor() === 0 || S.skip;
  const el = append(`<div class="unmask e-${n.end}${still ? " done" : ""}" role="group" aria-label="相手の正体">
    <div class="um-head"><span>相手の正体</span><small>${esc(sc.tag)}</small></div>
    <div class="um-body">
      <div class="um-face" style="--h:${c.h || 0}" aria-hidden="true"><span class="um-real">?</span><span class="um-mask"><i class="um-l">${esc(c.i)}</i><i class="um-r">${esc(c.i)}</i></span><span class="um-crack"></span></div>
      <div class="um-txt">
        <p class="um-was"><small>名のっていた姿</small><s>${esc(c.n)}${c.r ? `<em>${esc(c.r)}</em>` : ""}</s></p>
        <p class="um-is"><small>本当は</small><b>${esc(truth)}</b></p>
      </div>
    </div>
    <ul class="um-lies"><li class="um-lh">使ってきた手</li>${lies.map(([k, s], i) => { const [cl, lb] = mark(k);
      return `<li class="${cl}" style="--k:${i}"><i aria-hidden="true">${CATS[s.cat].ic}</i><span>${esc(s.t)}</span><b>${lb}</b></li>`; }).join("")}</ul>
  </div>`);
  S.lastFrom = null;
  if (!still) setTimeout(() => { if (el.isConnected) el.classList.add("go"); }, 900);
  return !still;
}
function showEnd(id, n) {
  const sc = S.sc, p = prog(sc.id);
  const isNewEnd = !String(id).includes("~") && !p.ends.includes(id);
  if (isNewEnd) p.ends.push(id);
  S.xp = (S.xp || 0) + addXP(isNewEnd ? 20 : 5);
  if (n.end === "safe" && !Object.values(S.signs).includes("missed")) p.perfect = true;
  if (n.end === "safe") { confetti(); sfx("end"); }
  showEndCard(sc, n);
  markToday();
  saveProgress();
  { const ks = Object.keys(sc.signs); logPlay(sc, id, n, ks.filter((k) => S.signs[k] === "caught").length, ks.filter((k) => S.signs[k] === "missed").length); }
  setTimeout(checkAch, 1600);
  append(`<div class="end"><div class="tape"></div><div class="in"><span class="stamp s-${n.end}" aria-hidden="true">${STAMP[n.end]}</span><span class="label ${n.end}">結末｜${n.lab || ENDLAB[n.end]}</span><h3>${esc(n.h)}</h3><p>${esc(n.p)}</p></div></div>`);
  { const mh = $("maskHud"); if (mh) { mh.classList.add("gone"); setTimeout(() => mh.remove(), 500); } }
  const umAnim = unmaskCard(sc, n);
  const endBtns = () => {
    $("composer").innerHTML = `<div class="pair">
    <button class="choice go" type="button" id="btn-result">結果を見る</button>
    <button class="choice" type="button" id="btn-retry"><small>同じシナリオ</small><span>別の選択でもう一度</span></button>
    <button class="choice honne-btn" type="button" id="btn-honne"><small>相手の心の声つき</small><span>本音モードでもう一度</span></button>
    ${!sc.gen && DEBRIEF[sc.id] && !S.taught ? `<button class="choice teach-btn" type="button" id="btn-teach"><small>1か月後のエピローグ</small><span>友だちから相談が来た</span></button>` : ""}</div>`;
    $("btn-result").onclick = () => openResult(id, n, isNewEnd);
    $("btn-retry").onclick = () => { if (!$("result").hidden) closeResult(); openScenario(sc.id); };
    $("btn-honne").onclick = () => { if (!$("result").hidden) closeResult(); HONNE_NEXT = true; openScenario(sc.id); };
    if ($("btn-teach")) $("btn-teach").onclick = () => { if (!$("result").hidden) closeResult(); epilogue(sc, endBtns); };
  };
  endBtns();
  renderSide(); renderDots();
  setTimeout(() => { if (S && S.sc === sc && S.node === id && $("result").hidden) openResult(id, n, isNewEnd); }, reduced || factor() === 0 ? 300 : umAnim ? 4600 : 2000);
}

/* ===== 1か月後のエピローグ：同じ手口のメッセージを、友だちから相談される。こんどは教える側 ===== */
function friendRow(text) {
  const cont = S.lastFrom === "__friend";
  const el = append(`<div class="row them ep-friend${cont ? " cont" : ""}"><span class="av-slot">${cont ? "" : `<span class="av sm" style="--h:160" aria-hidden="true">友</span>`}</span><span class="bub">${cont ? "" : `<span class="nm">クラスの友だち</span>`}<p>${esc(text)}</p></span><span class="meta">${esc(S.clock)}</span></div>`);
  S.lastFrom = "__friend"; speak(text, 160, "them");
  return el;
}
async function epilogue(sc, back) {
  const my = S.run, d = DEBRIEF[sc.id] || {}, f = firstMsg(sc);
  const good = `それ、あやしいよ。${d.point ? `「${d.point}」だよ。` : ""}まずは、いっしょにおうちの人に話そう`;
  waitingUI();
  append(`<div class="timechip">1か月後</div>`);
  append(`<div class="scene-div">LINE｜クラスの友だち</div>`); S.lastFrom = null;
  await pause(400); if (my !== RUN) return;
  friendRow("ねえ、ちょっと聞いて。こんなのが届いたんだけど……");
  await pause(700); if (my !== RUN) return;
  append(`<div class="shot ep-shot"><div class="t">友だちのスマホの画面｜${esc(f.app)}${f.name ? `・${esc(f.name)}` : ""}</div><ul><li>${esc(f.text)}</li></ul></div>`); S.lastFrom = null;
  await pause(800); if (my !== RUN) return;
  friendRow("これ、大丈夫かな？ ちょっと気になってて");
  const ask = () => {
    const opts = shuffle([["good", good], ["bad", "いい話っぽいし、やってみたら？ ダメだったら、そこでやめればいいし"], ["meh", "とりあえず返事だけしてみたら？ どんな人か、話してみないとわからないよ"]]);
    $("composer").innerHTML = `<div class="q"><span>友だちに、どう返す？</span></div><div class="choices">${opts.map(([k, t], i) =>
      `<button class="choice say" type="button" id="ep-${k}"><span class="ch-key" aria-hidden="true">${"ABC"[i]}</span><span class="ch-tx"><small>友だちに返信する</small><span>${esc(t)}</span></span><span class="ch-ic" aria-hidden="true">${ICON_SAY}</span></button>`).join("")}</div>`;
    opts.forEach(([k, t]) => ($("ep-" + k).onclick = () => answer(k, t)));
  };
  const answer = async (k, t) => {
    lockComposer(); sendMe(t);
    await pause(800); if (my !== RUN) return;
    if (k === "good") {
      friendRow("そうなんだ……！ 教えてくれてありがとう。危なかった");
      await pause(500); if (my !== RUN) return;
      append(`<div class="chip ok ep-chip"><i></i><span>エピローグ：<b>友だちを守れた</b>　＋15 XP</span></div>`); S.lastFrom = null;
      S.taught = true; const p = prog(sc.id); p.taught = true; saveProgress(); addXP(15); sfx("ok"); toast("友だちを守れた！"); setTimeout(checkAch, 1200);
      return back();
    }
    friendRow(k === "bad" ? "そうだよね、やってみる！" : "そっか。じゃあ、気にしないでおくね");
    await pause(700); if (my !== RUN) return;
    append(`<div class="narr ep-narr">${k === "bad" ? "（1週間後、友だちは「お金がもどってこない」と泣いていた……）" : "（数日後、友だちは同じ相手から、もっと強くせかされていた……）"}</div>`); S.lastFrom = null;
    append(`<div class="readnote" role="status">${mascot("sm")}<span>友だちが相談してくれたときは、チャンス。この話で学んだ「${esc(d.point || "サイン")}」を、そのまま伝えてあげよう。</span></div>`);
    sfx("stop");
    $("composer").innerHTML = `<div class="pair"><button class="choice go" type="button" id="ep-again">もう一度、返事をえらぶ</button><button class="choice" type="button" id="ep-back"><small>エピローグをやめる</small><span>結末にもどる</span></button></div>`;
    $("ep-again").onclick = () => { friendRow("……やっぱり、もう一回聞いてもいい？"); ask(); };
    $("ep-back").onclick = back;
  };
  ask();
}
/* 「被害なし」の結末で、テープ色の紙吹雪を少しだけ */
function confetti() {
  if (reduced || document.hidden) return;
  document.querySelectorAll("canvas.confetti").forEach((c) => c.remove());
  const cv = document.createElement("canvas");
  cv.className = "confetti"; cv.setAttribute("aria-hidden", "true");
  const W = (cv.width = innerWidth), H = (cv.height = innerHeight);
  document.body.appendChild(cv);
  const x = cv.getContext("2d");
  const cs = getComputedStyle(document.documentElement);
  const cols = ["--accent", "--safe", "--ink", "--gold"].map((v) => cs.getPropertyValue(v).trim() || "#FFC21A");
  const ps = Array.from({ length: 110 }, () => ({ x: W / 2 + (Math.random() - 0.5) * W * 0.3, y: H * 0.35, vx: (Math.random() - 0.5) * 14, vy: -Math.random() * 14 - 4,
    w: 6 + Math.random() * 8, h: 4 + Math.random() * 6, r: Math.random() * 6, vr: (Math.random() - 0.5) * 0.4, c: cols[Math.floor(Math.random() * cols.length)] }));
  const t0 = performance.now();
  const step = (t) => {
    const k = (t - t0) / 1800;
    x.clearRect(0, 0, W, H);
    ps.forEach((p) => { p.vy += 0.42; p.vx *= 0.99; p.x += p.vx; p.y += p.vy; p.r += p.vr;
      x.save(); x.globalAlpha = Math.max(0, 1 - k); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.w / 2, -p.h / 2, p.w, p.h); x.restore(); });
    if (k < 1) requestAnimationFrame(step); else cv.remove();
  };
  requestAnimationFrame(step);
  setTimeout(() => cv.remove(), 2600);
}
function renderDots() {
  const sc = S.sc;
  $("playDots").innerHTML = Object.keys(sc.signs).map((k) => `<i class="${S.signs[k] || ""}" title="${S.signs[k] ? esc(sc.signs[k].t) : "未発見"}"></i>`).join("");
  /* あぶなさメーター：見逃すと上がり、気づくと下がる（0〜5） */
  const vals = Object.values(S.signs);
  const lv = Math.max(0, Math.min(5, vals.filter((v) => v === "missed").length * 2 - vals.filter((v) => v === "caught").length + (vals.length ? 1 : 0)));
  /* ピンチ演出：あぶなさに合わせて、画面のふちが赤く脈打つ。サインに気づくと金色に光る */
  { const scr = $("screen"), cN = vals.filter((v) => v === "caught").length, mN = vals.filter((v) => v === "missed").length;
    scr.dataset.danger = lv >= 3 ? String(lv) : "";
    if (S._fc != null && !reduced) {
      const fx = cN > S._fc ? "fx-catch" : mN > S._fm ? "fx-miss" : "";
      if (fx) { scr.classList.remove("fx-catch", "fx-miss"); void scr.offsetWidth; scr.classList.add(fx); setTimeout(() => scr.classList.remove(fx), 900); }
    }
    S._fc = cN; S._fm = mN; }
  const words = ["平穏", "平穏", "ちょっと注意", "あやしい", "かなり危険", "危険！"];
  $("meter").innerHTML = `<span class="m-lab">あぶなさ</span><span class="m-bars">${[1, 2, 3, 4, 5].map((i) => `<i class="${i <= lv ? "on l" + lv : ""}"></i>`).join("")}</span><span class="m-word">${words[lv]}</span>`;
  $("meter").dataset.lv = lv;
  if ($("guard")) $("guard").innerHTML = guardHTML();
  if ($("guard2")) $("guard2").innerHTML = guardHTML(true);
}
/* 守りゲージ：見逃したサインの種類ごとに、守れているもの（お金・個人情報・人間関係・冷静さ）が減っていく */
const GUARD = [
  ["money", "お金", ["kane", "umai"], '<rect x="3" y="6" width="18" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/>'],
  ["info", "個人情報", ["kojin", "tsuuchi"], '<rect x="5" y="10" width="14" height="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'],
  ["people", "人間関係", ["kankei", "himitsu", "soudan"], '<circle cx="8" cy="8" r="3"/><circle cx="17" cy="9" r="2.5"/><path d="M2.5 20c0-3.3 2.5-5.5 5.5-5.5s5.5 2.2 5.5 5.5M14.5 14.6c2.8 0 6 1.8 6 5.4"/>'],
  ["calm", "冷静さ", ["isogi", "jouken"], '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>']
];
function guardVals() {
  const v = { money: 3, info: 3, people: 3, calm: 3 };
  Object.entries(S.signs).forEach(([k, st]) => {
    if (st !== "missed") return;
    const cat = (S.sc.signs[k] || {}).cat, g = GUARD.find((x) => x[2].includes(cat));
    if (g) v[g[0]] = Math.max(0, v[g[0]] - 1);
  });
  return v;
}
function guardHTML(still) {
  const v = guardVals();
  const prev = S.gprev || {};
  if (!still) S.gprev = v;
  return GUARD.map(([k, n, , ic]) => `<span class="gd gd-${v[k]}${!still && prev[k] > v[k] ? " drop" : ""}" title="${n}：${["ほぼ失った", "かなり危ない", "少し減った", "守れている"][v[k]]}">
    <span class="gd-ic" aria-hidden="true">${svgI(ic)}</span><span class="gd-n">${n}</span><span class="gd-pips" aria-label="${n} ${v[k]}/3">${[1, 2, 3].map((i) => `<i class="${i <= v[k] ? "on" : ""}"></i>`).join("")}</span></span>`).join("");
}
function renderSide(flash) {
  const sc = S.sc, p = prog(sc.id), ids = Object.keys(sc.signs);
  $("signs").innerHTML = ids.map((k) => {
    const sg = sc.signs[k], now = S.signs[k], ever = p.signs[k];
    if (now) return `<li class="${k === flash ? "flash" : ""}"><span class="st ${now}">${now === "caught" ? "今回 気づけた" : "今回 見逃した"}</span><b>${esc(sg.t)}</b><span class="d">${esc(sg.d)}</span></li>`;
    if (ever) return `<li><span class="st seen">${ever === "caught" ? "前に気づけた" : "前に見逃した"}</span><b>${esc(sg.t)}</b><span class="d">${esc(sg.d)}</span></li>`;
    return `<li class="locked"><span class="st locked">未発見</span><b>？？？？？</b><span class="d">${esc(CATS[sg.cat] ? CATS[sg.cat].n + "のサイン" : "")}。別の選択で出会えるかも</span></li>`;
  }).join("");
  const found = ids.filter((k) => S.signs[k] || p.signs[k]).length;
  $("zcount").textContent = `${found} / ${ids.length} 発見`;
  const eids = endIds(sc);
  $("ecount").textContent = `${p.ends.length} / ${eids.length} 回収`;
  $("ends").innerHTML = eids.map((e) => { const n = sc.nodes[e], got = p.ends.includes(e); return `<span class="${got ? "got " + n.end : ""}">${got ? esc(n.h) : "？？？"}</span>`; }).join("");
  document.querySelectorAll(".seg button").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.t === prefs.tempo)));
}

/* ===== 結果・シェア ===== */
function shareText(sc, n, rk, caught, total) {
  return `だまされ体験ラボ「${sc.title}」で、結末「${n.h}」にたどりついた！\n気づけたサイン ${caught}/${total}　判定：${rk.r}\n#だまされ体験ラボ`;
}
/* ===== 似ている話：同じ系統のサインが出てくる話を、ちがう場面から3本えらぶ ===== */
const simCats = (sc) => new Set(Object.values(sc.signs).map((s) => s.cat).filter((c) => c !== "soudan"));
function similarOf(sc, n = 3) {
  const mine = simCats(sc), role = roleOf(sc);
  return SCENARIOS.filter((s) => s !== sc && !s.gen).map((s) => {
    const cs = simCats(s), common = [...mine].filter((c) => cs.has(c));
    const score = common.length * 3 + (s.genre !== sc.genre ? 1.5 : 0) + (roleOf(s) === role ? 1 : 0) + (cleared(s.id) ? 0 : 2) + Math.random();
    return { s, common, score };
  }).filter((x) => x.common.length >= 2).sort((a, b) => b.score - a.score).slice(0, n);
}
function similarHTML(sc) {
  if (sc.gen) return "";
  const list = similarOf(sc);
  if (!list.length) return "";
  return `<div class="sim-box"><div class="side-h" style="margin:0"><h2>同じサインが出てくる、別の話</h2><span>場面がかわっても、手口は同じ</span></div>
    <div class="sim-list">${list.map(({ s, common }) => { const g = GENRES[s.genre];
      return `<a class="sim-card" href="#${s.id}" style="--gh:${g.h}"><span class="sim-top"><span class="sim-tag">${esc(s.tag)}</span>${cleared(s.id) ? `<span class="sim-done">体験ずみ</span>` : `<span class="sim-new">まだ</span>`}</span>
        <b>${esc(s.title)}</b>
        <span class="sim-cats">${common.slice(0, 3).map((c) => `<i><em aria-hidden="true">${CATS[c].ic}</em>${esc(CATS[c].n)}</i>`).join("")}</span></a>`; }).join("")}</div></div>`;
}
function openResult(id, n, isNewEnd) {
  const sc = S.sc, p = prog(sc.id);
  const ids = Object.keys(sc.signs);
  const caught = ids.filter((k) => S.signs[k] === "caught").length;
  const missed = ids.filter((k) => S.signs[k] === "missed").length;
  const rk = rankOf(n.end, caught, missed);
  const met = caught + missed;
  const text = shareText(sc, n, rk, caught, met);
  const url = `${SHARE_URL}#${sc.id}`;
  const full = `${text}\n${url}`;
  const idx = SCENARIOS.indexOf(sc);
  const cn = courseNext(sc);
  const ex = examStep(sc, n, caught, met);
  const next = (cn && cn.s) || SCENARIOS.slice(idx + 1).concat(SCENARIOS.slice(0, idx)).find((s) => !(progress[s.id] && (progress[s.id].ends || []).length)) || SCENARIOS[(idx + 1) % SCENARIOS.length];
  const talk = talkText(sc, n);
  $("resultSheet").innerHTML = `<div class="tape"></div><div class="in">
    <div class="rank">${mascot()}<div><small>判定</small><b id="resTitle">${esc(rk.r)}</b><span>${esc(rk.m)}</span></div><span class="stamp s-${n.end}" aria-hidden="true">${STAMP[n.end]}</span></div>
    <div><span class="label ${n.end}">結末｜${n.lab || ENDLAB[n.end]}${isNewEnd ? "（はじめて回収！）" : ""}</span><p style="margin-top:6px;font-weight:700">${esc(n.h)}</p></div>
    <p class="xpgain">見抜きポイント <b>+${S.xp || 0} XP</b>　${lvInfo().title}（Lv.${lvInfo().lv}）</p>
    <div class="resgrid"><div><b>${caught}</b><span>気づけたサイン</span></div><div><b>${missed}</b><span>見逃したサイン</span></div><div><b>${p.ends.length}/${endIds(sc).length}</b><span>回収した結末</span></div></div>
    <div class="guard guard-res" aria-label="守れたもの">${guardHTML(true)}</div>
    ${S.hints ? `<p class="hintnote">${mascot("sm")}ミヌケのヒントを ${S.hints} 回使いました。次はヒントなしで挑戦してみよう。</p>` : ""}
    ${S.nudges ? `<p class="hintnote nudge-note">${mascot("sm")}相手は ${S.nudges} 回、返事をせかしてきました。${n.end === "bad" ? "せかされると、考える時間がなくなります。次は「時間をおく」も使ってみよう。" : "せかされても、自分のペースで考えられました。"}</p>` : ""}
    ${S.evidence ? `<p class="hintnote">${mascot("sm")}記録を ${S.evidence} 件残しました。${n.end === "safe" ? "何もなくても、記録はあとで役に立つことがあります。" : "相談するとき、この記録が大事な証拠になります。"}</p>` : ""}
    ${ex ? `<div class="co-res exam-res"><span class="eyebrow">${ex.note}</span><b>${EXAM.i + 1 < EXAM.ids.length ? "この調子で、次の話へ" : "3話そろいました。結果を見よう"}</b><span class="co-bar" aria-hidden="true"><i style="width:${Math.round((EXAM.i + 1) / EXAM.ids.length * 100)}%"></i></span></div>` : ""}
    ${cn ? `<div class="co-res">${cn.s ? `<span class="eyebrow">コース「${esc(cn.c.n)}」</span><b>${cn.done} / ${cn.all} 本クリア</b><span>次は「${esc(cn.s.tag)}」の話です。</span>` : `<span class="eyebrow">コース修了</span><b>「${esc(cn.c.n)}」を全部体験しました</b><span>ホームの「学びのコース」で、ほかのコースにも挑戦してみよう。</span><button class="btn small primary ce-res" type="button" data-cert="${cn.c.id}">修了証をつくる</button>`}<span class="co-bar" aria-hidden="true"><i style="width:${Math.round(cn.done / cn.all * 100)}%"></i></span></div>` : ""}
    <div class="rtabs" role="tablist" aria-label="結果の見かた">
      <button type="button" role="tab" id="rtab-0" data-tab="0" aria-selected="true" aria-controls="rpane-0">ふりかえり</button>
      <button type="button" role="tab" id="rtab-1" data-tab="1" aria-selected="false" aria-controls="rpane-1">裏側</button>
      <button type="button" role="tab" id="rtab-2" data-tab="2" aria-selected="false" aria-controls="rpane-2">まとめ</button>
      <button type="button" role="tab" id="rtab-3" data-tab="3" aria-selected="false" aria-controls="rpane-3">伝える</button>
    </div>
    <div class="rpane" role="tabpanel" id="rpane-0" aria-labelledby="rtab-0">
    ${tacticsHTML(sc)}
    ${noteHTML(sc)}
    <div><div class="side-h"><h2>ストーリーマップ</h2><span>結末 ${p.ends.length} / ${endIds(sc).length}</span></div><div class="mapbox">${storyMap(sc, S.path, id)}${MAP_LEGEND}</div></div>
    ${missed ? `<div><div class="side-h"><h2>見逃したサイン</h2></div><ul class="signs">${ids.filter((k) => S.signs[k] === "missed").map((k) => `<li><span class="st missed">見逃した</span><b>${esc(sc.signs[k].t)}</b><span class="d">${esc(sc.signs[k].d)}</span></li>`).join("")}</ul></div>` : ""}
    ${S.hist.length ? `<div><div class="side-h"><h2>あなたが通ったルート</h2><span>分かれ道からやり直せます</span></div>
      <ol class="route">${S.hist.map((h, i) => `<li class="${h.sign ? (h.ok ? "ok" : "ng") : ""}">
        <span class="rt-mark" aria-hidden="true">${h.sign ? (h.ok ? "◎" : "▲") : "・"}</span>
        <div class="rt-body"><span class="rt-text">${esc(h.text)}</span>${h.sign ? `<span class="rt-sign">${h.ok ? "気づけた" : "見逃した"}：${esc(sc.signs[h.sign].t)}</span>` : ""}</div>
        <button class="linkbtn" type="button" data-replay="${i}" id="replay-${i}">ここから</button></li>`).join("")}</ol></div>` : ""}
    </div>
    <div class="rpane" role="tabpanel" id="rpane-1" aria-labelledby="rtab-1" hidden>
    ${scriptHTML(sc)}
    </div>
    <div class="rpane" role="tabpanel" id="rpane-2" aria-labelledby="rtab-2" hidden>
    ${DEBRIEF[sc.id] ? debriefHTML(sc) : ""}
    </div>
    <div class="rpane" role="tabpanel" id="rpane-3" aria-labelledby="rtab-3" hidden>
    <div class="talkbox"><div class="side-h" style="margin:0"><h2>家族や友だちに話してみよう</h2></div>
      <p class="talk-lead">知っている人が多いほど、だまされにくくなります。体験したことを、身近な人にひとこと伝えてみよう。</p>
      <p class="talk-msg" id="talkMsg">${esc(talk)}</p>
      <div class="sharebtns"><button class="btn small" type="button" id="talkCopy">このひとことをコピー</button>
        <a class="btn small" id="talkLine" href="https://line.me/R/share?text=${encodeURIComponent(talk + "\n" + url)}" target="_blank" rel="noopener">LINEで家族に送る</a></div></div>
    <div class="sharebox">
      <div class="side-h" style="margin:0"><h2>結果をシェアする</h2></div>
      <img id="shareImg" alt="結果カードの画像：${esc(sc.title)}／${esc(rk.r)}／気づけたサイン ${caught}/${met}">
      <span class="hint">画像は長押し（パソコンは右クリック）で保存できます。</span>
      <textarea class="sharetext" id="shareText" aria-label="シェア用の文章">${esc(full)}</textarea>
      <div class="sharebtns">
        <a class="btn small dark" id="shareX" href="https://x.com/intent/post?text=${encodeURIComponent(full)}" target="_blank" rel="noopener">Xでポスト</a>
        <a class="btn small" id="shareLine" href="https://line.me/R/share?text=${encodeURIComponent(full)}" target="_blank" rel="noopener">LINEで送る</a>
        <button class="btn small" type="button" id="shareCopy">文章をコピー</button>
      </div>
    </div>
    </div>
    ${similarHTML(sc)}
    <div class="resbtns">
      <button class="btn" type="button" id="resRetry">別の選択でもう一度</button>
      <button class="btn honne-btn" type="button" id="resHonne">本音モードでもう一度</button>
      ${sc.gen || !DEBRIEF[sc.id] ? "" : `<button class="btn call-btn" type="button" id="resCall"><span class="c8-mini" aria-hidden="true">188</span>相談する練習</button>`}
      ${ex ? `<a class="btn primary" href="${ex.href}" id="resNext">${ex.label}</a>` : sc.gen ? `<a class="btn primary" href="#mix" id="resNext">もう1話：毎回ちがう話</a>` : `<a class="btn primary" href="#${next.id}" id="resNext">${cn && cn.s ? "コースの次へ" : "次へ"}：${esc(next.tag)}</a>`}
    </div>
    <button class="qback" type="button" id="resClose" style="justify-self:center">閉じて会話を見返す</button>
  </div>`;
  $("result").hidden = false;
  /* 結果のタブ：ふりかえり／まとめ／伝える・シェア（左右キーでも移動） */
  const tabs = [...$("resultSheet").querySelectorAll("[data-tab]")];
  const pick = (i, focus) => {
    tabs.forEach((b, k) => { b.setAttribute("aria-selected", String(k === i)); b.tabIndex = k === i ? 0 : -1; $("rpane-" + k).hidden = k !== i; });
    if (focus) tabs[i].focus();
    /* 新しいタブの中身が、タブのすぐ下から見えるように送る */
    const sh = $("resultSheet"), bar = sh.querySelector(".rtabs"), pane = $("rpane-" + i);
    const gap = pane.getBoundingClientRect().top - bar.getBoundingClientRect().bottom;
    if (gap < 0) sh.scrollTo({ top: sh.scrollTop + gap - 12, behavior: reduced ? "auto" : "smooth" });
  };
  tabs.forEach((b, k) => {
    b.tabIndex = k === 0 ? 0 : -1;
    b.onclick = () => pick(k);
    b.onkeydown = (e) => { if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); pick((k + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length, true); } };
  });
  $("shareCopy").onclick = async () => {
    try { await navigator.clipboard.writeText(full); toast("コピーしました"); }
    catch (e) { const ta = $("shareText"); ta.focus(); ta.select(); toast("選択しました。コピーしてください"); }
  };
  $("talkCopy").onclick = async () => {
    try { await navigator.clipboard.writeText(talk); toast("コピーしました"); }
    catch (e) { const r = document.createRange(); r.selectNodeContents($("talkMsg")); const sel = getSelection(); sel.removeAllRanges(); sel.addRange(r); toast("選択しました。コピーしてください"); }
  };
  $("resRetry").onclick = () => { closeResult(); openScenario(sc.id); };
  bindNote(sc);
  $("resHonne").onclick = () => { closeResult(); HONNE_NEXT = true; openScenario(sc.id); };
  if ($("resCall")) $("resCall").onclick = () => openCall(sc, n.end);
  $("resultSheet").querySelectorAll("[data-replay]").forEach((b) => (b.onclick = () => replayFrom(+b.dataset.replay)));
  $("resClose").onclick = () => closeResult();
  $("resNext").onclick = () => closeResult(true);
  $("resultSheet").querySelectorAll(".sim-card").forEach((a) => (a.onclick = () => closeResult(true)));
  $("resClose").focus({ preventScroll: true });
  drawCard(sc, n, rk, caught, met).then((src) => { const img = $("shareImg"); if (img && src) img.src = src; });
}
/* ===== 印刷用ワークシート：その話のあらすじ・流れ・サイン・問いを、A4の1枚に ===== */
function printWorksheet(sc) {
  if (!sc) return;
  const d = DEBRIEF[sc.id] || {};
  let el = $("printSheet");
  if (!el) { el = document.createElement("div"); el.id = "printSheet"; document.body.appendChild(el); }
  const signs = Object.values(sc.signs).filter((s) => s.cat !== "soudan");
  el.innerHTML = `<div class="ps">
    <header class="ps-h"><div><span class="ps-site">だまされ体験ラボ　ワークシート</span><h1>${esc(sc.title)}</h1><span class="ps-tag">${esc(sc.tag)}</span></div>
      <div class="ps-name">年　　組　　番<br>名前</div></header>
    <section><h2>1. どんな話？</h2><p>${esc(sc.intro)}</p></section>
    ${d.flow ? `<section><h2>2. よくある流れ</h2><ol class="ps-flow">${d.flow.map((f) => `<li>${esc(f)}</li>`).join("")}</ol></section>` : ""}
    <section><h2>3. かくれていたサイン　<small>体験して気づけたものに ✓</small></h2>
      <ul class="ps-signs">${signs.map((s) => `<li><span class="ps-box"></span><b>${esc(s.t)}</b><span>（${esc(CATS[s.cat].n)}）</span></li>`).join("")}</ul></section>
    ${d.ask ? `<section><h2>4. 考えてみよう</h2>${d.ask.map((q) => `<div class="ps-q"><p>${esc(q)}</p><div class="ps-lines"><i></i><i></i></div></div>`).join("")}</section>` : ""}
    <section><h2>5. 自分の言葉で、断りのひとことを書こう</h2>
      ${d.say ? `<p class="ps-ex">例：${d.say.map((s) => "「" + esc(s) + "」").join("　")}</p>` : ""}<div class="ps-lines"><i></i><i></i></div></section>
    <footer class="ps-f"><b>困ったら相談</b>　消費者ホットライン 188　／　警察相談専用電話 #9110（緊急時は110番）<span>${esc(PAGES_URL)}#${esc(sc.id)}</span></footer>
  </div>`;
  window.print();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest && e.target.closest("[data-print]");
  if (b) printWorksheet(byId(b.dataset.print));
});
function debriefHTML(sc) {
  const d = DEBRIEF[sc.id];
  return `<div class="debrief"><div class="side-h"><h2>このシナリオのまとめ</h2></div>
    <p class="db-point">${mascot("sm")}<b>${esc(d.point)}</b></p>
    <p class="db-real">${esc(d.real)}</p>
    ${d.flow ? `<div><span class="eyebrow">よくある流れ　どこでも止まれる</span><ol class="db-flow">${d.flow.map((l) => `<li>${esc(l)}</li>`).join("")}</ol></div>` : ""}
    ${d.say ? `<div><span class="eyebrow">そのまま使える、断りのひとこと</span><div class="db-say">${d.say.map((l) => `<span>${esc(l)}</span>`).join("")}</div></div>` : ""}
    ${d.after ? `<div class="db-after"><span class="eyebrow">もし被害にあったら、すぐやること</span><ol>${d.after.map((l) => `<li>${esc(l)}</li>`).join("")}</ol></div>` : ""}
    <div class="db-law"><span class="eyebrow">知っておきたいこと</span><ul>${d.law.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></div>
    <div class="db-ask"><span class="eyebrow">考えてみよう</span><ul>${d.ask.map((l) => `<li>${esc(l)}</li>`).join("")}</ul></div>
    <div class="db-print"><button class="btn small" type="button" data-print="${esc(sc.id)}">${svgI('<path d="M7 9V3h10v6M7 17H4v-7h16v7h-3M7 14h10v7H7z"/>')} 印刷用ワークシート</button><span>授業で配れる、A4の1枚にまとめます</span></div></div>`;
}
/* 分かれ道からやり直す：その選択の直前の状態にもどして、その場面から再生する */
/* 巻き戻しの演出：ビデオテープを巻きもどすように、画面がざらついて ◀◀ が出る */
function rewindFx(i) {
  const old = $("rwSheet"); if (old) old.remove();
  if (prefs.easy || reduced || factor() === 0) return;
  $("screen").insertAdjacentHTML("beforeend", `<div class="rw-sheet" id="rwSheet" aria-hidden="true"><span class="rw-ic">◀◀</span><b>分かれ道 ${i + 1} へ</b><span class="rw-ct"></span></div>`);
  const el = $("rwSheet"); setTimeout(() => { if (el.isConnected) el.remove(); }, 1300);
}
function replayFrom(i) {
  const h = S.hist[i];
  if (!h) return;
  closeResult(true);
  RUN++;
  const sc = S.sc;
  S = { sc, run: RUN, signs: Object.assign({}, h.signsBefore), order: {}, scene: null, clock: h.clock, lastFrom: null, skip: false, path: [], hist: S.hist.slice(0, i) };
  $("overlay").hidden = true;
  $("log").innerHTML = "";
  $("clock").textContent = S.clock;
  append(`<div class="chip"><i></i><span>分かれ道 ${i + 1} からやり直し</span></div>`);
  rewindFx(i);
  if (h.scene) setScene(h.scene);
  renderSide(); renderDots();
  playNode(h.node);
}
function closeResult(silent) {
  if ($("result").hidden) return;
  $("result").hidden = true;
  if (!silent) { const b = $("btn-result"); if (b) b.focus({ preventScroll: true }); }
}
$("result").addEventListener("click", (e) => { if (e.target === $("result")) closeResult(); });

async function drawCard(sc, n, rk, caught, total) {
  /* シェア用の画像：紺と金の落ち着いたデザイン。表示がライトでもダークでも同じ色で描く */
  try {
    if (document.fonts && document.fonts.load) {
      await Promise.all([document.fonts.load('900 44px "Zen Kaku Gothic New"'), document.fonts.load('700 26px "Zen Kaku Gothic New"')]).catch(() => {});
    }
    const W = 1200, H = 630, F = '"Zen Kaku Gothic New", sans-serif';
    const NAVY = "#1E3A5F", NAVY2 = "#0F2440", GOLD = "#C9A227", PAPER = "#FBF8F1", INK = "#1B2534", MUTED = "#5B6676";
    const END = { safe: ["#14805D", "被害なし"], partial: ["#A8851C", "ギリギリ"], bad: ["#B83A2E", "被害にあった"] }[n.end] || ["#1E3A5F", ""];
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const x = cv.getContext("2d");
    const rr = (X, Y, w, h, r) => { x.beginPath(); x.moveTo(X + r, Y); x.arcTo(X + w, Y, X + w, Y + h, r); x.arcTo(X + w, Y + h, X, Y + h, r); x.arcTo(X, Y + h, X, Y, r); x.arcTo(X, Y, X + w, Y, r); x.closePath(); };
    const wrap = (text, X, Y, maxW, lh, maxLines) => {
      let line = "", lines = [];
      for (const ch of text) { if (x.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; } else line += ch; }
      if (line) lines.push(line);
      if (lines.length > maxLines) { lines = lines.slice(0, maxLines); lines[maxLines - 1] = lines[maxLines - 1].slice(0, -1) + "…"; }
      lines.forEach((l, i) => x.fillText(l, X, Y + i * lh));
      return lines.length;
    };
    x.textBaseline = "top";
    /* 背景：紙の色＋左に紺の帯 */
    x.fillStyle = PAPER; x.fillRect(0, 0, W, H);
    const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, NAVY); g.addColorStop(1, NAVY2);
    x.fillStyle = g; x.fillRect(0, 0, 400, H);
    x.fillStyle = GOLD; x.fillRect(400, 0, 6, H);
    /* 左：サイト名・結末・判定・気づけたサイン */
    x.fillStyle = GOLD; x.font = `700 24px ${F}`; x.fillText("だまされ体験ラボ", 48, 52);
    x.fillStyle = "rgba(245,247,250,.7)"; x.font = `500 18px ${F}`; x.fillText("だまされる前に、気づく練習を。", 48, 86);
    rr(48, 150, 304, 64, 32); x.fillStyle = END[0]; x.fill();
    x.fillStyle = "#fff"; x.font = `900 30px ${F}`; x.textAlign = "center"; x.fillText(END[1], 200, 166); x.textAlign = "left";
    x.fillStyle = "rgba(245,247,250,.7)"; x.font = `700 20px ${F}`; x.fillText("判定", 48, 250);
    let fz = 44; x.font = `900 ${fz}px ${F}`;
    while (x.measureText(rk.r).width > 304 && fz > 24) { fz -= 2; x.font = `900 ${fz}px ${F}`; }
    x.fillStyle = "#F5F7FA"; x.fillText(rk.r, 48, 280);
    x.fillStyle = "rgba(245,247,250,.7)"; x.font = `700 20px ${F}`; x.fillText("気づけたサイン", 48, 372);
    x.fillStyle = GOLD; x.font = `900 64px ${F}`; x.fillText(`${caught}`, 48, 400);
    const cw = x.measureText(`${caught}`).width;
    x.fillStyle = "rgba(245,247,250,.8)"; x.font = `700 34px ${F}`; x.fillText(` / ${total}`, 48 + cw, 424);
    x.fillStyle = "rgba(245,247,250,.55)"; x.font = `500 18px ${F}`; x.fillText("azakeiten.github.io/damasare-lab", 48, 560);
    /* 右：話のタイトルと結末 */
    const L = 456, RW = W - L - 56;
    x.font = `700 20px ${F}`;
    const tagW = x.measureText(sc.tag).width + 32;
    rr(L, 56, tagW, 38, 19); x.fillStyle = "#E8EEF5"; x.fill();
    x.fillStyle = NAVY; x.fillText(sc.tag, L + 16, 64);
    x.fillStyle = INK; x.font = `900 40px ${F}`;
    const tl = wrap(sc.title, L, 120, RW, 56, 3);
    let y = 120 + tl * 56 + 18;
    x.fillStyle = MUTED; x.font = `700 24px ${F}`;
    y += wrap("結末：" + n.h, L, y, RW, 36, 2) * 36 + 24;
    /* 守りゲージ */
    const v = guardVals();
    x.fillStyle = MUTED; x.font = `700 18px ${F}`; x.fillText("守れたもの", L, Math.max(y, 400));
    const gy = Math.max(y, 400) + 34, gw = RW / 4;
    GUARD.forEach(([k, name], i) => {
      const gx = L + i * gw;
      x.fillStyle = INK; x.font = `700 20px ${F}`; x.fillText(name, gx, gy);
      const c = v[k] >= 3 ? "#14805D" : v[k] === 2 ? GOLD : "#B83A2E";
      for (let p = 0; p < 3; p++) { rr(gx + p * 30, gy + 34, 24, 14, 4); x.fillStyle = p < v[k] ? c : "#D9DEE5"; x.fill(); }
    });
    x.fillStyle = MUTED; x.font = `700 20px ${F}`; x.textAlign = "right";
    x.fillText("#だまされ体験ラボ", W - 56, H - 56);
    return cv.toDataURL("image/png");
  } catch (e) { return null; }
}

/* ===== 見抜きレベル（経験値） ===== */
const TITLES = [[1, "見習い"], [3, "気づき上手"], [5, "見抜き名人"], [8, "だまされ知らず"], [12, "見抜きマスター"], [16, "ラボの番人"], [21, "伝説の見抜き手"]];
function lvInfo() {
  const xp = store.get("dl3-xp", 0) || 0;
  const lv = Math.floor(Math.sqrt(xp / 40)) + 1;
  const cur = 40 * (lv - 1) ** 2, nxt = 40 * lv ** 2;
  const title = TITLES.filter(([l]) => lv >= l).pop()[1];
  return { xp, lv, title, pct: Math.round(((xp - cur) / (nxt - cur)) * 100), toNext: nxt - xp };
}
function addXP(n) {
  const before = lvInfo().lv;
  store.set("dl3-xp", (store.get("dl3-xp", 0) || 0) + n);
  const after = lvInfo();
  if (after.lv > before) setTimeout(() => toast(`レベルアップ！ Lv.${after.lv}「${after.title}」`), 600);
  renderLvPill();
  return n;
}
function renderLvPill() {
  const i = lvInfo();
  $("lvPill").innerHTML = `<b>Lv.${i.lv}</b><span class="lvbar"><i style="width:${i.pct}%"></i></span>`;
  $("lvPill").title = `見抜きレベル ${i.lv}「${i.title}」 次のレベルまで ${i.toNext} XP`;
}

/* ===== 見抜きチャレンジ：あやしい？ だいじょうぶ？ ===== */
let CH = null;
function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function chPools() {
  const bad = sqPool().map((p) => {
    const n = p.sc;
    return { bad: true, app: firstMsg(n).app, from: p.who || "知らない相手", type: firstMsg(n).type, text: p.text, cat: p.sign.cat, head: p.sign.t, why: p.sign.d, src: n.id };
  });
  const tpl = (window.DL.templates || []).map((t) => ({ ...t, bad: true, tpl: true }));
  const good = (window.DL.benign || []).map((b) => ({ ...b, bad: false }));
  return { bad, tpl, good };
}
function fillTpl(t, r) {
  const F = window.DL.fills || {};
  const pick = (k) => { const a = F[k] || [k]; return a[Math.floor(r() * a.length)]; };
  const sub = (s) => s.replace(/\{(\w+)\}/g, (_, k) => pick(k));
  return { ...t, from: sub(t.from), text: sub(t.text), head: CATS[t.cat] ? CATS[t.cat].n + "のサイン" : "あやしいサイン" };
}
function chDraw(r) {
  const P = CH.pools;
  const x = r();
  let it;
  if (x < 0.38) it = { ...P.good[Math.floor(r() * P.good.length)] };
  else if (x < 0.62) it = fillTpl(P.tpl[Math.floor(r() * P.tpl.length)], r);
  else it = { ...P.bad[Math.floor(r() * P.bad.length)] };
  const key = it.text;
  if (CH.used.has(key) && CH.used.size < 120) return chDraw(r);
  CH.used.add(key);
  return it;
}
function startChallenge(mode) {
  const today = new Date();
  const seed = mode === "daily" ? Number(`${today.getFullYear()}${today.getMonth() + 1}${today.getDate()}`) : Math.floor(Math.random() * 1e9);
  CH = { mode, r: rng(seed), pools: chPools(), used: new Set(), i: 0, score: 0, correct: 0, combo: 0, best: 0, lives: 3, total: mode === "endless" ? Infinity : 10, cur: null, answered: null, xp: 0 };
  CH.cur = mode === "pair" ? chDrawPair(CH.r) : chDraw(CH.r);
  renderChallenge();
}
/* どっちが安全？：ふつうの連絡と、あやしいメッセージを1通ずつ並べる */
function chDrawPair(r) {
  const P = CH.pools;
  let good = P.good[Math.floor(r() * P.good.length)];
  for (let k = 0; k < 20 && CH.used.has(good.text); k++) good = P.good[Math.floor(r() * P.good.length)];
  CH.used.add(good.text);
  const bad = r() < 0.5 ? fillTpl(P.tpl[Math.floor(r() * P.tpl.length)], r) : { ...P.bad[Math.floor(r() * P.bad.length)] };
  const pair = r() < 0.5 ? [{ ...good, bad: false }, bad] : [bad, { ...good, bad: false }];
  return { pair };
}
function chAnswerPair(idx) {
  const right = !CH.cur.pair[idx].bad;
  CH.answered = { idx, right };
  if (right) { CH.correct++; CH.combo++; CH.best = Math.max(CH.best, CH.combo); CH.score += 10; CH.xp += addXP(5); sfx("ok"); }
  else { CH.combo = 0; sfx("stop"); }
  renderChallenge();
}
function chAnswer(saysBad) {
  const it = CH.cur, right = saysBad === it.bad;
  CH.answered = { saysBad, right };
  if (right) { CH.combo++; CH.correct++; CH.best = Math.max(CH.best, CH.combo); const pts = 10 + Math.min(10, (CH.combo - 1) * 2); CH.score += pts; CH.xp += addXP(5); sfx("ok"); }
  else { CH.combo = 0; if (CH.mode === "endless") CH.lives--; sfx("stop"); }
  renderChallenge();
}
function chNext() {
  CH.i++;
  const over = CH.mode === "endless" ? CH.lives <= 0 : CH.i >= CH.total;
  if (over) { CH.over = true; chFinish(); }
  else { CH.cur = CH.mode === "pair" ? chDrawPair(CH.r) : chDraw(CH.r); CH.answered = null; }
  renderChallenge();
}
function chFinish() {
  if (CH.mode === "daily") {
    const d = store.get("dl3-daily", {}) || {};
    const k = dayKey(new Date());
    if (!d[k]) { d[k] = CH.correct; store.set("dl3-daily", d); CH.xp += addXP(30); CH.firstToday = true; }
  } else if (CH.mode === "pair") {
    const best = store.get("dl3-pair", 0) || 0;
    if (CH.correct > best) { store.set("dl3-pair", CH.correct); CH.newBest = true; }
  } else {
    const best = store.get("dl3-endless", 0) || 0;
    if (CH.score > best) { store.set("dl3-endless", CH.score); CH.newBest = true; }
  }
  markToday();
}
function chCard(it) {
  return `<div class="ch-msg"><div class="ch-from"><span class="nt-ic" style="--gh:210" aria-hidden="true">${SCENE_ICON[it.type] || SCENE_ICON.dm}</span><b>${esc(it.from)}</b><span>${esc(it.app)}</span></div>
    <p>${esc(it.text)}</p></div>`;
}
/* ===== ことばで返すトレーニング：あやしいメッセージに、自分の言葉で返信を書く ===== */
let RT = null;
function judgeReply(raw) {
  const t = raw.normalize("NFKC").toLowerCase();
  const safe = W_SAFE.filter((w) => t.includes(w)).length;
  const risk = W_RISK.filter((w) => t.includes(w)).length;
  const leak = /[0-9]{4,}|\S+@\S+/.test(t);
  const asking = W_ASK.test(t);
  const action = /相談|確認|確かめ|かけ直|公式|警察|188|9110|ブロック|通報|調べ/.test(t);
  const short = [...raw].length <= 25;
  if (leak) return { stars: 0, tone: "ng", h: "番号やアドレスが入っています", m: "練習でも、本物の番号やアドレスは書かないでね。実際のやり取りでは、相手に個人情報を渡さないのがいちばん大事です。" };
  if (risk > safe) return { stars: 0, tone: "ng", h: "相手の話に乗ってしまう返信かも", m: "「はい」「お願いします」「払います」など、引き受ける言葉が入っています。いったん止まって、断るか確かめる返信にしてみよう。" };
  if (safe > risk) {
    const stars = 1 + (short ? 1 : 0) + (action ? 1 : 0);
    const tips = [!short && "もう少し短くてもOK。理由をくわしく言わなくても断れます", !action && "「親に相談します」「公式で確かめます」のように、次にやることを足すとさらに強い"].filter(Boolean);
    return { stars, tone: "ok", h: stars === 3 ? "短く、はっきり、確かめる。満点の返し！" : "断る・確かめる返信になっています", m: tips.length ? tips.join("。") + "。" : "この返しなら、相手も引き下がるしかありません。" };
  }
  if (asking) return { stars: 1, tone: "mid", h: "聞き返すのは、いい作戦", m: "相手の答えに、あやしさが出ることがあります。でも、最後は「断る」か「確かめる」で終わらせよう。" };
  return { stars: 0, tone: "mid", h: "気持ちが伝わりにくいかも", m: "「やめておきます」「親に相談します」のように、断るのか、確かめるのかが分かる言葉を入れてみよう。" };
}
function savePhrase(text, from) {
  const t = maskTx(text.trim());
  if (!t) return false;
  const list = store.get("dl3-phrases", []) || [];
  if (list.some((x) => x.t === t)) return false;
  list.unshift({ t, from: from || "", at: Date.now() });
  store.set("dl3-phrases", list.slice(0, 60));
  return true;
}
function startReply() {
  const pool = shuffle(chPools().bad.filter((b) => DEBRIEF[b.src]));
  const items = [], seen = new Set();
  for (const b of pool) { if (items.length >= 5) break; if (!seen.has(b.src)) { seen.add(b.src); items.push(b); } }
  RT = { items, i: 0, res: null, stars: 0, xp: 0, last: "" };
  renderChallenge();
  setTimeout(() => { const f = $("rtIn"); if (f) f.focus({ preventScroll: true }); }, 30);
}
function renderReply(el, head) {
  if (RT.i >= RT.items.length) {
    const max = RT.items.length * 3;
    const best = Math.max(store.get("dl3-reply", 0) || 0, RT.stars);
    store.set("dl3-reply", best);
    el.innerHTML = head + `<div class="ch-board ch-end">${mascot("md")}<span class="eyebrow">ことばで返す　結果</span>
      <b class="ch-big">★ ${RT.stars} / ${max}</b>
      <p>${RT.stars >= max - 2 ? "自分の言葉で、しっかり断れています。" : RT.stars >= max / 2 ? "いい調子。短く、次にやることを入れると、もっと強い返しになります。" : "例の返しを参考に、短い「断りのひとこと」を自分の言葉にしてみよう。"}（自己ベスト ★${best}）</p>
      <p class="xpgain">見抜きポイント <b>+${RT.xp} XP</b></p>
      <div class="row-btns"><a class="btn small" href="#help" id="rtBook">ことば帳を見る</a>
        <button class="btn small primary" type="button" id="rtAgain">もう一度（問題が変わります）</button>
        <button class="btn small" type="button" id="rtMenu">チャレンジの最初へ</button></div></div>`;
    $("rtAgain").onclick = () => startReply();
    $("rtMenu").onclick = () => { RT = null; renderChallenge(); };
    $("rtBook").onclick = () => { RT = null; };
    return;
  }
  const it = RT.items[RT.i], r = RT.res, d = DEBRIEF[it.src] || {}, sc = byId(it.src);
  el.innerHTML = head + `<div class="ch-board rt-board">
    <div class="ch-top"><span>第 ${RT.i + 1} / ${RT.items.length} 問</span><span>★ <b>${RT.stars}</b></span><button class="linkbtn" type="button" id="rtQuit">やめる</button></div>
    ${chCard(it)}
    ${r ? `<div class="rt-mine"><span class="eyebrow">あなたの返信</span><p>${esc(maskTx(RT.last))}</p></div>
      <div class="rt-res rt-${r.tone}"><div class="rt-stars" aria-label="${r.stars}つ星">${[0, 1, 2].map((k) => `<i class="${k < r.stars ? "on" : ""}">★</i>`).join("")}</div>
        <b>${esc(r.h)}</b><p>${esc(r.m)}</p></div>
      <div class="rt-why"><span class="eyebrow">このメッセージのサイン</span><b>${esc(it.head || "")}</b><p>${esc(it.why || "")}</p></div>
      ${d.say ? `<div><span class="eyebrow">たとえば、こんな返し方</span><div class="db-say">${d.say.map((l) => `<span>${esc(l)}</span>`).join("")}</div></div>` : ""}
      <div class="row-btns">${r.tone === "ok" ? `<button class="btn small" type="button" id="rtSave">わたしのことば帳に保存</button>` : ""}
        ${sc ? `<a class="btn small" href="#${sc.id}">この話を体験する</a>` : ""}
        <button class="btn small primary" type="button" id="rtNext">${RT.i + 1 < RT.items.length ? "次のメッセージ" : "結果を見る"}</button></div>`
    : `<form class="rt-form" id="rtForm" autocomplete="off"><label for="rtIn" class="rt-q">あなたなら、どう返す？</label>
        <div class="freebar"><input id="rtIn" type="text" maxlength="80" enterkeyhint="send" placeholder="自分の言葉で返信を書く（例：親に相談してから決めます）">
          <button type="submit" aria-label="送信">${ICON_SEND}</button></div>
        <p class="rt-note">書いた返信は、この端末の中だけで判定します。本物の個人情報は書かないでね。</p></form>`}
  </div>`;
  $("rtQuit").onclick = () => { RT = null; renderChallenge(); };
  if (!r) {
    $("rtForm").onsubmit = (e) => {
      e.preventDefault();
      const v = $("rtIn").value.trim(); if (!v) return;
      RT.last = v; RT.res = judgeReply(v); RT.stars += RT.res.stars;
      if (RT.res.stars) { RT.xp += addXP(RT.res.stars * 2); }
      sfx(RT.res.tone === "ok" ? "ok" : "stop");
      renderChallenge();
      const n = $("rtNext"); if (n) n.focus({ preventScroll: true });
    };
  } else {
    if ($("rtSave")) $("rtSave").onclick = () => { const ok = savePhrase(RT.last, sc ? sc.tag : ""); $("rtSave").disabled = true; $("rtSave").textContent = ok ? "保存しました" : "保存ずみです"; };
    $("rtNext").onclick = () => { RT.i++; RT.res = null; RT.last = ""; renderChallenge(); setTimeout(() => { const f = $("rtIn"); if (f) f.focus({ preventScroll: true }); }, 30); };
  }
}
/* わたしの断りことば帳（相談先のページ） */
/* ===== 家族といっしょに使う（相談先ページ） ===== */
/* ===== だましが届く時間：全シナリオの「はじまりの時刻」を、24時間の時計にならべる ===== */
let CK_H = null;
const CK_BANDS = [
  [5, 10, "朝", "出かける前のあわただしい時間。「今すぐ」と言われると、確かめる時間がないまま動いてしまいます。"],
  [11, 14, "昼", "昼休みのすきま時間。短い時間で返事をしようとして、文面をよく読まずにリンクを押しがちです。"],
  [15, 18, "夕方", "学校や仕事の帰り道。駅前の声かけや、帰宅を待ちかまえた訪問・電話が多い時間です。"],
  [19, 23, "夜", "疲れて、ひとりになる時間。だれにも相談できないまま、DMや電話で話が進みやすくなります。"],
  [0, 4, "深夜", "眠くて判断がにぶる時間。深夜のメッセージには、朝になってから返事をしよう。"]
];
const ckBand = (h) => CK_BANDS.find(([a, b]) => h >= a && h <= b);
function ckData() {
  const by = Array.from({ length: 24 }, () => []);
  SCENARIOS.forEach((sc) => { const m = /^(\d{1,2}):\d{2}$/.exec(sc.clock || ""); if (m && +m[1] < 24) by[+m[1]].push(sc); });
  return by;
}
function clockHTML() {
  const by = ckData(), cnt = by.map((a) => a.length), max = Math.max(1, ...cnt), all = cnt.reduce((a, b) => a + b, 0);
  const top = cnt.indexOf(Math.max(...cnt));
  const h = CK_H == null ? top : CK_H;
  const night = [19, 20, 21, 22, 23].reduce((a, k) => a + cnt[k], 0);
  const C = 160, R0 = 56, L = 82;
  const pt = (k, r) => { const a = (k / 24) * Math.PI * 2 - Math.PI / 2; return [(C + Math.cos(a) * r).toFixed(1), (C + Math.sin(a) * r).toFixed(1)]; };
  const arc = (a0, a1, r) => { const [x0, y0] = pt(a0, r), [x1, y1] = pt(a1, r); return `M${x0} ${y0}A${r} ${r} 0 ${a1 - a0 > 12 ? 1 : 0} 1 ${x1} ${y1}`; };
  const bars = cnt.map((n, k) => {
    const [x0, y0] = pt(k + 0.5, R0), [x1, y1] = pt(k + 0.5, R0 + 4 + (n / max) * L);
    const [hx, hy] = pt(k + 0.5, R0 + L / 2 + 6);
    return `<g class="ck-b${k === h ? " on" : ""}${k === top ? " top" : ""}" role="button" tabindex="0" data-hr="${k}" aria-label="${k}時台：${n}本" aria-pressed="${k === h}">
      <line class="ck-hit" x1="${pt(k + 0.5, R0)[0]}" y1="${pt(k + 0.5, R0)[1]}" x2="${pt(k + 0.5, R0 + L + 6)[0]}" y2="${pt(k + 0.5, R0 + L + 6)[1]}"/>
      <line class="ck-bar" x1="${x0}" y1="${y0}" x2="${x1}" y2="${y1}"/><title>${k}時台 ${n}本</title></g>`;
  }).join("");
  const labels = [0, 3, 6, 9, 12, 15, 18, 21].map((k) => { const [x, y] = pt(k, R0 + L + 18); return `<text class="ck-lab" x="${x}" y="${y}">${k}</text>`; }).join("");
  const band = ckBand(h) || CK_BANDS[3];
  const list = by[h];
  return `<section class="sec ck-sec" id="clock24" aria-label="だましが届く時間">
    <div class="sec-h"><h2>だましが届く時間</h2><p>${all}本の話の「はじまりの時刻」を、24時間の時計にならべました。いちばん多いのは<b>${top}時台</b>。夜の19〜23時に、全体の${Math.round((night / all) * 100)}%が集まっています。</p></div>
    <div class="ck-wrap">
      <svg class="ck-svg" viewBox="0 0 320 320" role="group" aria-label="24時間の時計。時間をえらぶと、その時間に始まる話が出ます">
        <path class="ck-night" d="${arc(18, 24, R0 + L / 2 + 4)}"/><path class="ck-night" d="${arc(0, 6, R0 + L / 2 + 4)}"/>
        <circle class="ck-face" cx="${C}" cy="${C}" r="${R0 - 6}"/>
        ${bars}${labels}
        <text class="ck-ch" x="${C}" y="${C - 6}">${h}<tspan class="ck-chs">時台</tspan></text>
        <text class="ck-cn" x="${C}" y="${C + 22}">${list.length}本</text>
      </svg>
      <div class="ck-side" aria-live="polite">
        <span class="ck-band"><i>${esc(band[2])}</i>${band[0]}〜${band[1]}時</span>
        <p class="ck-tip">${esc(band[3])}</p>
        <div class="ck-list">${list.length ? list.slice(0, 10).map((sc) => `<a class="ck-item" href="#${sc.id}"><span class="ck-t">${esc(sc.clock)}</span><span>${esc(sc.tag)}</span></a>`).join("") + (list.length > 10 ? `<span class="ck-more">ほか ${list.length - 10}本</span>` : "") : `<span class="ck-more">この時間に始まる話は、まだありません。</span>`}</div>
        <div class="ck-step" role="group" aria-label="時間をかえる"><button class="btn small" type="button" data-hr="${(h + 23) % 24}" aria-label="1時間前">← ${(h + 23) % 24}時</button><button class="btn small" type="button" data-hr="${(h + 1) % 24}" aria-label="1時間あと">${(h + 1) % 24}時 →</button></div>
      </div>
    </div></section>`;
}
function bindClock() {
  const sec = $("clock24"); if (!sec) return;
  const go = (k, focus) => {
    CK_H = k; const t = document.createElement("div"); t.innerHTML = clockHTML(); sec.replaceWith(t.firstElementChild); bindClock();
    if (focus) { const g = document.querySelector(`#clock24 .ck-b[data-hr="${k}"]`); if (g) g.focus(); }
  };
  sec.querySelectorAll("[data-hr]").forEach((el) => {
    el.addEventListener("click", () => go(+el.dataset.hr, el.matches(".ck-b")));
    if (el.matches(".ck-b")) el.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); go(+el.dataset.hr, true); }
      else if (e.key === "ArrowRight" || e.key === "ArrowDown") { e.preventDefault(); go((+el.dataset.hr + 1) % 24, true); }
      else if (e.key === "ArrowLeft" || e.key === "ArrowUp") { e.preventDefault(); go((+el.dataset.hr + 23) % 24, true); }
    });
  });
}
/* ===== だましの決まり文句ランキング：全シナリオの相手のセリフから、よく使われる言葉を数える ===== */
const KIMARI = [
  [/今日だけ|今日中|本日中|今夜だけ|今すぐ|いますぐ/, "今日だけ・今すぐ", "考える時間をなくして、その場で決めさせる言葉"],
  [/あなただけ|あなたにだけ|きみにだけ|おまえにだけ|特別に|特待生/, "あなただけ・特別に", "特別あつかいして、うれしい気持ちにさせる言葉"],
  [/必ず(もうか|当た|増え|デビュー|取り返|返す|合格|通|戻|稼げ)|絶対(に)?(もうか|当た|増え|安全|大丈夫|損)|ぜったい(もうか|当た)|(元本|全額|合格|単位|収入|当選)保証|保証します/, "必ず・絶対・保証", "リスクがないように思わせる言葉"],
  [/だれにも言わ|誰にも言わ|内緒|ないしょ|ふたりだけの秘密|には言わないで|言わないでね|話さないほうがいい|親には(言わ|内緒|話さ)/, "だれにも言わないで", "まわりに相談させないための言葉"],
  [/取り返せ|元が取れ|回収でき/, "すぐ取り返せる", "先に払わせるための言葉"],
  [/無料|タダ|ゼロ円|(?<![0-9０-９,，])[0０]円/, "無料・ゼロ円", "入口のハードルを下げる言葉"],
  [/残り[0-9０-９]+(名|席|個|枠|口|人|セット)|あと[0-9０-９]+(名|席|個|口|人|セット)|残りわずか|枠が(埋|なく|残り)|早い者勝ち|ほかにも(希望|欲しい)/, "残りわずか", "あせらせて、比べさせない言葉"],
  [/みなさん.{0,8}(買われ|始め|やって|入って|受けて|使って|提出|申し込|手続き|付けて|そうして)|みんな.{0,6}(やって|稼いで|もうか|入って|払って|そうして|使って|増やし|倍)/, "みんなやっている", "自分だけ取り残されると思わせる言葉"],
  [/手数料|登録料|保証料|参加費|入会金|着手金/, "手数料・登録料", "お金を払わせる口実"],
  [/大丈夫|だいじょうぶ|ご安心/, "大丈夫・ご安心ください", "不安を打ち消して、確かめさせない言葉"]
];
function kimariHTML() {
  const rows = KIMARI.map(([re, label, note]) => {
    const hits = [];
    SCENARIOS.forEach((sc) => {
      let ex = null;
      Object.values(sc.nodes).some((n) => (n.log || []).some((l) => {
        if (l[0] !== "them") return false;
        const c = sc.cast[l[2] || (n.scene && n.scene.who)] || {};
        if (ALLY_RE.test((c.n || "") + (c.r || ""))) return false;
        if (re.test(l[1])) { ex = l[1]; return true; }
        return false;
      }));
      if (ex) hits.push({ sc, ex });
    });
    return { label, note, hits };
  }).sort((a, b) => b.hits.length - a.hits.length);
  const max = Math.max(1, ...rows.map((r) => r.hits.length));
  return `<section class="sec kimari" aria-label="だましの決まり文句ランキング">
    <div class="sec-h"><h2>だましの決まり文句ランキング</h2><p>${SCENARIOS.length}本の話で、相手が使ってきた言葉を数えました。この言葉が出たら、いったん止まろう。</p></div>
    <ol class="km-list">${rows.map((r, i) => {
      const ex = r.hits[(i * 7) % Math.max(1, r.hits.length)];
      return `<li style="--d:${i}"><span class="km-rank">${i + 1}</span>
        <div class="km-body"><div class="km-top"><b>「${esc(r.label)}」</b><span class="km-n">${r.hits.length}本</span></div>
          <span class="km-bar" aria-hidden="true"><i style="width:${Math.round((r.hits.length / max) * 100)}%"></i></span>
          <span class="km-note">${esc(r.note)}</span>
          ${ex ? `<a class="km-ex" href="#${ex.sc.id}">「${esc([...ex.ex].slice(0, 44).join(""))}${[...ex.ex].length > 44 ? "…" : ""}」<small>— ${esc(ex.sc.tag)}</small></a>` : ""}</div></li>`;
    }).join("")}</ol></section>`;
}
function familyHTML() {
  const c = COURSES.find((x) => x.id === "kazoku");
  const list = c ? courseOf(c) : [];
  const nx = list.find((s) => !cleared(s.id)) || list[0];
  return `<section class="sec family" aria-label="家族といっしょに使う">
    <div class="sec-h"><h2>家族といっしょに使う</h2><p>おじいちゃん・おばあちゃんや親といっしょに体験すると、家族みんなの守りになります。</p></div>
    <div class="fam-grid">
      <div class="fam-card"><span class="fam-n">1</span><b>「やさしい表示」と「読み上げ」</b><span>文字と選択肢が大きくなり、えらぶだけで進めるようになります。読み上げをオンにすると、相手のメッセージを声で読みます。</span>
        <div class="row-btns"><button class="btn small" type="button" data-easybtn>やさしい表示：オフ</button><button class="btn small" type="button" data-voicebtn>読み上げ：オフ</button></div></div>
      <div class="fam-card"><span class="fam-n">2</span><b>「家族を守る編」を一緒に</b><span>家族を名のる電話、訪問の業者、役所やカード会社を名のる連絡など、${list.length}本の話をまとめました。</span>
        ${nx ? `<a class="btn small primary" href="#${nx.id}" data-course="kazoku">一緒にはじめる：${esc(nx.tag)}</a>` : ""}</div>
      <div class="fam-card"><span class="fam-n">3</span><b>家族の「合言葉」を決める</b><span>電話やメッセージでお金の話が出たら、合言葉を聞く。いつもの番号にかけ直す。家族で決めておくと安心です。</span></div>
    </div>
  </section>`;
}
/* ===== 届いたメッセージをチェック：貼りつけた文から、サインの言葉を見つけて色をつける（端末の中だけで判定） ===== */
const CHECK_PAT = {
  tsuuchi: /https?:\/\/\S+|[a-z0-9-]+\.(top|xyz|icu|cn|shop|online|site)\b|【重要】|【緊急】|【最終(通知|警告)】|不正(な)?(ログイン|利用|アクセス)|アカウント(が|を)?(停止|凍結|ロック|制限)|未納|不在(のため|連絡)?|お荷物|配達(できません|予定)|当選(しました|されました)|下記(の)?(URL|リンク)|こちらから(ご)?(確認|手続き|ログイン)|(スマホ|携帯)が(壊れ|こわれ)|(新しい)?(アカウント|番号)(に|を)(変え|かえ|新しく)/gi,
  isogi: /今日なら|今日だけ|今日の(契約|うち)|今日決め|本日中|至急|今すぐ|すぐに|期限(が|は|内)|\d+時間以内|残り\d+|あと\d+(名|人|枠|日)|締め?切り|お急ぎ|早い者勝ち|(停止|削除|差し押さえ)(され|し)ます/g,
  umai: /1日d+分|作業だけ|スマホだけで|無料|タダで|当選|プレゼント|高収入|月\d+万|日給\d+|日払い|かんたん|簡単|稼げ|もうか|儲か|元本保証|必ず(もうか|儲か|当た|増え)|絶対(に)?(もうか|儲か|損)|副業|在宅で|半額|キャッシュバック|特別価格|割引|特別に|おゆずり/g,
  kane: /振り?込|送金|電子マネー|ギフト(カード|コード|券)|手数料|登録料|保証金|前払い|先払い|PayPay|ペイペイ|コンビニで|ATM|暗号資産|仮想通貨|ビットコイン|立て替え|代引き|(カード|コード)の番号を(送|教え)/g,
  kojin: /パスワード|暗証番号|認証コード|確認コード|ログインID|カード番号|セキュリティコード|有効期限|口座番号|マイナンバー|身分証|免許証|本人確認|生年月日/g,
  himitsu: /内緒|ないしょ|秘密|だれにも|誰にも|(言わ|話さ)ないで|LINEで|ラインで|DMで|別のアプリ|テレグラム|Telegram/gi,
  jouken: /定期(購入|コース)|自動更新|解約(できません|は|料)|月額|週額|初回(のみ|限定)?|お試し|分割|ローン|リボ/g,
  kankei: /大変なことに|危ない(です|ですよ)|事故が起き|さみしい|寂しい|会いたい|信じて|わかってあげ|あなただけ|あなたにだけ|選ばれた|ご縁|特別な(あなた|方)/g
};
const CHECK_EX = [
  "【重要】お客様のアカウントで不正なログインが確認されました。24時間以内に下記URLからパスワードを再設定しない場合、アカウントは停止されます。 https://xxxx-account.top/",
  "はじめまして！スマホで1日5分の作業だけで月20万円になってます。くわしくはLINEで教えますね。最初に登録料3,000円だけかかります",
  "お母さんだよ。スマホが壊れて新しくしたの。コンビニで電子マネーを5万円分買って、カードの番号を送ってくれる？ お父さんには内緒にしてね"
];
function checkMsg(text) {
  const hits = [];
  Object.entries(CHECK_PAT).forEach(([cat, re]) => { re.lastIndex = 0; let m; while ((m = re.exec(text))) { if (!m[0]) { re.lastIndex++; continue; } hits.push({ s: m.index, e: m.index + m[0].length, cat, t: m[0] }); } });
  hits.sort((a, b) => a.s - b.s || b.e - a.e);
  const keep = []; let end = -1;
  hits.forEach((h) => { if (h.s >= end) { keep.push(h); end = h.e; } });
  let html = "", p = 0;
  keep.forEach((h) => { html += esc(text.slice(p, h.s)) + `<mark class="ck-m ck-${h.cat}" title="${esc(CATS[h.cat].n)}">${esc(h.t)}</mark>`; p = h.e; });
  html += esc(text.slice(p));
  const cats = [...new Set(keep.map((h) => h.cat))];
  return { html, cats, keep };
}
/* ===== 立ち止まりフローチャート：いま来ている話を、6つの質問で点検する ===== */
const FLOW_Q = [
  { c: "kane",    q: "お金・電子マネー・ポイントを払う、送る話が出ている？", y: "お金の話が出た" },
  { c: "isogi",   q: "「今日だけ」「今すぐ」「期限まで」と急かされている？", y: "急かされている" },
  { c: "himitsu", q: "「だれにも言わないで」「別のアプリで」と言われた？", y: "秘密・場所を移す" },
  { c: "kojin",   q: "名前・住所・写真・パスワード・番号を聞かれた？", y: "個人情報を聞かれた" },
  { c: "umai",    q: "「必ずもうかる」「無料」「あなただけ」など、話がうますぎる？", y: "うますぎる話" },
  { c: "check",   q: "相手が本物か、公式のサイトや窓口で、自分で確かめた？", y: "自分で確かめた", inv: true }
];
let FL = [];
function flowVerdict() {
  const yes = FL.filter((a, i) => !FLOW_Q[i].inv && a).length, checked = FL[5] === true;
  const risk = yes + (checked ? 0 : 1);
  if (risk >= 3) return { k: "stop", h: "いったん止まろう", d: "あやしいサインがいくつも重なっています。返事も支払いもしないで、家族やまわりの大人に、画面を見せて相談しよう。", act: ["返事・支払い・入力をしない", "画面を保存する", "家族や先生に見せる", "188か#9110に相談"] };
  if (risk >= 1) return { k: "check", h: "確かめてから動こう", d: "気になるサインがあります。相手のことを、公式のサイトや窓口で自分で確かめるまで、決めないでおこう。", act: ["公式サイトを自分で検索する", "家族に一言話す", "その場で決めない"] };
  return { k: "ok", h: "いまのところ、大きなサインはなし", d: "それでも、話が変わったら、もう一度この質問をしてみよう。「お金」「急かす」が出てきたら、そこで止まる。", act: ["話が変わったら、もう一度点検", "迷ったら家族に一言"] };
}
function flowHTML() {
  const i = FL.length, done = i >= FLOW_Q.length;
  const steps = FLOW_Q.map((s, k) => {
    const a = FL[k], st = k < i ? (s.inv ? (a ? "good" : "warn") : (a ? "warn" : "good")) : k === i ? "now" : "todo";
    return `<li class="fl-step ${st}"><span class="fl-dot" aria-hidden="true">${k < i ? (st === "warn" ? "!" : "✓") : k + 1}</span>
      <div class="fl-body"><p class="fl-q">${esc(s.q)}</p>
      ${k < i ? `<span class="fl-a">${a ? "はい" : "いいえ"}${st === "warn" ? `<em>${esc(s.inv ? "まだ確かめていない" : s.y)}</em>` : ""}</span>` : k === i ? `<div class="fl-btns"><button class="btn small" type="button" data-fl="1">はい</button><button class="btn small" type="button" data-fl="0">いいえ</button></div>` : ""}</div></li>`;
  }).join("");
  let res = "";
  if (done) {
    const v = flowVerdict(), cats = FLOW_Q.filter((s, k) => !s.inv && FL[k]).map((s) => s.c);
    const recs = cats.length ? SCENARIOS.filter((sc) => !sc.gen).map((sc) => { const cs = new Set(Object.values(sc.signs).map((x) => x.cat)); return { sc, n: cats.filter((c) => cs.has(c)).length + Math.random() * 0.5 }; }).sort((a, b) => b.n - a.n).slice(0, 3) : [];
    res = `<div class="fl-res ${v.k}" role="status"><span class="fl-badge">${v.k === "stop" ? "STOP" : v.k === "check" ? "CHECK" : "OK"}</span><b>${esc(v.h)}</b><p>${esc(v.d)}</p>
      <ol class="fl-act">${v.act.map((a) => `<li>${esc(a)}</li>`).join("")}</ol>
      ${recs.length ? `<div class="fl-recs"><span>このサインが出てくる話で、練習しておこう</span>${recs.map(({ sc }) => `<a href="#${sc.id}">${esc(sc.tag)}</a>`).join("")}</div>` : ""}
      <div class="row-btns"><button class="btn small" type="button" id="flReset">はじめから</button>${v.k !== "ok" ? `<a class="btn small primary" href="tel:188">188に電話する</a>` : ""}</div></div>`;
  }
  return `<section class="sec fl-sec" id="flow" aria-label="立ち止まりフローチャート"><div class="sec-h"><h2>立ち止まりフローチャート</h2><p>いま来ているメッセージや電話、お誘い。6つの質問に「はい・いいえ」で答えると、止まるべきかがわかります。</p></div>
    <div class="fl-box"><ol class="fl-steps">${steps}</ol>${res}</div></section>`;
}
function bindFlow() {
  const sec = $("flow"); if (!sec) return;
  const re = (focusSel) => { const t = document.createElement("div"); t.innerHTML = flowHTML(); $("flow").replaceWith(t.firstElementChild); bindFlow(); const f = document.querySelector(focusSel); if (f) f.focus({ preventScroll: true }); };
  sec.querySelectorAll("[data-fl]").forEach((b) => (b.onclick = () => { FL.push(b.dataset.fl === "1"); if (FL.length >= FLOW_Q.length) { store.set("dl3-flowed", true); setTimeout(checkAch, 600); } re(FL.length >= FLOW_Q.length ? "#flReset" : "#flow [data-fl]"); }));
  if ($("flReset")) $("flReset").onclick = () => { FL = []; re("#flow [data-fl]"); };
}
function checkerHTML() {
  return `<section class="sec checker" id="checker" aria-label="届いたメッセージをチェック">
    <div class="sec-h"><h2>届いたメッセージをチェック</h2><p>あやしいと思ったメッセージを貼りつけると、サインになりやすい言葉に色をつけます。判定はこの端末の中だけで行い、どこにも送りません。</p></div>
    <div class="ck-box">
      <label class="sr" for="ckIn">チェックするメッセージ</label>
      <textarea id="ckIn" rows="5" maxlength="1200" placeholder="ここにメッセージを貼りつける（名前や番号など、本物の個人情報は消してからにしよう）"></textarea>
      <div class="ck-row"><span class="ck-ex-h">例で試す：</span>${CHECK_EX.map((_, i) => `<button class="chipbtn sm" type="button" data-ckex="${i}">例${i + 1}</button>`).join("")}
        <button class="btn small primary" type="button" id="ckGo">チェックする</button></div>
      <div id="ckOut" aria-live="polite"></div>
    </div></section>`;
}
function renderCheck() {
  const v = $("ckIn").value.trim(), out = $("ckOut");
  if (v && !store.get("dl3-checked", false)) { store.set("dl3-checked", true); setTimeout(checkAch, 800); }
  if (!v) { out.innerHTML = ""; return; }
  const r = checkMsg(v), n = r.cats.length;
  const lv = n === 0 ? ["ck-l0", "目立つサインは見つかりませんでした", "それでも安心とはかぎりません。知らない相手からのお金や個人情報の話には、いつも注意しよう。"]
    : n === 1 ? ["ck-l1", "注意：サインが1種類あります", "これだけで詐欺とは言えませんが、相手が本物か、公式の方法で確かめてから動こう。"]
    : n <= 3 ? ["ck-l2", `あやしい：サインが${n}種類あります`, "いくつかのサインが重なっています。リンクを押したり、返信したりする前に、家族や188に相談しよう。"]
    : ["ck-l3", `とてもあやしい：サインが${n}種類あります`, "詐欺によく見られる組み合わせです。返信・入金・入力はせず、すぐに家族や188・#9110に相談しよう。"];
  const score = (s) => Object.values(s.signs).filter((g) => r.cats.includes(g.cat)).length;
  const recs = SCENARIOS.map((s) => ({ s, k: score(s) })).filter((x) => x.k).sort((a, b) => b.k - a.k || (played(a.s) - played(b.s))).slice(0, 3);
  out.innerHTML = `<div class="ck-res ${lv[0]}">
      <div class="ck-meter" aria-hidden="true">${[0, 1, 2, 3].map((k) => `<i class="${k < (n >= 4 ? 4 : n === 0 ? 0 : n <= 1 ? 1 : n <= 3 ? 3 : 4) ? "on" : ""}"></i>`).join("")}</div>
      <b>${esc(lv[1])}</b><p>${esc(lv[2])}</p></div>
    <div class="ck-text">${r.html}</div>
    ${n ? `<ul class="ck-cats">${r.cats.map((c) => `<li><span class="ck-dot ck-${c}" aria-hidden="true"></span><div><b>${CATS[c].ic} ${esc(CATS[c].n)}</b><span>「${esc(r.keep.filter((h) => h.cat === c).map((h) => h.t).slice(0, 3).join("」「"))}」</span><p>${esc(CATS[c].d)}</p></div></li>`).join("")}</ul>` : ""}
    ${recs.length ? `<div class="ck-recs"><span class="eyebrow">似たサインが出てくる話</span>${recs.map((x) => `<a class="ck-rec" href="#${x.s.id}"><span class="gtag" style="--gh:${GENRES[x.s.genre].h}">${esc(x.s.tag)}</span><b>${esc(x.s.title)}</b></a>`).join("")}</div>` : ""}
    <p class="ck-note">${mascot("sm")}<span>この判定は、言葉の目安です。サインがなくても詐欺のことも、あっても本物の連絡のこともあります。迷ったら、消費者ホットライン188へ。</span></p>`;
}
function bindChecker() {
  if (!$("ckIn")) return;
  $("ckGo").onclick = renderCheck;
  document.querySelectorAll("[data-ckex]").forEach((b) => (b.onclick = () => { $("ckIn").value = CHECK_EX[+b.dataset.ckex]; renderCheck(); }));
  $("ckIn").onkeydown = (e) => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) renderCheck(); };
  if (window.__gotoChecker) { window.__gotoChecker = false; setTimeout(() => $("checker").scrollIntoView({ block: "start" }), 50); }
}
/* ===== わが家の守りの約束カード：家族で約束をえらび、画像にして残す ===== */
const PLEDGES = [
  ["お金の話が出たら、いったん電話を切って家族に相談する", "電話"],
  ["家族を名のる電話には、いつもの番号にかけ直す", "電話"],
  ["家の電話は、ふだんから留守番電話にしておく", "電話"],
  ["キャッシュカードと暗証番号は、だれにも渡さない・教えない", "お金"],
  ["「電子マネーで払って」と言われたら、詐欺と考える", "お金"],
  ["SMSやメールのリンクは押さず、公式アプリで確かめる", "スマホ"],
  ["「だれにも言わないで」と言われたら、すぐ家族に話す", "気持ち"],
  ["訪問の業者は、ドアを開ける前にインターホンで確かめる", "訪問"],
  ["その場で契約しない。書面をもらって、家族と読む", "契約"],
  ["だまされても責めない。早く話してくれたら「ありがとう」", "気持ち"]
];
function pledgeState() {
  const s = store.get("dl3-pledge", null) || {};
  return { name: s.name || "", who: s.who || "", picks: Array.isArray(s.picks) ? s.picks : [0, 1, 3, 4, 6, 9] };
}
function pledgeHTML() {
  const s = pledgeState();
  return `<section class="sec pledge" id="pledge" aria-label="わが家の守りの約束カード">
    <div class="sec-h"><h2>わが家の守りの約束カード</h2><p>家族で話し合って、守りの約束を6つまでえらぼう。カードにして保存すれば、冷蔵庫や電話のそばにはっておけます。</p></div>
    <div class="pl-wrap">
      <div class="pl-form">
        <label class="pl-field"><span>家の呼び名（例：山田家、うちの家族）</span><input id="plName" type="text" maxlength="12" value="${esc(s.name)}" placeholder="うちの家族"></label>
        <label class="pl-field"><span>迷ったときに、まず連絡する人</span><input id="plWho" type="text" maxlength="14" value="${esc(s.who)}" placeholder="例：お母さん、となりのおばさん"></label>
        <fieldset class="pl-list"><legend>約束をえらぶ <b id="plCount">${s.picks.length}</b> / 6</legend>
          ${PLEDGES.map(([t, tag], i) => `<label class="pl-item"><input type="checkbox" data-pl="${i}" ${s.picks.includes(i) ? "checked" : ""}><span class="pl-tag">${esc(tag)}</span><span>${esc(t)}</span></label>`).join("")}
        </fieldset>
        <p class="pl-note">${mascot("sm")}<span>家族の「合言葉」は、カードには書かずに、家族の中だけで覚えておこう。入力した内容は、この端末の中だけに保存されます。</span></p>
      </div>
      <div class="pl-preview"><canvas id="plCv" width="1080" height="1350" aria-label="約束カードのプレビュー"></canvas>
        <div class="row-btns"><button class="btn small primary" type="button" id="plSave">画像を保存</button><button class="btn small" type="button" id="plPrint">印刷する</button></div></div>
    </div></section>`;
}
function drawPledge() {
  const cv = $("plCv"); if (!cv) return;
  const s = pledgeState(), x = cv.getContext("2d"), W = 1080, H = 1350;
  const NAVY = "#14243A", NAVY2 = "#0B1522", GOLD = "#C9A227", GOLD2 = "#D6B97F", F = '"Zen Kaku Gothic New", "Yu Gothic", sans-serif', M = '"Shippori Mincho", "Yu Mincho", serif';
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, NAVY); g.addColorStop(1, NAVY2);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = GOLD; x.lineWidth = 4; x.strokeRect(36, 36, W - 72, H - 72);
  x.lineWidth = 1.5; x.strokeRect(50, 50, W - 100, H - 100);
  x.textBaseline = "top"; x.textAlign = "center";
  x.fillStyle = GOLD2; x.font = `700 28px ${F}`; x.fillText("FAMILY PLEDGE", W / 2, 100);
  const name = (s.name || "うちの家族").trim();
  let fz = 76; x.font = `800 ${fz}px ${M}`;
  const title = `${name}の 守りの約束`;
  while (x.measureText(title).width > W - 200 && fz > 44) { fz -= 4; x.font = `800 ${fz}px ${M}`; }
  x.fillStyle = "#F5F7FA"; x.fillText(title, W / 2, 148);
  x.fillStyle = GOLD; x.fillRect(W / 2 - 60, 160 + fz + 14, 120, 4);
  x.textAlign = "left";
  const wrap = (t, X, Y, w, lh) => { let line = "", y = Y; for (const ch of t) { if (x.measureText(line + ch).width > w) { x.fillText(line, X, y); line = ch; y += lh; } else line += ch; } if (line) x.fillText(line, X, y); return y + lh; };
  const picks = s.picks.slice(0, 6), by = H - 260;
  const big = picks.length <= 4, fs = big ? 38 : 34, lh = big ? 52 : 46, gap = big ? 40 : 24;
  let y = 290;
  picks.forEach((i, k) => {
    x.fillStyle = GOLD; x.beginPath(); x.arc(150, y + 26, 28, 0, Math.PI * 2); x.fill();
    x.fillStyle = NAVY; x.font = `900 30px ${F}`; x.textAlign = "center"; x.fillText(String(k + 1), 150, y + 10); x.textAlign = "left";
    x.fillStyle = "#F5F7FA"; x.font = `700 ${fs}px ${F}`;
    y = wrap(PLEDGES[i][0], 205, y + 6, W - 205 - 130, lh) + gap - 6;
  });
  if (!picks.length) { x.fillStyle = "rgba(245,247,250,.6)"; x.font = `700 34px ${F}`; x.fillText("約束をえらんでください", 150, y); }
  x.fillStyle = "rgba(255,255,255,.07)"; x.fillRect(100, by, W - 200, 150);
  x.fillStyle = GOLD2; x.font = `700 26px ${F}`; x.fillText("迷ったら、まず", 140, by + 26);
  const wt = `${(s.who || "家族").trim()}に連絡`; let wf = 40; x.font = `900 ${wf}px ${F}`;
  while (x.measureText(wt).width > 440 && wf > 22) { wf -= 2; x.font = `900 ${wf}px ${F}`; }
  x.fillStyle = "#F5F7FA"; x.fillText(wt, 140, by + 64);
  x.textAlign = "right"; x.fillStyle = GOLD2; x.font = `700 24px ${F}`; x.fillText("消費者ホットライン", W - 140, by + 26);
  x.fillStyle = "#F5F7FA"; x.font = `900 48px ${F}`; x.fillText("188　#9110", W - 140, by + 60);
  x.fillStyle = "rgba(245,247,250,.55)"; x.font = `500 22px ${F}`; x.textAlign = "center";
  const d = new Date();
  x.fillText(`${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日に決めました　｜　だまされ体験ラボ`, W / 2, H - 92);
}
/* ===== 守りの待ち受け：ロック画面に置いておく、ひとことの壁紙をつくる ===== */
const WP_PHRASES = [
  ["急かされたら、", "いったん止まる。"],
  ["うますぎる話は、", "まず疑う。"],
  ["お金の話は、", "家族に聞いてから。"],
  ["リンクは押さず、", "公式から確かめる。"],
  ["「秘密にして」は、", "話していいサイン。"],
  ["迷ったら、", "188に電話。"]
];
const WP_THEMES = {
  navy:  { n: "紺と金",   bg: ["#14243A", "#0B1522"], ink: "#F5F7FA", ac: "#D6B97F" },
  dawn:  { n: "あさやけ", bg: ["#3A2340", "#E0866A"], ink: "#FFF6EE", ac: "#FFD27A" },
  mint:  { n: "ミント",   bg: ["#E3F4EE", "#9ED3C3"], ink: "#123B33", ac: "#0E7A5E" },
  paper: { n: "和紙",     bg: ["#FBF8F1", "#EFE6D2"], ink: "#1B2534", ac: "#B08A2E" }
};
const wpState = () => Object.assign({ p: 0, t: "navy" }, store.get("dl3-wp", {}) || {});
function wpHTML() {
  const s = wpState();
  return `<section class="sec wp-sec" id="wallpaper" aria-label="守りの待ち受け"><div class="sec-h"><h2>守りの待ち受けをつくる</h2><p>スマホのロック画面に、守りのひとことを。あやしい通知が来たとき、まず目に入ります。</p></div>
    <div class="wp-wrap">
      <div class="wp-phone"><canvas id="wpCv" width="1080" height="1920" aria-label="待ち受けのプレビュー"></canvas><span class="wp-clock" aria-hidden="true"><b>9:41</b><small>${(() => { const d = new Date(); return `${d.getMonth() + 1}月${d.getDate()}日 ${"日月火水木金土"[d.getDay()]}曜日`; })()}</small></span></div>
      <div class="wp-form">
        <fieldset class="wp-f"><legend>ひとこと</legend>${WP_PHRASES.map((p, i) => `<label class="wp-opt"><input type="radio" name="wpP" value="${i}"${s.p === i ? " checked" : ""}><span>${esc(p.join(""))}</span></label>`).join("")}</fieldset>
        <fieldset class="wp-f"><legend>色</legend><div class="wp-sw">${Object.entries(WP_THEMES).map(([k, t]) => `<label class="wp-c" style="--a:${t.bg[0]};--b:${t.bg[1]}"><input type="radio" name="wpT" value="${k}"${s.t === k ? " checked" : ""}><i aria-hidden="true"></i><span>${esc(t.n)}</span></label>`).join("")}</div></fieldset>
        <div class="row-btns"><button class="btn small primary" type="button" id="wpSave">画像を保存</button></div>
        <p class="pl-note">${mascot("sm")}<span>保存した画像を、スマホの設定から「壁紙（ロック画面）」にえらんでください。上のほうは時計が重なるので、ひとことは下に置いています。</span></p>
      </div>
    </div></section>`;
}
function drawWp() {
  const cv = $("wpCv"); if (!cv) return;
  const s = wpState(), t = WP_THEMES[s.t] || WP_THEMES.navy, p = WP_PHRASES[s.p] || WP_PHRASES[0];
  const x = cv.getContext("2d"), W = 1080, H = 1920, F = '"Zen Kaku Gothic New", "Yu Gothic", sans-serif', M = '"Shippori Mincho", "Yu Mincho", serif';
  const g = x.createLinearGradient(0, 0, W * 0.4, H); g.addColorStop(0, t.bg[0]); g.addColorStop(1, t.bg[1]);
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  /* うすい盾のもよう */
  x.save(); x.globalAlpha = 0.07; x.fillStyle = t.ink; x.translate(W * 0.78, H * 0.5);
  x.beginPath(); x.moveTo(0, -260); x.lineTo(220, -170); x.lineTo(200, 90); x.quadraticCurveTo(140, 250, 0, 330); x.quadraticCurveTo(-140, 250, -200, 90); x.lineTo(-220, -170); x.closePath(); x.fill(); x.restore();
  /* ひとこと（下半分） */
  x.textAlign = "left"; x.textBaseline = "alphabetic";
  x.fillStyle = t.ac; x.fillRect(110, 1060, 90, 8);
  x.fillStyle = t.ink;
  const fit = (txt, max, size, font) => { let fz = size; x.font = `800 ${fz}px ${font}`; while (x.measureText(txt).width > max && fz > 50) { fz -= 4; x.font = `800 ${fz}px ${font}`; } return fz; };
  const f1 = fit(p[0], W - 220, 96, M); x.fillText(p[0], 110, 1200);
  x.fillStyle = t.ac; const f2 = fit(p[1], W - 220, 120, M); x.fillText(p[1], 110, 1200 + Math.max(f1, f2) + 40);
  /* 下の相談先 */
  const by = H - 330;
  x.globalAlpha = 0.9; x.strokeStyle = t.ink; x.lineWidth = 2; x.beginPath(); x.moveTo(110, by); x.lineTo(W - 110, by); x.stroke(); x.globalAlpha = 1;
  x.fillStyle = t.ink; x.font = `700 34px ${F}`; x.fillText("迷ったら", 110, by + 70);
  x.font = `900 76px ${F}`; x.fillText("188", 110, by + 160);
  x.font = `700 30px ${F}`; x.fillText("消費者ホットライン", 300, by + 150);
  x.textAlign = "right"; x.font = `900 76px ${F}`; x.fillText("#9110", W - 110, by + 160);
  x.font = `700 26px ${F}`; x.globalAlpha = 0.75; x.fillText("警察相談", W - 110, by + 70); x.globalAlpha = 1;
}
function bindWp() {
  if (!$("wpCv")) return;
  const save = () => {
    const p = document.querySelector('input[name="wpP"]:checked'), t = document.querySelector('input[name="wpT"]:checked');
    store.set("dl3-wp", { p: p ? +p.value : 0, t: t ? t.value : "navy" });
    drawWp();
  };
  document.querySelectorAll('input[name="wpP"], input[name="wpT"]').forEach((r) => (r.onchange = save));
  $("wpSave").onclick = () => { store.set("dl3-wped", true); setTimeout(checkAch, 800); const a = document.createElement("a"); a.href = $("wpCv").toDataURL("image/png"); a.download = "mamori-machiuke.png"; a.click(); };
  drawWp();
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(drawWp);
}
function bindPledge() {
  if (!$("plCv")) return;
  const save = () => {
    const picks = [...document.querySelectorAll("[data-pl]")].filter((b) => b.checked).map((b) => +b.dataset.pl);
    store.set("dl3-pledge", { name: $("plName").value.trim(), who: $("plWho").value.trim(), picks });
    $("plCount").textContent = picks.length;
    document.querySelectorAll("[data-pl]").forEach((b) => { b.disabled = !b.checked && picks.length >= 6; b.closest(".pl-item").classList.toggle("off", b.disabled); });
    drawPledge();
  };
  document.querySelectorAll("[data-pl]").forEach((b) => (b.onchange = save));
  $("plName").oninput = save; $("plWho").oninput = save;
  $("plSave").onclick = () => { store.set("dl3-pledged", true); setTimeout(checkAch, 800); const a = document.createElement("a"); a.href = $("plCv").toDataURL("image/png"); a.download = "mamori-yakusoku.png"; a.click(); };
  $("plPrint").onclick = () => { store.set("dl3-pledged", true); setTimeout(checkAch, 800);
    const url = $("plCv").toDataURL("image/png"), ps = $("printSheet") || document.body.appendChild(Object.assign(document.createElement("div"), { id: "printSheet" }));
    ps.innerHTML = `<img src="${url}" alt="守りの約束カード" style="width:100%;max-width:170mm;display:block;margin:0 auto">`;
    window.print();
  };
  save();
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(drawPledge);
}
function phraseBookHTML() {
  const list = store.get("dl3-phrases", []) || [];
  return `<section class="sec" aria-label="わたしの断りことば帳" id="phraseBook">
    <div class="sec-h"><h2>わたしの断りことば帳</h2><p>チャレンジの「ことばで返す」や、体験の中で自分の言葉で書いた「断る・確かめる」返信が集まります。この端末の中だけに保存されます。</p></div>
    ${list.length ? `<div class="pbook">${list.map((x, i) => `<div class="pb-item"><p>「${esc(x.t)}」</p><small>${esc(x.from || "")}</small><button class="linkbtn" type="button" data-pdel="${i}" aria-label="「${esc(x.t)}」を消す">消す</button></div>`).join("")}</div>`
      : `<div class="jr-empty">${mascot("md")}<span>まだありません。チャレンジの「ことばで返す」で、自分の断りのひとことを作ってみよう。</span><a class="btn small primary" href="#challenge" id="pbGo">ことばで返すへ</a></div>`}
  </section>`;
}
function bindPhraseBook() {
  document.querySelectorAll("[data-pdel]").forEach((b) => (b.onclick = () => {
    const list = store.get("dl3-phrases", []) || [];
    list.splice(+b.dataset.pdel, 1); store.set("dl3-phrases", list);
    $("phraseBook").outerHTML = phraseBookHTML(); bindPhraseBook();
  }));
}
/* ===== 見抜き検定：毎回ちがう話を3本続けて、見抜き率と結末で級を決める ===== */
/* ===== サインさがし：メッセージの「あやしいところ」をタップで見つける ===== */
/* ===== 画面のワナさがし：本物そっくりの画面から、だます仕掛け（ダークパターン）をタップで見つける ===== */
/* 各部品：[種類, 文, ワナの説明（ワナでなければ null）] */
const WANA = [
  { app: "通販サイト", title: "購入の画面", parts: [
    ["img", "（商品の写真）美容サプリ「キラリ」", null],
    ["timer", "このページの特別価格は あと 04:59", "カウントダウンで急がせる仕掛け。ページを開き直すと、また5分から始まることもあります。"],
    ["price", "初回 500円（税込）", null],
    ["stock", "残り 2個！ ほかに 18人が見ています", "在庫の少なさや、ほかの人の数を見せて、あせらせる仕掛けです。本当の数とはかぎりません。"],
    ["check", "☑ お得な定期便に申し込む（いつでも解約OK）", "最初からチェックが入っているオプション。外し忘れると、定期購入の契約になります。"],
    ["tiny", "※2回目以降は 9,800円。4回以上の購入が条件です。", "大事な条件が、小さくうすい文字で書かれています。総額を必ず確かめましょう。"],
    ["btn", "今すぐ購入する", null]
  ]},
  { app: "動画サブスク", title: "解約の画面", parts: [
    ["h", "本当に解約しますか？", null],
    ["guilt", "解約すると、あなたのお気に入りリスト 128本が すべて消えます😢", "罪悪感や損をする気持ちに訴えて、解約を思いとどまらせる仕掛けです。"],
    ["btn", "解約をやめて、特典を受け取る", "目立つボタンが「解約をやめる」ほうになっている。押したいボタンと逆を大きくしています。"],
    ["link", "それでも解約する", "解約のボタンが、小さくうすい文字のリンクになっていて、見つけにくくされています。"],
    ["note", "解約手続きの前に、アンケート（全12問）への回答が必要です", "解約までの手順をわざと長くして、あきらめさせる仕掛けです。"],
    ["p", "次回の請求日：毎月1日", null]
  ]},
  { app: "ゲーム", title: "ガチャの画面", parts: [
    ["h", "★5キャラ 排出率アップ中！", null],
    ["timer", "終了まで あと 2時間", "期限で急がせる仕掛け。同じようなイベントは、何度もくり返し行われます。"],
    ["price", "10連ガチャ：ジュエル 3,000個", "お金ではなく「ジュエル」の数で見せて、実際にいくら使っているかを分かりにくくしています。3,000個で約4,800円のことも。"],
    ["stock", "あと1回で ★5確定！（天井まで残り 90回）", "「あと1回」を大きく見せて、本当はまだ遠いことを小さく書いています。"],
    ["p", "排出率の一覧はこちら", null],
    ["btn", "ジュエルを買って引く", null]
  ]},
  { app: "無料アプリ", title: "はじめの設定", parts: [
    ["h", "写真をアニメ風に変身！（無料）", null],
    ["check", "☑ 連絡先へのアクセスを許可", "写真のアプリに、連絡先は関係ありません。関係のない権限は許可しないこと。"],
    ["check", "☑ 位置情報を常に許可", "常に位置を知られる設定。アプリの機能に必要か確かめましょう。"],
    ["btn", "3日間 無料ではじめる", "大きなボタンは「無料体験」。3日後に自動で有料に切りかわることが、下に小さく書かれています。"],
    ["tiny", "無料期間終了後、週額 1,200円で自動更新されます", "週額で書いて安く見せる仕掛け。月にすると約5,000円です。"],
    ["link", "あとで（制限つきで使う）", null]
  ]},
  { app: "ネット通販", title: "ブランド財布のお店", parts: [
    ["img", "（商品の写真）有名ブランドの長財布", null],
    ["price", "定価 98,000円 → 9,800円（90%OFF）", "人気ブランドが90%引きは、偽物か、お金だけ取る偽サイトの可能性が高い値段です。"],
    ["p", "送料無料・全国配送", null],
    ["note", "お支払いは銀行振込のみ（振込先：ヤマダ タロウ）", "支払い方法が振込だけで、振込先が個人名なのは、偽の通販サイトによくある特徴です。"],
    ["tiny", "ご注文の確認されました。迅速に発送いたします。", "少し不自然な日本語。海外の偽サイトが自動で訳した文章のことがあります。"],
    ["link", "会社概要（住所・電話番号の記載なし）", "運営会社の住所や電話番号がないお店は、トラブルのときに連絡がとれません。"],
    ["btn", "カートに入れる", null]
  ]},
  { app: "投資アプリ", title: "ホーム画面", parts: [
    ["h", "あなたの資産：53,000円", null],
    ["price", "先週の利益 +285%！", "いちばん良い時期の数字だけを大きく見せています。こんな利益が続く投資はありません。"],
    ["stock", "元本保証・損をすることはありません", "元本を保証して高い利益をうたう投資は、法律で禁止されています。"],
    ["p", "（チャートのグラフ）", null],
    ["note", "出金には、手数料30%と本人認証料が必要です", "引き出すときに次々とお金を求めるのは、引き出せない詐欺アプリの特徴です。"],
    ["btn", "LINEで先生に相談する", "アプリの外に連れ出して、個人的にお金の話をするのはサインです。"]
  ]},
  { app: "フリマアプリ", title: "商品のページ", parts: [
    ["img", "（商品の写真）最新のゲーム機 新品", null],
    ["price", "15,000円（相場の半額）", "相場よりずっと安いのは、写真だけの商品や、お金だけ取る目的のことがあります。"],
    ["stock", "出品者：評価 0件・登録 昨日", "登録したばかりで評価のない出品者は、慎重に。"],
    ["note", "アプリの外で取引すると10%引きにします。くわしくはプロフィールのURLへ", "アプリの外での取引に誘うのは、補償が受けられなくなるワナです。多くのフリマアプリで禁止されています。"],
    ["p", "商品の状態：新品・未開封", null],
    ["btn", "購入手続きへ", null]
  ]},
  { app: "ブラウザ", title: "急に出てきた画面", parts: [
    ["timer", "警告！ あなたのスマホは 3つのウイルスに感染しています", "ブラウザのページが、スマホの中のウイルスを調べることはできません。不安にさせる偽の警告です。"],
    ["stock", "スキャン中… 87%", "それらしく見せるための、動くだけの表示です。"],
    ["guilt", "このページを閉じると、写真や連絡先がすべて消えます", "閉じさせないためのおどし。ページは閉じてだいじょうぶです。"],
    ["btn", "今すぐサポートに電話する 0120-XXX-XXX", "偽のサポートに電話させて、遠隔操作のアプリや有料のサポート契約をさせる手口です。"],
    ["tiny", "© 2026 Security Center", null]
  ]}
];
let WN = null;
function startWana() { WN = { items: shuffle(WANA).slice(0, 4), i: 0, sel: new Set(), done: false, score: 0, found: 0, traps: 0, wrong: 0, xp: 0 }; renderChallenge(); $("v-challenge").scrollIntoView({ block: "start" }); }
function wanaJudge(it, sel) {
  let found = 0, wrong = 0, traps = 0;
  it.parts.forEach((p, k) => { if (p[2]) { traps++; if (sel.has(k)) found++; } else if (sel.has(k)) wrong++; });
  return { found, wrong, traps, pts: Math.max(0, found * 2 - wrong + (found === traps && !wrong ? 2 : 0)) };
}
function renderWana(el, head) {
  if (WN.i >= WN.items.length) {
    const best = Math.max(store.get("dl3-wana", 0) || 0, WN.score); store.set("dl3-wana", best); setTimeout(checkAch, 800);
    el.innerHTML = head + `<div class="ch-board ch-end">${mascot("md")}<span class="eyebrow">画面のワナさがし　結果</span><b class="ch-big">${WN.score} 点</b>
      <div class="sp-sum"><span><b>${WN.found}/${WN.traps}</b>見つけたワナ</span><span><b>${WN.wrong}</b>うたがいすぎ</span></div>
      <p>${WN.found === WN.traps ? "画面の仕掛けを、すべて見やぶれました。" : "見落としたワナは、ふだんの買い物やアプリの画面でも、よく使われています。"}</p>
      <p class="xpgain">見抜きポイント <b>+${WN.xp} XP</b>（これまでの最高：${best}点）</p>
      <div class="row-btns"><button class="btn small primary" type="button" id="wnAgain">もう一度</button><button class="btn small" type="button" id="wnMenu">チャレンジの最初へ</button></div></div>`;
    $("wnAgain").onclick = startWana; $("wnMenu").onclick = () => { WN = null; renderChallenge(); };
    return;
  }
  const it = WN.items[WN.i], done = WN.done, r = done ? wanaJudge(it, WN.sel) : null;
  let n = 0;
  const part = (p, k) => {
    const on = WN.sel.has(k), trap = !!p[2];
    const st = !done ? (on ? " on" : "") : trap ? (on ? " hit" : " miss") : (on ? " wrong" : "");
    const num = done && trap ? `<i class="sp-n" aria-hidden="true">${it.parts.slice(0, k + 1).filter((x) => x[2]).length}</i>` : "";
    return `<button type="button" class="wn-p wn-${p[0]}${st}" data-k="${k}" ${done ? "disabled" : ""} aria-pressed="${on}">${num}${esc(p[1])}</button>`;
  };
  el.innerHTML = head + `<div class="ch-board wn-board">
    <div class="ch-top"><span>第 ${WN.i + 1} / ${WN.items.length} 問</span><span><b>${WN.score}</b> 点</span><button class="linkbtn" type="button" id="wnQuit">やめる</button></div>
    <p class="sp-q">${done ? "答え合わせ" : "この画面にかくれた<b>ワナ</b>（だます仕掛け）を、ぜんぶタップしよう"}</p>
    <div class="wn-phone"><div class="wn-bar"><span>${esc(it.app)}</span><b>${esc(it.title)}</b></div><div class="wn-screen">${it.parts.map(part).join("")}</div></div>
    ${done ? `<div class="sp-res ${r.found === r.traps && !r.wrong ? "perfect" : ""}"><b>+${r.pts} 点</b><span>ワナ ${r.found}/${r.traps} 見つけた${r.wrong ? `・うたがいすぎ ${r.wrong}` : ""}</span></div>
      <ol class="sp-why">${it.parts.filter((p) => p[2]).map((p) => { n++; const k = it.parts.indexOf(p); return `<li class="${WN.sel.has(k) ? "hit" : "miss"}"><span class="sp-n">${n}</span><div>${WN.sel.has(k) ? "" : `<em>見落とし</em>`}<b>「${esc(p[1])}」</b><p>${esc(p[2])}</p></div></li>`; }).join("")}</ol>
      <div class="row-btns"><button class="btn small primary" type="button" id="wnNext">${WN.i + 1 < WN.items.length ? "次の画面" : "結果を見る"}</button></div>`
    : `<div class="row-btns"><span class="sp-cnt">${WN.sel.size}か所 えらんでいます</span><button class="btn small primary" type="button" id="wnCheck" ${WN.sel.size ? "" : "disabled"}>答え合わせ</button></div>`}
  </div>`;
  $("wnQuit").onclick = () => { WN = null; renderChallenge(); };
  if (!done) {
    el.querySelectorAll(".wn-p").forEach((b) => (b.onclick = () => {
      const k = +b.dataset.k; WN.sel.has(k) ? WN.sel.delete(k) : WN.sel.add(k);
      b.classList.toggle("on", WN.sel.has(k)); b.setAttribute("aria-pressed", WN.sel.has(k));
      $("wnCheck").disabled = !WN.sel.size; el.querySelector(".sp-cnt").textContent = `${WN.sel.size}か所 えらんでいます`;
    }));
    $("wnCheck").onclick = () => {
      const res = wanaJudge(it, WN.sel);
      WN.done = true; WN.score += res.pts; WN.found += res.found; WN.traps += res.traps; WN.wrong += res.wrong;
      if (res.found) WN.xp += addXP(res.found * 3);
      sfx(res.found === res.traps && !res.wrong ? "ok" : "stop");
      renderChallenge(); const nx = $("wnNext"); if (nx) nx.focus({ preventScroll: true });
    };
  } else $("wnNext").onclick = () => { WN.i++; WN.sel = new Set(); WN.done = false; renderChallenge(); $("v-challenge").scrollIntoView({ block: "start" }); };
}
let SP = null;
const SPOT = (window.DL && window.DL.spot) || [];
function startSpot() {
  SP = { items: shuffle(SPOT).slice(0, 6), i: 0, sel: new Set(), done: false, score: 0, xp: 0, found: 0, flags: 0, wrong: 0 };
  renderChallenge();
  $("v-challenge").scrollIntoView({ block: "start" });
}
const spotMax = (it) => it.parts.filter(Array.isArray).length * 2 + 2;
function spotJudge(it, sel) {
  let found = 0, wrong = 0, flags = 0;
  it.parts.forEach((p, k) => { if (Array.isArray(p)) { flags++; if (sel.has(k)) found++; } else if (sel.has(k)) wrong++; });
  const pts = Math.max(0, found * 2 - wrong + (found === flags && !wrong ? 2 : 0));
  return { found, wrong, flags, pts };
}
function renderSpot(el, head) {
  if (SP.i >= SP.items.length) {
    const max = SP.items.reduce((a, it) => a + spotMax(it), 0);
    const best = Math.max(store.get("dl3-spot", 0) || 0, SP.score);
    store.set("dl3-spot", best);
    setTimeout(checkAch, 800);
    const rate = SP.flags ? Math.round(SP.found / SP.flags * 100) : 0;
    el.innerHTML = head + `<div class="ch-board ch-end">${mascot("md")}<span class="eyebrow">サインさがし　結果</span>
      <b class="ch-big">${SP.score} / ${max} 点</b>
      <div class="sp-sum"><span><b>${SP.found}/${SP.flags}</b>見つけたサイン</span><span><b>${rate}%</b>見つけた割合</span><span><b>${SP.wrong}</b>うたがいすぎ</span></div>
      <p>${rate >= 90 && SP.wrong <= 2 ? "サインを見る目が、しっかり育っています。" : rate >= 60 ? "いい調子。見落としたサインは、系統ごとに図鑑で見直そう。" : "最初は見落として当然。答え合わせの解説を読むと、次は目に入るようになります。"}</p>
      <p class="xpgain">見抜きポイント <b>+${SP.xp} XP</b>（これまでの最高：${best}点）</p>
      <div class="row-btns"><button class="btn small primary" type="button" id="spAgain">もう一度（問題が変わります）</button>
        <button class="btn small" type="button" id="spMenu">チャレンジの最初へ</button></div></div>`;
    $("spAgain").onclick = () => startSpot();
    $("spMenu").onclick = () => { SP = null; renderChallenge(); };
    return;
  }
  const it = SP.items[SP.i], done = SP.done, r = done ? spotJudge(it, SP.sel) : null;
  const sc = byId(it.src);
  const chip = (p, k) => {
    const flag = Array.isArray(p), on = SP.sel.has(k), tx = flag ? p[0] : p;
    let cls = "sp-p";
    if (!done) cls += on ? " on" : "";
    else cls += flag ? (on ? " hit" : " miss") : (on ? " wrong" : " plain");
    const mark = done && flag ? `<i class="sp-n" aria-hidden="true">${it.parts.slice(0, k + 1).filter(Array.isArray).length}</i>` : "";
    return `<button type="button" class="${cls}" data-k="${k}" ${done ? "disabled" : ""} aria-pressed="${on}">${mark}${esc(tx)}</button>`;
  };
  let n = 0;
  el.innerHTML = head + `<div class="ch-board sp-board">
    <div class="ch-top"><span>第 ${SP.i + 1} / ${SP.items.length} 問</span><span><b>${SP.score}</b> 点</span><button class="linkbtn" type="button" id="spQuit">やめる</button></div>
    <p class="sp-q">${done ? "答え合わせ" : "あやしいと思うところを、<b>ぜんぶ</b>タップしよう"}</p>
    <div class="sp-msg"><div class="sp-from"><span class="sp-app">${esc(it.app)}</span><b>${esc(it.from)}</b></div>
      <div class="sp-text">${it.parts.map(chip).join("")}</div></div>
    ${done ? `<div class="sp-res ${r.found === r.flags && !r.wrong ? "perfect" : ""}"><b>+${r.pts} 点</b><span>サイン ${r.found}/${r.flags} 見つけた${r.wrong ? `・うたがいすぎ ${r.wrong}` : ""}${r.found === r.flags && !r.wrong ? "・パーフェクト！" : ""}</span></div>
      <ol class="sp-why">${it.parts.filter(Array.isArray).map((p) => { n++; const k = it.parts.indexOf(p); return `<li class="${SP.sel.has(k) ? "hit" : "miss"}"><span class="sp-n">${n}</span><div><span class="cat-tag">${CATS[p[1]].ic} ${esc(CATS[p[1]].n)}</span>${SP.sel.has(k) ? "" : `<em>見落とし</em>`}<b>「${esc(p[0])}」</b><p>${esc(p[2])}</p></div></li>`; }).join("")}</ol>
      ${r.wrong ? `<p class="sp-note">${mascot("sm")}グレーの線は、ふつうのあいさつや説明です。全部をうたがうと、本物の連絡まで見のがしてしまうことも。</p>` : ""}
      <div class="row-btns">${sc ? `<a class="btn small" href="#${sc.id}">この手口の話を体験する</a>` : ""}<button class="btn small primary" type="button" id="spNext">${SP.i + 1 < SP.items.length ? "次のメッセージ" : "結果を見る"}</button></div>`
    : `<div class="row-btns"><span class="sp-cnt">${SP.sel.size}か所 えらんでいます</span><button class="btn small primary" type="button" id="spCheck" ${SP.sel.size ? "" : "disabled"}>答え合わせ</button></div>`}
  </div>`;
  $("spQuit").onclick = () => { SP = null; renderChallenge(); };
  if (!done) {
    el.querySelectorAll(".sp-p").forEach((b) => (b.onclick = () => {
      const k = +b.dataset.k;
      SP.sel.has(k) ? SP.sel.delete(k) : SP.sel.add(k);
      b.classList.toggle("on", SP.sel.has(k)); b.setAttribute("aria-pressed", SP.sel.has(k));
      $("spCheck").disabled = !SP.sel.size;
      el.querySelector(".sp-cnt").textContent = `${SP.sel.size}か所 えらんでいます`;
    }));
    $("spCheck").onclick = () => {
      const res = spotJudge(it, SP.sel);
      SP.done = true; SP.score += res.pts; SP.found += res.found; SP.flags += res.flags; SP.wrong += res.wrong;
      if (res.found) SP.xp += addXP(res.found * 3);
      sfx(res.found === res.flags && !res.wrong ? "ok" : "stop");
      renderChallenge();
      const nx = $("spNext"); if (nx) nx.focus({ preventScroll: true });
    };
  } else {
    $("spNext").onclick = () => { SP.i++; SP.sel = new Set(); SP.done = false; renderChallenge(); $("v-challenge").scrollIntoView({ block: "start" }); };
  }
}
let EXAM = null;
const EXAM_GRADES = [[90, "名人", "どんな手口も見抜ける、見抜きの名人です。"], [75, "上級", "ほとんどの手口に気づけています。"], [55, "中級", "大事なサインには気づけています。あと一歩。"], [0, "初級", "ここからがスタート。サイン図鑑で手口を見直そう。"]];
function startExam() {
  const G = window.DL && window.DL.gen;
  if (!G) return;
  const ids = [], hooks = new Set();
  let tries = 0;
  while (ids.length < 3 && tries++ < 60) {
    const seed = Math.floor(Math.random() * 1e9), sc = genScenario(seed);
    if (sc && !hooks.has(sc.tag)) { hooks.add(sc.tag); ids.push(sc.id); }
  }
  EXAM = { ids, i: 0, res: [] };
  location.hash = "#" + ids[0];
}
/* 結果画面から呼ぶ：検定中の話なら記録して、次へのボタンを返す */
function examStep(sc, n, caught, met) {
  if (!EXAM || EXAM.ids[EXAM.i] !== sc.id) return null;
  if (!EXAM.res[EXAM.i]) EXAM.res[EXAM.i] = { tag: sc.tag, end: n.end, caught, met };
  const last = EXAM.i >= EXAM.ids.length - 1;
  return { label: last ? "検定の結果を見る" : `検定：次の話へ（${EXAM.i + 2} / ${EXAM.ids.length}）`, href: last ? "#challenge" : "#" + EXAM.ids[EXAM.i + 1], note: `見抜き検定　${EXAM.i + 1} / ${EXAM.ids.length} 話目` };
}
function examScore() {
  const r = EXAM.res, caught = r.reduce((a, x) => a + x.caught, 0), met = r.reduce((a, x) => a + x.met, 0);
  const endPts = r.reduce((a, x) => a + (x.end === "safe" ? 10 : x.end === "partial" ? 5 : 0), 0);
  const score = Math.round((met ? caught / met : 0) * 70 + endPts);
  return { score, caught, met, grade: EXAM_GRADES.find(([min]) => score >= min) };
}
function examHTML(head) {
  const s = examScore(), [, g, msg] = s.grade;
  const best = store.get("dl3-exam", null);
  const isBest = !best || s.score > best.score;
  if (!EXAM.saved) { EXAM.saved = true; if (isBest) store.set("dl3-exam", { score: s.score, grade: g, at: Date.now() }); EXAM.xp = addXP(30); setTimeout(checkAch, 400); }
  return head + `<div class="ch-board exam-end">
    <span class="eyebrow">見抜き検定　結果</span>
    <div class="cert" id="certBox"><canvas id="certCv" width="1200" height="840" aria-label="見抜き検定の認定証：${g}"></canvas></div>
    <div class="exam-sum"><b class="ch-big">${g}</b><span>${s.score} 点（見抜いたサイン ${s.caught}/${s.met}）</span><p>${msg}${isBest && best ? "　自己ベスト更新！" : ""}</p></div>
    <ol class="exam-list">${EXAM.res.map((x, i) => `<li><span>${i + 1}話目</span><b>${esc(x.tag)}</b><span class="label ${x.end}">${ENDLAB[x.end]}</span><small>サイン ${x.caught}/${x.met}</small></li>`).join("")}</ol>
    <p class="xpgain">見抜きポイント <b>+${EXAM.xp || 30} XP</b></p>
    <div class="row-btns"><button class="btn small" type="button" id="certSave">認定証を画像で保存</button>
      <button class="btn small primary" type="button" id="examAgain">もう一度受ける</button>
      <button class="btn small" type="button" id="examMenu">チャレンジの最初へ</button></div></div>`;
}
function drawCert(g, score) {
  const cv = $("certCv"); if (!cv) return;
  const x = cv.getContext("2d"), W = cv.width, H = cv.height;
  const navy = "#1E3A5F", gold = "#C9A227", paper = "#FBF8F1";
  x.fillStyle = paper; x.fillRect(0, 0, W, H);
  x.strokeStyle = navy; x.lineWidth = 14; x.strokeRect(30, 30, W - 60, H - 60);
  x.strokeStyle = gold; x.lineWidth = 3; x.strokeRect(58, 58, W - 116, H - 116);
  x.textAlign = "center"; x.fillStyle = navy;
  x.font = '700 34px "Zen Kaku Gothic New", sans-serif'; x.fillText("だまされ体験ラボ", W / 2, 150);
  x.font = '900 86px "Zen Kaku Gothic New", sans-serif'; x.fillText("見抜き検定　認定証", W / 2, 270);
  x.fillStyle = gold; x.fillRect(W / 2 - 160, 300, 320, 4);
  x.fillStyle = navy; x.font = '900 150px "Zen Kaku Gothic New", sans-serif'; x.fillText(g, W / 2, 480);
  x.font = '700 40px "Zen Kaku Gothic New", sans-serif'; x.fillText(`${score} 点`, W / 2, 550);
  x.font = '500 30px "Zen Kaku Gothic New", sans-serif'; x.fillStyle = "#3A4656";
  x.fillText("毎回ちがう3つの話で、だましのサインを見抜く力を示しました。", W / 2, 625);
  const d = new Date();
  x.fillText(`${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日`, W / 2, 690);
  x.beginPath(); x.arc(W - 160, H - 145, 56, 0, Math.PI * 2); x.strokeStyle = "#B83A2E"; x.lineWidth = 6; x.stroke();
  x.fillStyle = "#B83A2E"; x.font = '900 27px "Zen Kaku Gothic New", sans-serif'; x.fillText("見抜き", W - 160, H - 150); x.fillText("合格", W - 160, H - 118);
}
function renderChallenge() {
  const el = $("v-challenge");
  const lv = lvInfo();
  const best = store.get("dl3-endless", 0) || 0;
  const daily = (store.get("dl3-daily", {}) || {})[dayKey(new Date())];
  const head = `<div class="help-hero bleed b-hero ch-hero"><div class="eyebrow">CHALLENGE</div><h1>見抜きチャレンジ</h1>
    <p>届いたメッセージを見て、<b>あやしい</b>か<b>だいじょうぶ</b>かを判定しよう。ふつうの連絡もまざっています。問題は毎回変わるので、何度でも挑戦できます。</p>
    <div class="ch-level"><div><span class="eyebrow">見抜きレベル</span><b>Lv.${lv.lv}　${esc(lv.title)}</b><span class="lvbar big"><i style="width:${lv.pct}%"></i></span><small>次のレベルまで ${lv.toNext} XP（合計 ${lv.xp} XP）</small></div></div></div>`;
  if (RT) return renderReply(el, head);
  if (SP) return renderSpot(el, head);
  if (WN) return renderWana(el, head);
  if (EXAM && EXAM.res.length === EXAM.ids.length && EXAM.res.every(Boolean)) {
    el.innerHTML = examHTML(head);
    const s = examScore();
    (document.fonts ? document.fonts.ready : Promise.resolve()).then(() => drawCert(s.grade[1], s.score));
    $("certSave").onclick = () => { const a = document.createElement("a"); a.href = $("certCv").toDataURL("image/png"); a.download = "minuke-kentei.png"; a.click(); };
    $("examAgain").onclick = () => startExam();
    $("examMenu").onclick = () => { EXAM = null; renderChallenge(); };
    return;
  }
  if (!CH || (!CH.cur && !CH.over)) {
    el.innerHTML = head + battleBannerHTML() + `<div class="ch-modes">
      <div class="ch-mode"><span class="eyebrow">日替わり</span><h2>今日のチャレンジ</h2><p>今日の10問。同じ日なら、だれでも同じ問題です。最初の挑戦の結果が記録されます。</p>
        <p class="ch-rec">${daily !== undefined ? `今日の記録：<b>${daily} / 10</b>` : "まだ挑戦していません"}</p>
        <button class="btn primary" type="button" id="chDaily">今日の10問をはじめる</button></div>
      <div class="ch-mode"><span class="eyebrow">何度でも</span><h2>エンドレス</h2><p>まちがえられるのは3回まで。連続で正解するとボーナス。どこまで見抜けるか挑戦しよう。</p>
        <p class="ch-rec">最高記録：<b>${best} 点</b></p>
        <button class="btn primary" type="button" id="chEndless">エンドレスをはじめる</button></div>
      <div class="ch-mode"><span class="eyebrow">見くらべる</span><h2>どっちが安全？</h2><p>2通のメッセージのうち、安全なのはどっち？ ふつうの連絡と、あやしいメッセージの「ちがい」を見つける10問です。</p>
        <p class="ch-rec">最高記録：<b>${store.get("dl3-pair", 0) || 0} / 10</b></p>
        <button class="btn primary" type="button" id="chPair">見くらべる10問をはじめる</button></div>
      <div class="ch-mode"><span class="eyebrow">書いて練習</span><h2>ことばで返す</h2><p>あやしいメッセージに、自分の言葉で返信を書く5問。断れているか、短くはっきりしているかを★3つで判定します。</p>
        <p class="ch-rec">最高記録：<b>★ ${store.get("dl3-reply", 0) || 0} / 15</b></p>
        <button class="btn primary" type="button" id="chReply">ことばで返す5問をはじめる</button></div>
      <div class="ch-mode"><span class="eyebrow">タップで見つける</span><h2>サインさがし</h2><p>メッセージの中の「あやしいところ」を、自分でタップして見つける6問。見落としも、うたがいすぎも、答え合わせで全部わかります。</p>
        <p class="ch-rec">最高記録：<b>${store.get("dl3-spot", 0) || 0} 点</b></p>
        <button class="btn primary" type="button" id="chSpot">サインさがしをはじめる</button></div>
      <div class="ch-mode ch-mode-new"><span class="eyebrow">画面を見やぶる</span><h2>画面のワナさがし</h2><p>通販の購入画面、サブスクの解約画面、ガチャ、アプリの設定。本物そっくりの画面にかくれた「だます仕掛け」を見つける4問（全8画面から出題）。</p>
        <p class="ch-rec">最高記録：<b>${store.get("dl3-wana", 0) || 0} 点</b></p>
        <button class="btn primary" type="button" id="chWana">ワナさがしをはじめる</button></div>
      <div class="ch-mode ch-mode-exam"><span class="eyebrow">腕だめし</span><h2>見抜き検定</h2><p>毎回ちがう話を3本つづけて体験。見抜いたサインの数と結末で、初級・中級・上級・名人の級が決まります。合格すると認定証がもらえます。</p>
        <p class="ch-rec">${(() => { const b = store.get("dl3-exam", null); return b ? `これまでの最高：<b>${esc(b.grade)}（${b.score}点）</b>` : "まだ受けていません"; })()}</p>
        <button class="btn primary" type="button" id="chExam">検定を受ける（約10分）</button></div>
    </div>
    <div class="ch-xp"><h2>XP（経験値）のため方</h2><ul><li>シナリオでサインに気づく <b>+10</b>（見逃しても学べたら +3）</li><li>新しい結末を見る <b>+20</b></li><li>チャレンジ・クイズで正解 <b>+5</b></li><li>今日のチャレンジをクリア <b>+30</b></li></ul></div>`;
    $("chDaily").onclick = () => startChallenge("daily");
    $("chEndless").onclick = () => startChallenge("endless");
    $("chPair").onclick = () => startChallenge("pair");
    $("chReply").onclick = () => startReply();
    $("chSpot").onclick = () => startSpot();
    $("chWana").onclick = () => startWana();
    $("chExam").onclick = () => startExam();
    return;
  }
  if (CH.over && CH.mode === "pair") {
    const text = `だまされ体験ラボ「どっちが安全？」で ${CH.correct}/10 問 見抜けた！\n#だまされ体験ラボ\n${SHARE_URL}`;
    el.innerHTML = head + `<div class="ch-board ch-end">${mascot("md")}<span class="eyebrow">どっちが安全？　結果</span>
      <b class="ch-big">${CH.correct} / 10 問</b>
      <p>${CH.correct >= 9 ? "ちがいがしっかり見えています。" : CH.correct >= 6 ? "いい調子。ふつうの連絡の「ふつうさ」も、見るポイントです。" : "まずは、ふつうの連絡がどんな形かを覚えるのが近道です。"}${CH.newBest ? "　自己ベスト更新！" : ""}</p>
      <p class="xpgain">見抜きポイント <b>+${CH.xp} XP</b></p>
      <div class="row-btns"><a class="btn small" href="https://x.com/intent/post?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Xでシェア</a>
        <button class="btn small primary" type="button" id="chAgain">もう一度</button>
        <button class="btn small" type="button" id="chMenu">チャレンジの最初へ</button></div></div>`;
    $("chAgain").onclick = () => startChallenge("pair");
    $("chMenu").onclick = () => { CH = null; renderChallenge(); };
    return;
  }
  if (CH.mode === "pair") {
    const [x, y] = CH.cur.pair, a = CH.answered;
    const card = (it, i) => `<div class="pair-col ${a ? (it.bad ? "is-bad" : "is-good") : ""}">${chCard(it)}
      ${a ? `<span class="pair-tag">${it.bad ? "あやしい" : "安全"}</span>` : `<button class="btn primary pair-pick" type="button" id="chPick${i}">こちらが安全</button>`}</div>`;
    const bad = x.bad ? x : y;
    el.innerHTML = head + `<div class="ch-board ch-board-wide">
      <div class="ch-top"><span>第 ${CH.i + 1} / 10 問</span><span>正解 <b>${CH.correct}</b></span>${CH.combo >= 2 ? `<span class="combo">${CH.combo}連続！</span>` : ""}<button class="linkbtn" type="button" id="chQuit">やめる</button></div>
      <p class="pair-q">安全なのは、どっち？</p>
      <div class="pair">${card(x, 0)}${card(y, 1)}</div>
      ${a ? `<div class="ch-ans ${a.right ? "ok" : "ng"}" role="status"><b>${a.right ? "正解！" : "ざんねん"}</b>
          <span class="cat-tag">${esc(bad.head || "")}</span><p>あやしい方：${esc(bad.why || "")}</p>
          <p>安全な方：${esc((x.bad ? y : x).why || "")}</p>
          <button class="btn primary" type="button" id="chNextBtn">${CH.i + 1 >= 10 ? "結果を見る" : "次の2通"}</button></div>` : ""}
    </div>`;
    $("chQuit").onclick = () => { CH = null; renderChallenge(); };
    if (a) { $("chNextBtn").onclick = chNext; $("chNextBtn").focus({ preventScroll: true }); }
    else { $("chPick0").onclick = () => chAnswerPair(0); $("chPick1").onclick = () => chAnswerPair(1); }
    return;
  }
  if (CH.over) {
    const isDaily = CH.mode === "daily";
    const text = isDaily ? `だまされ体験ラボ「今日のチャレンジ」で ${CH.correct}/10 問 見抜けた！\n#だまされ体験ラボ\n${SHARE_URL}` : `だまされ体験ラボ「見抜きチャレンジ」で ${CH.score}点（${CH.correct}問正解・最大${CH.best}連続）！\n#だまされ体験ラボ\n${SHARE_URL}`;
    el.innerHTML = head + `<div class="ch-board ch-end">${mascot("md")}<span class="eyebrow">${isDaily ? "今日のチャレンジ" : "エンドレス"}　結果</span>
      <b class="ch-big">${isDaily ? `${CH.correct} / 10 問` : `${CH.score} 点`}</b>
      <p>${isDaily ? (CH.correct >= 9 ? "すばらしい！ ほとんど見抜けました。" : CH.correct >= 6 ? "いい調子。まちがえた問題の解説を思い出そう。" : "まずはシナリオで、サインをじっくり体験してみよう。") : `${CH.correct}問正解・最大${CH.best}連続${CH.newBest ? "　自己ベスト更新！" : ""}`}</p>
      <p class="xpgain">見抜きポイント <b>+${CH.xp} XP</b>${isDaily && !CH.firstToday ? "（今日の記録は最初の挑戦のまま）" : ""}</p>
      <div class="row-btns"><a class="btn small" href="https://x.com/intent/post?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">Xでシェア</a>
        <a class="btn small" href="https://line.me/R/share?text=${encodeURIComponent(text)}" target="_blank" rel="noopener">LINEで送る</a>
        <button class="btn small primary" type="button" id="chAgain">${isDaily ? "エンドレスに挑戦" : "もう一度"}</button>
        <button class="btn small" type="button" id="chMenu">チャレンジの最初へ</button></div></div>`;
    $("chAgain").onclick = () => startChallenge("endless");
    $("chMenu").onclick = () => { CH = null; renderChallenge(); };
    return;
  }
  const it = CH.cur, a = CH.answered;
  const status = CH.mode === "daily" ? `<span>第 ${CH.i + 1} / 10 問</span>` : `<span class="lives" aria-label="のこりライフ ${CH.lives}">${"●".repeat(CH.lives)}<s>${"●".repeat(3 - CH.lives)}</s></span>`;
  el.innerHTML = head + `<div class="ch-board">
    <div class="ch-top">${status}<span>スコア <b>${CH.score}</b></span>${CH.combo >= 2 ? `<span class="combo">${CH.combo}連続！</span>` : ""}<button class="linkbtn" type="button" id="chQuit">やめる</button></div>
    ${chCard(it)}
    ${a ? `<div class="ch-ans ${a.right ? "ok" : "ng"}" role="status"><b>${a.right ? "正解！" : "ざんねん"}　これは${it.bad ? "あやしい" : "だいじょうぶ"}メッセージ</b>
        ${it.bad ? `<span class="cat-tag">${esc(it.head || "")}</span>` : ""}<p>${esc(it.why || "")}</p>
        ${it.src ? `<a class="linkbtn" href="#${it.src}">この話をシナリオで体験する</a>` : ""}
        <button class="btn primary" type="button" id="chNextBtn">${(CH.mode === "daily" && CH.i + 1 >= 10) || (CH.mode === "endless" && CH.lives <= 0) ? "結果を見る" : "次のメッセージ"}</button></div>`
      : `<div class="ch-btns"><button class="ch-b bad" type="button" id="chBad">あやしい</button><button class="ch-b good" type="button" id="chGood">だいじょうぶ</button></div>`}
  </div>`;
  $("chQuit").onclick = () => { CH = null; renderChallenge(); };
  if (a) { $("chNextBtn").onclick = chNext; $("chNextBtn").focus({ preventScroll: true }); }
  else { $("chBad").onclick = () => chAnswer(true); $("chGood").onclick = () => chAnswer(false); }
}

/* ===== ホームの「今日のチャレンジ」への近道 ===== */
/* ===== 見抜きの1年：その年の記録を、スライドで順に見せる（記録はこの端末の中だけ） ===== */
let WRAP = null;
function wrapYear() { const d = new Date(); return d.getMonth() === 0 ? d.getFullYear() - 1 : d.getFullYear(); }
function wrapData() {
  const y = wrapYear();
  const L = (store.get("dl3-log", []) || []).filter((x) => byId(x.id) && new Date(x.t).getFullYear() === y);
  const ids = [...new Set(L.map((x) => x.id))];
  const days = (store.get("dl3-days", []) || []).filter((k) => k.startsWith(y + "-"));
  const months = Array(12).fill(0); L.forEach((x) => months[new Date(x.t).getMonth()]++);
  const topM = months.indexOf(Math.max(...months));
  const caught = L.reduce((a, x) => a + (x.c || 0), 0), missed = L.reduce((a, x) => a + (x.m || 0), 0);
  const ends = { safe: 0, partial: 0, bad: 0 }; L.forEach((x) => { if (ends[x.end] !== undefined) ends[x.end]++; });
  const genres = {}; Object.keys(GENRES).forEach((g) => (genres[g] = 0)); ids.forEach((id) => { const g = byId(id).genre; if (g in genres) genres[g]++; });
  const cats = {};
  ids.forEach((id) => { const sc = byId(id); Object.entries(sc.signs).forEach(([k, sg]) => { const st = ((progress[id] || {}).signs || {})[k]; if (!st || sg.cat === "soudan") return; const c = (cats[sg.cat] ||= { met: 0, caught: 0 }); c.met++; if (st === "caught") c.caught++; }); });
  const ranked = Object.entries(cats).filter(([, c]) => c.met >= 1).sort((a, b) => b[1].caught / b[1].met - a[1].caught / a[1].met || b[1].met - a[1].met);
  const best = ranked[0], weak = ranked.length > 1 ? ranked[ranked.length - 1] : null;
  const foes = ids.filter((id) => !UNMASK_SKIP.has(id)).map((id) => castOf(byId(id))).filter(Boolean);
  const rec = weak && (SCENARIOS.find((sc) => !cleared(sc.id) && Object.values(sc.signs).some((sg) => sg.cat === weak[0]))
    || SCENARIOS.find((sc) => Object.entries(sc.signs).some(([k, sg]) => sg.cat === weak[0] && ((progress[sc.id] || {}).signs || {})[k] !== "caught")));
  return { y, plays: L.length, n: ids.length, days: days.length, topM, caught, missed, ends, genres, best, weak, foes, rec, lv: lvInfo() };
}
function wrapSlides(d) {
  const pct = d.caught + d.missed ? Math.round(d.caught / (d.caught + d.missed) * 100) : 0;
  const gmax = Math.max(1, ...Object.values(d.genres));
  const num = (v, cls = "") => `<b class="wr-num ${cls}" data-to="${v}">${v}</b>`;
  if (!d.plays) return [`<div class="wr-sl wr-empty">${mascot("md")}<h2>${d.y}年の記録は、まだありません</h2><p>シナリオを1本体験すると、ここにあなたの「見抜きの1年」がたまっていきます。</p><a class="btn primary" href="#${(nextUnplayed() || SCENARIOS[0]).id}">体験してみる</a></div>`];
  return [
    `<div class="wr-sl wr-intro"><span class="wr-eye">${d.y}</span><div class="wr-mask" aria-hidden="true"><i></i><svg viewBox="0 0 40 40">${MK_CRACKS.map((p, i) => `<path d="${p}" style="--k:${i}"/>`).join("")}</svg></div><h2>あなたの<br>見抜きの1年</h2><p>この1年で気づけたことを、ふりかえろう。</p></div>`,
    `<div class="wr-sl"><span class="wr-eye">体験した話</span><p class="wr-big">${num(d.n)}<small>本</small></p><p>全${SCENARIOS.length}本のうち。のべ ${d.plays} 回、結末までたどりついた。</p>
      <ul class="wr-facts"><li><small>体験した日</small><b>${d.days}日</b></li><li><small>いちばん体験した月</small><b>${d.topM + 1}月</b></li></ul></div>`,
    `<div class="wr-sl"><span class="wr-eye">見抜いたサイン</span><p class="wr-big">${num(d.caught)}<small>個</small></p>
      <div class="wr-ring" style="--p:${pct}" aria-label="見抜き率 ${pct}%"><span><b>${pct}</b>%</span></div><p>見逃したのは ${d.missed} 個。見逃しても、次に気づければいい。</p></div>`,
    `<div class="wr-sl"><span class="wr-eye">出会った話のジャンル</span><h2>どんな話に出会った？</h2><div class="wr-bars">${Object.entries(d.genres).map(([g, v], i) =>
      `<div class="wr-bar" style="--k:${i};--h:${GENRES[g].h}"><span>${esc(GENRES[g].n)}</span><i style="--w:${Math.round(v / gmax * 100)}%"></i><b>${v}</b></div>`).join("")}</div></div>`,
    d.best ? `<div class="wr-sl"><span class="wr-eye">あなたのいちばんの武器</span><div class="wr-medal" aria-hidden="true">${esc(CATS[d.best[0]].ic)}</div><h2>「${esc(CATS[d.best[0]].n)}」</h2>
      <p>見抜き率 ${Math.round(d.best[1].caught / d.best[1].met * 100)}%。${esc(CATS[d.best[0]].d)}</p>
      ${d.weak && d.weak[0] !== d.best[0] ? `<p class="wr-next"><small>来年の練習</small><b>「${esc(CATS[d.weak[0]].n)}」</b>見抜き率 ${Math.round(d.weak[1].caught / d.weak[1].met * 100)}%</p>` : ""}</div>` : "",
    `<div class="wr-sl"><span class="wr-eye">たどりついた結末</span><div class="wr-stamps">
      <div class="wr-st s-safe" style="--k:0"><small>CASE CLOSED</small>${num(d.ends.safe)}<span>被害なし</span></div>
      <div class="wr-st s-partial" style="--k:1"><small>DAMAGE CONTROL</small>${num(d.ends.partial)}<span>最小限に</span></div>
      <div class="wr-st s-bad" style="--k:2"><small>DAMAGE</small>${num(d.ends.bad)}<span>被害あり</span></div></div>
      <p>失敗した結末も、本当なら起きていたかもしれないこと。ここで知れたのが、いちばんの収穫。</p></div>`,
    d.foes.length ? `<div class="wr-sl"><span class="wr-eye">正体をあばいた相手</span><p class="wr-big">${num(d.foes.length)}<small>人</small></p>
      <div class="wr-foes">${d.foes.slice(0, 18).map((f, i) => `<span class="wr-foe" style="--h:${f.c.h || 0};--k:${i}" title="${esc(f.c.n)}"><i>${esc(f.c.i)}</i></span>`).join("")}</div>
      <p>名のっていた姿の下には、いつも同じ手口があった。</p></div>` : "",
    `<div class="wr-sl wr-fin"><span class="wr-eye">${d.y}年のあなた</span><p class="wr-lv">Lv.${d.lv.lv}</p><h2>${esc(d.lv.title)}</h2><p>来年も、「あれ？」と思える自分でいよう。</p>
      <div class="wr-acts"><button class="btn primary" type="button" id="wrCopy">まとめをコピー</button>${d.rec ? `<a class="btn" href="#${d.rec.id}">来年の練習：${esc(d.rec.tag)}</a>` : ""}<button class="btn" type="button" id="wrAgain">もう一度見る</button></div>
      <p class="wr-copied" id="wrCopied" role="status"></p></div>`
  ].filter(Boolean);
}
function openWrap() {
  closeWrap(true);
  const d = wrapData(), slides = wrapSlides(d);
  document.body.insertAdjacentHTML("beforeend", `<div class="wrap" id="wrap" role="dialog" aria-modal="true" aria-label="見抜きの1年">
    <div class="wr-card"><div class="wr-prog">${slides.map(() => `<i><b></b></i>`).join("")}</div>
      <button class="wr-x" type="button" id="wrX" aria-label="閉じる">×</button>
      <div class="wr-stage" id="wrStage" aria-live="polite"></div>
      <button class="wr-tap prev" type="button" id="wrPrev" aria-label="前へ"></button><button class="wr-tap next" type="button" id="wrNext" aria-label="次へ"></button></div></div>`);
  WRAP = { i: -1, slides, d, t: null };
  $("wrX").onclick = () => closeWrap();
  $("wrPrev").onclick = () => wrapGo(WRAP.i - 1);
  $("wrNext").onclick = () => wrapGo(WRAP.i + 1);
  $("wrap").addEventListener("click", (e) => { if (e.target.id === "wrap") closeWrap(); });
  document.addEventListener("keydown", wrapKey);
  wrapGo(0);
  $("wrX").focus({ preventScroll: true });
}
function wrapKey(e) {
  if (!WRAP) return;
  if (e.key === "Escape") closeWrap();
  else if (e.key === "ArrowRight") wrapGo(WRAP.i + 1);
  else if (e.key === "ArrowLeft") wrapGo(WRAP.i - 1);
}
function wrapGo(i) {
  if (!WRAP) return;
  const n = WRAP.slides.length;
  if (i >= n) return closeWrap();
  i = Math.max(0, i);
  WRAP.i = i; clearTimeout(WRAP.t);
  const st = $("wrStage");
  st.innerHTML = WRAP.slides[i];
  document.querySelectorAll("#wrap .wr-prog i").forEach((el, k) => { el.className = k < i ? "done" : k === i ? "on" : ""; });
  /* 数字は0から数え上げる */
  st.querySelectorAll(".wr-num").forEach((el) => {
    const to = +el.dataset.to; if (reduced || !to) return;
    const t0 = performance.now(), dur = 900;
    el.textContent = "0";
    const step = (t) => { if (!el.isConnected) return; const k = Math.min(1, (t - t0) / dur); el.textContent = Math.round(to * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
  const cp = $("wrCopy");
  if (cp) cp.onclick = async () => {
    const d = WRAP.d, txt = `${d.y}年の「見抜きの1年」：${d.n}本の話を体験して、${d.caught}個のサインに気づいた。Lv.${d.lv.lv}「${d.lv.title}」。だまされ体験ラボ ${PAGES_URL}`;
    try { await navigator.clipboard.writeText(txt); $("wrCopied").textContent = "コピーしました"; } catch (e) { $("wrCopied").textContent = txt; }
  };
  const ag = $("wrAgain"); if (ag) ag.onclick = () => wrapGo(0);
  st.querySelectorAll("a[href^='#']").forEach((a) => a.addEventListener("click", () => closeWrap(true)));
  /* 動きを減らす設定のときは、自動では進めない */
  if (!reduced && i < n - 1) { $("wrap").style.setProperty("--dur", "6s"); WRAP.t = setTimeout(() => wrapGo(i + 1), 6000); }
}
function closeWrap(silent) {
  const el = $("wrap"); if (WRAP) clearTimeout(WRAP.t);
  WRAP = null; document.removeEventListener("keydown", wrapKey);
  if (el) el.remove();
  if (!silent && location.hash === "#wrap") history.replaceState(null, "", "#home");
}
/* ===== 撃退バトル：だまし屋と1対1。言葉のサインを読んで、返しのカードを切る ===== */
let BT = null;
const BATTLE = (window.DL && window.DL.battle) || { bosses: [], cards: {}, safe: [], fake: [] };
const btRec = () => store.get("dl3-battle", {}) || {};
const btOpen = (i) => i === 0 || !!btRec()[BATTLE.bosses[i - 1].id] || !!btRec()[BATTLE.bosses[i].id];
const btStars = (n) => `<span class="bx-stars" aria-label="星${n}つ">${[0, 1, 2].map((k) => `<i class="${k < n ? "on" : ""}">★</i>`).join("")}</span>`;
const BT_CRACK = ["M60 6 L54 26 L66 38 L58 56", "M104 44 L84 50 L78 64 L64 62", "M16 78 L36 72 L44 82 L56 76", "M88 112 L78 96 L84 84 L70 76"];
/* 仮面の描き分け：相手ごとに、目・眉・口・持ちものがちがう */
const btStar = (x, y, r) => "M" + Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, q = i % 2 ? r * 0.48 : r; return (x + q * Math.cos(a)).toFixed(1) + " " + (y + q * Math.sin(a)).toFixed(1); }).join("L") + "z";
const btHeart = (x, y) => `M${x} ${y + 11}C${x - 22} ${y - 4} ${x - 9} ${y - 17} ${x} ${y - 6}C${x + 9} ${y - 17} ${x + 22} ${y - 4} ${x} ${y + 11}z`;
const BT_FACE = {
  _: { eye: "M28 62q11-11 22 0q-11 7-22 0zM70 62q11-11 22 0q-11 7-22 0z", brow: "M26 46l24 6M94 46l-24 6", mouth: "M38 90q22 18 44 0" },
  kai: { brow: "M27 53q11-7 22-2M93 47q-11-7-22 0", mouth: "M42 92q26 10 42-10", acc: `<path fill="#D9692B" d="M11 48C10 8 36-6 60-6s50 14 49 54C78 36 42 36 11 48z"/><path fill="#A9481A" d="M76 38c22-6 46-4 58 8c-20 5-40 6-60 3z"/><circle cx="60" cy="-6" r="4" fill="#A9481A"/><circle cx="109" cy="84" r="5" fill="none" stroke="#F0CE7E" stroke-width="3"/>` },
  hayate: { eye: "M26 64l24-6v10zM94 64l-24-6v10z", brow: "M24 54l28 6M96 54l-28 6", mouth: "M38 82h44q-3 32-22 32t-22-32z", mf: "#6D1111", acc: `<path fill="#F7F4EC" d="M10 34Q60 18 110 34v15Q60 33 10 49z"/><path fill="#F7F4EC" d="M108 36l26-14-5 16 9 13-30-3z"/><circle cx="60" cy="33" r="8.5" fill="#D8322B"/><path fill="#F0CE7E" d="M96 92l26 8-7 24-26-8z"/><path stroke="#8A2A16" stroke-width="3" d="M99 104l14 4M97 111l14 4"/>` },
  shiraishi: { eye: "M28 65q11-12 22 0q-11-5-22 0zM70 65q11-12 22 0q-11-5-22 0z", brow: "M29 47q10-4 20 0M91 47q-10-4-20 0", mouth: "M44 93q16 9 32 0", acc: `<g fill="none" stroke="#24364E"><path stroke-width="7" d="M9 66C9 10 34-2 60-2s51 12 51 68"/><path stroke-width="4" d="M9 84q4 28 36 24"/><rect x="23" y="50" width="32" height="25" rx="7" stroke-width="3.5"/><rect x="65" y="50" width="32" height="25" rx="7" stroke-width="3.5"/><path stroke-width="3.5" d="M55 60h10"/></g><rect x="0" y="58" width="16" height="30" rx="8" fill="#24364E"/><rect x="104" y="58" width="16" height="30" rx="8" fill="#24364E"/><circle cx="48" cy="108" r="5" fill="#24364E"/>` },
  rei: { eye: btHeart(39, 64) + btHeart(81, 64), ef: "#B51E63", brow: "M28 48q10-5 20 0M92 48q-10-5-20 0", mouth: "M50 93q10 8 20 0", acc: `<path fill="#6A1F4B" d="M4 96C-6 20 24-8 60-8s66 28 56 104C112 62 100 40 74 26C62 42 36 44 22 44C10 56 10 78 4 96z"/><g fill="#F07BA8" opacity=".7"><circle cx="24" cy="82" r="7"/><circle cx="96" cy="82" r="7"/></g>` },
  zenith: { brow: "M25 44q12-9 25 1M95 44q-12-9-25 1", mouth: "M46 88q14 6 28 0", acc: `<path fill="#F7F4EC" d="M30 84q30 16 60 0q2 46-30 54q-32-8-30-54zM46 88q14 7 28 0q-14 14-28 0z" fill-rule="evenodd"/><path fill="#1B2A44" d="M24 10h72v22q-36-12-72 0z"/><path fill="#26395A" d="M60-22l66 24-66 24L-6 2z"/><path fill="none" stroke="#F0CE7E" stroke-width="3" d="M60 2l46 9v26"/><circle cx="106" cy="40" r="5" fill="#F0CE7E"/><g fill="none" stroke="#C9962E" stroke-width="3.5"><circle cx="81" cy="62" r="17"/><path d="M95 72q8 14 4 30"/></g>` },
  ume: { eye: "M31 63a8 8 0 1 0 16 0a8 8 0 1 0-16 0M73 63a8 8 0 1 0 16 0a8 8 0 1 0-16 0", brow: "M27 51h22M93 51h-22", mouth: "M46 102q14 8 28 0", acc: `<path fill="#E9B824" d="M10 40C10-2 36-16 60-16s50 14 50 56z"/><path fill="#C9950F" d="M53-17h14v56H53z"/><path fill="#E9B824" d="M0 36h120v10H0z"/><path fill="#2B2118" d="M60 82q-13-10-32 7q17 8 32 0q15 8 32 0q-19-17-32-7z"/>` },
  mira: { brow: "M28 42q10-6 20-1M92 42q-10-6-20-1", mouth: "M42 90q18 20 36 0z", mf: "#8E1F5C", acc: `<path fill="#E45FA8" d="M12 30C-22 26-24 76-6 104C-8 74 0 56 16 48zM108 30c34-4 36 46 18 74c2-30-6-48-22-56z"/><path fill="#E45FA8" d="M9 56C6 6 34-6 60-6s54 12 51 62C98 30 80 24 60 28C40 24 22 30 9 56z"/><g fill="#FFD75E" stroke="#9C6B00" stroke-width="2.5" stroke-linejoin="round"><path d="${btStar(38, 63, 20)}"/><path d="${btStar(82, 63, 20)}"/></g><path stroke="#9C6B00" stroke-width="3" d="M56 60h8"/>` },
  shadow: { eye: "M26 60l24 7-22 2zM94 60l-24 7 22 2z", ef: "#FF5A4A", brow: "", mouth: "M46 94h28", mask: "#39414F", acc: `<path fill="#12161E" fill-rule="evenodd" d="M60-18c50 0 70 48 66 152H-6C-10 30 10-18 60-18zM60 14C30 14 20 38 22 66c2 30 22 50 38 50s36-20 38-50c2-28-8-52-38-52z"/><path fill="none" stroke="#2E3644" stroke-width="3" d="M60-18C22-4 12 40 14 90M60-18c38 14 48 58 46 108"/>` },
  kuromaku: { brow: "", mouth: "M40 98q20-9 40 0", acc: `<path fill="#1A1029" opacity=".82" d="M60 6C92 6 108 28 108 62c0 36-24 62-48 62z"/><path fill="#F3EEE2" d="M70 62q11-11 22 0q-11 7-22 0z"/><path fill="#F0CE7E" d="M60 22q12 12 0 24q-12-12 0-24z"/><circle cx="60" cy="34" r="4" fill="#1A1029"/><g stroke="#1A1029" stroke-width="2"><path fill="#E0B27E" d="M14 14q12-12 24 0q0 20-12 24q-12-4-12-24z" transform="rotate(-24 26 18)"/><path fill="#8FC4EC" d="M48-12q12-12 24 0q0 20-12 24q-12-4-12-24z"/><path fill="#EE9AC0" d="M82 14q12-12 24 0q0 20-12 24q-12-4-12-24z" transform="rotate(24 94 18)"/></g>` }
};
function btFace(b, cls = "") {
  const f = { ...BT_FACE._, ...(BT_FACE[b.id] || {}) }, M = "M60 6C92 6 108 28 108 62c0 36-24 62-48 62S12 98 12 62C12 28 28 6 60 6z", ms = f.mask ? ` style="fill:${f.mask}"` : "";
  const half = (s) => `<g class="bx-half ${s}" clip-path="url(#bxc-${s})"><path class="bx-mask"${ms} d="${M}"/>${f.brow ? `<path class="bx-brow" d="${f.brow}"/>` : ""}<path class="bx-eye" d="${f.eye}"${f.ef ? ` style="fill:${f.ef}"` : ""}/><path class="bx-mouth" d="${f.mouth}"${f.mf ? ` style="fill:${f.mf}"` : ""}/></g>`;
  const cr = (s) => `<g class="bx-half ${s}" clip-path="url(#bxc-${s})">${BT_CRACK.map((d, i) => `<path class="bx-cr" data-k="${i}" d="${d}"/>`).join("")}</g>`;
  return `<svg class="bx-face ${cls} fc-${b.id}" style="--h:${b.h}" viewBox="-22 -24 164 168" aria-hidden="true"><defs><clipPath id="bxc-l"><path d="M0 0H62L56 34L66 60L54 92L60 130H0z"/></clipPath><clipPath id="bxc-r"><path d="M62 0H120V130H60L54 92L66 60L56 34z"/></clipPath></defs>
    <g class="bx-true"><circle cx="60" cy="66" r="44"/><path d="M42 58v6M78 58v6M48 90q12-9 24 0"/><path class="bx-sweat" d="M94 40q8 12 0 15q-8-3 0-15z"/></g><path class="bx-mask bx-base"${ms} d="${M}"/>${half("l")}${half("r")}${f.acc ? `<g class="bx-acc">${f.acc}</g>` : ""}${cr("l")}${cr("r")}</svg>`;
}
/* 舞台：相手の手口を表す文字が、うしろをただよう */
const btFly = (b) => `<div class="bx-fly" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => `<span style="--x:${(i * 37 + 6) % 96}%;--t:${7 + (i * 5) % 6}s;--w:-${i * 1.7}s;--z:${18 + (i * 13) % 26}px">${esc(b.pt)}</span>`).join("")}</div>`;
const btAnim = () => !(reduced || prefs.easy);
/* 登場：画面がななめに割れて、向かいあう */
function btVs(b, run) {
  if (!btAnim()) return;
  $("bx").insertAdjacentHTML("beforeend", `<div class="bx-vs" id="bxVs" aria-hidden="true" style="--h:${b.h}"><div class="vs-a">${mascot("vs-m")}<b>あなた</b></div><div class="vs-b">${btFace(b)}<b>${esc(b.n)}</b><small>${esc(run ? "強敵" : b.t)}</small></div><i class="vs-l"></i><strong>対決</strong></div>`);
  const v = $("bxVs"); v.onclick = () => v.remove();
  setTimeout(() => { if (v.isConnected) v.remove(); }, 1900);
}
/* 当たったとき：えらんだ言葉が飛んでいき、火花がちる。まちがえたとき：相手の文字がふりそそぐ */
function btShot(ok, k, fast) {
  const old = $("bxFx"); if (old) old.remove();
  if (!btAnim()) return;
  const b = BT.b;
  $("bxF").insertAdjacentHTML("beforeend", ok
    ? `<div class="bx-fx" id="bxFx" aria-hidden="true"><b class="fx-w">${esc(BATTLE.cards[k][1])}</b><span class="fx-b${fast ? " big" : ""}">${Array.from({ length: fast ? 16 : 10 }, (_, i) => `<i style="--a:${i * 360 / (fast ? 16 : 10) + 9}deg;--l:${60 + (i * 29) % 50}px"></i>`).join("")}</span></div>`
    : `<div class="bx-fx" id="bxFx" aria-hidden="true">${Array.from({ length: 14 }, (_, i) => `<span class="fx-r" style="--x:${(i * 31 + 4) % 96}%;--w:${(i * 0.045).toFixed(2)}s;--z:${24 + (i * 11) % 30}px">${esc(b.pt)}</span>`).join("")}</div>`);
  const el = $("bxFx"); setTimeout(() => { if (el.isConnected) el.remove(); }, 1300);
}
/* 戦いの音楽：効果音をオンにしているときだけ、小さく鳴らす。相手が本性を出すと速くなる */
let btBeat = null;
function btBgm(on) {
  clearInterval(btBeat); btBeat = null;
  if (!on || !prefs.sound) return;
  let i = 0; const line = [110, 0, 110, 131, 0, 110, 98, 104], top = [440, 0, 0, 523, 0, 494, 0, 0, 440, 0, 0, 392, 0, 415, 0, 0];
  const note = (f, type, v, d) => { const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + 0.01; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + 0.02); };
  btBeat = setInterval(() => {
    if (!BT || !actx || document.hidden) return;
    try { const f = line[i % 8], m = top[i % 16]; if (f) note(f, "triangle", 0.09, 0.2); if (BT.mad && m) note(m, "square", 0.018, 0.14); if (i % 4 === 2) note(1900, "square", 0.008, 0.03); } catch (e) {}
    i++;
  }, on === "mad" ? 165 : 215);
}
/* 倒した相手と同じ手口の話へ */
function btStory(b) {
  const l = (b.st || []).map(byId).filter(Boolean);
  return l.length ? `<div class="bx-sto"><b>同じ手口を、物語で体験する</b>${l.map((s) => `<a href="#${s.id}"><span>${esc(s.tag)}</span><small>${esc(s.title)}</small></a>`).join("")}</div>` : "";
}
function openBattle() {
  closeBattle(true);
  document.body.insertAdjacentHTML("beforeend", `<div class="bx" id="bx" role="dialog" aria-modal="true" aria-label="撃退バトル"><div class="bx-in"><button class="bx-x" type="button" id="bxX" aria-label="閉じる">×</button><div id="bxBody"></div></div></div>`);
  $("bxX").onclick = () => { if (BT && BT.run && BT.st !== "end") gtEnd(true); else if (BT) btSelect(); else closeBattle(); };
  document.addEventListener("keydown", btKey);
  document.addEventListener("visibilitychange", btVis);
  document.body.classList.add("bx-lock");
  btSelect(); $("bxX").focus({ preventScroll: true });
}
function closeBattle(silent) {
  btStop(); BT = null; btBgm(false);
  document.removeEventListener("keydown", btKey); document.removeEventListener("visibilitychange", btVis);
  document.body.classList.remove("bx-lock");
  const el = $("bx"); if (el) el.remove();
  if (!silent && location.hash === "#battle") { history.replaceState(null, "", "#challenge"); renderChallenge(); }
}
function btStop() { if (BT) { clearTimeout(BT.t); clearTimeout(BT.nx); BT.t = BT.nx = null; } }
function btKey(e) {
  if (e.key === "Escape") { $("bxX").click(); return; }
  if (!BT || e.ctrlKey || e.metaKey || e.altKey) return;
  if (BT.st === "ask" && /^[1-4]$/.test(e.key)) { const b = document.querySelectorAll("#bxCards button")[+e.key - 1]; if (b) b.click(); }
  else if (BT.st === "charm" && /^[1-3]$/.test(e.key)) { const b = document.querySelectorAll("#bxAct [data-ch]")[+e.key - 1]; if (b) b.click(); }
  else if (e.key === "5" && BT.st === "ask") btUlt();
}
/* 画面をはなれているあいだは、時間を止める */
function btVis() {
  if (!BT || BT.st !== "ask" || !BT.lim) return;
  if (document.hidden) { clearTimeout(BT.t); BT.left -= performance.now() - BT.t0; $("bx").classList.add("paused"); }
  else { $("bx").classList.remove("paused"); BT.t0 = performance.now(); clearTimeout(BT.t); BT.t = setTimeout(() => btAnswer(null), Math.max(600, BT.left)); }
}
const btSlow = () => !!(prefs.btSlow || prefs.easy);
function btSelect() {
  btStop(); BT = null; btBgm(false);
  const rec = btRec(), won = BATTLE.bosses.filter((b) => rec[b.id]).length;
  $("bx").className = "bx";
  $("bxBody").innerHTML = `<div class="bx-sel"><span class="bx-eb">撃退バトル</span><h2>言葉のサインを読んで、<br>言い返せ。</h2>
    <p class="bx-lead">相手の言葉に合う「返しのカード」を切ると、仮面がわれていきます。早いほど、続くほど強い。ただし、ふつうの連絡まで追い返さないこと。</p>
    <div class="bx-opt"><span>${won} / ${BATTLE.bosses.length} 体を撃退</span><span class="bx-os"><button type="button" id="bxSnd" aria-pressed="${!!prefs.sound}">音：${prefs.sound ? "あり" : "なし"}</button><button type="button" id="bxSlow" aria-pressed="${btSlow()}"${prefs.easy ? " disabled" : ""}>時間制限：${btSlow() ? "なし" : "あり"}</button></span></div>
    ${gtCardHTML()}
    <div class="bx-list">${BATTLE.bosses.map((b, i) => { const r = rec[b.id], op = btOpen(i); return `<button type="button" class="bx-foe${r ? " won" : ""}" data-b="${i}"${op ? "" : " disabled"} style="--h:${b.h}">
      ${btFace(b, op ? "" : "sil")}<span class="bx-ft"><b>${op ? esc(b.n) : "？？？"}</b><small>${op ? esc(b.t) : "前の相手を撃退すると現れる"}</small></span>${op ? `<span class="bx-qk">${esc(b.gn)}</span>${btStars(r ? r.s : 0)}` : ""}</button>`; }).join("")}</div></div>`;
  $("bxBody").querySelectorAll("[data-b]").forEach((x) => (x.onclick = () => btStart(+x.dataset.b)));
  $("gtGo").onclick = gtNew;
  $("bxSnd").onclick = () => { $("soundBtn").click(); btSelect(); $("bxSnd").focus({ preventScroll: true }); };
  $("bxSlow").onclick = () => { prefs.btSlow = !prefs.btSlow; savePrefs(); btSelect(); $("bxSlow").focus({ preventScroll: true }); };
  $("bx").scrollTop = 0;
}
function btStart(i, run) {
  btStop();
  const b = run ? gtFoe(BATTLE.bosses[i], run) : BATTLE.bosses[i];
  const fresh = (a) => { const s = shuffle(a); return run ? [...s.filter((l) => run.seen.has(l[1])), ...s.filter((l) => !run.seen.has(l[1]))] : s; };
  const own = fresh(b.lines), rest = b.all || run ? fresh(BATTLE.bosses.filter((x) => x.id !== b.id).flatMap((x) => x.lines)) : [];
  BT = { i, b, hp: b.hp, me: run ? run.me : 5, combo: run ? run.combo : 0, best: run ? run.combo : 0, ult: run && run.c.ready ? 2 : 0, run: run || null, max: 5 + ((run && run.c.heart) || 0), sh: !!(run && run.c.shield), turn: 0, hit: 0, miss: [], mad: false, st: "intro", own, rest, safe: shuffle(BATTLE.safe), fake: shuffle(BATTLE.fake), lim: 0, lastNote: true };
  $("bx").className = "bx fight"; $("bx").style.setProperty("--h", b.h);
  $("bxBody").innerHTML = `<div class="bx-fight" id="bxF">${btFly(b)}
    <div class="bx-top"><div class="bx-nm"><small>${run ? (run.elite ? "強敵" : esc(b.t)) : esc(b.t)}</small><b>${run ? `${run.n}戦目　` : ""}${esc(b.n)}</b></div><div class="bx-hp" role="img" aria-label="相手の仮面" id="bxHp"><i></i><em></em></div></div>
    <div class="bx-ring"><div class="bx-aura"></div>${btFace(b)}<div class="bx-pop" id="bxPop" aria-hidden="true"></div></div>
    <div class="bx-say" id="bxSay" aria-live="polite"><p>${esc(b.open)}</p></div>
    <div class="bx-tm" id="bxTm"><i></i></div>
    <div id="bxAct"><div class="bx-gm"><b>${run && run.elite ? "強敵のクセ「すべての手口」" : `相手のクセ「${esc(b.gn)}」`}</b><span>${run && run.elite ? "せかす・まどわす・とりかえす・おいこむ。勝てば冷静さが1つ回復する。" : esc(b.gt)}</span>${gtCost(run) > 1 ? `<span class="gt-warn">まちがえると、冷静さが${gtCost(run)}つへる</span>` : ""}${run && Object.keys(run.c).length ? `<span class="gt-bag">${gtBag(run.c)}</span>` : ""}<button type="button" class="bx-go" id="bxGo">勝負する</button></div></div>
    <div class="bx-bot"><div class="bx-me" id="bxMe"></div><div class="bx-cb" id="bxCb"></div><button type="button" class="bx-ult" id="bxUlt" disabled><b>みんなに相談</b><i><em></em></i></button></div></div>`;
  $("bxGo").onclick = () => btTurn();
  $("bxUlt").onclick = btUlt;
  btHud(); $("bxGo").focus({ preventScroll: true });
  if (!run || run.elite) btVs(b, run);
  if (!run || !btBeat) btBgm(true);
}
function btHud() {
  const { b } = BT, p = Math.max(0, BT.hp / b.hp);
  $("bxHp").style.setProperty("--p", p); $("bxHp").setAttribute("aria-label", `相手の仮面 のこり${Math.round(p * 100)}%`);
  document.querySelectorAll("#bxF .bx-cr").forEach((c) => c.classList.toggle("on", p < 0.85 - c.dataset.k * 0.22));
  $("bxMe").innerHTML = `<small>冷静さ</small><span role="img" aria-label="のこり${BT.me}">${Array.from({ length: BT.max }, (_, k) => `<i class="${k < BT.me ? "on" : ""}"></i>`).join("")}</span>`;
  $("bxCb").innerHTML = BT.combo >= 2 ? `<b>${BT.combo}</b> 連続` : "";
  $("bxUlt").style.setProperty("--u", BT.ult / btNeed());
  $("bxUlt").disabled = !(BT.ult >= btNeed() && BT.st === "ask");
  $("bxUlt").classList.toggle("ready", BT.ult >= btNeed());
}
function btFx(cls, ms = 500) { const f = $("bxF"); if (!f || reduced) return; f.classList.remove(cls); void f.offsetWidth; f.classList.add(cls); setTimeout(() => f.classList.remove(cls), ms); }
function btPop(t, c) { const p = $("bxPop"); if (p) p.innerHTML = `<span class="${c}">${t}</span>`; }
function btDraw() {
  const { b } = BT;
  /* 割りこみは続けて出さない。2回に1回をこえない範囲で、本物と偽物をまぜる */
  if (!BT.lastNote && Math.random() < b.safe) {
    BT.lastNote = true;
    const real = Math.random() < 0.6;
    if (real) { if (!BT.safe.length) BT.safe = shuffle(BATTLE.safe); const s = BT.safe.pop(); return { cat: "safe", who: s[0], text: s[1], why: s[2], ok: ["safe"] }; }
    if (!BT.fake.length) BT.fake = shuffle(BATTLE.fake); const s = BT.fake.pop(); return { cat: s[3], who: s[0], text: s[1], why: s[2], ok: [s[3], ...(s[4] || [])] };
  }
  BT.lastNote = false;
  const fromRest = BT.rest.length && (BT.turn % 2 === 0 || !BT.own.length);
  if (!fromRest && !BT.own.length) BT.own = shuffle(b.lines);
  const l = fromRest ? BT.rest.pop() : BT.own.pop();
  if (BT.run) BT.run.seen.add(l[1]);
  return { cat: l[0], text: l[1], why: l[2], ok: [l[0], ...(l[3] || [])] };
}
function btTurn() {
  if (!BT) return;
  const vs = $("bxVs"); if (vs) vs.remove();
  const b = BT.b, q = btDraw();
  BT.turn++; BT.q = q; BT.st = "ask";
  BT.gm = b.all ? ["せかす", "まどわす", "とりかえす", "おいこむ"][Math.floor(Math.random() * 4)] : b.gn;
  const others = shuffle(Object.keys(BATTLE.cards).filter((k) => k !== "safe" && !q.ok.includes(k))).slice(0, (q.cat === "safe" ? 3 : 2) - (btCh("glass") ? 1 : 0));
  const cards = shuffle([...new Set([q.cat, "safe", ...others])]);
  const fog = BT.gm === "まどわす" && !btSlow();
  $("bxSay").innerHTML = q.who ? `<div class="bx-note"><small>${esc(q.who)}</small><p>${esc(q.text)}</p></div>` : `<p>${esc(q.text)}</p>`;
  $("bxSay").className = "bx-say in" + (q.who ? " note" : "");
  $("bxPop").innerHTML = "";
  $("bxAct").innerHTML = `<div class="bx-cards${fog ? " fog" : ""}${BT.i >= 2 && !btSlow() ? " hard" : ""}" id="bxCards">${cards.map((k, i) => `<button type="button" data-c="${k}" style="--i:${i}"><kbd>${i + 1}</kbd><small>${esc(BATTLE.cards[k][0])}</small><b>${esc(BATTLE.cards[k][1])}</b></button>`).join("")}</div>`;
  $("bxCards").querySelectorAll("button").forEach((x) => (x.onclick = () => btAnswer(x.dataset.c)));
  BT.lim = btSlow() ? 0 : (BT.gm === "せかす" && b.all ? b.time * 0.8 : b.time) * (BT.mad ? 0.85 : 1) * (BT.rush ? 0.72 : 1) * 1000;
  $("bxF").classList.toggle("rush", !!(BT.rush && BT.lim)); BT.rush = false;
  const tm = $("bxTm"); tm.className = "bx-tm";
  if (BT.lim) { void tm.offsetWidth; tm.style.setProperty("--d", BT.lim + "ms"); tm.className = "bx-tm run"; BT.left = BT.lim; BT.t0 = performance.now(); BT.t = setTimeout(() => btAnswer(null), BT.lim); }
  btHud();
}
function btAnswer(k) {
  if (!BT || BT.st !== "ask") return;
  clearTimeout(BT.t);
  const { q, b } = BT, used = BT.lim ? BT.lim - (BT.left - (performance.now() - BT.t0)) : 0, ok = k !== null && q.ok.includes(k);
  BT.st = "res"; $("bxTm").classList.add("stop");
  document.querySelectorAll("#bxCards button").forEach((x) => { x.disabled = true; x.classList.add(x.dataset.c === q.cat || (ok && x.dataset.c === k) ? "right" : x.dataset.c === k ? "wrong" : "dim"); });
  if (ok) {
    BT.combo++; BT.best = Math.max(BT.best, BT.combo); BT.hit++; BT.ult = Math.min(btNeed(), BT.ult + 1);
    const fast = BT.lim > 0 && used < BT.lim * (0.4 + 0.07 * btCh("bell"));
    let dmg = Math.round(11 * (1 + (0.12 + 0.04 * btCh("thread")) * Math.min(BT.combo - 1, 5)) * (fast ? 1.4 + 0.2 * btCh("bell") : 1));
    if (q.cat === "safe") BT.me = Math.min(BT.max, BT.me + (BT.run ? btCh("kind") : 1));
    BT.hp -= dmg;
    if (BT.gm === "あおる" && BT.combo % 3 === 0) BT.rush = true;
    btShot(true, k, fast);
    btPop(`${fast ? "<small>即答！</small>" : ""}${dmg}`, fast ? "crit" : "hit"); btFx(fast ? "f-crit" : "f-hit"); sfx(fast ? "crit" : "ok");
    btHud(); btTell(true, q.cat === "safe" ? (BT.run && !btCh("kind") ? "ふつうの連絡だと見分けた。" : "ふつうの連絡だと見分けた。冷静さが1つ回復。") : q.why);
    BT.nx = setTimeout(btNext, reduced || btSlow() ? 2200 : 1250);
  } else {
    const guard = BT.sh; BT.sh = false;
    BT.combo = btCh("memo") ? Math.floor(BT.combo / 2) : 0; if (!guard) BT.me = Math.max(0, BT.me - gtCost(BT.run));
    BT.miss.push(q); btShot(false);
    if (BT.gm === "おいこむ") BT.rush = true;
    if (BT.gm === "とりかえす") BT.hp = Math.min(b.hp, BT.hp + 12);
    btPop(guard ? "盾が守った" : k === null ? "時間切れ" : BT.gm === "とりかえす" ? "回復された" : "ニヤリ", "bad"); btFx("f-bad", 600); sfx("stop");
    btHud(); btTell(false, q.why, k);
  }
}
function btTell(ok, why, k) {
  const q = BT.q, old = $("bxTell"); if (old) old.remove();
  const h = ok ? "見抜いた" : k === null ? "考えこんでしまった" : q.cat === "safe" ? "これは、ふつうの連絡" : k === "safe" ? "ふつうに返してしまった" : "サインがちがう";
  $("bxAct").insertAdjacentHTML("beforeend", `<div class="bx-tell ${ok ? "ok" : "ng"}" id="bxTell" role="status"><b>${h}</b><span>${ok ? "" : `正解は「${esc(BATTLE.cards[q.cat][1])}」。`}${esc(why)}</span>${ok ? "" : `<button type="button" class="bx-go" id="bxNext">つぎへ</button>`}</div>`);
  if (!ok) { $("bxNext").onclick = btNext; $("bxNext").focus({ preventScroll: true }); }
}
function btNext() {
  if (!BT) return;
  clearTimeout(BT.nx);
  if (BT.hp <= 0) {
    if (!btAnim()) return btEnd(true);
    const me = BT; BT.st = "fin"; BT.hp = 0; btHud(); sfx("crit"); $("bxF").classList.add("f-fin");
    $("bxF").insertAdjacentHTML("beforeend", `<div class="bx-fin" aria-hidden="true"><b>見破った</b></div>`);
    BT.nx = setTimeout(() => { if (BT !== me) return; $("bxF").classList.remove("f-fin"); document.querySelectorAll("#bxF .bx-fin").forEach((x) => x.remove()); btEnd(true); }, BT.run ? 750 : 1150);
    return;
  }
  if (BT.me <= 0) return btEnd(false);
  if (!BT.mad && (!BT.run || BT.run.elite) && BT.hp <= BT.b.hp / 2) {
    BT.mad = true; BT.st = "mad"; btBgm("mad"); $("bx").classList.add("mad"); btFx("f-mad", 900); sfx("nudge");
    $("bxSay").className = "bx-say in"; $("bxSay").innerHTML = `<p>${esc(BT.b.mad)}</p>`; $("bxPop").innerHTML = "";
    $("bxTm").className = "bx-tm";
    $("bxAct").innerHTML = `<div class="bx-gm"><b>相手が本性を出した</b><span>${btSlow() ? "あと半分。落ち着いて、最後まで見抜こう。" : "ここからは、時間が短くなる。落ち着いて。"}</span><button type="button" class="bx-go" id="bxGo">受けて立つ</button></div>`;
    btHud(); $("bxGo").onclick = btTurn; $("bxGo").focus({ preventScroll: true });
    return;
  }
  btTurn();
}
/* 必殺技：ひとりで戦わない。家族・友だち・188の声が、いっせいに届く */
function btUlt() {
  if (!BT || BT.ult < btNeed() || BT.st !== "ask") return;
  clearTimeout(BT.t); BT.st = "ult"; BT.ult = 0; BT.hp -= 34 + 18 * btCh("voice"); if (!BT.run) BT.me = Math.min(BT.max, BT.me + 1);
  $("bxTm").classList.add("stop"); btHud(); sfx("end");
  document.querySelectorAll("#bxCards button").forEach((x) => (x.disabled = true));
  $("bxF").insertAdjacentHTML("beforeend", `<div class="bx-cut" id="bxCut" role="status"><div class="bx-voices" aria-hidden="true">${[["家族", "それ、変だよ"], ["友だち", "いっしょに断ろう"], ["先生", "相談してくれてよかった"], ["188", "お話、聞かせてください"]].map(([a, t], i) => `<span style="--i:${i}"><small>${a}</small>${t}</span>`).join("")}</div><b>みんなに相談</b></div>`);
  const me = BT;
  BT.nx = setTimeout(() => { if (BT !== me) return; const c = $("bxCut"); if (c) c.remove(); btPop(34 + 18 * btCh("voice"), "crit"); btFx("f-crit"); btHud(); BT.nx = setTimeout(btNext, 750); }, 1700);
}
function btEnd(win) {
  if (BT.run) return win ? gtWin() : gtEnd();
  const me = BT, b = BT.b;
  BT.st = "end"; btStop(); btBgm(false);
  if (win) BT.hp = 0;
  btHud(); $("bxTm").className = "bx-tm"; $("bxPop").innerHTML = "";
  $("bxSay").className = "bx-say in"; $("bxSay").innerHTML = `<p>${esc(win ? b.lose : b.win)}</p>`;
  const stars = win ? (BT.me >= 5 ? 3 : BT.me >= 3 ? 2 : 1) : 0;
  const rec = btRec(), old = rec[b.id], first = win && !old;
  let xp = 5;
  if (win) { rec[b.id] = { s: Math.max(stars, old ? old.s : 0), c: Math.max(BT.best, old ? old.c : 0) }; store.set("dl3-battle", rec); xp = first ? 40 : 15; $("bx").classList.add("won"); sfx("end"); setTimeout(() => { if (BT === me) confetti(); }, 700); }
  else { $("bx").classList.add("lost"); sfx("stop"); }
  addXP(xp); checkAch();
  const nx = BATTLE.bosses[BT.i + 1];
  const miss = [...new Map(BT.miss.map((q) => [q.text, q])).values()].slice(0, 5);
  $("bxAct").innerHTML = `<div class="bx-end"><h2>${win ? "撃退！" : "だまされてしまった"}</h2>${win ? btStars(stars) : ""}
    ${win ? `<p class="bx-tr"><small>${esc(b.n)}の正体</small>${esc(b.truth)}</p>` : `<p class="bx-tr"><small>もう一度やれば、勝てる</small>まちがえた言葉のポイントを見てから、再戦しよう。</p>`}
    <div class="bx-num"><span><b>${BT.hit}</b>見抜いた</span><span><b>${BT.best}</b>最大連続</span><span><b>+${xp}</b>XP</span></div>
    ${miss.length ? `<div class="bx-rev"><b>まちがえた言葉</b>${miss.map((q) => `<p><span>「${esc(q.text)}」</span><small>${esc(BATTLE.cards[q.cat][0])}：${esc(q.why)}</small></p>`).join("")}</div>` : `<p class="bx-perf">一度もまどわされなかった。</p>`}
    ${btStory(b)}
    <div class="bx-btns">${win && nx ? `<button type="button" class="bx-go" id="bxNxt">${first ? "つぎの相手が現れた" : "つぎの相手へ"}</button>` : ""}<button type="button" class="bx-go${win && nx ? " sub" : ""}" id="bxRe">${win ? "もう一度戦う" : "再戦する"}</button><button type="button" class="bx-go sub" id="bxBk">相手をえらぶ</button></div></div>`;
  $("bxF").classList.add("over");
  if ($("bxNxt")) $("bxNxt").onclick = () => btStart(me.i + 1);
  $("bxRe").onclick = () => btStart(me.i); $("bxBk").onclick = btSelect;
  ($("bxNxt") || $("bxRe")).focus({ preventScroll: true });
}
/* ===== 連戦：負けるまで戦い、1体ごとに「お守り」を1つえらんで強くなる ===== */
const GT_RANK = [[0, "これから"], [1, "見習い"], [3, "用心ぶかい人"], [6, "見抜き役"], [10, "町の守り手"], [15, "だまし屋泣かせ"], [20, "仮面くだき"], [30, "だれにも、だまされない人"]];
const gtRec = () => store.get("dl3-gaunt", null) || { n: 0, c: 0 };
const gtRank = (n) => GT_RANK.filter(([k]) => n >= k).pop()[1];
const btCh = (k) => (BT && BT.run && BT.run.c[k]) || 0;
const btNeed = () => (btCh("phone") ? 3 : 4);
function gtNew() { gtNext({ n: 1, won: 0, me: 5, combo: 0, best: 0, hit: 0, miss: [], c: {}, seen: new Set(), last: -1, t0: gtRec().n }); }
function gtNext(run) {
  /* 同じ相手は続けて出さない。黒幕は5戦ごとの強敵にだけまざる */
  const elite = run.n % 5 === 0, pool = BATTLE.bosses.map((b, i) => i).filter((i) => i !== run.last && (elite || !BATTLE.bosses[i].all));
  const i = elite && run.n % 10 === 0 ? BATTLE.bosses.length - 1 : pool[Math.floor(Math.random() * pool.length)];
  run.last = i; run.elite = elite;
  btStart(i, run);
}
function gtFoe(b, run) {
  const h = Math.round((50 + run.n * 10 + run.n * run.n * 0.5) * (run.elite ? 1.35 : 1));
  return { ...b, hp: h, all: b.all || run.elite, time: Math.max(5.5, Math.min(b.time, 11) - run.n * 0.1) * (1 + 0.15 * (run.c.breath || 0)) };
}
/* 先へ進むほど、まちがいが重くなる */
const gtCost = (run) => (!run || run.n <= 10 ? 1 : run.n <= 20 ? 2 : 3);
function gtSave(run) { const r = gtRec(); if (run.won > r.n || run.best > r.c) store.set("dl3-gaunt", { n: Math.max(r.n, run.won), c: Math.max(r.c, run.best) }); }
function gtCarry() { const r = BT.run; r.me = BT.me; r.combo = BT.combo; r.best = Math.max(r.best, BT.best); r.hit += BT.hit; r.miss.push(...BT.miss); BT.hit = 0; BT.miss = []; }
function gtCharms(c, full, n = 3) { return shuffle(Object.keys(BATTLE.charms).filter((k) => !(full && k === "rest") && (c[k] || 0) < BATTLE.charms[k][3])).slice(0, n); }
const gtBag = (c) => Object.entries(c).map(([k, v]) => `<i title="${esc(BATTLE.charms[k][0])}：${esc(BATTLE.charms[k][2])}" aria-label="${esc(BATTLE.charms[k][0])}${v > 1 ? v + "個" : ""}">${BATTLE.charms[k][1]}${v > 1 ? `<sub>${v}</sub>` : ""}</i>`).join("");
/* 勝ったら：仮面がわれて、お守りを1つえらぶ */
function gtWin() {
  const me = BT, run = BT.run, b = BT.b;
  BT.st = "charm"; BT.hp = 0; run.won++; btHud(); gtCarry(); gtSave(run); checkAch();
  $("bx").classList.add("won"); sfx("end");
  $("bxTm").className = "bx-tm"; $("bxPop").innerHTML = "";
  $("bxSay").className = "bx-say in"; $("bxSay").innerHTML = `<p>${esc(b.lose)}</p>`;
  const rec = run.won === run.t0 + 1 && run.t0 > 0, picks = gtCharms(run.c, run.me >= BT.max);
  $("bxF").classList.add("over");
  $("bxAct").innerHTML = `<div class="gt-pick"><h2>${run.won}人抜き${rec ? `<small>自己ベスト更新</small>` : ""}</h2><p>お守りを1つえらんで、つぎへ</p>
    <div class="gt-list">${picks.map((k, i) => { const [n, ic, t] = BATTLE.charms[k], v = run.c[k] || 0; return `<button type="button" data-ch="${k}" style="--i:${i}"><i aria-hidden="true">${ic}</i><span><b>${esc(n)}${v ? `　${v + 1}個目` : ""}</b><small>${esc(t)}</small></span></button>`; }).join("")}</div>
    <div class="gt-st"><span>冷静さ ${run.me}</span>${Object.keys(run.c).length ? `<span class="gt-bag">${gtBag(run.c)}</span>` : ""}</div></div>`;
  $("bxAct").querySelectorAll("[data-ch]").forEach((x) => (x.onclick = () => { if (BT !== me || BT.st !== "charm") return; BT.st = "go"; gtTake(run, x.dataset.ch); x.classList.add("got"); sfx("ok"); BT.nx = setTimeout(() => { run.n++; gtNext(run); }, reduced ? 100 : 420); }));
  $("bxAct").querySelector("[data-ch]").focus({ preventScroll: true });
}
function gtTake(run, k) {
  run.c[k] = (run.c[k] || 0) + 1;
  const max = 5 + (run.c.heart || 0);
  run.me = Math.min(max, run.me + (k === "rest" ? 2 : k === "heart" ? 1 : 0) + (run.elite ? 1 : 0));
  if (k === "rest") delete run.c.rest;
}
function gtEnd(quit) {
  const b = BT.b, run = BT.run;
  btStop(); btBgm(false); BT.st = "end"; gtCarry(); gtSave(run);
  const xp = 5 + run.won * 6; addXP(xp); checkAch(); sfx(run.won ? "end" : "stop");
  $("bx").classList.remove("won"); $("bx").classList.add("lost");
  $("bxF").classList.add("over"); $("bxTm").className = "bx-tm"; $("bxPop").innerHTML = "";
  const cut = $("bxCut"); if (cut) cut.remove();
  $("bxSay").className = "bx-say in"; $("bxSay").innerHTML = `<p>${esc(quit ? "……にげるのか。まあ、それが正解かもな。" : b.win)}</p>`;
  const rec = run.won > run.t0, nx = GT_RANK.find(([k]) => k > run.won);
  const cnt = {}; run.miss.forEach((q) => (cnt[q.cat] = (cnt[q.cat] || 0) + 1));
  const weak = Object.entries(cnt).sort((x, y) => y[1] - x[1])[0];
  const miss = [...new Map(run.miss.map((q) => [q.text, q])).values()].slice(-5);
  $("bxAct").innerHTML = `<div class="bx-end"><h2>${run.won}人抜き</h2>${rec ? `<span class="gt-new">自己ベスト更新</span>` : ""}
    <p class="bx-tr"><small>今回の称号</small>${esc(gtRank(run.won))}${nx ? `<small>あと${nx[0] - run.won}人で「${esc(nx[1])}」</small>` : ""}</p>
    <div class="bx-num"><span><b>${run.hit}</b>見抜いた</span><span><b>${run.best}</b>最大連続</span><span><b>+${xp}</b>XP</span></div>
    ${Object.keys(run.c).length ? `<div class="gt-st"><span class="gt-bag">${gtBag(run.c)}</span></div>` : ""}
    ${weak ? `<p class="bx-tr"><small>つぎに気をつけたいサイン</small>${esc(BATTLE.cards[weak[0]][0])}（${weak[1]}回）</p>` : ""}
    ${miss.length ? `<div class="bx-rev"><b>まちがえた言葉</b>${miss.map((q) => `<p><span>「${esc(q.text)}」</span><small>${esc(BATTLE.cards[q.cat][0])}：${esc(q.why)}</small></p>`).join("")}</div>` : ""}
    <div class="bx-btns"><button type="button" class="bx-go" id="bxRe">もう一度いどむ</button><button type="button" class="bx-go sub" id="gtCopy">結果をコピー</button><button type="button" class="bx-go sub" id="bxBk">もどる</button></div></div>`;
  $("bxRe").onclick = gtNew; $("bxBk").onclick = btSelect;
  $("gtCopy").onclick = async () => { const t = `だまし屋を${run.won}人抜き！（最大${run.best}連続）称号「${gtRank(run.won)}」 #だまされ体験ラボ ${PAGES_URL}#battle`; try { await navigator.clipboard.writeText(t); toast("コピーしました"); } catch (e) { toast("コピーできませんでした"); } };
  $("bxRe").focus({ preventScroll: true }); $("bx").scrollTop = 0;
}
function gtCardHTML() {
  const op = btOpen(1), r = gtRec();
  return `<button type="button" class="gt-in" id="gtGo"${op ? "" : " disabled"}><span class="gt-fan" aria-hidden="true">${BATTLE.bosses.slice(1, 4).map((b) => btFace(b)).join("")}</span><span class="bx-ft"><small>${op ? "負けるまで続く" : "カイ先輩を撃退すると、挑戦できる"}</small><b>連戦</b><span>${r.n ? `最高 ${r.n}人抜き「${esc(gtRank(r.n))}」` : "1体ごとに、お守りで強くなる"}</span></span></button>`;
}
/* ホームの大きな入口 */
function battleBannerHTML() {
  const rec = btRec(), won = BATTLE.bosses.filter((b) => rec[b.id]).length, i = BATTLE.bosses.findIndex((x) => !rec[x.id]), b = BATTLE.bosses[i < 0 ? BATTLE.bosses.length - 1 : i];
  if (!b) return "";
  return `<a class="bx-ban" href="#battle" style="--h:${b.h}">${btFly(b)}<span class="bx-bf">${btFace(b)}</span><span class="bx-bt"><small>撃退バトル　${won} / ${BATTLE.bosses.length} 体${gtRec().n ? `　連戦 最高${gtRec().n}人抜き` : ""}</small><b>${won === BATTLE.bosses.length ? "全員撃退。つぎは連戦で、何人抜ける？" : `${esc(b.n)}が、待っている`}</b><q>${esc(b.open)}</q></span><i class="bx-bg">${won ? "つづきを戦う" : "戦う"}</i></a>`;
}
/* ===== 長編ミステリー：会話・調べる・推理で進む、全4章の物語 ===== */
const STORIES = window.DL ? [DL.story, DL.story2, DL.story3].filter(Boolean) : [];
let STORY = STORIES[0] || null;
const CX_CAST = Object.assign({}, ...STORIES.map((s) => s.cast));
let CX = null;
const cxRec = (s = STORY) => store.get("dl3-case" + s.id, null) || { ch: 0, trust: 3, ev: [], ends: [] };
/* 背景の絵 */
const CX_BG = (() => {
  const win = (x, y, w, h, sky) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${sky}"/><path d="M${x + w / 2} ${y}v${h}M${x} ${y + h / 2}h${w}" stroke="#F3EEE2" stroke-width="5"/><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#F3EEE2" stroke-width="8"/>`;
  const desks = (c, t) => [30, 170, 310, 450].map((x, i) => `<path d="M${x} 318h112l10 16H${x - 10}z" fill="${t}"/><path d="M${x + 4} 334v66M${x + 108} 334v66" stroke="${c}" stroke-width="6"/>`).join("");
  const room = (wall, floor, sky, t, c, light) => `<rect width="600" height="400" fill="${wall}"/><rect y="300" width="600" height="100" fill="${floor}"/>${[20, 160, 300].map((x) => win(x, 60, 120, 150, sky)).join("")}<rect x="446" y="70" width="190" height="130" fill="#2F5546" stroke="#A67C4E" stroke-width="7"/>${light}${desks(c, t)}`;
  return {
    class: room("#E6DCC6", "#B98F62", "#9CCBE8", "#D9AE78", "#6B7683", `<path d="M20 210l-60 190h200L140 210zM160 210l-30 190h190L280 210z" fill="#FFF" opacity=".16"/>`),
    dusk: room("#8E5A4C", "#5A3630", "#F6A04D", "#A9653F", "#3A2E38", `<circle cx="220" cy="150" r="32" fill="#FFE29A"/><path d="M20 210l-20 190h240L140 210zM160 210l30 190h230L280 210z" fill="#FFB45C" opacity=".32"/>`),
    fest: room("#F1E3C4", "#C39A69", "#8FD0F0", "#E2B67F", "#6B7683", `${Array.from({ length: 15 }, (_, i) => `<path d="M${i * 42} ${24 + 14 * Math.sin(i / 14 * Math.PI)}h34l-17 34z" fill="${["#D8322B", "#F0CE7E", "#3E8E7E", "#4E7FC4"][i % 4]}"/>`).join("")}`),
    library: `<rect width="600" height="400" fill="#4A3527"/><rect y="320" width="600" height="80" fill="#2F211A"/>${[0, 1, 2].map((r) => `<rect y="${98 + r * 98}" width="600" height="10" fill="#7A583C"/>${Array.from({ length: 34 }, (_, i) => `<rect x="${i * 18 + 2}" y="${98 + r * 98 - 52 - (i * 7 + r * 5) % 24}" width="15" height="${52 + (i * 7 + r * 5) % 24}" fill="${["#8E3B35", "#36597A", "#C79A4B", "#4E6B4B", "#6B4A72", "#B9A98C"][(i * 5 + r) % 6]}"/>`).join("")}`).join("")}<path d="M300 0l-170 400h340z" fill="#FFE2A6" opacity=".14"/>`,
    night: `<rect width="600" height="400" fill="#14213A"/>${Array.from({ length: 34 }, (_, i) => `<circle cx="${(i * 89) % 600}" cy="${(i * 47) % 190}" r="${1 + i % 3 * 0.6}" fill="#F3EEE2" opacity=".8"/>`).join("")}<circle cx="486" cy="70" r="34" fill="#F6E7B8"/><circle cx="472" cy="62" r="30" fill="#14213A"/><path d="M0 230l90-60 90 60v170H0zM400 250l110-70 110 70v150H400z" fill="#0C1526"/><rect x="28" y="262" width="44" height="44" fill="#F0B95A"/><rect x="104" y="262" width="44" height="44" fill="#0A1220"/><rect x="470" y="276" width="80" height="124" fill="#F0B95A"/><rect y="372" width="600" height="28" fill="#0A1220"/><path d="M280 140v232" stroke="#0A1220" stroke-width="8"/><path d="M280 144l-110 256h220z" fill="#FFE2A6" opacity=".16"/><circle cx="280" cy="142" r="10" fill="#FFE2A6"/>`,
    staff: `<rect width="600" height="400" fill="#D3DBD8"/><rect y="310" width="600" height="90" fill="#8F9C98"/>${win(40, 60, 170, 130, "#B9D6E6")}<rect x="250" y="50" width="320" height="170" fill="#F7F4EC" stroke="#A9B4B0" stroke-width="6"/>${[0, 1, 2, 3].map((i) => `<path d="M270 ${84 + i * 34}h${[250, 190, 270, 150][i]}" stroke="#B9C2BE" stroke-width="8"/>`).join("")}<rect x="-10" y="300" width="620" height="22" fill="#6F7D79"/><rect x="60" y="262" width="66" height="40" fill="#F7F4EC"/><rect x="420" y="246" width="86" height="56" rx="5" fill="#2B3A3A"/>`
  };
})();
const CX_HAIR = {
  bob: ["M34 96C22 30 60 12 100 12s78 18 66 84c-2 22-6 38-14 48H48C40 134 36 118 34 96z", "M44 84C44 44 66 30 100 30s56 14 56 54c-18-4-30-16-36-28C106 76 72 84 44 84z"],
  spike: ["M40 92C34 50 62 24 100 24s66 26 60 68z", "M42 80L30 54l18 0-4-26 22 8 8-24 20 16 18-20 12 22 24-8-2 26 22 4-10 28C146 70 136 58 122 60C100 66 66 62 42 80z"],
  long: ["M32 96C20 28 60 10 100 10s80 18 68 86c-4 50 2 78 10 104H22C30 174 36 146 32 96z", "M44 88C44 46 62 30 98 28C78 50 66 78 44 88zM156 88C156 46 138 30 98 28C112 54 132 78 156 88z"],
  short: ["M38 84C34 32 64 16 100 16s66 16 62 68z", "M44 76C46 42 70 34 100 34s54 8 56 42C142 60 122 54 96 54S58 60 44 76z"]
};
const CX_MOOD = {
  normal: ["M82 118q18 8 36 0", "M66 74h20M114 74h20", 6.5], smile: ["M80 114q20 20 40 0z", "M66 72q10-6 20 0M114 72q10-6 20 0", 6.5], sad: ["M84 124q16-10 32 0", "M64 78q12-10 22-8M136 78q-12-10-22-8", 6], angry: ["M82 122q18-8 36 0", "M64 68l22 9M136 68l-22 9", 6], shock: ["M92 116a8 10 0 1 0 16 0a8 10 0 1 0-16 0", "M64 66q12-6 22 0M114 66q12-6 22 0", 8]
};
function cxFace(k, mood = "normal") {
  if (k === "minuke") return `<div class="cx-min">${mascot("cx-mm")}</div>`;
  const c = CX_CAST[k]; if (!c) return "";
  if (c.sil) return `<svg viewBox="0 0 200 240" class="cx-p" aria-hidden="true"><path d="M10 240q4-62 50-76C30 130 34 26 100 20c66 6 70 110 40 144q46 14 50 76z" fill="#0A1220" stroke="#B4483C" stroke-width="4"/><path d="M58 96c0-34 18-50 42-50s42 16 42 50-18 56-42 56-42-22-42-56z" fill="#1B1420"/><text x="100" y="104" text-anchor="middle" font-size="50" fill="#E8574A" font-weight="700">？</text></svg>`;
  const [bk, fr] = CX_HAIR[c.st], [mo, br, er] = CX_MOOD[mood] || CX_MOOD.normal;
  return `<svg viewBox="0 0 200 240" class="cx-p" aria-hidden="true"><path d="${bk}" fill="${c.hair}"/><path d="M14 240q4-62 62-70h48q58 8 62 70z" fill="${c.top}"/><path d="M76 168l24 34 24-34-10-6H86z" fill="#F7F4EC"/>${c.tie ? `<path d="M92 190h16l6 50H86z" fill="${c.tie}"/>` : ""}<path d="M84 138h32v32q-16 14-32 0z" fill="#E9B993"/><path d="M46 82C46 50 70 38 100 38s54 12 54 44c0 40-26 68-54 68S46 122 46 82z" fill="#F6CFAC"/>
    <g class="cx-eye"><ellipse cx="76" cy="92" rx="${er}" ry="${er + 3}" fill="#22283A"/><ellipse cx="124" cy="92" rx="${er}" ry="${er + 3}" fill="#22283A"/><circle cx="78" cy="88" r="2.4" fill="#FFF"/><circle cx="126" cy="88" r="2.4" fill="#FFF"/></g><path d="${br}" stroke="${c.hair}" stroke-width="4.5" fill="none" stroke-linecap="round"/><path d="${mo}" stroke="#8C3F36" stroke-width="4" fill="${mood === "smile" || mood === "shock" ? "#8C3F36" : "none"}" stroke-linecap="round" stroke-linejoin="round"/>
    ${mood === "sad" ? `<path class="cx-tear" d="M70 106q7 11 0 14q-8-3 0-14z" fill="#7DB9E8"/>` : ""}${mood === "shock" ? `<path d="M150 44l10-16M162 58l18-6" stroke="#F0CE7E" stroke-width="5" stroke-linecap="round"/>` : ""}${c.gl ? `<g fill="none" stroke="#3A3A3A" stroke-width="3.5"><rect x="60" y="80" width="32" height="25" rx="8"/><rect x="108" y="80" width="32" height="25" rx="8"/><path d="M92 90h16"/></g>` : ""}<path d="${fr}" fill="${c.hair}"/></svg>`;
}
/* 第2話の場面 */
Object.assign(CX_BG, (() => {
  const w = (x, y, a, b, c) => `<rect x="${x}" y="${y}" width="${a}" height="${b}" fill="${c}"/>`;
  const house = (x, y, s, r, c) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M0 40h80v60H0z" fill="${c}"/><path d="M-10 44L40 0l50 44z" fill="${r}"/><path d="M12 58h20v18H12zM50 58h18v42H50z" fill="#33425A"/></g>`;
  return {
    myroom: `${w(0, 0, 600, 400, "#C9D6DC")}${w(0, 310, 600, 90, "#A98A66")}${w(60, 50, 170, 140, "#DCEBF3")}<path d="M145 50v140M60 120h170" stroke="#FFF" stroke-width="7"/><rect x="60" y="50" width="170" height="140" fill="none" stroke="#FFF" stroke-width="9"/>${w(330, 60, 230, 12, "#8A6A4A")}${[0, 1, 2, 3, 4, 5, 6].map((i) => w(342 + i * 24, 14 + i % 3 * 5, 19, 46 - i % 3 * 5, ["#C8553D", "#3E8E7E", "#D6A94B", "#4E7FC4"][i % 4])).join("")}${w(280, 270, 320, 16, "#8A6A4A")}${w(300, 286, 14, 110, "#6E5238")}${w(560, 286, 14, 110, "#6E5238")}${w(400, 236, 80, 34, "#F7F4EC")}`,
    street: `${w(0, 0, 600, 400, "#BBD3E2")}<circle cx="480" cy="66" r="30" fill="#FFF3C9"/>${house(-10, 130, 1.8, "#7A4A3C", "#E8DCC4")}${house(150, 160, 1.5, "#3F5E78", "#F0E8D8")}${house(300, 120, 1.9, "#8A6A4A", "#DCE3E0")}${house(480, 150, 1.6, "#A34A3C", "#EFE2C8")}${w(0, 308, 600, 92, "#6E7681")}<path d="M0 354h600" stroke="#F3EEE2" stroke-width="6" stroke-dasharray="44 30"/>${w(0, 300, 600, 12, "#C6CBD0")}`,
    cafe: `${w(0, 0, 600, 400, "#4C3A30")}${w(40, 60, 230, 130, "#24322C")}<path d="M62 90h120M62 116h170M62 142h90" stroke="#E9E2D0" stroke-width="6"/>${[340, 430, 520].map((x) => `<path d="M${x} 0v70" stroke="#1E1713" stroke-width="4"/><path d="M${x - 26} 94q26-46 52 0z" fill="#D6A94B"/><path d="M${x - 26} 94l-40 150h132l-40-150z" fill="#FFE2A6" opacity=".12"/>`).join("")}${w(0, 280, 600, 120, "#7A5A40")}${w(0, 270, 600, 16, "#C79A6B")}${w(60, 226, 90, 44, "#B9C0C4")}<path d="M430 246h36v24h-36z" fill="#F7F4EC"/>`,
    bank: `${w(0, 0, 600, 400, "#DDE3E6")}${w(0, 0, 600, 56, "#33507A")}<path d="M40 28h170" stroke="#F3EEE2" stroke-width="12"/>${[0, 1, 2].map((i) => `${w(20 + i * 196, 90, 168, 150, "#F3F6F7")}<circle cx="${104 + i * 196}" cy="116" r="17" fill="#C9962E"/>`).join("")}${w(0, 262, 600, 138, "#8C9AA6")}${w(0, 250, 600, 18, "#C5CED5")}`,
    park: `${w(0, 0, 600, 400, "#C4DCE6")}<path d="M0 230q150-60 300-10t300-20v200H0z" fill="#A8B98A"/>${[70, 210, 520].map((x, i) => `<path d="M${x} 270v-130M${x} 200l-40-44M${x} 180l36-46M${x} 156l-16-46" stroke="#6E5238" stroke-width="${12 - i}" stroke-linecap="round"/>`).join("")}${w(330, 256, 150, 10, "#9A6B40")}${w(330, 228, 150, 10, "#9A6B40")}${w(342, 228, 8, 70, "#4B4F55")}${w(460, 228, 8, 70, "#4B4F55")}<path d="M0 330q300-40 600 0v70H0z" fill="#CDBB98"/>`,
    tatami: `${w(0, 0, 600, 400, "#C9B48E")}${[0, 1, 2, 3].map((i) => `${w(150 + i * 82, 40, 76, 230, "#F8F3E4")}<path d="M${188 + i * 82} 40v230M${150 + i * 82} 97h76M${150 + i * 82} 154h76M${150 + i * 82} 211h76" stroke="#8A6A44" stroke-width="3"/>`).join("")}${w(0, 26, 600, 14, "#6E5238")}${w(0, 270, 600, 130, "#A9A468")}<path d="M0 330h600M200 270l-70 130M400 270l70 130" stroke="#5E6140" stroke-width="7"/><circle cx="74" cy="106" r="38" fill="#F7F4EC" stroke="#5B4330" stroke-width="8"/><path d="M74 106h22M74 106V80" stroke="#22283A" stroke-width="5" stroke-linecap="round"/>${w(506, 180, 70, 90, "#6E5238")}<path d="M540 180q-22-30 0-52q24 22 0 52z" fill="#C8354A"/>`,
    door: `${w(0, 0, 600, 400, "#6A5646")}${w(180, 40, 240, 330, "#3E2E24")}${w(196, 56, 208, 314, "#8E7458")}${[0, 1, 2, 3].map((i) => w(212 + i * 48, 72, 32, 200, "#D9CDA9")).join("")}${w(470, 130, 84, 110, "#E6E2D8")}${w(482, 142, 60, 46, "#26384A")}<circle cx="512" cy="212" r="10" fill="#C9962E"/>${w(0, 360, 600, 40, "#4A3A2E")}<path d="M196 56l-90 344h390L404 56z" fill="#FFB45C" opacity=".14"/>`
  };
})());
CX_HAIR.bun = ["M78 20a22 18 0 1 0 44 0a22 18 0 1 0-44 0zM38 88C32 40 62 20 100 20s68 20 62 68z", "M44 84C42 46 68 32 100 32s58 14 56 52C146 60 124 50 100 48C76 50 54 60 44 84z"];
const cxAmb = { class: "dust", dusk: "dust", library: "dust", tatami: "dust", fest: "petal", park: "leaf", street: "leaf", night: "star" };
/* 場面の音楽：効果音がオンのときだけ、小さく鳴る */
const CX_SONG = { calm: [420, [262, 330, 392, 523, 392, 330], [131, 175]], tense: [300, [220, 0, 262, 0, 247, 0, 311, 0], [110, 104]], night: [520, [220, 262, 330, 0, 294, 262], [110, 87]], fest: [270, [392, 494, 587, 494, 523, 659, 784, 659], [196, 131]] };
let cxBeat = null, cxTune = "";
function cxBgm(k) {
  if (k && k === cxTune && cxBeat && prefs.sound) return;
  clearInterval(cxBeat); cxBeat = null; cxTune = k || "";
  if (!k || !prefs.sound) return;
  const [ms, top, bass] = CX_SONG[k]; let i = 0;
  const note = (f, type, v, d) => { const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + 0.01; o.type = type; o.frequency.value = f; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + d); o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + 0.02); };
  cxBeat = setInterval(() => {
    if (!(CX || MW || NW || KT || SG || KK) || !actx || document.hidden) return;
    try { const f = top[i % top.length]; if (f) note(f, "sine", 0.035, ms / 400); if (i % 8 === 0) note(bass[(i / 8) % bass.length], "triangle", 0.05, ms / 160); } catch (e) {}
    i++;
  }, ms);
}
const cxClock = (t) => { const m = STORY.clock + t; return `${Math.floor(m / 60) - 12}:${String(m % 60).padStart(2, "0")}`; };
function cxTime(m) { CX.time += m; cxHud(); const c = $("cxCk"); if (c && !reduced) { c.classList.remove("tick"); void c.offsetWidth; c.classList.add("tick"); } }
function cxEnding(g) { const e = STORY.ends[g]; CX.fin = g; CX.q = [["t", e.h, e.s], ...e.steps, ["last"]]; cxNext(); }
function cxAir(bg) {
  const am = cxAmb[bg], el = $("cxAmb"); el.className = "cx-amb " + (am || "");
  el.innerHTML = am ? Array.from({ length: 14 }, (_, i) => `<i style="--x:${(i * 37 + 5) % 97}%;--y:${(i * 23 + 4) % 60}%;--t:${7 + (i * 5) % 8}s;--w:-${(i * 1.9).toFixed(1)}s"></i>`).join("") : "";
  cxBgm(bg === "fest" || bg === "night" ? bg : bg === "apt" || bg === "train" ? "night" : ["dusk", "door", "street", "gate"].includes(bg) ? "tense" : "calm");
}
/* 着信とベル */
function cxRing(who, tx) {
  const bell = who === "玄関のベル"; $("cxWho").innerHTML = ""; $("cxWho").dataset.k = ""; cxBgm("tense"); sfx("stop");
  $("cxUi").innerHTML = `<div class="cx-ring${bell ? " bell" : ""}"><span aria-hidden="true"><i></i><i></i><b>${bell ? "鈴" : "電"}</b></span><small>${esc(tx)}</small><strong>${esc(who)}</strong><button type="button" class="bx-go" id="rgGo">${bell ? "画面を見る" : "電話に出る"}</button></div>`;
  $("rgGo").onclick = cxNext; $("rgGo").focus({ preventScroll: true });
}
function cxGet(k) {
  const e = STORY.ev[k]; if (!CX.ev.includes(k)) CX.ev.push(k); cxHud(); sfx("ok");
  cxSay("n", `「${e[0]}」を手に入れた。${e[2]}`); $("cxWho").innerHTML = `<div class="cx-gt"><i>${e[1]}</i><b>${esc(e[0])}</b></div>`;
}
/* 町の地図：どこへ行くかで、時計がすすむ */
const CX_TOWN = `<svg viewBox="0 0 400 400" preserveAspectRatio="none" aria-hidden="true"><rect width="400" height="400" fill="#CBD6B4"/><path d="M-10 250C80 220 120 330 220 310S330 220 410 250v44C330 262 300 350 220 354S80 268-10 296z" fill="#8FBAD0"/><path d="M-10 190H410M200-10V410M320-10V190M88 190V-10M60 410V190" stroke="#F7F4EC" stroke-width="20" fill="none"/><path d="M-10 98L410 84" stroke="#59626E" stroke-width="7"/><path d="M-10 98L410 84" stroke="#F7F4EC" stroke-width="3" stroke-dasharray="9 9"/>${[[20, 30], [120, 24], [150, 50], [230, 30], [264, 46], [120, 140], [250, 140], [350, 140], [230, 220], [340, 214], [12, 214], [130, 214], [300, 330], [350, 360], [240, 370], [100, 350]].map(([x, y], i) => `<path d="M${x} ${y + 12}h26v18h-26z" fill="#F0E8D8"/><path d="M${x - 4} ${y + 13}l17-14 17 14z" fill="${["#A34A3C", "#3F5E78", "#8A6A4A", "#5E7A5A"][i % 4]}"/>`).join("")}${[[60, 130], [40, 160], [110, 168], [376, 60], [280, 372], [20, 350], [168, 372]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="11" fill="#7F9A68"/>`).join("")}</svg>`;
function cxMap() {
  if (CX.time >= STORY.limit) return cxEnding("late");
  const P = STORY.map.places, left = STORY.limit - CX.time, at = P.find((p) => p.id === CX.at) || { x: 50, y: 60 };
  $("cxWho").innerHTML = ""; $("cxWho").dataset.k = ""; cxBgm("tense");
  $("cxUi").innerHTML = `<div class="cx-town"><div class="tw-h"><b>どこへ行く？</b><span>約束の3時まで、あと<strong>${left}</strong>分</span></div><div class="tw-m">${CX_TOWN}<span class="tw-me" id="twMe" style="left:${at.x}%;top:${at.y}%" aria-hidden="true">${mascot("tw-mm")}</span>${P.map((p) => { const dn = CX.fl.includes(p.id); return `<button type="button" data-p="${p.id}" class="${p.go ? "go" : ""}" style="left:${p.x}%;top:${p.y}%"${dn ? " disabled" : ""}><b>${esc(p.n)}</b><small>${dn ? "すんだ" : `${p.m}分`}</small></button>`; }).join("")}</div><i class="tw-b" style="--v:${left / STORY.limit}"></i></div>`;
  $("cxUi").querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => {
    const p = P.find((x) => x.id === b.dataset.p), me = CX; $("cxUi").querySelectorAll("[data-p]").forEach((x) => (x.disabled = true));
    const go = () => { if (CX !== me) return; if (p.id !== "p110") CX.at = p.id; CX.fl.push(p.id); cxTime(p.m); CX.q = [...p.steps, ...(p.go ? [] : [["map"]])]; cxNext(); };
    if (reduced || prefs.easy) return go();
    b.classList.add("sel"); if (p.id !== "p110") { $("twMe").style.left = p.x + "%"; $("twMe").style.top = p.y + "%"; } sfx("ok"); setTimeout(go, 850);
  }));
}
/* 説得：証拠を見せるか、そばで話を聞くか。どちらも時間がすすむ */
function cxObj(id) {
  const O = STORY.obj[id];
  const late = () => { if (CX.time < STORY.limit) return false; CX.q = []; cxSay("n", "ボーン、ボーン。柱時計が3時を打った。おばあちゃんは立ち上がり、玄関へ歩いていった。", "", () => cxEnding("late")); return true; };
  const ask = () => {
    const box = $("cxBox"); if (!box) return; box.classList.add("claim", "soft");
    box.insertAdjacentHTML("afterend", `<div class="cx-act"><button type="button" class="bx-go" id="clGo">証拠を見せる<small>3分</small></button><button type="button" class="bx-go sub" id="obLi">そばで話を聞く<small>25分</small></button></div>`);
    $("clGo").onclick = () => cxNote(judge); $("obLi").onclick = () => { cxTime(25); cxTrust(1); if (!late()) { CX.q.unshift(...O.listen); cxNext(); } }; $("clGo").focus({ preventScroll: true });
  };
  const show = () => cxSay(O.who, O.tx, O.m, ask);
  const judge = (e) => { const ok = O.ok.includes(e); cxTime(ok ? 3 : 5); sfx(ok ? "ok" : "stop"); if (late()) return; if (ok) { CX.q.unshift(...O.win); cxNext(); } else cxSay(O.who, O.ng, "sad", show); };
  show();
}
/* 第3話の場面 */
Object.assign(CX_BG, {
  apt: `<rect width="600" height="400" fill="#232B40"/><rect y="312" width="600" height="88" fill="#1A2032"/><rect x="50" y="46" width="180" height="150" fill="#0E1728"/><path d="M50 196l28-40 26 20 30-54 34 48 24-26 38 52z" fill="#1C2A44"/>${[[70, 176], [112, 184], [140, 150], [150, 170], [186, 180], [206, 176]].map(([x, y]) => `<rect x="${x}" y="${y}" width="6" height="8" fill="#F0CE7E"/>`).join("")}<rect x="50" y="46" width="180" height="150" fill="none" stroke="#4A5674" stroke-width="8"/><path d="M140 46v150" stroke="#4A5674" stroke-width="6"/><rect x="330" y="250" width="270" height="70" fill="#38435F"/><rect x="330" y="226" width="270" height="34" rx="12" fill="#56648A"/><path d="M430 0v66" stroke="#0E1728" stroke-width="5"/><path d="M398 92q32-52 64 0z" fill="#8A97B8"/><path d="M398 92L300 400h260L462 92z" fill="#BFD2FF" opacity=".09"/><rect x="260" y="262" width="46" height="58" fill="#7A583C"/>`,
  train: `<rect width="600" height="400" fill="#C9CED3"/><rect x="0" y="60" width="600" height="160" fill="#A9C6DA"/>${[0, 90, 170, 280, 380, 480, 560].map((x, i) => `<rect x="${x}" y="${120 + (i * 31) % 50}" width="${60 + (i * 17) % 40}" height="110" fill="#7F97AA"/>`).join("")}${[-10, 190, 390, 590].map((x) => `<rect x="${x}" y="50" width="22" height="180" fill="#E6E9EB"/>`).join("")}<rect y="222" width="600" height="14" fill="#8D959C"/><rect y="250" width="600" height="60" fill="#3E7A66"/><rect y="304" width="600" height="20" fill="#2F5E4F"/><rect y="324" width="600" height="76" fill="#868E95"/><path d="M0 26h600" stroke="#8D959C" stroke-width="7"/>${[60, 160, 260, 360, 460, 560].map((x) => `<path d="M${x} 26v30" stroke="#F3EEE2" stroke-width="5"/><circle cx="${x}" cy="68" r="13" fill="none" stroke="#F3EEE2" stroke-width="6"/>`).join("")}`,
  gate: `<rect width="600" height="400" fill="#E0B98E"/><circle cx="110" cy="90" r="36" fill="#FFE9B0"/><path d="M170 150L330 60l160 90z" fill="#A34A3C"/><rect x="196" y="150" width="270" height="160" fill="#EFE2C8"/><rect x="296" y="180" width="78" height="130" fill="#7A583C"/><rect x="306" y="190" width="58" height="80" fill="#D9CDA9"/><rect x="220" y="190" width="54" height="50" fill="#5E7486"/><rect y="300" width="600" height="100" fill="#8E8576"/><path d="M0 240h170v76H0zM500 240h100v76H500z" fill="#B7AA94"/><path d="M0 240h170M500 240h100" stroke="#6E6554" stroke-width="10"/><circle cx="520" cy="196" r="62" fill="#3F6B4A"/>${[[490, 170], [530, 160], [556, 200], [510, 214], [480, 208], [534, 232]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="9" fill="#C8354A"/><circle cx="${x}" cy="${y}" r="3.4" fill="#F0CE7E"/>`).join("")}<rect x="150" y="262" width="16" height="24" fill="#F7F4EC"/>`
});
Object.assign(cxAmb, { apt: "star", gate: "petal" });
/* 消えるメッセージ：消える前におすと、証拠として残る */
function cxChat(id) {
  const C = STORY.chat[id], me = CX, slow = !btAnim() || btSlow(); let got = 0;
  $("cxWho").innerHTML = ""; $("cxWho").dataset.k = ""; cxBgm("tense");
  $("cxUi").innerHTML = `<div class="cx-chat"><div class="ch-hd"><i aria-hidden="true">K</i><b>${esc(C.h)}</b><span>${slow ? "おして残そう" : "消える前に、おして残そう"}</span></div><div class="ch-ms" id="chMs" role="log" aria-live="polite"></div><button type="button" class="bx-go" id="chGo" disabled>メッセージを待っている……</button></div>`;
  const keys = C.msgs.filter((m) => m[1]).length, ok = () => CX === me && $("chMs");
  const add = (i) => {
    if (!ok()) return;
    if (i >= C.msgs.length) return setTimeout(fin, slow ? 0 : 5200);
    const [tx, ev, mine] = C.msgs[i], b = document.createElement(mine ? "div" : "button"), life = 5200 + tx.length * 40;
    b.className = "ch-m" + (mine ? " mine" : ""); b.innerHTML = `<span>${esc(tx)}</span>${mine || slow ? "" : `<i style="--d:${life}ms" aria-hidden="true"></i>`}`;
    $("chMs").appendChild(b); $("chMs").scrollTop = 9999; if (!mine) sfx("ok"); CX.log.push([mine ? "リク" : "K", tx]);
    if (!mine) {
      b.type = "button"; let dead = false;
      const tm = slow ? 0 : setTimeout(() => { if (!ok() || b.classList.contains("shot")) return; dead = true; b.disabled = true; b.classList.add("gone"); b.innerHTML = "<span>メッセージは消えました</span>"; }, life);
      b.onclick = () => {
        if (dead || b.classList.contains("shot")) return;
        clearTimeout(tm); b.classList.add("shot"); b.insertAdjacentHTML("beforeend", `<em>${ev ? "証拠になる" : "残した"}</em>`); sfx(ev ? "crit" : "ok");
        if (ev && !CX.ev.includes(ev)) { CX.ev.push(ev); got++; cxHud(); }
      };
    }
    setTimeout(() => add(i + 1), slow ? 0 : 1100 + tx.length * 45);
  };
  const fin = () => {
    if (!ok()) return; const g = $("chGo"); g.disabled = false; g.textContent = slow ? "読み終わった" : got >= keys ? "証拠を残せた。つづける" : "大事な言葉が、消えてしまった……"; g.onclick = cxNext;
  };
  add(0);
}
/* 人物のつながり：結末を見るたびに、3つの事件の線がつながっていく */
const CX_WEB = { n: [["haru", 0, 17, 14], ["sota", 0, 17, 47], ["mio", 0, 17, 81], ["k", 9, 50, 47], ["oba", 1, 83, 30], ["kenta", 1, 83, 70], ["riku", 2, 50, 84]], l: [["haru", "sota", 0, "うたがわれた"], ["mio", "k", 0, "乗っ取られた"], ["sota", "k", 0, "口座を売った"], ["oba", "k", 1, "電話が来た"], ["kenta", "oba", 1, "孫"], ["riku", "k", 2, "おどされた"], ["riku", "oba", 3, "玄関で会った"]] };
function cxWeb() {
  const dn = STORIES.map((s) => cxRec(s).ends.length > 0), all = dn.every(Boolean), on = (k) => (k === 9 ? dn.some(Boolean) : k === 3 ? dn[1] && dn[2] : dn[k]), P = Object.fromEntries(CX_WEB.n.map((x) => [x[0], x]));
  const ls = CX_WEB.l.filter((l) => on(l[2]));
  $("cx").insertAdjacentHTML("beforeend", `<div class="cx-note" id="cxNote" role="dialog" aria-label="人物のつながり"><div><h3>人物のつながり</h3><div class="wb"><svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${ls.map((l, i) => `<path class="ln" style="--w:${i * 0.18}s" d="M${P[l[0]][2]} ${P[l[0]][3]}L${P[l[1]][2]} ${P[l[1]][3]}"/>`).join("")}</svg>${CX_WEB.n.map(([k, s, x, y]) => `<span class="wb-n${on(s) ? "" : " off"}${k === "k" ? " k" : ""}" style="left:${x}%;top:${y}%"><i aria-hidden="true">${on(s) ? cxFace(k, "normal") : "？"}</i><b>${on(s) ? esc(CX_CAST[k].n) : "まだ会っていない"}</b></span>`).join("")}</div><ul class="wb-l">${ls.map((l) => `<li><b>${esc(CX_CAST[l[0]].n)}</b> と <b>${esc(CX_CAST[l[1]].n)}</b>：${esc(l[3])}</li>`).join("") || "<li>どれかの話を最後まで読むと、線がつながっていく。</li>"}</ul>${all ? `<p class="wb-t">Tシャツのお金が消えた口座も、おばあちゃんへの電話も、リクのスーツも、同じ「K」の指示だった。Kは、一度も顔を見せていない。だから、ひとりで見抜くより、だれかに話すほうが強い。</p>` : ""}<button type="button" class="bx-go sub" id="cxNc">とじる</button></div></div>`);
  $("cxNc").onclick = () => { $("cxNote").remove(); $("cxWb").focus({ preventScroll: true }); }; $("cxNc").focus({ preventScroll: true });
}
function openCase(i) {
  closeCase(true); STORY = STORIES[i] || STORIES[0];
  if (!STORY) return;
  document.body.insertAdjacentHTML("beforeend", `<div class="cx" id="cx" role="dialog" aria-modal="true" aria-label="長編ミステリー ${esc(STORY.title)}"><div class="cx-in" id="cxIn"></div></div>`);
  document.addEventListener("keydown", cxKey); document.body.classList.add("bx-lock"); cxMenu();
}
function closeCase(silent) {
  if (CX) clearInterval(CX.ty); CX = null; cxBgm(); document.removeEventListener("keydown", cxKey);
  const el = $("cx"); if (el) { el.remove(); document.body.classList.remove("bx-lock"); }
  if (!silent && location.hash.startsWith("#story")) { history.replaceState(null, "", "#home"); showView("home"); }
}
function cxKey(e) {
  if (e.key === "Escape") { const n = $("cxNote"); if (n) n.remove(); else if (CX) cxMenu(); else closeCase(); return; }
  if (!CX || $("cxNote") || !["Enter", " "].includes(e.key) || (e.target.closest && e.target.closest("button"))) return;
  if ($("cxBox")) { e.preventDefault(); cxTap(); }
}
function cxMenu() {
  if (CX) clearInterval(CX.ty); CX = null; cxBgm();
  const r = cxRec(), E = Object.keys(STORY.ends);
  $("cx").setAttribute("aria-label", "長編ミステリー " + STORY.title);
  $("cxIn").innerHTML = `<div class="cx-title"><svg class="cx-bg" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${CX_BG[STORY.bg]}</svg><button class="cx-x" type="button" id="cxX" aria-label="閉じる">×</button><button type="button" class="cx-snd" id="cxSnd" aria-pressed="${!!prefs.sound}">音：${prefs.sound ? "あり" : "なし"}</button>
    <div class="cx-cast" aria-hidden="true">${STORY.faces.map((f) => cxFace(...f)).join("")}</div>
    <div class="cx-tt"><div class="cx-bk" role="group" aria-label="話をえらぶ">${STORIES.map((s, i) => { const q = cxRec(s); return `<button type="button" data-st="${i}" aria-pressed="${s === STORY}"><small>第${i + 1}話　結末 ${q.ends.length}/${Object.keys(s.ends).length}</small><b>${esc(s.title)}</b></button>`; }).join("")}</div>
    <span>長編ミステリー　全${STORY.chapters.length}章${STORY.clock ? "　時間制限あり" : ""}</span><h2>${esc(STORY.title)}</h2><p>${esc(STORY.lead)}</p>
    <button type="button" class="cx-wb" id="cxWb">人物のつながりを見る</button>
    <div class="cx-chs">${STORY.chapters.map((c, i) => `<button type="button" data-ch="${i}"${i <= r.ch ? "" : " disabled"}><i>${i + 1}</i><span><b>${i <= r.ch ? esc(c.t) : "まだ読めない"}</b><small>${i <= r.ch ? esc(c.s) : "前の章を終えると開く"}</small></span>${i < r.ch || r.ends.length ? `<em>読了</em>` : i === r.ch ? `<em class="now">${i ? "つづき" : "はじめる"}</em>` : ""}</button>`).join("")}</div>
    ${r.ends.length ? `<div class="cx-er"><b>見つけた結末 ${r.ends.length} / ${E.length}</b><ul>${E.map((k) => `<li class="${r.ends.includes(k) ? "on" : ""}">${r.ends.includes(k) ? esc(STORY.ends[k].h) : "？？？"}</li>`).join("")}</ul></div>` : ""}</div></div>`;
  $("cxX").onclick = () => closeCase(); $("cxWb").onclick = cxWeb;
  $("cxSnd").onclick = () => { $("soundBtn").click(); cxMenu(); $("cxSnd").focus({ preventScroll: true }); };
  $("cxIn").querySelectorAll("[data-ch]").forEach((b) => (b.onclick = () => cxStart(+b.dataset.ch)));
  $("cxIn").querySelectorAll("[data-st]").forEach((b) => (b.onclick = () => { STORY = STORIES[+b.dataset.st]; cxMenu(); $("cxIn").querySelector(`[data-st="${b.dataset.st}"]`).focus({ preventScroll: true }); }));
  $("cx").scrollTop = 0; $("cxX").focus({ preventScroll: true });
}
function cxStart(i) {
  const r = cxRec(), sv = (r.at || {})[i] || { trust: 3, ev: [] }, c = STORY.chapters[i];
  CX = { i, trust: sv.trust, ev: [...sv.ev], time: sv.time || 0, fl: [...(sv.fl || [])], log: [], q: [["t", c.t, c.s], ...c.steps], bg: "class", ty: null };
  $("cxIn").innerHTML = `<div class="cx-stage"><svg class="cx-bg" id="cxBg" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true"></svg><div class="cx-amb" id="cxAmb" aria-hidden="true"></div><div class="cx-hud"><button class="cx-x" type="button" id="cxX" aria-label="章の一覧にもどる">×</button><span id="cxTr"></span>${STORY.clock ? `<span id="cxCk"></span>` : ""}<button type="button" class="cx-ev" id="cxEv"></button></div>
    <div class="cx-who" id="cxWho" aria-hidden="true"></div><div class="cx-ui" id="cxUi"></div></div>`;
  $("cxX").onclick = cxMenu; $("cxEv").onclick = () => cxNote(); $("cx").scrollTop = 0;
  cxHud(); cxNext();
}
function cxHud(d) {
  const M = STORY.meter || { n: "みんなとの信頼", lv: ["とぎれそう", "うすい", "ふつう", "つながっている", "強い"] }, w = M.lv[Math.max(0, Math.min(4, CX.trust - 1))];
  $("cxTr").innerHTML = `<small>${M.n}</small><b>${w}</b><i style="--v:${Math.max(0.06, Math.min(1, CX.trust / 7))}"></i>`;
  $("cxEv").textContent = `ノート ${CX.ev.length || ""}`;
  if (STORY.clock) { $("cxCk").innerHTML = `<small>いま</small><b>${cxClock(CX.time)}</b>`; $("cxCk").classList.toggle("hot", STORY.limit - CX.time <= 30); }
  if (d && !reduced) { const t = $("cxTr"); t.className = ""; void t.offsetWidth; t.className = d > 0 ? "up" : "down"; }
}
function cxTrust(d) { if (!d) return; CX.trust = Math.max(0, CX.trust + d); cxHud(d); const M = STORY.meter; toast(d > 0 ? (M ? M.up : "信頼が深まった") : M ? M.down : "信頼がうすれた"); }
function cxNote(pick) {
  const old = $("cxNote"); if (old) old.remove();
  $("cx").insertAdjacentHTML("beforeend", `<div class="cx-note" id="cxNote" role="dialog" aria-label="証拠ノート"><div><h3>${pick ? "どの証拠をつきつける？" : "証拠ノート"}</h3><div class="cx-evs">${CX.ev.map((k) => { const [n, ic, t] = STORY.ev[k]; return pick ? `<button type="button" data-e="${k}"><i aria-hidden="true">${ic}</i><span><b>${esc(n)}</b><small>${esc(t)}</small></span></button>` : `<div><i aria-hidden="true">${ic}</i><span><b>${esc(n)}</b><small>${esc(t)}</small></span></div>`; }).join("") || "<p>まだ、証拠はない。</p>"}</div>${!pick && CX.log.length ? `<h3>この章の会話</h3><div class="cx-log">${CX.log.map(([w, t]) => `<p>${w ? `<b>${esc(w)}</b>` : ""}${esc(t)}</p>`).join("")}</div>` : ""}<button type="button" class="bx-go sub" id="cxNc">とじる</button></div></div>`);
  const close = () => { const n = $("cxNote"); if (n) n.remove(); };
  $("cxNc").onclick = close; $("cxNc").focus({ preventScroll: true });
  if (pick) $("cxNote").querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => { close(); pick(b.dataset.e); }));
}
function cxSay(who, text, mood, after) {
  const c = STORY.cast[who] || CX_CAST[who], w = $("cxWho"); CX.log.push([c ? c.n : who === "me" ? "心の声" : "", text]); if (CX.log.length > 60) CX.log.shift();
  if (c) { const key = who + (mood || ""); if (w.dataset.k !== key) { const same = w.dataset.w === who; w.dataset.k = key; w.dataset.w = who; w.innerHTML = cxFace(who, mood); w.className = "cx-who m-" + (mood || "normal") + (same ? " same" : ""); } }
  else if (who === "n") { w.innerHTML = ""; w.dataset.k = w.dataset.w = ""; }
  else w.classList.add("off");
  $("cxUi").innerHTML = `<button type="button" class="cx-box ${c ? "" : who}" id="cxBox">${c ? `<b>${esc(c.n)}<small>${esc(c.r)}</small></b>` : ""}<span class="sr">${esc(text)}</span><p aria-hidden="true"></p><i class="cx-nx" aria-hidden="true"></i></button>`;
  const p = $("cxBox").querySelector("p"); let i = 0;
  clearInterval(CX.ty);
  CX.full = () => { clearInterval(CX.ty); CX.ty = null; p.textContent = text; $("cxBox").classList.add("done"); };
  CX.after = after || cxNext;
  if (reduced || prefs.easy) CX.full();
  else CX.ty = setInterval(() => { i++; p.textContent = text.slice(0, i); if (i >= text.length) CX.full(); }, 32);
  $("cxBox").onclick = cxTap; $("cxBox").focus({ preventScroll: true });
}
function cxTap() { if (!CX) return; if (CX.ty) CX.full(); else if (CX.after) { const f = CX.after; CX.after = null; f(); } }
function cxNext() {
  if (!CX) return;
  const s = CX.q.shift(); if (!s) return cxMenu();
  const [k, a, b, m] = s;
  if (k === "bg") { CX.bg = a; const g = $("cxBg"); g.innerHTML = CX_BG[a]; g.classList.remove("in"); void g.getBoundingClientRect(); g.classList.add("in"); $("cxWho").innerHTML = ""; $("cxWho").dataset.k = ""; cxAir(a); return cxNext(); }
  if (k === "s") return cxSay(a, b, m);
  if (k === "n" || k === "me") return cxSay(k, a);
  if (k === "t") {
    $("cxUi").innerHTML = `<button type="button" class="cx-ct" id="cxCt"><small>${CX.fin ? "結末" : `第${CX.i + 1}章`}</small><b>${esc(a)}</b><span>${esc(b)}</span></button>`;
    $("cxCt").onclick = cxNext; $("cxCt").focus({ preventScroll: true }); sfx("end"); return;
  }
  if (k === "c") {
    $("cxUi").innerHTML = `<div class="cx-cs"><p>どうする？</p>${shuffle(a.map((x, i) => [x, i])).map(([x, i]) => `<button type="button" data-i="${i}"${x[3] > CX.trust ? " disabled" : ""}>${esc(x[0])}${x[3] > CX.trust ? `<small>${esc(STORY.meter.lock)}</small>` : ""}</button>`).join("")}</div>`;
    $("cxUi").querySelectorAll("[data-i]").forEach((x) => (x.onclick = () => { const o = a[+x.dataset.i]; cxTrust(o[1]); CX.q.unshift(...(o[2] || [])); cxNext(); }));
    return;
  }
  if (k === "chat") return cxChat(a);
  if (k === "if") { CX.q.unshift(...(a(CX) ? b : m)); return cxNext(); }
  if (k === "ed") return cxEnding(a);
  if (k === "ring") return cxRing(a, b);
  if (k === "get") return cxGet(a);
  if (k === "map") return cxMap();
  if (k === "obj") return cxObj(a);
  if (k === "chk") return CX.time >= STORY.limit ? cxEnding("late") : cxNext();
  if (k === "look") return cxLook(a);
  if (k === "claim") return cxClaim(a);
  if (k === "order") return cxOrder(a);
  if (k === "end") return cxChEnd();
  if (k === "fin") return cxEnding(STORY.fin(CX));
  if (k === "last") return cxLast();
}
/* 調べる：スマホや教室の気になるところを、自分でさがす */
function cxLook(id) {
  const L = STORY.look[id], seen = new Set(); $("cxWho").innerHTML = ""; $("cxWho").dataset.k = "";
  const evs = L.items.filter((x) => x[2]).length;
  $("cxUi").innerHTML = `<div class="cx-look ${L.kind}"><div class="lk-h"><b>${esc(L.h)}</b><span id="lkN"></span></div><div class="lk-l">${L.items.map((x, i) => `<button type="button" data-i="${i}">${esc(x[0])}</button>`).join("")}</div><div class="lk-r" id="lkR" role="status">気になるところを、おして調べよう。</div><button type="button" class="bx-go" id="lkGo" disabled>調べ終わった</button></div>`;
  const upd = () => { const n = L.items.filter((x, i) => x[2] && seen.has(i)).length; $("lkN").textContent = `証拠 ${n} / ${evs}`; $("lkGo").disabled = n < evs; };
  upd();
  $("cxUi").querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => {
    const i = +b.dataset.i, x = L.items[i], got = x[2] && !CX.ev.includes(x[2]); seen.add(i); b.classList.add(x[2] ? "hit" : "seen");
    if (got) { CX.ev.push(x[2]); cxHud(); sfx("ok"); }
    $("lkR").className = "lk-r" + (x[2] ? " got" : ""); void $("lkR").offsetWidth; $("lkR").classList.add("in");
    $("lkR").innerHTML = `${x[2] ? `<b><i aria-hidden="true">${STORY.ev[x[2]][1]}</i>証拠「${esc(STORY.ev[x[2]][0])}」</b>` : ""}${esc(x[1])}`; upd();
  }));
  $("lkGo").onclick = cxNext;
}
/* 推理：言葉に合わない証拠をつきつける */
function cxClaim(id) {
  const C = STORY.claim[id]; let miss = 0;
  const show = () => cxSay(C.who, C.tx, C.m || (C.who === "mio" ? "sad" : "angry"), ask);
  const ask = () => {
    const box = $("cxBox"); if (!box) return; box.classList.add("claim");
    box.insertAdjacentHTML("afterend", `<div class="cx-act"><button type="button" class="bx-go" id="clGo">証拠をつきつける</button><button type="button" class="bx-go sub" id="clHint">ミヌケに聞く</button></div>`);
    $("clGo").onclick = () => cxNote(judge); $("clHint").onclick = () => cxSay("minuke", C.hint, "", show); $("clGo").focus({ preventScroll: true });
  };
  const judge = (e) => {
    if (C.ok.includes(e)) {
      sfx("crit"); const go = () => { CX.q.unshift(...C.win); cxNext(); };
      if (reduced || prefs.easy) return go();
      $("cx").insertAdjacentHTML("beforeend", `<div class="cx-cut" id="cxCut" aria-hidden="true"><i>${STORY.ev[e][1]}</i><b>そこが、ちがう</b></div>`);
      const me = CX; setTimeout(() => { const c = $("cxCut"); if (c) c.remove(); if (CX === me) go(); }, 1250);
    } else {
      miss++; sfx("stop"); if (miss % 2 === 0) cxTrust(-1);
      cxSay("minuke", miss < 2 ? `「${STORY.ev[e][0]}」では、この言葉はくずせないみたい。もう一度考えよう。` : C.hint, "", show);
    }
  };
  show();
}
function cxOrder(id) {
  const O = STORY.order[id]; let sel = []; const ix = shuffle(O.items.map((_, i) => i)); $("cxWho").innerHTML = ""; $("cxWho").dataset.k = "";
  const draw = (msg) => {
    $("cxUi").innerHTML = `<div class="cx-look"><div class="lk-h"><b>${esc(O.h)}</b></div><div class="lk-l">${ix.map((i) => `<button type="button" data-i="${i}" class="${sel.includes(i) ? "hit" : ""}">${sel.includes(i) ? `<i>${sel.indexOf(i) + 1}</i>` : ""}${esc(O.items[i])}</button>`).join("")}</div><div class="lk-r" role="status">${esc(msg || "動く順番に、おしていこう。")}</div></div>`;
    $("cxUi").querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => {
      const i = +b.dataset.i; sel = sel.includes(i) ? sel.filter((x) => x !== i) : [...sel, i];
      if (sel.length < O.items.length) return draw();
      if (O.alt.some((a) => a.join() === sel.join())) { sfx("ok"); CX.q.unshift(["n", O.win]); cxNext(); } else { sel = []; sfx("stop"); draw(O.ng); }
    }));
  };
  draw();
}
function cxChEnd() {
  const r = cxRec(), n = CX.i + 1; r.ch = Math.max(r.ch, n); r.at = { ...(r.at || {}), [n]: { trust: CX.trust, ev: CX.ev, time: CX.time, fl: CX.fl } }; store.set("dl3-case" + STORY.id, r); addXP(20);
  const c = STORY.chapters[n];
  $("cxWho").innerHTML = ""; $("cxUi").innerHTML = `<div class="cx-ce"><small>第${n}章　おわり</small><p>つぎは「${esc(c.t)}」</p><button type="button" class="bx-go" id="ceGo">つづきを読む</button><button type="button" class="bx-go sub" id="ceBk">ここまでにする</button></div>`;
  $("ceGo").onclick = () => cxStart(n); $("ceBk").onclick = cxMenu; $("ceGo").focus({ preventScroll: true });
}
function cxLast() {
  const g = CX.fin, e = STORY.ends[g], r = cxRec(), first = !r.ends.includes(g);
  if (first) r.ends.push(g);
  if (!STORY.clock && CX.i < STORY.chapters.length - 1) { const nx = CX.i + 1; r.ch = Math.max(r.ch, nx); r.at = { ...(r.at || {}), [nx]: { trust: CX.trust, ev: CX.ev, time: CX.time, fl: CX.fl } }; }
  store.set("dl3-case" + STORY.id, r); addXP(first ? 80 : 20); checkAch(); if (g === "good") confetti();
  $("cxWho").innerHTML = ""; $("cxUi").innerHTML = `<div class="cx-ce fin"><small>結末 ${r.ends.length} / ${Object.keys(STORY.ends).length}</small><h2>${esc(e.h)}</h2><p>${esc(e.p)}</p><p class="cx-nt">${esc(STORY.note)}</p>${e.hint && r.ends.length < Object.keys(STORY.ends).length ? `<p class="cx-hn">${esc(e.hint)}</p>` : ""}<div class="bx-btns"><a class="bx-go" href="#battle">だまし屋たちと戦う</a><button type="button" class="bx-go sub" id="ceBk">章の一覧へ</button></div></div>`;
  $("ceBk").onclick = cxMenu; $("ceBk").focus({ preventScroll: true });
}
function caseBannerHTML() {
  if (!STORY) return "";
  let i = STORIES.findIndex((s) => !cxRec(s).ends.length); if (i < 0) i = STORIES.length - 1;
  const s = STORIES[i], r = cxRec(s), done = r.ends.length, bg = (k) => `<svg class="cx-bg" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${CX_BG[k]}</svg>`;
  return `<div class="cx-bw"><a class="cx-ban" href="#story${i ? i + 1 : ""}">${bg(s.bg)}<span class="cx-bc" aria-hidden="true">${s.faces.slice(1).map((f) => cxFace(...f)).join("")}</span><span class="cx-bt"><small>長編ミステリー　第${i + 1}話</small><b>${esc(s.title)}</b><span>${done ? `結末 ${done} / ${Object.keys(s.ends).length} を発見` : r.ch ? `第${r.ch + 1}章「${esc(s.chapters[r.ch].t)}」から` : esc(s.tease)}</span><i>${r.ch && !done ? "つづきを読む" : done ? "もう一度読む" : "読みはじめる"}</i></span></a><div class="cx-po">${STORIES.map((o, j) => { if (j === i) return ""; const n = cxRec(o).ends.length; return `<a href="#story${j ? j + 1 : ""}">${bg(o.bg)}<span class="po-f" aria-hidden="true">${cxFace(...o.faces[1])}</span><span class="po-t"><small>第${j + 1}話　${n ? `結末 ${n}/${Object.keys(o.ends).length}` : "まだ読んでいない"}</small><b>${esc(o.title)}</b></span></a>`; }).join("")}</div></div>`;
}
/* ===== 見抜きの町：トップの町の絵と、町の相談所 ===== */
const TOWN = (window.DL && window.DL.town) || null;
if (TOWN) Object.assign(CX_CAST, TOWN.cast);
CX_HAIR.twin = ["M16 100a18 32 0 1 1 36 0a18 32 0 1 1-36 0zM148 100a18 32 0 1 1 36 0a18 32 0 1 1-36 0zM34 74h20v30H34zM146 74h20v30h-20zM40 88C32 40 62 20 100 20s68 20 60 68z", "M44 84C44 46 66 32 100 32s56 14 56 52c-20-4-34-14-42-28C100 72 72 82 44 84z"];
CX_HAIR.band = ["M38 80C34 30 64 14 100 14s66 16 62 66z", "M42 62h116v18H42zM156 60l24-12-6 18 14 12-32 2z"];
const tnRec = () => store.get("dl3-town", null) || { n: 0, s: {} };
const tnDays = () => TOWN.q.length / 3;
const tnStarSum = (r) => Object.values(r.s).reduce((a, b) => a + b, 0);
const tnTime = () => { const h = new Date().getHours(); return h >= 5 && h < 10 ? ["morn", "おはよう"] : h >= 10 && h < 16 ? ["day", "こんにちは"] : h >= 16 && h < 19 ? ["eve", "おかえり"] : ["night", "こんばんは"]; };
const VT_B = (() => {
  const W = (x, y, w = 16, h = 18) => `<rect class="vt-w" x="${x}" y="${y}" width="${w}" height="${h}" rx="2"/>`, R = (x, y, w, h, c) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}"/>`;
  return {
    news: `${R(34, 40, 172, 102, "#8C5A44")}${R(26, 32, 188, 12, "#6B4032")}${R(52, 8, 136, 30, "#F4EBD6")}<text x="120" y="30" text-anchor="middle" font-size="19" font-weight="700" fill="#22201C">見抜き新聞</text>${[48, 82, 142, 176].map((x) => W(x, 54, 20, 26)).join("")}${R(98, 92, 44, 50, "#3B2A20")}${W(103, 98, 15, 38)}${W(122, 98, 15, 38)}${R(44, 96, 44, 46, "#4A5568")}<circle cx="66" cy="112" r="10" fill="#C5CED6"/>${R(56, 124, 34, 8, "#F4EBD6")}${[0, 1, 2, 3].map((i) => R(158 - i, 134 - i * 7, 40 + i * 2, 6, i % 2 ? "#E4D8BE" : "#F4EBD6")).join("")}`,
    watch: `<path d="M0 142Q60 74 120 70t120 72z" fill="#33593A"/><circle cx="120" cy="58" r="44" fill="#F6E7B8"/>${R(66, 44, 14, 98, "#A5332A")}${R(160, 44, 14, 98, "#A5332A")}<path d="M34 24q86 18 172 0l6 16q-92 18-184 0z" fill="#C8443C"/>${R(52, 58, 136, 10, "#C8443C")}<path d="M100 142l8-52h24l8 52z" fill="#8B8794"/><path d="M104 118h32M106 104h28M102 131h36" stroke="#5E5A68" stroke-width="3"/>${[40, 200].map((x) => `<path d="M${x} 66v14" stroke="#22283A" stroke-width="3"/><rect x="${x - 10}" y="80" width="20" height="28" rx="9" fill="#FFB53C"/>`).join("")}<path d="M112 90q-2-16 0-22l6 6h6l6-6q2 10 0 22z" fill="#E08A3C"/>`,
    soudan: `${R(30, 62, 180, 78, "#F3E7CE")}<path d="M14 66L120 14l106 52z" fill="#B4483C"/><path d="M14 66h212v9H14z" fill="#8A342B"/>${R(98, 84, 44, 56, "#7A583C")}${W(46, 88, 36, 28)}${W(158, 88, 36, 28)}<rect x="74" y="38" width="92" height="26" rx="5" fill="#14202F"/><text x="120" y="57" text-anchor="middle" font-size="17" font-weight="700" fill="#F0CE7E">相談所</text><circle cx="134" cy="114" r="3" fill="#F0CE7E"/><path d="M34 140v-22h18v22zM188 140v-22h18v22z" fill="#5E7A5A"/><circle cx="43" cy="114" r="13" fill="#7F9A68"/><circle cx="197" cy="114" r="13" fill="#7F9A68"/>`,
    cinema: `${R(18, 34, 124, 106, "#5A3A5E")}${R(8, 58, 144, 22, "#F0CE7E")}<text x="80" y="75" text-anchor="middle" font-size="15" font-weight="700" fill="#2B1830">今夜の3本立て</text>${[14, 34, 54, 74, 94, 114, 134].map((x) => `<circle class="vt-w" cx="${x + 5}" cy="54" r="3"/>`).join("")}${R(30, 90, 26, 38, "#C8553D")}${R(104, 90, 26, 38, "#24405E")}${R(66, 94, 28, 46, "#2B1830")}<path d="M56 34l24-22 24 22z" fill="#7A4F80"/>`,
    dojo: `${R(24, 62, 112, 78, "#E9DCC0")}<path d="M4 66Q40 52 48 30h64q8 22 44 36z" fill="#33425A"/><path d="M42 30h76v7H42z" fill="#22304A"/>${R(62, 84, 36, 56, "#6E4A32")}<path d="M80 84v56" stroke="#4A3020" stroke-width="3"/>${W(34, 88, 18, 22)}${W(108, 88, 18, 22)}<rect x="60" y="66" width="40" height="15" fill="#8A342B"/><text x="80" y="78" text-anchor="middle" font-size="12" font-weight="700" fill="#FFF">撃退</text>`,
    library: `${R(16, 52, 128, 88, "#C9D3D8")}<path d="M8 54L80 18l72 36z" fill="#4E6B7A"/>${[26, 50, 98, 122].map((x) => R(x, 60, 12, 72, "#F4F7F8")).join("")}${R(68, 84, 24, 56, "#5B4330")}${W(68, 60, 24, 16)}<path d="M66 38h13v11H66zM81 38h13v11H81z" fill="#F7F4EC"/>${R(12, 132, 136, 8, "#A9B5BB")}`,
    school: `${R(10, 58, 140, 82, "#F1EBDD")}${R(58, 28, 44, 112, "#E2D8C2")}<path d="M52 30l28-18 28 18z" fill="#3E7A66"/><circle cx="80" cy="46" r="11" fill="#FFF" stroke="#3E7A66" stroke-width="3"/><path d="M80 46v-6M80 46h5" stroke="#22283A" stroke-width="2"/>${[18, 37, 107, 126].map((x) => W(x, 70) + W(x, 100)).join("")}${R(68, 106, 24, 34, "#3E7A66")}`,
    board: `${R(28, 66, 8, 74, "#6E5238")}${R(124, 66, 8, 74, "#6E5238")}${R(18, 40, 124, 64, "#8A6A44")}${R(25, 47, 110, 50, "#D9C39A")}<path d="M8 42L80 20l72 22z" fill="#5E7A5A"/><path d="M34 54h26v32H34z" fill="#FFF"/><path d="M68 52h28v20H68z" fill="#F0CE7E"/><path d="M102 56h24v32h-24z" fill="#F2B8A8"/><path d="M39 62h16M39 69h16M39 76h10M107 64h14M107 71h14" stroke="#6B7683" stroke-width="2.5"/>`,
    koban: `${R(26, 54, 108, 86, "#E3E8EC")}${R(18, 44, 124, 14, "#2B4470")}<circle class="vt-r" cx="80" cy="34" r="10"/>${R(66, 82, 28, 58, "#33507A")}${W(34, 74, 24, 24)}${W(102, 74, 24, 24)}<text x="80" y="76" text-anchor="middle" font-size="14" font-weight="700" fill="#2B4470">相談先</text>`
  };
})();
function townHTML() {
  if (!TOWN) return "";
  const r = tnRec(), D = tnDays(), [tm, hi] = tnTime(), lv = r.n, ks = Object.keys(TOWN.cast), sc = STORIES.reduce((n, s) => n + cxRec(s).ends.length, 0), bt = Object.keys(btRec()).length;
  const T = [["cinema", "story", "映画館", "長編ミステリー", `結末 ${sc}`], ["dojo", "battle", "道場", "撃退バトル", `${bt} / ${BATTLE.bosses.length} 体`], ["board", "challenge", "掲示板", "チャレンジ", "日替わり"], ["library", "zukan", "図書館", "サイン図鑑", "手口集"], ["school", "teach", "学校", "授業で使う", "先生向け"], ["koban", "help", "交番", "本当の相談先", "困ったとき"]];
  const lamp = Array.from({ length: D }, (_, i) => `<i class="${i < lv ? "on" : ""}" style="--i:${i}"></i>`).join("");
  return `<section class="vt ${tm}" aria-label="見抜きの町"><div class="vt-sky" aria-hidden="true"><b class="vt-sun"></b><i></i><i></i><i></i>${tm === "night" ? Array.from({ length: 18 }, (_, i) => `<u style="left:${(i * 53) % 98}%;top:${(i * 29) % 46}%"></u>`).join("") : ""}<svg viewBox="0 0 1200 160" preserveAspectRatio="none"><path class="h1" d="M0 90Q150 10 330 70T680 40T980 66T1200 30V160H0z"/><path class="h2" d="M0 120Q200 60 420 108T820 88T1200 100V160H0z"/></svg></div>
  <div class="vt-h"><h2>${hi}、見抜きの町へ</h2><p>${lv >= D ? "町じゅうに灯りがともった。いつでも、窓口はあいている。" : lv ? `灯りは ${lv} / ${D}。相談にのるたび、町が明るくなる。` : "困っている人が、相談所できみを待っている。"}</p></div>
  <div class="vt-lamps" aria-hidden="true">${lamp}</div>
  <div class="vt-g"><a class="vt-b main" href="#soudan"><svg viewBox="0 0 240 142" aria-hidden="true">${VT_B.soudan}</svg><span class="vt-ask" aria-hidden="true">${cxFace(TOWN.q[Math.min(lv, D - 1) * 3][0], "sad")}</span><span class="vt-l"><b>町の相談所</b><small>${lv >= D ? "もう一度ひらく" : `${lv + 1}日目の窓口`}</small></span></a><a class="vt-b main wt" href="#mimawari"><svg viewBox="0 0 240 142" aria-hidden="true">${VT_B.watch}</svg><span class="vt-l"><b>夜の見回り</b><small>${mwRec().e.length ? `結末 ${mwRec().e.length} / 3` : mwRec().n ? `葉っぱ ${mwRec().n} / 4` : "キツネをさがす"}</small></span></a><a class="vt-b main np" href="#shinbun"><svg viewBox="0 0 240 142" aria-hidden="true">${VT_B.news}</svg><span class="vt-l"><b>見抜き新聞</b><small>${nwRec().cur ? `${nwRec().cur.d + 1}日目の一面` : nwRec().e.length ? `結末 ${nwRec().e.length} / 4` : "編集長になる"}</small></span></a>${T.map(([k, h, n, d, s]) => `<a class="vt-b" href="#${h}"><svg viewBox="0 0 160 142" aria-hidden="true">${VT_B[k]}</svg><span class="vt-l"><b>${d}</b><small>${n}・${s}</small></span></a>`).join("")}<a class="vt-tw" href="#tokei">${ktClock(new Date().getMinutes(), new Date().getHours() % 12)}<span><b>時計塔からの脱出</b><small>${ktRec().n ? `脱出 ${ktRec().n}回・のこり${60 - ktRec().best}分` : "合言葉や番号の、からくりの謎を解く"}</small></span><svg class="gs" viewBox="0 0 150 128" aria-hidden="true">${ktGear(50, 80, 44, 12, "#C99A3E", "a")}${ktGear(114, 46, 34, 10, "#8A6A2C", "b")}</svg></a><a class="vt-tw sgt" href="#sugoroku"><span class="dc" aria-hidden="true">${sgDots(5)}</span><span><b>見抜きすごろく</b><small>${sgRec().cur ? "つづきがあります" : "1台で、1〜4人。家族や教室で"}</small></span><span class="sg-fs" aria-hidden="true">${["yui", "gen", "leo"].map((k) => cxFace(k, "smile")).join("")}</span></a><a class="vt-tw kkt" href="#kokoro"><span class="bt" aria-hidden="true"><svg viewBox="0 0 200 180"><path d="M118 20h7v120h-7z" fill="#6B4A32"/><path d="M130 26q66 44 56 100h-56z" fill="#F7F1E1"/><path d="M130 88h57v10h-57z" fill="#E4572E"/><path d="M118 18l-28 9 28 11z" fill="#E4572E"/><svg x="26" y="34" width="86" height="104" viewBox="0 0 200 240">${cxFace("toki", "normal")}</svg><path d="M8 128h186q-14 46-48 48H56Q18 170 8 128z" fill="#A8391B"/><path d="M8 128h186v9H10z" fill="#F7F1E1"/></svg></span><span class="tx"><b>こころの航海</b><small>${((d) => (d ? `${d} / 6人を港へ` : "だます言葉が、心の天気になる"))(Object.values(kkRec().done).filter((x) => x > 0).length)}</small></span><svg class="wv" viewBox="0 0 800 44" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14q50-16 100 0t100 0 100 0 100 0 100 0 100 0 100 0 100 0v30H0z" fill="#1E4676"/></svg></a></div>
  <div class="vt-road" aria-hidden="true">${ks.slice(0, Math.min(5, 1 + Math.ceil(lv / 2))).map((k, i) => `<span style="--t:${26 + i * 7}s;--w:-${i * 9 + 4}s"${i % 2 ? ' class="rv"' : ""}>${cxFace(k, lv ? "smile" : "normal")}</span>`).join("")}</div></section>`;
}
/* 相談所 */
let TN = null;
const tnBg = (k) => { const c = [["#BFE0F2", "#FFF3C9", 110], ["#8FC9EE", "#FFF", 80], ["#F6A04D", "#FFE29A", 150]][k] || ["#14213A", "#F6E7B8", 90]; return `<rect width="600" height="400" fill="#E9DCC0"/><rect x="170" y="40" width="260" height="170" fill="${c[0]}"/><circle cx="350" cy="${c[2]}" r="26" fill="${c[1]}"/><path d="M170 180q60-50 130-14t130-20v64H170z" fill="#8FA57A"/><path d="M300 40v170M170 125h260" stroke="#7A583C" stroke-width="7"/><rect x="170" y="40" width="260" height="170" fill="none" stroke="#7A583C" stroke-width="12"/><rect x="26" y="60" width="110" height="150" fill="#7A583C"/>${[0, 1, 2].map((r) => [0, 1, 2, 3, 4].map((i) => `<rect x="${34 + i * 19}" y="${70 + r * 46}" width="15" height="36" fill="${["#B4483C", "#24405E", "#D6A94B", "#5E7A5A"][(i + r) % 4]}"/>`).join("")).join("")}<rect x="470" y="70" width="100" height="70" fill="#14202F"/><text x="520" y="113" text-anchor="middle" font-size="22" font-weight="700" fill="#F0CE7E">相談所</text><rect y="300" width="600" height="100" fill="#A67C4E"/><rect y="290" width="600" height="14" fill="#C79A6B"/>`; };
function openTown() {
  closeTown(true); if (!TOWN) return;
  document.body.insertAdjacentHTML("beforeend", `<div class="cx tn" id="tn" role="dialog" aria-modal="true" aria-label="町の相談所"><div class="cx-in" id="tnIn"></div></div>`);
  document.addEventListener("keydown", tnKey); document.body.classList.add("bx-lock"); tnMenu();
}
function closeTown(silent) {
  TN = null; document.removeEventListener("keydown", tnKey);
  const el = $("tn"); if (el) { el.remove(); document.body.classList.remove("bx-lock"); }
  if (!silent && location.hash === "#soudan") { history.replaceState(null, "", "#home"); showView("home"); }
}
function tnKey(e) { if (e.key === "Escape") { if (TN) tnMenu(); else closeTown(); } }
const tnStars = (n) => `<span class="tn-st" role="img" aria-label="3つ中${n}つ">${[0, 1, 2].map((i) => `<i class="${i < n ? "on" : ""}">★</i>`).join("")}</span>`;
function tnMenu() {
  TN = null; const r = tnRec(), D = tnDays(), nx = Math.min(r.n, D - 1);
  $("tnIn").innerHTML = `<div class="tn-menu"><button class="cx-x" type="button" id="tnX" aria-label="閉じる">×</button><header><span>町の相談所</span><h2>${r.n >= D ? "灯りのともる町" : `${r.n + 1}日目の窓口`}</h2><p>町の人が、あやしいメッセージや電話のことを相談に来ます。見きわめて、理由を見つけて、言葉をかけよう。1日3人、約3分。</p><button type="button" class="bx-go" id="tnGo">${r.n >= D ? "お祭りの夜を、もう一度見る" : "窓口をひらく"}</button></header>
    <section><h3>町の人</h3><div class="tn-pp">${Object.entries(TOWN.cast).map(([k, c]) => { const q = TOWN.q.map((x, i) => [x, i]).filter(([x]) => x[0] === k), n = q.filter(([, i]) => r.s[i] !== undefined).length; return `<div class="${n ? "" : "off"}"><span aria-hidden="true">${cxFace(k, n === 3 ? "smile" : "normal")}</span><b>${esc(c.n)}</b><small>${esc(c.r)}</small><em>${n === 3 ? `「${esc(TOWN.thanks[k])}」` : `相談 ${n} / 3`}</em></div>`; }).join("")}</div></section>
    <section><h3>相談日誌　<small>★ ${tnStarSum(r)} / ${TOWN.q.length * 3}</small></h3><div class="tn-ds">${Array.from({ length: D }, (_, d) => { const s = [0, 1, 2].reduce((a, i) => a + (r.s[d * 3 + i] || 0), 0); return `<button type="button" data-d="${d}"${d <= r.n ? "" : " disabled"}><b>${d + 1}日目</b><small>${d < r.n ? `★ ${s} / 9` : d === r.n ? "今日の窓口" : "まだ"}</small></button>`; }).join("")}</div></section></div>`;
  $("tnX").onclick = () => closeTown(); $("tnGo").onclick = () => (r.n >= D ? tnFest() : tnStart(nx));
  $("tnIn").querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => tnStart(+b.dataset.d))); $("tn").scrollTop = 0; $("tnX").focus({ preventScroll: true });
}
function tnStart(d) { TN = { d, k: 0, got: [] }; tnAsk(); }
function tnAsk() {
  const id = TN.d * 3 + TN.k, q = TOWN.q[id], c = TOWN.cast[q[0]]; Object.assign(TN, { id, q, pt: 0, first: true });
  $("tnIn").innerHTML = `<div class="tn-sg"><svg class="cx-bg" viewBox="0 0 600 400" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${tnBg(TN.k)}</svg><div class="cx-hud"><button class="cx-x" type="button" id="tnX" aria-label="相談所の入口にもどる">×</button><span><small>${TN.d + 1}日目</small><b>${["朝", "昼", "夕方"][TN.k]}・${TN.k + 1}人目</b></span></div><div class="tn-who" id="tnWho" aria-hidden="true">${cxFace(q[0], q[1] ? "sad" : "normal")}</div><div class="tn-ui"><div class="tn-say" id="tnSay" role="status"><b>${esc(c.n)}<small>${esc(c.r)}</small></b><p>${esc(q[2])}</p></div><div class="tn-ds2" id="tnCard"><small>${esc(q[3])}</small>${q[4].map((t, i) => `<button type="button" data-i="${i}" disabled>${esc(t)}</button>`).join("")}</div><div class="tn-act" id="tnAct"></div></div></div>`;
  $("tnX").onclick = tnMenu; $("tn").scrollTop = 0;
  $("tnAct").innerHTML = `<p>このメッセージ、どう思う？</p><div class="two"><button type="button" class="ng" data-v="1">あやしい</button><button type="button" class="ok" data-v="0">だいじょうぶ</button></div>`;
  $("tnAct").querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => tnWhy(+b.dataset.v)));
}
function tnMark(ok, tx) { sfx(ok ? "ok" : "stop"); const w = document.querySelector(".tn-sg"); w.querySelectorAll(".tn-mk").forEach((x) => x.remove()); w.insertAdjacentHTML("beforeend", `<div class="tn-mk ${ok ? "ok" : "ng"}" aria-hidden="true">${tx}</div>`); }
function tnWhy(v) {
  const q = TN.q, ok = v === q[1]; if (ok) TN.pt++; tnMark(ok, ok ? "そのとおり" : "おしい");
  $("tnCard").classList.add("pick"); $("tnAct").innerHTML = `<p role="status">${ok ? "" : `これは「${q[1] ? "あやしい" : "だいじょうぶ"}」連絡。`}${q[1] ? "あやしいのは、どの言葉？" : "安心できるのは、どの言葉？"}</p>`;
  const bs = [...$("tnCard").querySelectorAll("[data-i]")];
  bs.forEach((b) => { b.disabled = false; b.onclick = () => {
    const i = +b.dataset.i, hit = q[5].includes(i); if (hit) TN.pt++; tnMark(hit, hit ? "見つけた" : "そこじゃない");
    bs.forEach((x, j) => { x.disabled = true; if (q[5].includes(j)) x.classList.add(q[1] ? "bad" : "good"); else if (x === b) x.classList.add("miss"); });
    $("tnAct").innerHTML = `<p class="wy" role="status">${esc(q[6])}</p><button type="button" class="bx-go" id="tnN">なんと声をかける？</button>`; $("tnN").onclick = tnAdvice; $("tnN").focus({ preventScroll: true });
  }; }); bs[0].focus({ preventScroll: true });
}
function tnAdvice() {
  const q = TN.q; $("tnCard").hidden = true;
  $("tnAct").innerHTML = `<p>${esc(TOWN.cast[q[0]].n)}に、なんと声をかける？</p><div class="cx-cs">${shuffle([0, 1, 2]).map((i) => `<button type="button" data-a="${i}">${esc(q[7][i][0])}</button>`).join("")}</div>`;
  $("tnAct").querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => {
    const a = q[7][+b.dataset.a]; if (a[1] === 2) TN.pt++; tnMark(a[1] === 2, ["とどかなかった", "あと少し", "心にとどいた"][a[1]]);
    $("tnWho").innerHTML = cxFace(q[0], a[3]); $("tnWho").className = "tn-who m-" + a[3];
    if (a[1] === 2 && btAnim()) $("tnWho").insertAdjacentHTML("beforeend", `<div class="tn-ht">${[0, 1, 2, 3, 4, 5].map((i) => `<i style="--x:${10 + i * 15}%;--w:${i * 0.1}s">♥</i>`).join("")}</div>`);
    $("tnSay").querySelector("p").textContent = a[2]; TN.got.push(TN.pt);
    const best = q[7].find((x) => x[1] === 2)[0], r = tnRec(); r.s[TN.id] = Math.max(r.s[TN.id] || 0, TN.pt); store.set("dl3-town", r);
    $("tnAct").innerHTML = `<div class="tn-rs">${tnStars(TN.pt)}${a[1] === 2 ? "" : `<p class="wy"><b>こんな言葉なら</b>${esc(best)}</p>`}<button type="button" class="bx-go" id="tnN">${TN.k < 2 ? "つぎの人をよぶ" : "窓口をしめる"}</button></div>`;
    $("tnN").onclick = () => { if (++TN.k < 3) tnAsk(); else tnClose(); }; $("tnN").focus({ preventScroll: true });
  })); $("tnAct").querySelector("[data-a]").focus({ preventScroll: true });
}
function tnClose() {
  const r = tnRec(), d = TN.d, D = tnDays(), nw = d === r.n, sum = TN.got.reduce((a, b) => a + b, 0); if (nw) r.n++; store.set("dl3-town", r); addXP(nw ? 30 : 10); checkAch();
  sfx("end");
  $("tnIn").innerHTML = `<div class="tn-ng"><div class="tn-lm" aria-hidden="true">${Array.from({ length: D }, (_, i) => `<i class="${i < r.n ? "on" : ""}${nw && i === d ? " new" : ""}"></i>`).join("")}</div><small>${d + 1}日目の窓口、おしまい</small><h2>${nw ? "町に、灯りがひとつともった" : "おつかれさま"}</h2><p class="sm">★ ${sum} / 9</p><div class="tn-lt">${[0, 1, 2].map((i) => { const q = TOWN.q[d * 3 + i]; return `<div><span aria-hidden="true">${cxFace(q[0], "smile")}</span><div><b>${esc(TOWN.cast[q[0]].n)}　${tnStars(TN.got[i])}</b><p>${esc(q[8])}</p></div></div>`; }).join("")}</div><div class="bx-btns"><button type="button" class="bx-go" id="tnN">${d + 1 < D ? `${d + 2}日目へ` : "お祭りの広場へ"}</button><button type="button" class="bx-go sub" id="tnB">相談所の入口へ</button></div></div>`;
  $("tnN").onclick = () => (d + 1 < D ? tnStart(d + 1) : tnFest()); $("tnB").onclick = tnMenu; $("tn").scrollTop = 0; $("tnN").focus({ preventScroll: true });
}
function tnFest() {
  TN = TN || { d: 0 }; const r = tnRec(), ks = Object.keys(TOWN.cast); confetti(); sfx("end");
  $("tnIn").innerHTML = `<div class="tn-ng fest"><div class="tn-ln" aria-hidden="true">${Array.from({ length: 12 }, (_, i) => `<i style="--x:${i * 8.6}%;--y:${Math.round(26 * Math.sin(i / 11 * Math.PI))}px;--w:-${i * 0.4}s"></i>`).join("")}</div><small>土曜日の夜・広場</small><h2>灯りのともる町</h2><p>24件の相談が終わった。広場に集まった人たちは、もう、きみがいなくても声をかけ合える。それでも、みんながきみに手をふっている。</p><div class="tn-cr">${ks.map((k, i) => `<div style="--w:${i * 0.15}s"><span aria-hidden="true">${cxFace(k, "smile")}</span><b>${esc(TOWN.cast[k].n)}</b><p>${esc(TOWN.thanks[k])}</p></div>`).join("")}</div><p class="sm">集めた ★ ${tnStarSum(r)} / ${TOWN.q.length * 3}</p><p>だまされない町は、うたがう町ではなく、「ちょっと聞いて」と言える町だった。</p><div class="bx-btns"><button type="button" class="bx-go" id="tnB">相談所の入口へ</button></div></div>`;
  $("tnB").onclick = tnMenu; $("tn").scrollTop = 0; $("tnB").focus({ preventScroll: true });
}
/* ===== 夜の見回り：提灯を持って夜の町を歩き、化けギツネをさがす ===== */
const WATCH = (window.DL && window.DL.watch) || null;
if (WATCH) Object.assign(CX_CAST, WATCH.cast);
CX_SONG.chase = [170, [330, 392, 440, 0, 392, 330, 294, 330], [110, 131]];
let MW = null;
const mwRec = () => store.get("dl3-watch", null) || { n: 0, s: {}, e: [] };
const mwStarSum = (r) => Object.values(r.s).reduce((a, b) => a + b, 0);
const MW_FOX = `<svg viewBox="0 0 220 150" class="mw-fox" aria-hidden="true"><path class="tl" d="M66 92C30 96 4 70 14 28c12 26 30 26 48 34 12 6 18 20 4 30z" fill="#E08A3C"/><path class="tl" d="M14 28c4 14 10 20 20 24-8 6-16 4-20 0-2-8-2-16 0-24z" fill="#FFF6E6"/><g class="lg"><path d="M76 104l-12 36h11l14-32zM138 104l16 36h-11l-18-32z" fill="#B4652A"/></g><g class="lg b"><path d="M88 106l10 34H87l-14-32zM128 106l-8 34h11l12-34z" fill="#7A4420"/></g><path d="M60 88c4-22 40-28 74-22 20 4 24 26 12 42-22 8-60 10-78 2-8-6-10-12-8-22z" fill="#E08A3C"/><path d="M118 100c8 10 24 8 30-2l-2-16z" fill="#FFF6E6"/><path d="M136 34l6-28 20 18 22-14 2 28c8 10 22 22 24 30-14 10-34 18-52 12-18-6-28-28-22-46z" fill="#E08A3C"/><path d="M210 68c-14 10-34 18-52 12 8-10 22-14 34-14 8 0 14 0 18 2z" fill="#FFF6E6"/><path d="M164 50q8-8 15 0" stroke="#22283A" stroke-width="4" fill="none" stroke-linecap="round"/><circle cx="209" cy="67" r="5" fill="#22283A"/><path d="M146 20c-2-16 12-20 26-16-4 12-12 18-26 16z" fill="#6FA35A"/></svg>`;
const MW_ME = `<svg viewBox="0 0 90 130" class="mw-me" aria-hidden="true"><g class="lg"><path d="M34 90h12l-2 34H32z" fill="#22304A"/></g><g class="lg b"><path d="M44 90h12l2 34H46z" fill="#33456A"/></g><path d="M24 58h42l5 38H19z" fill="#2F6F9A"/><path d="M41 58h8v38h-8z" fill="#F0CE7E"/><path d="M19 80h52v6H19z" fill="#C8553D"/><circle cx="46" cy="36" r="23" fill="#F6CFAC"/><path d="M22 36C20 8 40 6 50 8c16 2 22 12 19 24-14 0-24-4-30-10-2 8-8 12-17 14z" fill="#3B2A22"/><path d="M22 22h47v7H22z" fill="#FFF"/><circle cx="53" cy="38" r="3" fill="#22283A"/><circle cx="64" cy="38" r="3" fill="#22283A"/><path d="M53 48q6 5 10 0" stroke="#8C3F36" stroke-width="3" fill="none" stroke-linecap="round"/><path d="M58 64l22 8-2 8-24-6z" fill="#2F6F9A"/><path d="M80 74v8" stroke="#D9C39A" stroke-width="3"/><rect x="70" y="82" width="20" height="28" rx="9" fill="#FFB53C"/><path d="M71 90h18M71 97h18M71 104h18" stroke="#D9822B" stroke-width="1.6"/></svg>`;
function mwObj(s) {
  const a = (s.a || []).map(esc), R = (x, y, w, h, c, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}"/>`, T = (x, y, t, z, c = "#14202F") => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${z}" font-weight="700" fill="${c}">${t}</text>`;
  const qr = (x, y, u) => R(x, y, u * 7, u * 7, "#FFF") + [0, 1, 2, 4, 6, 7, 9, 12, 14, 15, 18, 20, 22, 24, 25, 27, 30, 31, 33, 36, 38, 40, 42, 43, 45, 48].map((i) => R(x + (i % 7) * u, y + Math.floor(i / 7) * u, u, u, "#14202F")).join("");
  if (s.o === "man") return `<div class="mw-man">${cxFace(s.who, s.who === "toki" ? "sad" : s.who === "leo" ? "smile" : "normal")}${s.who === "mwA" ? "" : `<svg viewBox="0 0 40 60" class="ph" aria-hidden="true">${R(4, 2, 32, 56, "#14202F", 6)}${R(8, 8, 24, 40, "#9FD6F2", 2)}</svg>`}</div>`;
  const body = {
    poster: () => R(20, 40, 140, 160, "#6E5238") + R(12, 34, 156, 10, "#8A6A44") + R(36, 58, 108, 124, a[2]) + T(90, 92, a[0], a[0].length > 5 ? 17 : 20) + R(50, 104, 80, 3, "#14202F") + T(90, 128, a[1], a[1].length > 6 ? 13 : 16) + R(50, 142, 80, 5, "#8792A0") + R(50, 154, 58, 5, "#8792A0"),
    vend: () => R(34, 20, 112, 180, "#C8443C", 8) + R(44, 32, 92, 74, "#E9F2F6", 4) + [0, 1, 2, 3, 4].map((i) => R(50 + i * 17, 42, 12, 24, ["#3E7A66", "#F0B43C", "#33507A", "#C8553D", "#7A4F80"][i], 3) + R(50 + i * 17, 74, 12, 24, ["#F0B43C", "#33507A", "#3E7A66", "#7A4F80", "#C8553D"][i], 3)).join("") + R(50, 116, 80, 26, "#FFFDF7") + T(90, 134, a[0], 14) + R(54, 160, 72, 24, "#5A1F1B", 4),
    meter: () => R(82, 130, 16, 70, "#56637A") + R(34, 24, 112, 112, "#2B5E9A", 10) + T(90, 48, a[0], 17, "#FFF") + qr(62, 58, 8) + `<path d="M110 62l14-6 4 14z" fill="#F0CE7E"/>`,
    wifi: () => R(84, 120, 12, 80, "#56637A") + R(22, 26, 136, 98, "#14694D", 14) + `<path d="M58 72q32-28 64 0M70 84q20-17 40 0" stroke="#FFF" stroke-width="8" fill="none" stroke-linecap="round"/><circle cx="90" cy="96" r="6" fill="#FFF"/>` + T(90, 48, a[0], 18, "#FFF"),
    board: () => `<path d="M36 200l14-150h8l-12 150zM144 200L130 50h-8l12 150z" fill="#8A6A44"/>` + R(34, 44, 112, 118, "#8A6A44", 4) + R(42, 52, 96, 102, "#24483C") + T(90, 92, a[0], 17, "#FFF") + T(90, 126, a[1], 14, "#F0CE7E"),
    stall: () => R(18, 60, 8, 140, "#6E5238") + R(154, 60, 8, 140, "#6E5238") + R(12, 134, 156, 66, "#8A6A44") + R(12, 126, 156, 12, "#B08A58") + `<path d="M4 66L24 22h132l20 44z" fill="${a[1]}"/><path d="M4 66h172v10q-11 14-21.500 0-10.750 14-21.500 0-10.750 14-21.500 0-10.750 14-21.500 0-10.750 14-21.500 0-10.750 14-21.500 0-10.750 14-21.500 0-10.750 14-21.500 0z" fill="#FFF6E6"/>` + T(90, 52, a[0], a[0].length > 5 ? 20 : 24, "#FFF") + [40, 70, 100, 130].map((x, i) => `<circle cx="${x + 5}" cy="116" r="11" fill="${["#F0CE7E", "#E45F7A", "#9FD6F2", "#F0CE7E"][i]}"/>`).join("") + R(42, 152, 96, 30, "#FFFDF7", 3) + R(52, 162, 76, 4, "#8792A0") + R(52, 171, 50, 4, "#8792A0"),
    box: () => R(40, 140, 100, 10, "#6E5238") + R(48, 150, 10, 50, "#6E5238") + R(122, 150, 10, 50, "#6E5238") + R(52, 72, 76, 68, "#FFFDF7", 4) + R(74, 80, 32, 6, "#14202F", 3) + T(90, 112, a[0], 19, "#B4483C") + `<path d="M90 134c-18-12-10-20 0-13 10-7 18 1 0 13z" fill="#E45F7A"/>`,
    post: () => R(80, 140, 20, 60, "#8E2A22") + `<path d="M46 60q0-26 44-26t44 26v84H46z" fill="#D23B30"/>` + R(60, 66, 60, 8, "#5A1F1B", 3) + T(90, 104, a[0], 26, "#FFF") + R(62, 112, 56, 26, "#FFFDF7"),
    door: () => R(8, 10, 164, 190, "#C9B48E") + R(48, 34, 84, 166, "#6E4A32", 3) + R(56, 44, 68, 60, "#8A6242") + R(56, 114, 68, 76, "#8A6242") + `<circle cx="122" cy="120" r="5" fill="#F0CE7E"/>` + (a[0] === "表札" ? R(138, 66, 26, 50, "#FFFDF7", 2) + T(151, 90, "山", 16) + T(151, 108, "本", 16) + R(141, 122, 20, 14, "#F0705A", 2) : R(60, 66, 60, 74, "#FFFDF7") + T(90, 88, a[0], 14) + R(68, 98, 44, 4, "#8792A0") + R(68, 108, 44, 4, "#8792A0") + R(68, 118, 28, 4, "#33507A")),
    emeter: () => R(8, 10, 164, 190, "#9AA7A2") + R(50, 40, 80, 92, "#D9E0E3", 14) + `<circle cx="90" cy="76" r="26" fill="#FFF" stroke="#56637A" stroke-width="5"/><path d="M90 76l14-12" stroke="#C8553D" stroke-width="4"/>` + R(70, 108, 40, 14, "#14202F", 2) + R(34, 142, 112, 36, "#FFFDF7") + T(90, 165, a[0], 14)
  }[s.o]();
  return `<svg viewBox="0 0 180 200" class="mw-svg" aria-hidden="true">${body}</svg>`;
}
/* 通りの遠景：通りごとに形を変える */
function mwSky(k, w, c, h, seed) {
  let x = 0, i = seed, o = "", win = "";
  while (x < w) {
    const bw = 60 + (i * 37) % 70, bh = h * (0.45 + ((i * 53) % 50) / 100), y = 400 - bh;
    o += k === "station" ? `<path d="M${x} 400V${y}h${bw}V400z"/>` : k === "shops" ? `<path d="M${x} 400V${y + 40}q${bw / 2}-44 ${bw} 0V400z"/>` : k === "homes" ? `<path d="M${x} 400V${y + 70}l${bw / 2}-46 ${bw / 2} 46V400z"/>` : `<path d="M${x} 400L${x + bw / 2} ${y - 20}L${x + bw} 400z"/>`;
    if (k !== "night") for (let j = 0; j < 4; j++) if ((i + j) % 3) win += `<path d="M${x + 14 + (j % 2) * 24} ${y + 84 + (j >> 1) * 34}h12v14h-12z"/>`;
    x += bw + 6; i++;
  }
  return `<svg width="${w}" height="400" viewBox="0 0 ${w} 400" aria-hidden="true"><g fill="${c}">${o}</g><g fill="#F6C860" opacity=".5">${win}</g></svg>`;
}
function openWatch() {
  closeWatch(true); if (!WATCH) return;
  document.body.insertAdjacentHTML("beforeend", `<div class="cx mw" id="mw" role="dialog" aria-modal="true" aria-label="夜の見回り"><div class="cx-in" id="mwIn"></div></div>`);
  document.addEventListener("keydown", mwKey); document.addEventListener("keyup", mwKeyUp); document.body.classList.add("bx-lock"); mwMenu();
}
function mwStop() { if (MW) { cancelAnimationFrame(MW.raf); clearTimeout(MW.tm); if (MW.off) MW.off(); } MW = null; cxBgm(); }
function closeWatch(silent) {
  if (!$("mw")) return;
  mwStop(); document.removeEventListener("keydown", mwKey); document.removeEventListener("keyup", mwKeyUp); $("mw").remove(); document.body.classList.remove("bx-lock");
  if (!silent && location.hash === "#mimawari") { history.replaceState(null, "", "#home"); showView("home"); }
}
function mwKey(e) {
  if (e.key === "Escape") { if (MW && MW.open) mwShut(); else if (MW) mwMenu(); else closeWatch(); return; }
  if (!MW || !MW.walk || MW.open) return;
  if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); MW.dir = e.key === "ArrowRight" ? 1 : -1; MW.to = null; mwRun(); }
}
function mwKeyUp(e) { if (MW && /^Arrow(Left|Right)$/.test(e.key)) MW.dir = 0; }
function mwMenu() {
  mwStop(); const r = mwRec(), N = WATCH.streets.length;
  $("mwIn").innerHTML = `<div class="mw-menu"><button class="cx-x" type="button" id="mwX" aria-label="閉じる">×</button><header><div class="mw-moon" aria-hidden="true">${MW_FOX}</div><span>夜の見回り</span><h2>化けギツネと、4つの通り</h2><p>にせものにまぎれて、キツネの「宵丸」が町を化かしている。提灯を持って通りを歩き、灯りを当てて、あやしいものを見つけよう。</p></header>
    <div class="mw-map">${WATCH.streets.map((s, i) => `<button type="button" data-s="${i}" style="--a:${s.c[1]};--b:${s.c[0]}"${i <= r.n ? "" : " disabled"}><i class="${i < r.n ? "on" : ""}" aria-hidden="true"></i><small>${i + 1}の通り</small><b>${s.n}</b>${r.s[i] ? tnStars(r.s[i]) : `<em>${i === r.n ? "見回りに行く" : "まだ暗い"}</em>`}</button>`).join("")}<button type="button" class="sh" id="mwS"${r.n >= N ? "" : " disabled"}><i class="${r.e.length ? "on" : ""}" aria-hidden="true"></i><small>葉っぱ ${Math.min(r.n, N)} / ${N}</small><b>丘の上のお社</b><em>${r.n >= N ? `結末 ${r.e.length} / 3` : "葉っぱを4枚集める"}</em></button></div>
    <p class="nt">これは物語です。本当の町であやしい人を見ても、追いかけないで。はなれてから、110番か、おとなに知らせよう。</p></div>`;
  $("mwX").onclick = () => closeWatch(); $("mwS").onclick = mwShrine;
  $("mwIn").querySelectorAll("[data-s]").forEach((b) => (b.onclick = () => mwStart(+b.dataset.s))); $("mw").scrollTop = 0; $("mwX").focus({ preventScroll: true });
}
const MW_GAP = 300;
function mwStart(i) {
  mwStop(); const st = WATCH.streets[i], W = 420 + st.spots.length * MW_GAP + 160;
  MW = { i, st, W, x: 110, dir: 0, to: null, oil: 3, done: {}, walk: true, raf: 0, face: 1 };
  $("mwIn").innerHTML = `<div class="mw-sg k-${st.k}" id="mwSg" style="--a:${st.c[0]};--b:${st.c[1]};--g:${st.c[2]}"><div class="mw-st" aria-hidden="true">${Array.from({ length: 26 }, (_, j) => `<u style="left:${(j * 41) % 99}%;top:${(j * 17) % 44}%"></u>`).join("")}<b></b></div>
    <div class="mw-l far" id="mwF">${mwSky(st.k, 1700, st.c[1], 250, i + 2)}</div><div class="mw-l mid" id="mwM">${mwSky(st.k, 2300, st.c[2], 180, i + 7)}</div>
    <div class="mw-w" id="mwW" style="width:${W}px"><div class="gr"></div>${st.spots.map((s, j) => `<div class="mw-lp" style="left:${420 + j * MW_GAP - 128}px" data-l="${j}" aria-hidden="true"><i></i></div><button type="button" class="mw-sp" data-j="${j}" style="left:${420 + j * MW_GAP}px" aria-label="${esc(s.t)}を調べる"><span>${esc(s.t)}</span>${mwObj(s)}</button>`).join("")}<div class="mw-pl" id="mwP"><i class="gl"></i>${MW_ME}</div></div>
    <div class="cx-hud"><button class="cx-x" type="button" id="mwX" aria-label="地図にもどる">×</button><span><small>${i + 1}の通り</small><b>${st.n}</b></span><span class="mw-oil" id="mwO"></span><span class="mw-ct" id="mwC"></span></div>
    <p class="mw-say" id="mwT" role="status">${esc(st.say)}</p><div class="mw-ctl"><button type="button" id="mwL" aria-label="左へ歩く">◀</button><button type="button" class="nx" id="mwN">つぎを調べる</button><button type="button" id="mwR" aria-label="右へ歩く">▶</button></div><div id="mwU"></div></div>`;
  $("mwX").onclick = mwMenu; $("mw").scrollTop = 0;
  [["mwL", -1], ["mwR", 1]].forEach(([id, d]) => { const b = $(id); b.onpointerdown = (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (x) {} MW.dir = d; MW.to = null; mwRun(); }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => { if (MW) MW.dir = 0; }; b.onclick = (e) => { if (e.detail === 0) mwTo(MW.x + d * 160); }; b.oncontextmenu = (e) => e.preventDefault(); });
  const goSpot = (j) => mwTo(420 + j * MW_GAP - 74, () => mwLook(j));
  $("mwSg").querySelectorAll(".mw-sp").forEach((b) => { b.onclick = () => goSpot(+b.dataset.j); b.onfocus = () => { $("mwSg").scrollLeft = 0; $("mw").scrollLeft = 0; if (b.matches(":focus-visible")) mwTo(420 + b.dataset.j * MW_GAP - 74); }; });
  $("mwN").onclick = () => { const j = st.spots.findIndex((_, k) => MW.done[k] === undefined); if (j < 0) mwChaseIn(); else goSpot(j); };
  const rs = () => mwDraw(); window.addEventListener("resize", rs); MW.off = () => window.removeEventListener("resize", rs);
  mwHud(); mwDraw(); cxBgm("night"); $("mwN").focus({ preventScroll: true });
}
function mwHud() {
  const n = Object.keys(MW.done).length, t = MW.st.spots.length;
  $("mwO").innerHTML = `<small>提灯の油</small><b role="img" aria-label="のこり${MW.oil}">${[0, 1, 2].map((i) => `<i class="${i < MW.oil ? "on" : ""}"></i>`).join("")}</b>`; $("mwC").innerHTML = `<small>調べた</small><b>${n} / ${t}</b>`;
  $("mwSg").style.setProperty("--lt", n / t); $("mwN").textContent = n < t ? "つぎを調べる" : "キツネを追いかける";
}
function mwDraw() {
  const vw = $("mwSg").clientWidth, cam = Math.max(0, Math.min(MW.W - vw, MW.x - vw * 0.42));
  $("mwW").style.transform = `translate3d(${-cam}px,0,0)`; $("mwF").style.transform = `translate3d(${-cam * 0.18}px,0,0)`; $("mwM").style.transform = `translate3d(${-cam * 0.45}px,0,0)`;
  $("mwP").style.transform = `translate3d(${MW.x}px,0,0)`; $("mwP").classList.toggle("bk", MW.face < 0);
  $("mwSg").querySelectorAll(".mw-sp").forEach((b, j) => b.classList.toggle("near", Math.abs(420 + j * MW_GAP - 40 - MW.x) < 150));
}
function mwTo(x, cb) {
  if (!MW || MW.open) return; MW.dir = 0; MW.to = Math.max(60, Math.min(MW.W - 80, x)); MW.cb = cb || null;
  if (!btAnim()) { MW.face = MW.to < MW.x ? -1 : 1; MW.x = MW.to; MW.to = null; mwDraw(); if (cb) cb(); return; }
  mwRun();
}
function mwRun() {
  if (MW.raf) return; let last = 0; $("mwP").classList.add("go");
  const f = (t) => {
    if (!MW || !MW.walk) return; const dt = Math.min(0.05, last ? (t - last) / 1000 : 0.016); last = t;
    const far = MW.to !== null ? MW.to - MW.x : 0, d = MW.dir || Math.sign(far), v = MW.to !== null ? Math.max(300, Math.min(900, Math.abs(far) * 2)) : 300;
    if (d) { MW.face = d; MW.x = Math.max(60, Math.min(MW.W - 80, MW.x + d * v * dt)); }
    const arr = MW.to !== null && (Math.sign(MW.to - MW.x) !== d || !d || Math.abs(MW.to - MW.x) < 2); if (arr) MW.x = MW.to; mwDraw();
    if (arr || (!MW.dir && MW.to === null)) { MW.raf = 0; MW.to = null; $("mwP").classList.remove("go"); if (arr && MW.cb) { const c = MW.cb; MW.cb = null; c(); } return; }
    MW.raf = requestAnimationFrame(f);
  };
  MW.raf = requestAnimationFrame(f);
}
/* 灯りを当てて調べる：暗い紙の上を、指やマウスの灯りがついてくる */
function mwLook(j) {
  const s = MW.st.spots[j], dn = MW.done[j] !== undefined; MW.open = true; MW.j = j; MW.dir = 0; sfx("ok");
  $("mwU").innerHTML = `<div class="mw-cu" role="group" aria-label="${esc(s.t)}"><div class="in"><button class="cx-x" type="button" id="mwQ" aria-label="通りにもどる">×</button><div class="ob" id="mwB">${mwObj(s)}</div><h3>${esc(s.t)}</h3><p>${esc(s.see)}</p><div class="mw-pp${btAnim() && !dn ? "" : " all"}" id="mwH"><small>暗くてよく見えない。なぞって、灯りを当てよう</small>${s.hid.map((h) => `<b>${esc(h)}</b>`).join("")}</div><div id="mwV"></div></div></div>`;
  $("mwQ").onclick = mwShut;
  if (dn) { mwWhy(s, true); return; }
  const pp = $("mwH"), mv = (e) => { const r = pp.getBoundingClientRect(); pp.style.setProperty("--x", e.clientX - r.left + "px"); pp.style.setProperty("--y", e.clientY - r.top + "px"); pp.classList.add("on"); }; pp.onpointermove = mv; pp.onpointerdown = mv;
  $("mwV").innerHTML = `${btAnim() ? `<button type="button" class="mw-al" id="mwA">ぜんぶ照らす</button>` : ""}<div class="two"><button type="button" class="ng" data-v="1">化かされてる！</button><button type="button" class="ok" data-v="0">ふつうのもの</button></div>`;
  if ($("mwA")) $("mwA").onclick = () => { pp.classList.add("all"); $("mwA").remove(); $("mwV").querySelector("[data-v]").focus({ preventScroll: true }); };
  $("mwV").querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => mwJudge(+b.dataset.v))); ($("mwA") || $("mwV").querySelector("[data-v]")).focus({ preventScroll: true });
}
function mwJudge(v) {
  const s = MW.st.spots[MW.j], ok = v === s.f; MW.done[MW.j] = ok ? 1 : 0; $("mwH").classList.add("all"); if (!ok) MW.oil--;
  sfx(ok ? (s.f ? "crit" : "ok") : "stop"); const b = $("mwB");
  if (s.f) b.insertAdjacentHTML("beforeend", `<div class="mw-pf" aria-hidden="true">${[0, 1, 2, 3, 4, 5, 6].map((i) => `<i style="--r:${i * 51}deg"></i>`).join("")}</div><div class="mw-tl" aria-hidden="true">${MW_FOX}</div>`);
  b.classList.add(s.f ? "fake" : "true"); document.querySelector(`#mwW [data-l="${MW.j}"]`).classList.add("on"); document.querySelector(`#mwW [data-j="${MW.j}"]`).classList.add("lit"); if (!ok) $("mwSg").classList.add("fl"); setTimeout(() => { if ($("mwSg")) $("mwSg").classList.remove("fl"); }, 900);
  mwHud(); mwWhy(s, false, ok);
}
function mwWhy(s, again, ok) {
  $("mwV").innerHTML = `${again ? "" : `<div class="mw-rs ${ok ? "ok" : "ng"}" role="status">${ok ? (s.f ? "正体を見やぶった！" : "そのとおり、本物だ") : s.f ? "化かされた……。油がへった" : "これは本物だった。油がへった"}</div>`}<p class="wy">${esc(s.why)}</p>${s.real ? `<p class="wy rl"><b>本当の町では</b>${esc(s.real)}</p>` : ""}<button type="button" class="bx-go" id="mwK">${MW.oil > 0 ? "見回りをつづける" : "……提灯が消えた"}</button>`;
  $("mwK").onclick = mwShut; $("mwK").focus({ preventScroll: true });
}
function mwShut() {
  if (!MW || !MW.open) return; MW.open = false; $("mwU").innerHTML = ""; if (MW.oil <= 0) return mwDark();
  const left = MW.st.spots.length - Object.keys(MW.done).length; $("mwT").textContent = left ? `街灯がともった。のこりは ${left}か所。` : "通りが明るくなった。……あそこに、しっぽが見える！"; $("mwN").focus({ preventScroll: true });
}
function mwPage(cls, html) { mwStop(); $("mwIn").innerHTML = `<div class="mw-pg ${cls}">${html}</div>`; $("mw").scrollTop = 0; }
function mwDark() {
  const { i } = MW; mwPage("dk", `<div class="ey" aria-hidden="true"><i></i><i></i></div><small>見回り、失敗</small><h2>通りは、まっくらになった</h2><p>「こんこん。きみの町は、もうぼくのもの」。暗やみの中で、キツネがわらっている。</p><p>まよったときは、灯りをぜんぶ当ててから決めよう。何を求めているか、だれが出したかを見るのがコツ。</p><div class="bx-btns"><button type="button" class="bx-go" id="mwK">油を足して、もう一度</button><button type="button" class="bx-go sub" id="mwG">地図へ</button></div>`);
  sfx("stop"); $("mwK").onclick = () => mwStart(i); $("mwG").onclick = mwMenu; $("mwK").focus({ preventScroll: true });
}
/* 追いかけっこ：声が本物かどうかを、走りながら聞き分ける */
function mwChaseIn() { const { i, st, oil } = MW; mwChase(i, st, oil); }
function mwChase(i, st, oil) {
  mwStop(); MW = { i, st, oil, q: 0, hit: 0 };
  $("mwIn").innerHTML = `<div class="mw-sg run k-${st.k}" id="mwSg" style="--a:${st.c[0]};--b:${st.c[1]};--g:${st.c[2]};--lt:1"><div class="mw-st" aria-hidden="true"><b></b></div>${[["far", 1700, st.c[1], 250, 2], ["mid", 2300, st.c[2], 180, 7]].map(([k, w, c, h, s]) => `<div class="mw-l ${k} lp" style="--w:-${w}px">${mwSky(st.k, w, c, h, i + s)}${mwSky(st.k, w, c, h, i + s)}</div>`).join("")}<div class="gr"></div><div class="mw-sl" aria-hidden="true">${[0, 1, 2, 3, 4, 5].map((k) => `<i style="top:${12 + k * 13}%;--w:-${k * 0.17}s"></i>`).join("")}</div>
    <div class="mw-pl go" id="mwP"><i class="gl"></i>${MW_ME}</div><div class="mw-fx" id="mwX2">${MW_FOX}</div>
    <div class="cx-hud"><button class="cx-x" type="button" id="mwX" aria-label="地図にもどる">×</button><span><small>追いかけっこ</small><b>${st.n}</b></span><span class="mw-ct"><small>見やぶった</small><b id="mwC">0 / 5</b></span></div>
    <div class="mw-bl"><div class="sp" id="mwT" role="status"></div><div class="tb" id="mwB"><i></i></div><div id="mwV"></div></div></div>`;
  $("mwX").onclick = mwMenu; $("mw").scrollTop = 0; cxBgm("chase"); mwGap();
  $("mwT").innerHTML = `<p>宵丸が、声を変えてまどわせてくる。にせものの声なら「だまされない！」、本物の声なら「ありがとう！」。5つのうち4つで、追いつける。</p>`; $("mwV").innerHTML = `<button type="button" class="bx-go" id="mwK">走りだす！</button>`; $("mwK").onclick = mwShout; $("mwK").focus({ preventScroll: true });
}
const mwGap = () => $("mwSg").style.setProperty("--gp", Math.max(0, 4 - MW.hit) / 4);
function mwShout() {
  const c = MW.st.chase[MW.q]; $("mwT").innerHTML = `<p class="big">「${esc(c[0])}」</p>`;
  $("mwV").innerHTML = `<div class="two"><button type="button" class="ng" data-v="1">だまされない！</button><button type="button" class="ok" data-v="0">ありがとう！</button></div>`;
  $("mwV").querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => mwHear(+b.dataset.v)));
  const b = $("mwB"); b.className = "tb"; void b.offsetWidth; if (!btSlow() && !reduced) { b.className = "tb on"; MW.tm = setTimeout(() => mwHear(-1), 9000); }
}
function mwHear(v) {
  clearTimeout(MW.tm); const c = MW.st.chase[MW.q], ok = v === c[1]; $("mwB").className = "tb"; if (ok) MW.hit++; sfx(ok ? "crit" : "stop"); mwGap(); $("mwC").textContent = `${MW.hit} / 5`; $("mwP").classList.toggle("tr", !ok);
  $("mwT").innerHTML = `<p class="${ok ? "gd" : "bd"}"><b>${ok ? "見やぶった！ 距離がちぢまる" : v < 0 ? "まよっているうちに、はなされた" : "おっと、つまずいた"}</b>${c[1] ? "にせものの声。" : "本物の声。"}${esc(c[2])}</p>`;
  $("mwV").innerHTML = `<button type="button" class="bx-go" id="mwK">${MW.q < 4 ? "走りつづける" : MW.hit >= 4 ? "手をのばす！" : "ああっ……"}</button>`; $("mwK").focus({ preventScroll: true });
  $("mwK").onclick = () => { $("mwP").classList.remove("tr"); if (++MW.q < 5) mwShout(); else mwEnd(); };
}
function mwEnd() {
  const { i, st, oil, hit } = MW;
  if (hit < 4) { mwPage("dk", `<div class="fxr" aria-hidden="true">${MW_FOX}</div><small>追いかけっこ</small><h2>にげられた！</h2><p>見やぶった声は ${hit} / 5。宵丸は、屋根の上でしっぽをふっている。街灯はともったまま。もう一度、追いかけられる。</p><div class="bx-btns"><button type="button" class="bx-go" id="mwK">もう一度、追いかける</button><button type="button" class="bx-go sub" id="mwG">地図へ</button></div>`); sfx("stop"); $("mwK").onclick = () => mwChase(i, st, oil); $("mwG").onclick = mwMenu; $("mwK").focus({ preventScroll: true }); return; }
  const r = mwRec(), nw = i === r.n, N = WATCH.streets.length; if (nw) r.n++; r.s[i] = Math.max(r.s[i] || 0, oil); store.set("dl3-watch", r); addXP(nw ? 40 : 12); checkAch(); sfx("end"); confetti();
  mwPage("wn", `<div class="lf" aria-hidden="true"><svg viewBox="0 0 100 100"><path d="M50 96C10 70 8 30 50 4c42 26 40 66 0 92z" fill="#7DB565"/><path d="M50 92V22M50 46L32 34M50 46l18-12M50 66L28 54M50 66l22-12" stroke="#33593A" stroke-width="3.500" fill="none"/></svg></div><small>${st.n}、見回りおわり</small><h2>つかまえた！</h2><p>けむりがぽんと上がり、手の中に残ったのは、1枚の葉っぱ。葉っぱ ${r.n} / ${N}</p>${tnStars(oil)}<p class="nt">のこった油の数だけ、星がもらえる。</p><div class="bx-btns"><button type="button" class="bx-go" id="mwK">${i + 1 < N ? `つぎの通り「${WATCH.streets[i + 1].n}」へ` : "丘の上のお社へ"}</button><button type="button" class="bx-go sub" id="mwG">地図へ</button></div>`);
  $("mwK").onclick = () => (i + 1 < N ? mwStart(i + 1) : mwShrine()); $("mwG").onclick = mwMenu; $("mwK").focus({ preventScroll: true });
}
function mwShrine() {
  mwStop(); MW = { sh: true }; const S = WATCH.shrine; let k = 0;
  const pg = (tx, act, hd = "") => { $("mwIn").innerHTML = `<div class="mw-pg mw-sr"><button class="cx-x" type="button" id="mwX" aria-label="地図にもどる">×</button><div class="mw-tr" aria-hidden="true"><svg viewBox="0 0 400 220"><circle cx="200" cy="96" r="78" fill="#F6E7B8"/><path d="M0 220q200-90 400 0z" fill="#141B33"/><path d="M96 60q104 22 208 0l6 16q-110 22-220 0z" fill="#C8443C"/><path d="M116 98h168v11H116z" fill="#C8443C"/><path d="M128 76h15v128h-15zM257 76h15v128h-15z" fill="#A5332A"/></svg><div>${MW_FOX}</div></div>${hd}<p class="tk" role="status">${esc(tx)}</p>${act}</div>`; $("mwX").onclick = mwMenu; $("mw").scrollTop = 0; };
  const say = (a, end, hd) => { let n = 0; const go = () => { if (n >= a.length) return end(); const t = a[n++]; pg(t, `<button type="button" class="bx-go" id="mwK">${"つぎへ"}</button>`, hd); $("mwK").onclick = go; $("mwK").focus({ preventScroll: true }); }; go(); };
  cxBgm("night");
  say(S.talk, () => {
    pg(S.ask, `<div class="cx-cs">${shuffle([0, 1, 2]).map((i) => `<button type="button" data-e="${i}">${esc(S.ends[i].b)}</button>`).join("")}</div>`);
    $("mwIn").querySelectorAll("[data-e]").forEach((b) => (b.onclick = () => {
      const e = S.ends[+b.dataset.e]; cxBgm(e.k === "guard" ? "fest" : "night");
      say(e.tx, () => { const r = mwRec(); if (!r.e.includes(e.k)) { r.e.push(e.k); addXP(30); } store.set("dl3-watch", r); checkAch(); sfx("end"); if (e.k === "guard") confetti(); pg(e.k === "guard" ? "きみの見回りは、町の声になった。" : "べつの言葉をかけたら、どうなっていただろう。", `<p class="nt">結末 ${r.e.length} / 3</p><button type="button" class="bx-go" id="mwK">地図へもどる</button>`, `<small>結末</small><h2>${e.h}</h2>`); $("mwK").onclick = mwMenu; $("mwK").focus({ preventScroll: true }); });
    })); $("mwIn").querySelector("[data-e]").focus({ preventScroll: true });
  });
}
/* ===== 見抜き新聞：うわさを調べて、一面を作る ===== */
const NEWS = (window.DL && window.DL.news) || null;
let NW = null;
const nwRec = () => store.get("dl3-news", null) || { cur: null, log: {}, e: [], best: 0, n: 0 };
const nwQ = (d, k) => NEWS.days[d].q[k];
const NW_V = { y: "のせる", w: "確認中", n: "のせない" };
const nwPt = (t, v) => (t === v ? 1 : v === "y" ? -3 : -1);
const nwSold = (tr) => 200 + tr * 90;
const NW_IMG = (() => {
  const R = (x, y, w, h, c, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}"/>`, C = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`, T = (x, y, t, z, c = "#22283A") => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${z}" font-weight="700" fill="${c}">${t}</text>`, sky = (a, b) => R(0, 0, 300, 180, a) + R(0, 100, 300, 80, b);
  return {
    croc: sky("#BFD9DE", "#5E8F8A") + `<path d="M0 100q70-34 150-14t150-6v24H0z" fill="#7F9A68"/>` + R(232, 44, 5, 56, "#56637A") + R(204, 30, 62, 28, "#2B5E9A", 3) + T(235, 49, "DANGER", 13, "#FFF") + `<path d="M50 136q20-18 60-16l20-10 14 8 16-6 12 8 14-4 10 8q40 0 62 16-40 14-90 10-70 6-118-14z" fill="#4C6B3E"/><path d="M196 138l8 7 8-6 8 7 8-6 8 5" stroke="#FFF" stroke-width="3" fill="none"/>` + C(188, 121, 5, "#F0CE7E") + C(188, 121, 2, "#111") + `<path d="M20 160h90M150 166h110" stroke="#A9CCC8" stroke-width="4"/>`,
    cat: sky("#D9E4EA", "#8B8794") + R(20, 24, 92, 34, "#FFF", 4) + R(20, 46, 92, 12, "#3E7A66") + T(66, 42, "見抜き駅", 14) + R(190, 20, 90, 80, "#5B7F9C") + R(200, 32, 30, 36, "#DDEBF2") + R(240, 32, 30, 36, "#DDEBF2") + `<path d="M112 168q-4-50 38-50t38 50z" fill="#F0A84E"/><path d="M118 74l6-28 20 14h14l20-14 6 28q0 40-33 42-33-2-33-42z" fill="#F0A84E"/><path d="M118 62q33-34 66 0v8h-66z" fill="#22304A"/><path d="M112 68h78v7h-78z" fill="#111B2C"/>` + C(151, 56, 6, "#F0CE7E") + C(138, 88, 5, "#22283A") + C(164, 88, 5, "#22283A") + `<path d="M144 99q7 7 14 0M116 94h-18M116 102l-16 5M186 94h18M186 102l16 5" stroke="#22283A" stroke-width="2.500" fill="none"/>`,
    shelf: R(0, 0, 300, 180, "#E6E2D8") + [30, 80, 130].map((y) => R(16, y + 32, 268, 8, "#9AA3AC")).join("") + R(16, 14, 8, 166, "#9AA3AC") + R(276, 14, 8, 166, "#9AA3AC") + [[40, 36], [230, 136]].map(([x, y]) => R(x, y, 30, 26, "#FFF", 5) + C(x + 15, y + 13, 5, "#C9B48E")).join("") + R(108, 82, 84, 26, "#FFFDF7") + T(150, 100, "品切れ", 17, "#A5332A"),
    graph: R(0, 0, 300, 180, "#FFF9EC") + T(160, 28, "朝ごはんで成績2倍！", 20, "#A5332A") + `<path d="M62 44v104h210" stroke="#22283A" stroke-width="4" fill="none"/>` + T(42, 152, "50", 16) + T(42, 62, "56", 16) + R(96, 114, 56, 32, "#9AA7B4") + R(190, 60, 56, 86, "#E0703A") + T(124, 168, "食べない", 14) + T(218, 168, "食べる", 14) + `<path d="M130 100q26-44 52-44l-8-8M182 56l-10 8" stroke="#A5332A" stroke-width="5" fill="none"/>`,
    books: R(0, 0, 300, 180, "#E9DCC0") + [16, 70, 124].map((y, r) => R(14, y + 46, 272, 7, "#7A583C") + Array.from({ length: 15 }, (_, i) => R(18 + i * 18, y + ((i * 7 + r * 5) % 12), 14, 46 - ((i * 7 + r * 5) % 12), ["#B4483C", "#24405E", "#D6A94B", "#5E7A5A", "#7A4F80"][(i * 3 + r) % 5])).join("")).join("") + R(98, 62, 104, 46, "#FFFDF7", 4) + T(150, 91, "過去最高", 20, "#24405E"),
    tea: R(0, 0, 300, 180, "#F3E7CE") + `<path d="M70 66h88v50q0 36-44 36t-44-36z" fill="#3E7A66"/><path d="M158 80q34-2 30 26t-34 20" stroke="#3E7A66" stroke-width="11" fill="none"/><path d="M92 54q-10-14 0-26M116 54q-10-14 0-26M138 54q-10-14 0-26" stroke="#B9A98A" stroke-width="5" fill="none"/>` + `<path d="M238 26l9 16 18-4-4 18 17 9-17 9 4 18-18-4-9 16-9-16-18 4 4-18-17-9 17-9-4-18 18 4z" fill="#C8553D"/>` + T(238, 70, "98%", 19, "#FFF") + T(222, 136, "個人の感想です", 11, "#6B6250"),
    star: sky("#7FA9B8", "#2F5560") + R(14, 26, 84, 40, "#7A4F80", 4) + `<path d="M26 40l12 8-8 8 14-2M52 38l4 18 8-12 4 14M78 40l-6 14 14-2" stroke="#FFF" stroke-width="4" fill="none"/>` + `<path d="M84 180q4-58 66-62 62 4 66 62z" fill="#22304A"/><path d="M118 70q0-38 32-38t32 38q0 44-32 46-32-2-32-46z" fill="#F6CFAC"/><path d="M112 72q-6-52 38-52t38 52q-10-24-32-28-26 4-44 28z" fill="#3B2A22"/>` + R(124, 68, 22, 13, "#22283A", 5) + R(154, 68, 22, 13, "#22283A", 5) + `<path d="M138 96q12 9 24 0" stroke="#8C3F36" stroke-width="4" fill="none"/><path d="M196 178v-40" stroke="#22304A" stroke-width="22"/>` + C(210, 122, 15, "#F6CFAC") + [-50, -30, -10, 10, 30, 52].map((a) => `<path d="M210 116v-26" transform="rotate(${a} 210 122)" stroke="#F6CFAC" stroke-width="8" stroke-linecap="round"/>`).join(""),
    mayor: R(0, 0, 300, 180, "#33507A") + [30, 90, 210, 270].map((x) => R(x - 20, 10, 40, 22, "#4A6A94", 3)).join("") + `<path d="M96 180q4-56 54-58 50 2 54 58z" fill="#22283A"/><path d="M140 124h20l-10 40z" fill="#C8553D"/><path d="M118 76q0-36 32-36t32 36q0 42-32 44-32-2-32-44z" fill="#F0C6A0"/><path d="M116 72q-2-40 34-40t34 40l-8-16h-52z" fill="#8B8F96"/><path d="M130 72h12M158 72h12" stroke="#22283A" stroke-width="5"/><ellipse cx="150" cy="98" rx="10" ry="7" fill="#8C3F36"/>` + R(36, 142, 228, 28, "#000") + T(150, 162, "「税金は好きに使う」", 18, "#FFE45C"),
    meteor: R(0, 0, 300, 180, "#101B3A") + Array.from({ length: 30 }, (_, i) => C((i * 67) % 300, (i * 41) % 130, 1 + (i % 3) * 0.6, "#FFF")).join("") + [[90, 40, 70], [190, 26, 54], [250, 74, 48], [60, 96, 40]].map(([x, y, l]) => `<path d="M${x} ${y}l${-l} ${l * 0.6}" stroke="#F6E7B8" stroke-width="3" opacity=".8"/>` + C(x, y, 4, "#FFF")).join("") + `<path d="M0 180v-26q60-30 130-12t170-10v48z" fill="#0A1222"/><path d="M200 144a26 26 0 0 1 52 0v12h-52z" fill="#33456A"/>`,
    car: sky("#C9D6DC", "#6E7681") + R(0, 60, 300, 42, "#A89C88") + `<path d="M84 96l20-46h92l20 46z" fill="#4A4F5C"/><path d="M98 92l14-34h76l14 34z" fill="#BFD9E6"/>` + R(64, 92, 172, 56, "#4A4F5C", 14) + R(74, 144, 30, 20, "#1B1E28", 5) + R(196, 144, 30, 20, "#1B1E28", 5) + C(88, 112, 11, "#FFF3C2") + C(212, 112, 11, "#FFF3C2") + R(112, 100, 76, 9, "#2E323D", 3) + R(118, 116, 64, 25, "#FFF", 3) + T(150, 135, "12-34", 18, "#1F6A4A"),
    bread: R(0, 0, 300, 180, "#E8D3B4") + R(0, 120, 300, 60, "#A67C4E") + R(150, 18, 130, 40, "#7A583C", 4) + T(215, 45, "駅前パン", 20, "#F0CE7E") + `<ellipse cx="92" cy="134" rx="70" ry="20" fill="#FFF"/><ellipse cx="92" cy="132" rx="54" ry="13" fill="none" stroke="#33507A" stroke-width="4" stroke-dasharray="7 6"/><path d="M48 126q4-36 44-36t46 36q-46 12-90 0z" fill="#D08A3E"/><path d="M68 108l10 14M88 102l10 16M108 104l10 14" stroke="#F3D9A8" stroke-width="5"/>` + `<path d="M186 142q0-28 34-28t36 28z" fill="#C0762E"/>` + T(216, 88, "★☆☆☆☆", 20, "#B4483C"),
    park: sky("#CFE6F2", "#9BB37A") + `<path d="M20 112h260" stroke="#C9A24A" stroke-width="6" stroke-dasharray="20 10"/>` + R(92, 40, 116, 72, "#FFFDF7", 3) + R(98, 112, 7, 40, "#6E5238") + R(195, 112, 7, 40, "#6E5238") + T(150, 66, "公園ができます", 14, "#33593A") + `<path d="M118 100l10-22h8l26 22" stroke="#C8553D" stroke-width="6" fill="none"/>` + C(178, 88, 10, "#7FAF68") + R(176, 94, 4, 10, "#7A583C") + [30, 256].map((x) => C(x, 88, 22, "#7F9A68") + R(x - 3, 104, 6, 32, "#7A583C")).join(""),
    dam: sky("#8E9AA6", "#5C6E74") + `<path d="M0 60q50-40 110-20l80 4q60-30 110 10v80H0z" fill="#5E6E5A"/><path d="M60 62h180l-18 88H78z" fill="#B9BDBF"/>` + [92, 130, 168].map((x) => `<path d="M${x} 80h26l8 78h-42z" fill="#EAF2F5"/>`).join("") + `<path d="M50 156q50-20 100 0t110 0v24H50z" fill="#D5E3E8"/>` + T(246, 28, "6年前 8/14", 13, "#FFE45C") + `<path d="M20 12l-10 24M60 8l-10 24M110 14l-10 22" stroke="#DDE6EA" stroke-width="2"/>`,
    tap: R(0, 0, 300, 180, "#DDE7EA") + R(0, 146, 300, 34, "#9FB0B8") + `<path d="M60 44h96q26 0 26 28v8h-26v-10H60z" fill="#8C99A3"/>` + R(100, 24, 14, 22, "#8C99A3") + R(84, 16, 46, 12, "#6B7782", 5) + `<path d="M160 80h18v52h-18z" fill="#B59A66"/><path d="M130 118h78l-8 42h-62z" fill="#C9B27C" stroke="#FFF" stroke-width="5"/>`,
    gym: sky("#54627A", "#3A4458") + `<path d="M30 72q120-60 240 0v84H30z" fill="#D9C39A"/><path d="M22 76q128-70 256 0l-4 8q-124-60-248 0z" fill="#8A342B"/>` + R(116, 94, 68, 62, "#FFE29A") + R(148, 94, 4, 62, "#8A6A44") + R(98, 50, 104, 28, "#2F7A4E", 4) + T(150, 70, "避難所", 19, "#FFF") + [52, 78, 200, 226].map((x) => R(x, 100, 20, 22, "#FFE29A")).join("") + Array.from({ length: 12 }, (_, i) => `<path d="M${i * 27} ${(i * 31) % 60}l-8 22" stroke="#C5D2E0" stroke-width="2"/>`).join("")
  };
})();
const nwPic = (q, mark) => `<svg viewBox="0 0 300 180" class="nw-pic" role="img" aria-label="ネタの写真">${NW_IMG[q.i]}${mark ? `<circle class="mk" cx="${q.p[0]}" cy="${q.p[1]}" r="34" fill="none" stroke="#D8322B" stroke-width="6"/>` : ""}</svg>`;
function openNews() {
  closeNews(true); if (!NEWS) return;
  document.body.insertAdjacentHTML("beforeend", `<div class="cx nw" id="nw" role="dialog" aria-modal="true" aria-label="見抜き新聞の編集室"><div class="cx-in" id="nwIn"></div></div>`);
  document.addEventListener("keydown", nwKey); document.body.classList.add("bx-lock"); nwMenu();
}
function closeNews(silent) {
  if (!$("nw")) return; if (NW) clearTimeout(NW.tm); NW = null; cxBgm();
  document.removeEventListener("keydown", nwKey); $("nw").remove(); document.body.classList.remove("bx-lock");
  if (!silent && location.hash === "#shinbun") { history.replaceState(null, "", "#home"); showView("home"); }
}
function nwKey(e) { if (e.key === "Escape") { if ($("nwMg")) $("nwMg").remove(); else if (NW) nwMenu(); else closeNews(); } }
function nwSet(html) { if (NW) clearTimeout(NW.tm); $("nwIn").innerHTML = html; $("nw").scrollTop = 0; }
/* 一面：決めたとおりに組みあがる */
function nwPage(d, ch, tr) {
  const it = [0, 1, 2].map((k) => { const q = nwQ(d, k), v = ch[k]; return { q, v, o: v === "y" ? 0 : v === "w" ? 1 : 2, h: v === "n" ? q.alt[0] : v === "w" && q.wt ? q.wt[0] : q.h, b: v === "y" ? q.b : v === "w" ? (q.wt ? q.wt[1] : "この話は、いま確認しています。まだ、本当かどうか分かりません。分かり次第お知らせします。") : q.alt[1] }; }).sort((a, b) => a.o - b.o);
  const [a, b, c] = it, tag = (x) => (x.v === "w" ? `<em>確認中</em>` : ""), pic = (x) => (x.v === "n" ? "" : nwPic(x.q));
  return `<article class="nw-pp" aria-label="見抜き新聞 第${d + 1}号"><header><b>見抜き新聞</b><span>第${d + 1}号${d === 4 ? "　号外" : ""}<br>発行 ${nwSold(tr)}部</span></header><div class="ld"><h3>${tag(a)}${esc(a.h)}</h3><div>${pic(a) || `<div class="orn" aria-hidden="true">${mascot("nw-ms")}</div>`}<p>${esc(a.b)}</p></div></div><div class="sb">${[b, c].map((x) => `<section><h4>${tag(x)}${esc(x.h)}</h4>${pic(x)}<p>${esc(x.b)}</p></section>`).join("")}</div><footer>「速さより、確かさ」　見抜きの町 編集室</footer></article>`;
}
function nwMenu() {
  if (NW) clearTimeout(NW.tm); NW = null; cxBgm(); const r = nwRec(), cu = r.cur, D = NEWS.days.length, lg = Object.entries(r.log);
  nwSet(`<div class="nw-menu"><button class="cx-x" type="button" id="nwX" aria-label="閉じる">×</button><header><small>編集長になる</small><h2>見抜き新聞</h2><p>うわさ、写真、数字、動画。町にとどく15のネタを、しめ切りまでに調べて、のせるかどうかを決めよう。きみの決めた一面が、翌朝、町を動かす。</p><div class="bx-btns"><button type="button" class="bx-go" id="nwGo">${cu ? `${cu.d + 1}日目のつづきから` : r.n ? "もう一度、1日目から" : "編集室に入る"}</button>${cu ? `<button type="button" class="bx-go sub" id="nwNew">1日目からやりなおす</button>` : ""}</div></header>
    ${lg.length ? `<section><h3>これまでの一面</h3><div class="nw-bk">${lg.map(([d, x]) => `<button type="button" data-d="${d}" aria-label="第${+d + 1}号を読む"><b>第${+d + 1}号</b><span>${esc(NEWS.days[d].n)}</span><small>正しい判断 ${x[0].filter((v, k) => v === nwQ(+d, k).t).length} / 3</small></button>`).join("")}</div></section>` : `<div class="nw-dm" aria-hidden="true">${nwPage(0, ["n", "y", "n"], 6)}</div>`}
    <section><h3>見た結末　<small>${r.e.length} / 4</small></h3><div class="nw-es">${Object.entries(NEWS.ends).map(([k, e]) => `<span class="${r.e.includes(k) ? "on" : ""}">${r.e.includes(k) ? e.h : "？？？"}</span>`).join("")}</div></section></div>`);
  const st = () => { NW = { d: 0, tr: 6, hit: 0 }; nwDay(); };
  $("nwX").onclick = () => closeNews(); $("nwGo").onclick = () => { if (cu) { NW = { ...cu }; nwDay(); } else st(); }; if ($("nwNew")) $("nwNew").onclick = st;
  $("nwIn").querySelectorAll("[data-d]").forEach((b) => (b.onclick = () => { const x = r.log[b.dataset.d]; $("nw").insertAdjacentHTML("beforeend", `<div class="nw-mg" id="nwMg"><button class="cx-x" type="button" id="nwMx" aria-label="とじる">×</button>${nwPage(+b.dataset.d, x[0], x[1])}</div>`); $("nwMx").onclick = () => { $("nwMg").remove(); b.focus(); }; $("nwMx").focus(); }));
  $("nwX").focus({ preventScroll: true });
}
function nwDay() {
  const D = NEWS.days[NW.d]; Object.assign(NW, { k: 0, hr: D.hr, ch: [null, null, null], un: [[], [], []] });
  const r = nwRec(); r.cur = { d: NW.d, tr: NW.tr, hit: NW.hit }; store.set("dl3-news", r); cxBgm(NW.d === 4 ? "tense" : "calm");
  nwSet(`<div class="nw-in${NW.d === 4 ? " storm" : ""}"><button class="cx-x" type="button" id="nwX" aria-label="編集室の入口にもどる">×</button><small>${NW.d + 1}日目</small><h2>${esc(D.n)}</h2><div class="nw-sec" aria-hidden="true">${cxFace("lin", "normal")}</div><p><b>編集部のリン</b>${esc(D.say)}</p><button type="button" class="bx-go" id="nwK">机に向かう</button></div>`);
  $("nwX").onclick = nwMenu; $("nwK").onclick = () => nwDesk(); $("nwK").focus({ preventScroll: true });
}
function nwDesk(fc) {
  const D = NEWS.days[NW.d], q = D.q[NW.k], un = NW.un[NW.k], all = NW.ch.every(Boolean), ps = 100 * NW.hr / D.hr, sc = $("nw").scrollTop;
  nwSet(`<div class="nw-ds${NW.d === 4 ? " storm" : ""}"><div class="nw-top"><button class="cx-x" type="button" id="nwX" aria-label="編集室の入口にもどる">×</button><div class="ck"><svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="27" fill="#FFFDF7" stroke="#F0CE7E" stroke-width="5"/><path d="M30 30V12" stroke="#22283A" stroke-width="4" stroke-linecap="round" style="transform:rotate(${(12 - NW.hr) * 30}deg);transform-origin:30px 30px"/><circle cx="30" cy="30" r="4" fill="#C8443C"/></svg><span><small>しめ切りまで</small><b>あと${NW.hr}時間</b></span></div><div class="tr"><small>町の信頼</small><div role="img" aria-label="町の信頼 ${NW.tr} / 20"><i style="width:${NW.tr * 5}%"></i></div></div></div>
    <div class="nw-tb" role="tablist" aria-label="ネタ">${D.q.map((x, i) => `<button type="button" role="tab" aria-selected="${i === NW.k}" data-k="${i}" class="${i === NW.k ? "on" : ""}">ネタ${i + 1}<small>${NW.ch[i] ? NW_V[NW.ch[i]] : "まだ"}</small></button>`).join("")}</div>
    <div class="nw-bd"><div class="nw-cd"><div class="ph">${nwPic(q, un.includes(1))}<i class="cl" aria-hidden="true"></i></div><h3>${esc(q.h)}</h3><p>${esc(q.b)}</p><p class="s">${esc(q.s)}</p>${NW.ch[NW.k] ? `<div class="nw-hk ${NW.ch[NW.k]}" aria-hidden="true">${NW_V[NW.ch[NW.k]]}</div>` : ""}</div>
    <div class="nw-nt"><h4>取材ノート</h4><div class="tl">${NEWS.tools.map(([n, s], i) => (un.includes(i) ? `<div class="fd${fc === i ? " new" : ""}"${fc === i ? ` role="status"` : ""}><b>${n}</b>${esc(q.f[i])}</div>` : `<button type="button" data-t="${i}"${NW.hr ? "" : " disabled"}><b>${n}</b><span>${s}</span><small>1時間</small></button>`)).join("")}</div>${NW.hr ? "" : `<p class="no">もう調べる時間がない。いま分かっていることで決めよう。</p>`}
    <div class="vd" role="group" aria-label="この記事をどうする？"><p>この記事を、どうする？</p><div>${Object.entries(NW_V).map(([v, n]) => `<button type="button" class="${v}${NW.ch[NW.k] === v ? " on" : ""}" aria-pressed="${NW.ch[NW.k] === v}" data-v="${v}">${n}</button>`).join("")}</div></div></div></div>
    ${all ? `<div class="nw-pr"><button type="button" class="bx-go" id="nwP">この一面で、印刷する</button></div>` : ""}</div>`);
  $("nw").scrollTop = sc; $("nwX").onclick = nwMenu;
  $("nwIn").querySelectorAll("[data-k]").forEach((b) => (b.onclick = () => { NW.k = +b.dataset.k; $("nw").scrollTop = 0; nwDesk(); $("nwIn").querySelector(".nw-tb .on").focus({ preventScroll: true }); }));
  $("nwIn").querySelectorAll("[data-t]").forEach((b) => (b.onclick = () => { const t = +b.dataset.t; NW.hr--; un.push(t); sfx(NW.hr ? "ok" : "stop"); nwDesk(t); if (t === 1) { const p = document.querySelector(".nw-cd .ph"), y = p.getBoundingClientRect(); if (y.top < 0) p.scrollIntoView({ block: "center" }); } const nx = $("nwIn").querySelector("[data-t]:not(:disabled)") || $("nwIn").querySelector("[data-v]"); nx.focus({ preventScroll: true }); }));
  $("nwIn").querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => {
    NW.ch[NW.k] = b.dataset.v; sfx("crit"); const nx = NW.ch.findIndex((x) => !x); nwDesk();
    if (nx < 0) { $("nwP").focus({ preventScroll: true }); return; }
    const go = () => { if (!NW || !$("nwIn").querySelector(".nw-ds")) return; NW.k = nx; $("nw").scrollTop = 0; nwDesk(); $("nwIn").querySelector(".nw-tb .on").focus({ preventScroll: true }); };
    if (btAnim()) NW.tm = setTimeout(go, 750); else go();
  }));
  if ($("nwP")) $("nwP").onclick = nwPress;
}
function nwPress() {
  const { d, ch } = NW, old = NW.tr, g = ch.map((v, k) => nwPt(nwQ(d, k).t, v)); NW.g = g; NW.old = old; NW.tr = Math.max(0, Math.min(20, old + g.reduce((a, b) => a + b, 0))); NW.hit += g.filter((x) => x > 0).length;
  const r = nwRec(); r.log[d] = [ch, old]; r.n = Math.max(r.n, d + 1); r.cur = d < 4 && NW.tr > 0 ? { d: d + 1, tr: NW.tr, hit: NW.hit } : null; store.set("dl3-news", r); addXP(15); checkAch();
  const show = () => { if (!NW) return; sfx("end"); nwSet(`<div class="nw-fr"><small>刷り上がり</small><div class="sp">${nwPage(d, ch, old)}</div><button type="button" class="bx-go" id="nwK">町へとどける</button></div>`); $("nwK").onclick = nwMorn; $("nwK").focus({ preventScroll: true }); };
  if (!btAnim()) return show();
  nwSet(`<div class="nw-ps" role="status"><div class="mc" aria-hidden="true">${[0, 1, 2, 3].map((i) => `<i class="ro" style="--i:${i}"></i>`).join("")}<div class="st">${Array.from({ length: 8 }, () => `<span>見抜き新聞</span>`).join("")}</div></div><h2>印刷中……</h2><p>もう、止められない。</p></div>`); sfx("stop"); NW.tm = setTimeout(show, 2300);
}
function nwMorn() {
  const { d, ch, g, old, tr } = NW, dl = tr - old, nx = () => (tr <= 0 ? nwEnd("shut") : d < 4 ? (NW.d++, nwDay()) : nwEnd(tr >= 17 ? "light" : tr >= 9 ? "keep" : "thin"));
  nwSet(`<div class="nw-mo"><small>${d === 4 ? "嵐が去った朝" : "つぎの朝"}</small><h2>${dl > 1 ? "町に、いい風がふいた" : dl >= -1 ? "町は、ざわざわしている" : "編集室の電話が、鳴りやまない"}</h2><div class="mt"><span>町の信頼 <b>${old} → ${tr}</b></span><div><i style="width:${tr * 5}%;--o:${tr ? old / tr : 1}"></i></div><span>つぎの部数 <b>${nwSold(tr)}部</b></span></div>
    <div class="ls">${ch.map((v, k) => { const q = nwQ(d, k), [who, tx] = q.r["ywn".indexOf(v)], ok = g[k] > 0; return `<section class="${ok ? "ok" : "ng"}" style="--w:${k * 0.25}s"><div class="fc" aria-hidden="true">${cxFace(who, ok ? "smile" : g[k] < -2 ? "sad" : "normal")}</div><div><h3>${esc(q.h)}<em>${NW_V[v]}　${ok ? "＋1" : `−${-g[k]}`}</em></h3><p class="qt">${esc(CX_CAST[who].n)}「${esc(tx)}」</p><p>${ok ? "" : `<b>正しくは「${NW_V[q.t]}」。</b>`}${esc(q.why)}</p></div></section>`; }).join("")}</div><button type="button" class="bx-go" id="nwK">${tr <= 0 ? "……" : d < 4 ? `${d + 2}日目へ` : "編集長の、その後"}</button></div>`);
  sfx(dl > 0 ? "ok" : "stop"); $("nwK").onclick = nx; $("nwK").focus({ preventScroll: true });
}
function nwEnd(k) {
  const e = NEWS.ends[k], r = nwRec(), nw = !r.e.includes(k), hit = NW.hit, tr = NW.tr; if (nw) { r.e.push(k); addXP(30); } r.best = Math.max(r.best, k === "shut" ? 0 : hit); r.cur = null; store.set("dl3-news", r); checkAch(); let n = 0; cxBgm(k === "light" ? "fest" : "night");
  const go = () => {
    const last = n >= e.tx.length; if (last && k === "light") confetti();
    nwSet(`<div class="nw-ed ${k}"><div class="wn" aria-hidden="true"><i></i></div>${last ? `<small>結末 ${r.e.length} / 4</small><h2>${e.h}</h2><p>${k === "shut" ? "確かなことは伝える。うそは広めない。分からないことだけを「確認中」と書く。つぎは、きっとできる。" : `15のネタのうち、正しい判断は${hit}。最後の信頼は ${tr} / 20。`}</p>` : `<p class="tk" role="status">${esc(e.tx[n])}</p>`}<button type="button" class="bx-go" id="nwK">${last ? "編集室の入口へ" : "つぎへ"}</button></div>`);
    n++; $("nwK").onclick = last ? nwMenu : go; $("nwK").focus({ preventScroll: true });
  }; go();
}
/* ===== 時計塔からの脱出：からくりの謎を解いて、頂上をめざす ===== */
const TOWER = (window.DL && window.DL.tower) || null;
let KT = null;
const ktRec = () => store.get("dl3-tower", null) || { n: 0, best: null, cur: null };
const ktGear = (x, y, r, n, c, cls = "") => { const p = []; for (let i = 0; i < n * 4; i++) { const a = (i / (n * 4)) * Math.PI * 2, q = i % 4 < 2 ? r : r * 0.8; p.push(`${(x + Math.cos(a) * q).toFixed(1)} ${(y + Math.sin(a) * q).toFixed(1)}`); } return `<g class="kt-g ${cls}" style="transform-origin:${x}px ${y}px"><path d="M${p.join("L")}z" fill="${c}"/><circle cx="${x}" cy="${y}" r="${r * 0.5}" fill="#0E2A2E"/><path d="M${x - r * 0.6} ${y}h${r * 1.2}M${x} ${y - r * 0.6}v${r * 1.2}" stroke="${c}" stroke-width="${r * 0.16}"/><circle cx="${x}" cy="${y}" r="${r * 0.16}" fill="${c}"/></g>`; };
const ktClock = (m, h = 11) => `<svg viewBox="0 0 100 100" class="kt-ck" aria-hidden="true"><circle cx="50" cy="50" r="47" fill="#F4E9CC" stroke="#C99A3E" stroke-width="6"/>${Array.from({ length: 12 }, (_, i) => `<path d="M50 9v${i % 3 ? 5 : 10}" transform="rotate(${i * 30} 50 50)" stroke="#22343A" stroke-width="${i % 3 ? 2 : 4}"/>`).join("")}<path class="hh" d="M50 54V27" stroke="#22343A" stroke-width="6" stroke-linecap="round" style="transform:rotate(${h * 30 + m / 2}deg)"/><path class="mh" d="M50 56V15" stroke="#B4483C" stroke-width="4" stroke-linecap="round" style="transform:rotate(${m * 6}deg)"/><circle cx="50" cy="50" r="5" fill="#C99A3E"/></svg>`;
/* 各階の絵 */
function ktRoom(f) {
  const R = (x, y, w, h, c, r = 0) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${c}" rx="${r}"/>`, T = (x, y, t, z, c) => `<text x="${x}" y="${y}" text-anchor="middle" font-size="${z}" font-weight="700" fill="${c}">${t}</text>`;
  const wall = R(0, 0, 600, 300, "#1C4A4C") + Array.from({ length: 40 }, (_, i) => R((i % 8) * 78 + (Math.floor(i / 8) % 2) * 38 - 30, Math.floor(i / 8) * 48 + 4, 70, 40, i % 3 ? "#205356" : "#24595B", 4)).join("") + R(0, 244, 600, 56, "#6B4A2C") + R(0, 240, 600, 8, "#C99A3E");
  const desk = (x) => R(x, 196, 110, 10, "#8A6238") + R(x + 8, 206, 9, 50, "#6B4A2C") + R(x + 93, 206, 9, 50, "#6B4A2C");
  return wall + [
    () => [190, 268, 346].map((x, i) => `<path class="kt-dr d${i}" d="M${x} 246V120q32-46 64 0v126z" fill="${["#8A5A34", "#7A4F30", "#8A5A34"][i]}" stroke="#C99A3E" stroke-width="5"/>` + `<circle cx="${x + 52}" cy="188" r="5" fill="#F0CE7E"/>` + T(x + 32, 160, ["一", "二", "三"][i], 24, "#F4E9CC")).join("") + `<path d="M58 246l6-100q30-18 60 0l8 100z" fill="#8FA09C"/><path d="M76 164h38M76 180h38M76 196h26" stroke="#4A5C5A" stroke-width="5"/>` + desk(456) + `<path d="M480 194l8-34h50l8 34z" fill="#F4E9CC"/><path d="M494 172h36M492 182h36" stroke="#8A5A34" stroke-width="3"/>` + `<path d="M288 44v-10a12 12 0 0 1 24 0v10" stroke="#F0CE7E" stroke-width="6" fill="none"/>` + R(280, 42, 40, 32, "#F0CE7E", 5) + `<circle cx="300" cy="56" r="4" fill="#6B4A2C"/>`,
    () => `<g class="kt-gm"><path d="M226 246q-14-90 24-110h100q38 20 24 110z" fill="#8B9B98"/><path d="M250 70h100l10 70H240z" fill="#A3B2AE"/>` + R(262, 92, 26, 14, "#0E2A2E", 3) + R(312, 92, 26, 14, "#0E2A2E", 3) + `<circle class="ey" cx="276" cy="99" r="5" fill="#FFB53C"/><circle class="ey" cx="326" cy="99" r="5" fill="#FFB53C"/><path d="M276 122h48" stroke="#4A5C5A" stroke-width="6"/><path d="M226 160q-30 20-26 80h34M374 160q30 20 26 80h-34" fill="#7C8D8A"/><path d="M280 160l20 24-10 20 22 26" stroke="#5E706D" stroke-width="4" fill="none"/></g>` + desk(44) + `<path d="M70 194l6-26h44l6 26z" fill="#F4E9CC"/><path d="M82 178h30M80 186h30" stroke="#8A5A34" stroke-width="3"/>` + desk(452) + `<path d="M470 194q18-14 36-4 18-10 36 4v-34q-18-12-36-2-18-10-36 2z" fill="#B4483C"/><path d="M506 158v32" stroke="#F4E9CC" stroke-width="3"/>` + `<path d="M96 44h92M96 58h70M96 72h84" stroke="#7FB5AC" stroke-width="6"/>`,
    () => `<path d="M300 0v22" stroke="#C99A3E" stroke-width="5"/><path d="M240 24h120l14 50H226z" fill="#C99A3E"/><ellipse class="kt-lm" cx="300" cy="78" rx="70" ry="12" fill="#FFE29A"/><path d="M230 78L170 246h260L370 78z" fill="#FFE29A" opacity=".16"/>` + `<path d="M252 246V130q48-50 96 0v116z" fill="#7A4F30" stroke="#C99A3E" stroke-width="6"/>` + R(276, 168, 48, 26, "#0E2A2E", 4) + `<path d="M492 100v146M450 178h84" stroke="#C99A3E" stroke-width="7"/><g class="kt-bd"><path d="M478 172q-18-60 18-70 34 2 28 40l-10 32z" fill="#3E9A66"/><path d="M482 172l-12 44 24-38z" fill="#2B5E9A"/><circle cx="502" cy="116" r="6" fill="#FFF"/><circle cx="503" cy="116" r="3" fill="#111"/><path d="M516 110q22 2 14 20l-16-6z" fill="#F0CE7E"/><path d="M490 102q-4-18 8-22 0 10 8 20z" fill="#C8443C"/></g>` + R(56, 128, 96, 84, "#F4E9CC", 3) + T(104, 158, "番号は", 18, "#A5332A") + T(104, 186, "聞きません", 16, "#A5332A"),
    () => ktGear(140, 180, 66, 12, "#C99A3E", "a") + ktGear(246, 130, 52, 10, "#A97B2C", "b") + ktGear(350, 176, 64, 12, "#C99A3E", "a") + ktGear(458, 128, 56, 10, "#A97B2C", "b") + R(52, 36, 84, 50, "#8A6238", 4) + `<path d="M66 54h56M66 68h40" stroke="#F4E9CC" stroke-width="5"/>` + `<circle cx="506" cy="60" r="18" fill="#C5CED6"/><path d="M494 60h24M506 48v24" stroke="#56637A" stroke-width="5"/>`,
    () => desk(246) + R(266, 158, 70, 38, "#F4E9CC", 3) + `<path d="M272 190l16-18 12 10 12-14 18 22z" fill="#7F9A68"/><circle cx="320" cy="168" r="5" fill="#F0A84E"/>` + `<g class="kt-fr"><path d="M20 246q-14-60 24-90 0 24 14 30 4-40 32-64-4 40 20 58 10-10 8-24 30 46 8 90z" fill="#E0703A"/><path d="M46 246q-6-34 20-54 12 20 24 8 14 26 4 46z" fill="#FFD675"/></g>` + `<g class="kt-ic"><path d="M580 246l-14-86-20 40-16-70-24 60-14-30-10 86z" fill="#9FD6F2"/><path d="M566 160l-6 86M530 130l2 116M492 160l4 86" stroke="#E9F7FF" stroke-width="4"/></g>` + R(256, 34, 88, 46, "#8A6238", 4) + `<path d="M270 50h60M270 64h42" stroke="#F4E9CC" stroke-width="5"/>`
  ][f]();
}
function openTower() {
  closeTower(true); if (!TOWER) return;
  document.body.insertAdjacentHTML("beforeend", `<div class="cx kt" id="kt" role="dialog" aria-modal="true" aria-label="時計塔からの脱出"><div class="cx-in" id="ktIn"></div></div>`);
  document.addEventListener("keydown", ktKey); document.body.classList.add("bx-lock"); ktMenu();
}
function ktStop() { if (KT) { clearTimeout(KT.tm); clearInterval(KT.iv); } }
function closeTower(silent) {
  if (!$("kt")) return; ktStop(); KT = null; cxBgm(); document.removeEventListener("keydown", ktKey); $("kt").remove(); document.body.classList.remove("bx-lock");
  if (!silent && location.hash === "#tokei") { history.replaceState(null, "", "#home"); showView("home"); }
}
function ktKey(e) { if (e.key === "Escape") { if (KT) ktMenu(); else closeTower(); } else if (KT && KT.key && /^[0-9]$/.test(e.key)) KT.key(e.key); }
function ktSet(h) { ktStop(); if (KT) KT.key = null; $("ktIn").innerHTML = h; $("kt").scrollTop = 0; if ($("ktX")) $("ktX").onclick = () => (KT ? ktMenu() : closeTower()); }
const ktTower = (f) => `<svg viewBox="0 0 200 420" class="kt-tw" aria-hidden="true"><path d="M34 420V130h132v290z" fill="#205356"/><path d="M24 130L100 14l76 116z" fill="#B4483C"/><path d="M100 14V0" stroke="#C99A3E" stroke-width="4"/><circle cx="100" cy="98" r="22" fill="#F4E9CC" stroke="#C99A3E" stroke-width="4"/><path d="M100 98V84M100 98l-7-9" stroke="#22343A" stroke-width="3"/>${[0, 1, 2, 3, 4].map((i) => `<path d="M34 ${372 - i * 54}h132" stroke="#C99A3E" stroke-width="4"/><path d="M84 ${368 - i * 54}v-22q16-18 32 0v22z" fill="${i < f ? "#FFD675" : i === f ? "#FFF3C2" : "#0E2A2E"}"/>`).join("")}${f <= 5 ? `<circle class="me" cx="${f === 5 ? 100 : 60}" cy="${f === 5 ? 62 : 358 - f * 54}" r="9" fill="#F0CE7E" stroke="#FFF" stroke-width="3"/>` : ""}</svg>`;
function ktMenu() {
  ktStop(); KT = null; cxBgm(); const r = ktRec(), c = r.cur;
  ktSet(`<div class="kt-menu"><button class="cx-x" type="button" id="ktX" aria-label="閉じる">×</button><div class="tw">${ktTower(c ? c.f : 9)}<svg class="gs" viewBox="0 0 300 300" aria-hidden="true">${ktGear(90, 200, 80, 14, "#24595B", "a")}${ktGear(214, 120, 62, 12, "#205356", "b")}</svg></div><div class="tx"><small>真夜中まで、あと1時間</small><h2>時計塔からの脱出</h2><p>住所を読む扉、合言葉を当てる番人、番号をほしがるオウム。5つの階のからくりを解いて、頂上をめざそう。まちがえるたびに、針が5分すすむ。</p>${r.n ? `<p class="bs">脱出 ${r.n}回　いちばんよい記録：のこり ${60 - r.best}分</p>` : ""}<div class="bx-btns"><button type="button" class="bx-go" id="ktGo">${c ? `${c.f + 1}階のつづきから` : "塔に入る"}</button>${c ? `<button type="button" class="bx-go sub" id="ktNew">最初から</button>` : ""}</div></div></div>`);
  const st = () => { KT = { f: 0, m: 0 }; ktIntro(); }; $("ktGo").onclick = () => { if (c) { KT = { ...c }; ktFloor(); } else st(); }; if ($("ktNew")) $("ktNew").onclick = st; $("ktX").focus({ preventScroll: true });
}
function ktIntro() {
  let n = 0; cxBgm("night"); const go = () => { if (n >= TOWER.intro.length) return ktClimb(); ktSet(`<div class="kt-pg"><button class="cx-x" type="button" id="ktX" aria-label="入口にもどる">×</button><div class="ck">${ktClock(0)}</div><p class="tk" role="status">${esc(TOWER.intro[n++])}</p><button type="button" class="bx-go" id="ktK">つぎへ</button></div>`); $("ktK").onclick = go; $("ktK").focus({ preventScroll: true }); }; go();
}
function ktClimb() {
  const r = ktRec(); r.cur = { f: KT.f, m: KT.m }; store.set("dl3-tower", r); if (!btAnim()) return KT.f < 5 ? ktFloor() : ktTop();
  ktSet(`<div class="kt-cl" role="status"><div style="--f:${KT.f}">${ktTower(KT.f)}</div><h2>${KT.f < 5 ? `${KT.f + 1}階　${TOWER.floors[KT.f].n}` : "頂上"}</h2></div>`); sfx("ok"); KT.tm = setTimeout(() => { if (KT) KT.f < 5 ? ktFloor() : ktTop(); }, 1700);
}
function ktFrame(F, body, stage) {
  ktSet(`<div class="kt-rm f${KT.f}"><div class="kt-hd"><button class="cx-x" type="button" id="ktX" aria-label="入口にもどる">×</button><div id="ktC">${ktClock(KT.m)}</div><span><small>真夜中まで</small><b id="ktL">あと${60 - KT.m}分</b></span><span class="fl"><small>${KT.f < 5 ? `${KT.f + 1}階` : "頂上"}</small><b>${esc(F.n || "文字盤")}</b></span><button type="button" class="hn" id="ktH">ヒント<small>3分すすむ</small></button></div>
    <div class="kt-sg"><div class="in">${stage}</div></div><div class="kt-bd2"><p class="say">${esc(F.say)}</p><div class="msg" id="ktM" role="status"></div><div id="ktP">${body}</div></div></div>`);
  $("ktH").onclick = () => { $("ktH").disabled = true; if (ktTick(3)) ktMsg("hi", "ヒント", F.hint); };
}
function ktTick(n) {
  KT.m = Math.min(60, KT.m + n); $("ktC").querySelector(".mh").style.transform = `rotate(${KT.m * 6}deg)`; $("ktC").querySelector(".hh").style.transform = `rotate(${330 + KT.m / 2}deg)`; $("ktL").textContent = `あと${60 - KT.m}分`; $("ktC").classList.remove("tk"); void $("ktC").offsetWidth; $("ktC").classList.add("tk");
  const r = ktRec(); r.cur = { f: KT.f, m: Math.min(KT.m, 55) }; store.set("dl3-tower", r); if (KT.m >= 60) { ktFail(); return false; } return true;
}
const ktMsg = (c, h, t) => { $("ktM").className = "msg " + c; $("ktM").innerHTML = `<b>${esc(h)}</b>${esc(t)}`; };
function ktMiss(t) { sfx("stop"); if (!ktTick(5)) return false; ktMsg("ng", "ガタン。針が5分すすんだ", t); const s = document.querySelector(".kt-sg"); s.classList.remove("sk"); void s.offsetWidth; s.classList.add("sk"); return true; }
function ktFloor() {
  const F = TOWER.floors[KT.f]; cxBgm("tense");
  ktFrame(F, "", `<svg viewBox="0 0 600 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${ktRoom(KT.f)}</svg>${F.look.map((l, i) => `<button type="button" class="kt-lk" data-l="${i}" style="left:clamp(74px, ${l[2]}%, calc(100% - 74px));top:${l[3]}%"><i aria-hidden="true"></i>${esc(l[0])}</button>`).join("")}`);
  document.querySelectorAll("#ktIn [data-l]").forEach((b) => (b.onclick = () => { const l = F.look[b.dataset.l]; b.classList.add("sn"); sfx("ok"); ktMsg("cl", l[0], l[1]); }));
  [ktUrl, ktPass, ktCode, ktPerm, ktCopy][KT.f](F); $("ktIn").querySelector(".kt-lk").focus({ preventScroll: true });
}
function ktAsk(a, done) {
  $("ktP").innerHTML = `<p class="q">${esc(a[0])}</p><div class="cx-cs">${a[1].map((t, i) => `<button type="button" data-a="${i}">${esc(t)}</button>`).join("")}</div>`;
  $("ktP").querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => { if (+b.dataset.a === a[2]) { sfx("ok"); ktMsg("ok", "そのとおり", a[3]); done(); } else { b.disabled = true; ktMiss(a[3]); } })); $("ktP").querySelector("[data-a]").focus({ preventScroll: true });
}
function ktDone(F) {
  sfx("crit"); clearInterval(KT.iv); KT.key = null; document.querySelector(".kt-sg").classList.add("dn"); $("ktH").hidden = true; $("ktM").className = "msg"; $("ktM").innerHTML = "";
  $("ktP").innerHTML = `<div class="kt-ok"><div class="lt" aria-label="文字「${F.k}」">${F.k}</div><div><h3>からくりが解けた</h3><p>${esc(F.les)}</p></div></div><button type="button" class="bx-go" id="ktK">${KT.f < 4 ? "上の階へ" : "頂上へ"}</button>`;
  $("ktK").onclick = () => { KT.f++; ktClimb(); }; $("ktK").focus({ preventScroll: true });
}
/* 1階：住所の持ち主 */
function ktUrl(F) {
  let k = 0; const own = ["みつば銀行", "kakunin.test という、知らないだれか", "anzen.test という、知らないだれか"];
  const draw = () => {
    if (k === 3) { $("ktP").innerHTML = `<p class="q">3つの持ち主が分かった。みつば銀行の扉を、開けなさい。</p><div class="kt-ds">${F.urls.map(([p], i) => `<button type="button" data-u="${i}"><b>${"一二三"[i]}の扉</b><span>${esc(p.join(""))}</span></button>`).join("")}</div>`; $("ktP").querySelectorAll("[data-u]").forEach((b) => (b.onclick = () => { if (+b.dataset.u === F.real) { document.querySelector(".kt-dr.d0").classList.add("op"); ktDone(F); } else { b.disabled = true; ktMiss(`その扉の持ち主は、${own[b.dataset.u]}。`); } })); $("ktP").querySelector("[data-u]").focus({ preventScroll: true }); return; }
    const [p, a] = F.urls[k]; $("ktP").innerHTML = `<p class="q">${"一二三"[k]}の扉（${k + 1} / 3）。持ち主の部分は、どこ？</p><div class="kt-ur">${p.map((t, i) => `<button type="button" data-i="${i}">${esc(t)}</button>`).join("")}</div>`;
    $("ktP").querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => { if (+b.dataset.i === a) { sfx("ok"); ktMsg("ok", "読めた", `この扉の持ち主は、${own[k]}。`); k++; draw(); } else { b.disabled = true; ktMiss("そこは、持ち主の名前ではない。石板を読んでみよう。"); } })); $("ktP").querySelector("[data-i]").focus({ preventScroll: true });
  }; draw();
}
/* 2階：合言葉 */
function ktPass(F) {
  let pick = []; const ts = shuffle(F.tiles.map((_, i) => i));
  const draw = () => {
    const n = pick.reduce((a, i) => a + F.tiles[i][0].length, 0); $("ktP").innerHTML = `<div class="kt-pw" aria-label="えらんだ合言葉">${[0, 1, 2, 3].map((i) => (pick[i] === undefined ? `<span></span>` : `<span class="on">${F.tiles[pick[i]][0]}</span>`)).join("")}</div><div class="kt-ts">${ts.map((i) => `<button type="button" data-w="${i}" aria-pressed="${pick.includes(i)}" class="${pick.includes(i) ? "on" : ""}">${F.tiles[i][0]}</button>`).join("")}</div><button type="button" class="bx-go" id="ktK"${pick.length === 4 ? "" : " disabled"}>${pick.length === 4 ? `この${n}文字で、番人にいどむ` : `あと${4 - pick.length}枚えらぶ`}</button>`;
    $("ktP").querySelectorAll("[data-w]").forEach((b) => (b.onclick = () => { const i = +b.dataset.w; if (pick.includes(i)) pick = pick.filter((x) => x !== i); else if (pick.length < 4) pick.push(i); draw(); $("ktP").querySelector(`[data-w="${i}"]`).focus({ preventScroll: true }); }));
    $("ktK").onclick = () => { const bad = pick.filter((i) => F.tiles[i][1]); if (bad.length) { ktMiss(`番人は「${F.tiles[bad[0]][0]}」を知っていた（${F.tiles[bad[0]][2]}）。そこから、残りも当てられた。`); return; } sfx("crit"); ktMsg("ok", "番人の手が止まった", "ためしても、ためしても、終わらない。番人は首をひねっている。"); document.querySelector(".kt-gm").classList.add("st"); ktAsk(F.ask, () => ktDone(F)); };
  }; draw();
}
/* 3階：変わる番号 */
function ktCode(F) {
  let code = "", inp = "", left = 0, k = 0; const T = 30, slow = btSlow();
  const nw = () => { code = String(Math.floor(Math.random() * 900000) + 100000); left = T; const c = $("ktN"); if (c) { c.textContent = code; } };
  const pad = () => {
    $("ktP").innerHTML = `<div class="kt-cd"><div class="lm"><small>ランプの番号</small><b id="ktN">${code}</b><i id="ktT" style="width:${slow ? 100 : (left / T) * 100}%"></i></div><div class="in" id="ktI" role="status" aria-label="打った番号"></div><div class="kp">${[1, 2, 3, 4, 5, 6, 7, 8, 9, "消す", 0].map((n) => `<button type="button" data-n="${n}">${n}</button>`).join("")}</div></div>`;
    const show = () => ($("ktI").innerHTML = Array.from({ length: 6 }, (_, i) => `<span>${inp[i] || ""}</span>`).join(""));
    const hit = (n) => {
      if (n === "消す") inp = inp.slice(0, -1); else if (inp.length < 6) inp += n; show(); if (inp.length < 6) { if (inp.length === 3 && k < 1) { k = 1; KT.key = null; clearInterval(KT.iv); ktAsk(F.bird[0], () => { run(); pad(); }); } return; }
      if (inp === code) { clearInterval(KT.iv); KT.key = null; ktAsk(F.bird[1], () => ktDone(F)); } else { inp = ""; show(); ktMiss("番号がちがう。ランプの番号は、変わったかもしれない。"); }
    };
    KT.key = hit; show(); $("ktP").querySelectorAll("[data-n]").forEach((b) => (b.onclick = () => hit(b.dataset.n))); $("ktP").querySelector("[data-n]").focus({ preventScroll: true });
  };
  const run = () => { clearInterval(KT.iv); if (slow) return; KT.iv = setInterval(() => { if (document.hidden) return; left--; if (left <= 0) { nw(); if (inp) { inp = ""; if ($("ktI")) $("ktI").innerHTML = "<span></span>".repeat(6); } ktMsg("cl", "ランプ", "番号が変わった。もう一度、最初から打とう。"); } if ($("ktT")) $("ktT").style.width = (left / T) * 100 + "%"; }, 1000); };
  nw(); run(); pad();
}
/* 4階：許可の歯車 */
function ktPerm(F) {
  const st = F.apps.map((a) => [...a[3]]);
  $("ktP").innerHTML = `<div class="kt-pm">${F.apps.map((a, i) => `<section><h3>${a[0]}</h3><p>${esc(a[1])}</p><div>${F.perms.map((p, j) => `<button type="button" data-g="${i}${j}" aria-pressed="${!!st[i][j]}">${p}</button>`).join("")}</div></section>`).join("")}</div><button type="button" class="bx-go" id="ktK">歯車を回す</button>`;
  $("ktP").querySelectorAll("[data-g]").forEach((b) => (b.onclick = () => { const [i, j] = b.dataset.g; st[i][j] ^= 1; b.setAttribute("aria-pressed", !!st[i][j]); sfx("ok"); }));
  $("ktK").onclick = () => { const i = F.apps.findIndex((a, n) => a[2].some((v, j) => v !== st[n][j])); if (i < 0) return ktDone(F); const a = F.apps[i], j = a[2].findIndex((v, n) => v && !st[i][n]); ktMiss(j >= 0 ? `「${a[0]}」の歯車が足りない。「${F.perms[j]}」がないと、仕事ができない。` : `「${a[0]}」の歯車が多すぎる。「${F.perms[a[2].findIndex((v, n) => !v && st[i][n])]}」は、仕事にいらない。`); };
}
/* 5階：写し */
function ktCopy(F) {
  let pick = [];
  $("ktP").innerHTML = `<div class="kt-sp">${F.spots.map((s, i) => `<button type="button" data-c="${i}" aria-pressed="false"><b>${s[0]}</b><span>${s[1]}</span></button>`).join("")}</div><button type="button" class="bx-go" id="ktK" disabled>あと2つえらぶ</button>`;
  const go = $("ktK"); $("ktP").querySelectorAll("[data-c]").forEach((b) => (b.onclick = () => { const i = +b.dataset.c; if (pick.includes(i)) pick = pick.filter((x) => x !== i); else if (pick.length < 2) pick.push(i); $("ktP").querySelectorAll("[data-c]").forEach((x, n) => x.setAttribute("aria-pressed", pick.includes(n))); go.disabled = pick.length < 2; go.textContent = pick.length < 2 ? `あと${2 - pick.length}つえらぶ` : "ここに写しを置く"; }));
  go.onclick = () => {
    const fire = pick.some((i) => F.spots[i][2]), ice = pick.some((i) => F.spots[i][3]), sg = document.querySelector(".kt-sg"); sg.classList.remove("fire", "ice"); void sg.offsetWidth;
    if (!fire) { sg.classList.add("fire"); ktMiss("炎がこの部屋をつつみ、写しは2つとも焼けてしまった。"); return; } if (!ice) { sg.classList.add("ice"); ktMiss("氷が線を伝って走り、写しは2つとも凍ってしまった。"); return; }
    sg.classList.add("fire", "ice"); sfx("crit"); ktMsg("ok", "写しが残った", "炎が来れば遠くの蔵が、氷が来れば線をぬいた箱が、写真を守る。"); ktAsk(F.ask, () => ktDone(F));
  };
}
/* 頂上：文字をならべる */
function ktTop() {
  const F = TOWER.top; let pick = []; const ls = shuffle([0, 1, 2, 3, 4]), W = [...F.word]; cxBgm("night");
  ktFrame(F, "", `<svg viewBox="0 0 600 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="600" height="300" fill="#0E2A2E"/>${ktGear(80, 220, 90, 14, "#1C4A4C", "a")}${ktGear(520, 90, 80, 14, "#1C4A4C", "b")}<circle cx="300" cy="150" r="138" fill="#F4E9CC" stroke="#C99A3E" stroke-width="12"/>${Array.from({ length: 12 }, (_, i) => `<path d="M300 24v${i % 3 ? 10 : 20}" transform="rotate(${i * 30} 300 150)" stroke="#22343A" stroke-width="${i % 3 ? 4 : 8}"/>`).join("")}</svg><div class="kt-wd" id="ktW" role="status"></div>`);
  const draw = () => {
    $("ktW").innerHTML = W.map((_, i) => `<span class="${pick[i] === undefined ? "" : "on"}">${pick[i] === undefined ? "" : W[pick[i]]}</span>`).join("");
    $("ktP").innerHTML = `<div class="kt-ls">${ls.map((i) => `<button type="button" data-w="${i}"${pick.includes(i) ? " disabled" : ""}>${W[i]}</button>`).join("")}</div><button type="button" class="bx-go sub" id="ktZ"${pick.length ? "" : " disabled"}>ひとつもどす</button>`;
    $("ktP").querySelectorAll("[data-w]").forEach((b) => (b.onclick = () => { pick.push(+b.dataset.w); sfx("ok"); draw(); if (pick.length < 5) { $("ktP").querySelector("[data-w]:not(:disabled)").focus({ preventScroll: true }); return; } if (pick.every((x, i) => x === i)) return ktWin(); pick = []; if (ktMiss("針は動かない。文字の順番がちがう。")) draw(); })); $("ktZ").onclick = () => { pick.pop(); draw(); };
  }; draw(); $("ktP").querySelector("[data-w]").focus({ preventScroll: true });
}
function ktFail() {
  const r = ktRec(); r.cur = null; store.set("dl3-tower", r); cxBgm(); sfx("stop"); const f = KT.f;
  ktSet(`<div class="kt-pg fl"><div class="ck bl">${ktClock(0, 12)}</div><h2>${TOWER.fail[0]}</h2><p>${TOWER.fail[1]}</p><p>${f < 5 ? `${f + 1}階「${TOWER.floors[f].n}」のヒント：${esc(TOWER.floors[f].hint)}` : esc(TOWER.top.hint)}</p><div class="bx-btns"><button type="button" class="bx-go" id="ktK">つぎの夜、もう一度</button><button type="button" class="bx-go sub" id="ktB">入口へ</button></div></div>`);
  $("ktK").onclick = () => { KT = { f: 0, m: 0 }; ktClimb(); }; $("ktB").onclick = ktMenu; $("ktK").focus({ preventScroll: true });
}
function ktWin() {
  const m = KT.m, r = ktRec(), first = !r.n; r.n++; r.best = r.best === null ? m : Math.min(r.best, m); r.cur = null; store.set("dl3-tower", r); addXP(first ? 80 : 20); checkAch(); sfx("end"); confetti(); cxBgm("fest");
  const rk = TOWER.ranks.find((x) => m <= x[0]) || TOWER.ranks[2], L = ktLights(), on = L.filter((x) => x[2]).length;
  ktSet(`<div class="kt-wn"><div class="sk"><b class="sun" aria-hidden="true"></b><div class="ck">${ktClock(m)}</div></div><div class="tx"><small>た し か め る</small><h2>針が、動きだした</h2><p>のこり ${60 - m}分。扉が開き、朝の風が入ってくる。きみの称号は<b>「${rk[1]}」</b>。${rk[2]}</p></div><section><h3>頂上から見える、きみの町　<small>灯り ${on} / ${L.length}</small></h3><div class="kt-vw">${L.map(([k, n, o, h]) => `<a href="#${h}" class="${o ? "on" : ""}"><svg viewBox="0 0 ${["soudan", "watch", "news"].includes(k) ? 240 : 160} 142" aria-hidden="true">${VT_B[k]}</svg><span>${n}</span><small>${o ? "灯りがついた" : "まだ暗い"}</small></a>`).join("")}</div><p>${on === L.length ? "町じゅうの灯りが、きみに手をふっているようだ。" : "暗い建物を押すと、その場所へ行ける。遊ぶと灯りがつく。"}</p></section><button type="button" class="bx-go" id="ktK">塔をおりる</button></div>`);
  $("ktK").onclick = ktMenu; $("ktK").focus({ preventScroll: true });
}
const ktLights = () => [["soudan", "相談所", tnRec().n > 0, "soudan"], ["watch", "夜の見回り", mwRec().n > 0, "mimawari"], ["news", "見抜き新聞", nwRec().n > 0, "shinbun"], ["cinema", "映画館", STORIES.some((s) => cxRec(s).ends.length), "story"], ["dojo", "道場", Object.keys(btRec()).length > 0, "battle"]];
/* ===== 見抜きすごろく：1台をかこんで、1〜4人で町の一年をめぐる ===== */
const SUGO = (window.DL && window.DL.sugoroku) || null;
let SG = null;
const sgRec = () => store.get("dl3-sugo", null) || { n: 0, best: 0, seen: [], cur: null };
const SG_N = 32;
/* マスの種類：q=見抜き e=できごと t=相談 v=声かけ */
const sgType = (i) => (i === 0 ? "s" : i === SG_N - 1 ? "g" : "qeqtqvqe"[i % 8]);
const SG_NM = { s: ["出発", ""], g: ["ゴール", ""], q: ["見抜き", "？"], e: ["できごと", "！"], t: ["相談所", "話"], v: ["声かけ", "声"] };
const SG_COL = ["#D8433B", "#2B6CB0", "#2E8B57", "#B7791F"];
const SG_BG = (() => {
  const C = (x, y, r, c) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}"/>`, tree = (x, y, s, c, d) => `<path d="M${x - 5 * s} ${y}l3-${46 * s}h${6 * s}l3 ${46 * s}z" fill="#7A583C"/>` + C(x, y - 62 * s, 30 * s, c) + C(x - 24 * s, y - 46 * s, 22 * s, d) + C(x + 24 * s, y - 46 * s, 22 * s, d);
  return [
    `<rect width="800" height="200" fill="#CDE8F5"/><path d="M0 130q200-60 400-10t400-20v100H0z" fill="#B9DCA0"/><path d="M0 162q220-40 420-6t380-14v58H0z" fill="#9FCB84"/>${tree(60, 160, 1.3, "#F7C3D3", "#F2A9C0")}${tree(420, 146, 1, "#F7C3D3", "#F2A9C0")}${tree(740, 156, 1.4, "#F7C3D3", "#F2A9C0")}`,
    `<rect width="800" height="200" fill="#1F4E86"/>${[[130, 50, "#FFD675"], [400, 40, "#FF9FB0"], [650, 58, "#A6E8FF"]].map(([x, y, c]) => Array.from({ length: 12 }, (_, i) => `<path d="M${x} ${y - 12}v-24" transform="rotate(${i * 30} ${x} ${y})" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`).join("")).join("")}<path d="M0 120h800v80H0z" fill="#2F86B8"/><path d="M0 134q25-12 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0 50 0" stroke="#A9DDF0" stroke-width="4" fill="none"/><path d="M0 176q200-26 420-4t380-6v34H0z" fill="#F0DCA8"/>`,
    `<rect width="800" height="200" fill="#F3C08A"/>${C(640, 56, 34, "#FFF0C2")}<path d="M0 116l120-66 130 60 110-50 150 70 120-56 170 66v60H0z" fill="#C4714A"/><path d="M0 160q220-40 420-8t380-14v62H0z" fill="#A8553A"/>${tree(90, 166, 1.3, "#E0562F", "#F09A36")}${tree(360, 156, 1, "#F09A36", "#E0562F")}${tree(730, 164, 1.3, "#E0562F", "#F5B942")}`,
    `<rect width="800" height="200" fill="#2C3A66"/><path d="M0 130l150-80 130 70 140-90 150 90 120-60 110 60v80H0z" fill="#5E7099"/><path d="M420 30l-34 22 20 6 14-8 16 10 18-8z" fill="#FFF"/><path d="M0 152q220-40 420-8t380-14v70H0z" fill="#EEF4FA"/>${[70, 330, 742].map((x) => `<path d="M${x} 74l34 48h-16l26 40h-88l26-40h-16z" fill="#2F6A54"/><path d="M${x} 74l14 20q-14 8-28 0z" fill="#FFF"/>`).join("")}${C(560, 146, 22, "#FFF")}${C(560, 114, 15, "#FFF")}${C(555, 111, 2.500, "#22283A")}${C(565, 111, 2.500, "#22283A")}`
  ].map((s) => `<svg viewBox="0 0 800 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${s}</svg>`);
})();
const sgDots = (n) => `<span class="sg-ds d${n}">${"<i></i>".repeat(n)}</span>`;
const sgName = (p) => TOWN.cast[p.k].n;
function openSugo() {
  closeSugo(true); if (!SUGO || !TOWN) return;
  document.body.insertAdjacentHTML("beforeend", `<div class="cx sg" id="sg" role="dialog" aria-modal="true" aria-label="見抜きすごろく"><div class="cx-in" id="sgIn"></div></div>`);
  document.addEventListener("keydown", sgKey); window.addEventListener("resize", sgLay); document.body.classList.add("bx-lock"); sgMenu();
}
function sgStop() { if (SG) { clearTimeout(SG.tm); SG.dead = true; } }
function closeSugo(silent) {
  if (!$("sg")) return; sgStop(); SG = null; cxBgm(); document.removeEventListener("keydown", sgKey); window.removeEventListener("resize", sgLay); $("sg").remove(); document.body.classList.remove("bx-lock");
  if (!silent && location.hash === "#sugoroku") { history.replaceState(null, "", "#home"); showView("home"); }
}
function sgKey(e) { if (e.key === "Escape") { if (SG) sgMenu(); else closeSugo(); } }
function sgMenu() {
  sgStop(); SG = null; cxBgm(); const r = sgRec(), ks = Object.keys(TOWN.cast); let n = 2, pick = ["yui", "gen", "leo", "toki"];
  $("sgIn").innerHTML = `<div class="sg-menu"><button class="cx-x" type="button" id="sgX" aria-label="閉じる">×</button><header><div class="lg" aria-hidden="true">${"見抜きすごろく".split("").map((c, i) => `<i style="--i:${i}">${c}</i>`).join("")}</div><h2 class="sr">見抜きすごろく</h2><p>1台をかこんで、町の一年をめぐろう。正しく見抜くと「安心」がふえる。まよったら、となりの人に相談していい。むしろ、相談したほうが強い。</p></header>${r.cur ? `<button type="button" class="bx-go" id="sgC">つづきから（${r.cur.ps.length}人・${r.cur.rd}周目）</button>` : ""}<section id="sgS"></section></div>`;
  const draw = () => {
    $("sgS").innerHTML = `<h3>何人で遊ぶ？</h3><div class="sg-nn" role="group" aria-label="人数">${[1, 2, 3, 4].map((x) => `<button type="button" data-n="${x}" aria-pressed="${x === n}">${x}人</button>`).join("")}</div>${n === 1 ? `<p class="nt">町の人が2人、いっしょに遊びます。</p>` : ""}<h3>こまをえらぶ</h3><div class="sg-pk">${Array.from({ length: n }, (_, i) => `<button type="button" data-p="${i}" style="--c:${SG_COL[i]}" aria-label="${i + 1}人目のこま、${esc(TOWN.cast[pick[i]].n)}。押すと変わる"><span aria-hidden="true">${cxFace(pick[i], "smile")}</span><b>${i + 1}人目</b><small>${esc(TOWN.cast[pick[i]].n)}　↻</small></button>`).join("")}</div><button type="button" class="bx-go${r.cur ? " sub" : ""}" id="sgG">${r.cur ? "新しく始める" : "出発する"}</button><p class="nt">およそ${[8, 8, 11, 14][n - 1]}分。だれかがゴールした回で終わります。</p>`;
    $("sgS").querySelectorAll("[data-n]").forEach((b) => (b.onclick = () => { n = +b.dataset.n; draw(); $("sgS").querySelector(`[data-n="${n}"]`).focus({ preventScroll: true }); }));
    $("sgS").querySelectorAll("[data-p]").forEach((b) => (b.onclick = () => { const i = +b.dataset.p; let j = ks.indexOf(pick[i]); do j = (j + 1) % ks.length; while (pick.slice(0, n).includes(ks[j])); const o = pick.indexOf(ks[j]); if (o >= 0) pick[o] = pick[i]; pick[i] = ks[j]; sfx("ok"); draw(); $("sgS").querySelector(`[data-p="${i}"]`).focus({ preventScroll: true }); }));
    $("sgG").onclick = () => { const ps = pick.slice(0, n).map((k) => ({ k, cpu: false })); if (n === 1) ks.filter((k) => k !== pick[0]).slice(0, 2).forEach((k) => ps.push({ k, cpu: true })); SG = { ps: ps.map((p) => ({ ...p, pos: 0, pt: 5, ca: 1, ok: 0, so: 0, ko: 0 })), t: 0, rd: 1, used: {} }; sgBoard(); };
  }; draw();
  $("sgX").onclick = () => closeSugo(); if ($("sgC")) $("sgC").onclick = () => { SG = JSON.parse(JSON.stringify(r.cur)); sgBoard(); }; $("sg").scrollTop = 0; $("sgX").focus({ preventScroll: true });
}
const sgCols = () => ($("sg").clientWidth >= 820 ? 8 : 4);
function sgBoard() {
  $("sgIn").innerHTML = `<div class="sg-pl"><div class="sg-hd"><button class="cx-x" type="button" id="sgX" aria-label="入口にもどる">×</button><div id="sgP" class="ps"></div></div><div class="sg-bw"><div class="sg-bd" id="sgB">${SUGO.seasons.map((s, i) => `<div class="se s${i}" data-s="${i}">${SG_BG[i]}<b>${s.n}<small>${s.s}</small></b></div>`).join("")}<svg class="rt" id="sgR" aria-hidden="true"><path/></svg>${Array.from({ length: SG_N }, (_, i) => { const t = sgType(i); return `<div class="ce ${t}" data-i="${i}"><i>${SG_NM[t][1] || (t === "s" ? "出発" : "ゴール")}</i><small>${SG_NM[t][1] ? SG_NM[t][0] : ""}</small></div>`; }).join("")}${SG.ps.map((p, i) => `<div class="tk" id="sgT${i}" style="--c:${SG_COL[i]}" aria-hidden="true"><span>${cxFace(p.k, "smile")}</span></div>`).join("")}</div></div><div class="sg-dk" id="sgD"></div><div id="sgM"></div></div>`;
  $("sgX").onclick = sgMenu; sgLay(); sgTurn();
}
/* 盤は、広い画面で8列、せまい画面で4列。蛇のように折りかえす */
function sgLay() {
  const B = $("sgB"); if (!B || !SG) return; const c = sgCols(), rows = SG_N / c; B.style.setProperty("--co", c); B.style.setProperty("--ro", rows); const pt = [];
  B.querySelectorAll(".ce").forEach((e, i) => { const r = Math.floor(i / c), k = i % c; e.style.gridRow = r + 1; e.style.gridColumn = (r % 2 ? c - k : k + 1); });
  B.querySelectorAll(".se").forEach((e, i) => { const h = 8 / c; e.style.gridRow = `${i * h + 1} / span ${h}`; });
  B.querySelectorAll(".ce").forEach((e) => pt.push([e.offsetLeft + e.offsetWidth / 2, e.offsetTop + e.offsetHeight / 2])); $("sgR").firstChild.setAttribute("d", "M" + pt.map((p) => p.join(" ")).join("L"));
  SG.ps.forEach((_, i) => sgPut(i));
}
function sgPut(i) {
  const p = SG.ps[i], e = $("sgB").querySelector(`[data-i="${p.pos}"]`), T = $("sgT" + i), same = SG.ps.map((x, j) => (x.pos === p.pos ? j : -1)).filter((j) => j >= 0), k = same.indexOf(i), off = same.length > 1 ? (k - (same.length - 1) / 2) * 15 : 0;
  T.style.transform = `translate(${e.offsetLeft + e.offsetWidth / 2 - 23 + off}px, ${e.offsetTop + e.offsetHeight / 2 - 48}px)`; T.style.zIndex = 5 + (i === SG.t ? 5 : k);
}
function sgSee(pos, sm) { const e = $("sgB").querySelector(`[data-i="${pos}"]`), S = $("sg"), y = e.getBoundingClientRect().top + S.scrollTop - S.clientHeight * 0.36; S.scrollTo({ top: Math.max(0, y), behavior: sm && btAnim() ? "smooth" : "auto" }); }
function sgHud() {
  $("sgP").innerHTML = SG.ps.map((p, i) => `<div class="${i === SG.t ? "on" : ""}" style="--c:${SG_COL[i]}"><span aria-hidden="true">${cxFace(p.k, "smile")}</span><b>${esc(sgName(p))}</b><small>安心 <em>${p.pt}</em> <span class="ca" aria-label="相談カード${p.ca}枚">札${p.ca}</span></small></div>`).join("");
}
const sgWait = (f, ms) => { const g = SG; clearTimeout(g.tm); g.tm = setTimeout(() => { if (SG === g && !g.dead) f(); }, ms); };
function sgTurn() {
  const p = SG.ps[SG.t], r = sgRec(); r.cur = JSON.parse(JSON.stringify({ ps: SG.ps, t: SG.t, rd: SG.rd, used: SG.used })); store.set("dl3-sugo", r); sgHud(); SG.ps.forEach((_, i) => { sgPut(i); $("sgT" + i).classList.toggle("on", i === SG.t); });
  const se = Math.min(3, Math.floor(p.pos / 8)); $("sgB").querySelectorAll(".se").forEach((e, i) => e.classList.toggle("on", i === se)); cxBgm(["calm", "fest", "calm", "night"][se]); sgSee(p.pos, true); $("sgM").innerHTML = "";
  $("sgD").innerHTML = `<div class="who" style="--c:${SG_COL[SG.t]}"><b>${esc(sgName(p))}の番</b><small>${p.cpu ? "町の人" : SG.ps.filter((x) => !x.cpu).length > 1 ? "この人へ、どうぞ" : `ゴールまで あと${SG_N - 1 - p.pos}`}</small></div><div class="sg-dc" id="sgC"><div class="cu">${[1, 2, 3, 4, 5, 6].map((n) => `<div class="f${n}">${sgDots(n)}</div>`).join("")}</div></div><button type="button" class="bx-go" id="sgG"${p.cpu ? " disabled" : ""}>${p.cpu ? "ふっている……" : "サイコロをふる"}</button>`;
  if (p.cpu) sgWait(sgRoll, 900); else { $("sgG").onclick = sgRoll; $("sgG").focus({ preventScroll: true }); }
}
function sgRoll() {
  const n = 1 + Math.floor(Math.random() * 6), an = btAnim(), g = $("sgG"); g.disabled = true; g.onclick = null; sfx("ok"); const cu = $("sgC").querySelector(".cu"); if (an) cu.classList.add("ro"); cu.dataset.n = n;
  sgWait(() => { g.innerHTML = `<span role="status">${n}がでた</span>`; sgWait(() => sgMove(SG.t, n, sgLand), an ? 500 : 900); }, an ? 1000 : 0);
}
function sgMove(i, n, cb) {
  const p = SG.ps[i], d = Math.sign(n); let k = Math.abs(n);
  const st = () => { if (!k || (d > 0 && p.pos >= SG_N - 1) || (d < 0 && p.pos <= 0)) { SG.ps.forEach((_, j) => sgPut(j)); return cb(); } k--; p.pos += d; sgPut(i); const T = $("sgT" + i); T.classList.remove("hp"); void T.offsetWidth; T.classList.add("hp"); sfx("ok"); sgSee(p.pos, true); sgWait(st, btAnim() ? 330 : 60); }; st();
}
function sgAdd(i, n) {
  const p = SG.ps[i], o = p.pt; p.pt = Math.max(0, p.pt + n); sgHud(); const e = $("sgP").children[i]; if (n) e.insertAdjacentHTML("beforeend", `<u class="${n > 0 ? "up" : "dn"}" aria-hidden="true">${n > 0 ? "＋" + n : "−" + -n}</u>`); return p.pt - o;
}
function sgCard(cls, hd, body) { $("sgM").innerHTML = `<div class="sg-cv"><div class="sg-cd ${cls}" style="--c:${SG_COL[SG.t]}"><header><span aria-hidden="true">${cxFace(SG.ps[SG.t].k, "normal")}</span><b>${hd}</b></header><div id="sgK">${body}</div></div></div>`; }
function sgOk(t) { const p = SG.ps[SG.t]; $("sgK").insertAdjacentHTML("beforeend", `<button type="button" class="bx-go" id="sgN">${t || "つぎの人へ"}</button>`); $("sgN").onclick = sgNext; $("sgN").focus({ preventScroll: true }); $("sgN").scrollIntoView({ block: "nearest" }); }
function sgLand() {
  const p = SG.ps[SG.t], t = sgType(p.pos), se = Math.min(3, Math.floor(p.pos / 8)), S = SUGO.seasons[se];
  if (t === "g") { sgAdd(SG.t, 3); sfx("end"); confetti(); sgCard("g", "ゴール！", `<p>一年を、無事にめぐりきった。安心 ＋3。この回が終わったら、結果発表。</p>`); return sgOk(); }
  if (t === "e") { const e = S.ev[Math.floor(Math.random() * S.ev.length)]; sfx(e[1] > 0 ? "crit" : "stop"); sgAdd(SG.t, e[1]); sgCard("e " + (e[1] > 0 ? "up" : "dn"), `${S.n}のできごと`, `<p class="bg">${esc(e[0])}</p><p>安心 ${e[1] > 0 ? "＋" + e[1] : "−" + -e[1]}${e[2] ? `　${Math.abs(e[2])}マス${e[2] > 0 ? "すすむ" : "もどる"}` : ""}</p>`); SG.mv = e[2]; return sgOk(); }
  if (t === "t") { p.ca++; p.so++; sgAdd(SG.t, 1); sfx("crit"); sgCard("t", "町の相談所", `<p class="bg">相談カードを1枚もらった。</p><p>まよったときに使うと、まちがいの答えがひとつ消え、相談された人の安心もふえる。安心 ＋1。</p>`); return sgOk(); }
  if (t === "v") {
    sgCard("v", "声をかけよう", `<p class="bg">だれに「だいじょうぶ？」と声をかける？</p><p>かけた人も、かけられた人も、安心 ＋2。</p><div class="sg-vs">${SG.ps.map((x, i) => (i === SG.t ? "" : `<button type="button" data-v="${i}" style="--c:${SG_COL[i]}"${p.cpu ? " disabled" : ""}><span aria-hidden="true">${cxFace(x.k, "smile")}</span>${esc(sgName(x))}</button>`)).join("")}</div>`);
    const go = (i) => { p.ko++; sfx("crit"); sgAdd(SG.t, 2); sgAdd(i, 2); $("sgK").innerHTML = `<p class="bg">${esc(sgName(p))}「だいじょうぶ？」<br>${esc(sgName(SG.ps[i]))}「ありがとう。気にかけてくれて」</p><p role="status">2人とも、安心 ＋2。</p>`; sgOk(); };
    if (p.cpu) { const lo = SG.ps.map((x, i) => [x.pt, i]).filter(([, i]) => i !== SG.t).sort((a, b) => a[0] - b[0])[0][1]; sgWait(() => go(lo), 1300); } else { $("sgK").querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => go(+b.dataset.v))); $("sgK").querySelector("[data-v]").focus({ preventScroll: true }); } return;
  }
  /* 見抜きカード */
  const us = (SG.used[se] = SG.used[se] || []); if (us.length >= S.q.length) us.length = 0; const left = S.q.map((_, i) => i).filter((i) => !us.includes(i)), qi = left[Math.floor(Math.random() * left.length)], q = S.q[qi]; us.push(qi); const od = shuffle([0, 1, 2]);
  sgCard("q", `${S.n}の見抜きカード`, `<p class="bg">${esc(q[0])}</p><div class="cx-cs">${od.map((i) => `<button type="button" data-a="${i}"${p.cpu ? " disabled" : ""}>${esc(q[1][i])}</button>`).join("")}</div><div class="hp2" id="sgH"></div>`);
  const ans = (a) => {
    const ok = a === 0; if (ok) p.ok++; sfx(ok ? "crit" : "stop"); const d = sgAdd(SG.t, ok ? 2 : -2), r = sgRec(), id = se + "-" + qi; if (!p.cpu && ok && !r.seen.includes(id)) { r.seen.push(id); store.set("dl3-sugo", r); }
    $("sgK").innerHTML = `<div class="rs ${ok ? "ok" : "ng"}" role="status">${ok ? "見抜いた！ 安心 ＋2" : `だまされた……${d ? ` 安心 −${-d}` : ""}`}</div>${p.cpu ? `<p>${esc(sgName(p))}の答え「${esc(q[1][a])}」</p>` : ""}${ok ? "" : `<p class="bg">正解は「${esc(q[1][0])}」</p>`}<p>${esc(q[2])}</p>${!p.pt ? `<p class="hl">安心がなくなったので、みんなが声をかけてくれた。安心 ＋2。</p>` : ""}`; if (!p.pt) p.pt = 2; sgOk();
  };
  if (p.cpu) return sgWait(() => ans(Math.random() < 0.7 ? 0 : 1 + Math.floor(Math.random() * 2)), 2200);
  $("sgK").querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => ans(+b.dataset.a)));
  if (p.ca) { $("sgH").innerHTML = `<button type="button" id="sgA">相談カードを使う（のこり${p.ca}枚）</button>`; $("sgA").onclick = () => {
    $("sgH").innerHTML = `<p>だれに相談する？</p><div class="sg-vs">${SG.ps.map((x, i) => (i === SG.t ? "" : `<button type="button" data-v="${i}" style="--c:${SG_COL[i]}"><span aria-hidden="true">${cxFace(x.k, "normal")}</span>${esc(sgName(x))}</button>`)).join("")}</div>`;
    $("sgH").querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => { const i = +b.dataset.v, x = $("sgK").querySelector(`[data-a="${1 + Math.floor(Math.random() * 2)}"]`); p.ca--; p.so++; sgAdd(i, 1); x.disabled = true; x.classList.add("x"); sfx("ok"); $("sgH").innerHTML = `<p role="status">${esc(sgName(SG.ps[i]))}「これは、ちがうと思うな」。相談された人も、安心 ＋1。</p>`; $("sgK").querySelector("[data-a]:not(:disabled)").focus({ preventScroll: true }); })); $("sgH").querySelector("[data-v]").focus({ preventScroll: true });
  }; }
  $("sgK").querySelector("[data-a]").focus({ preventScroll: true });
}
function sgNext() {
  const mv = SG.mv; SG.mv = 0; $("sgM").innerHTML = ""; if (mv) return sgMove(SG.t, mv, sgPass); sgPass();
}
function sgPass() {
  SG.t++; if (SG.t >= SG.ps.length) { if (SG.ps.some((p) => p.pos >= SG_N - 1)) return sgEnd(); SG.t = 0; SG.rd++; } sgTurn();
}
function sgEnd() {
  const r = sgRec(), P = SG.ps, hu = P.filter((p) => !p.cpu); r.cur = null; r.n++; r.best = Math.max(r.best, ...hu.map((p) => p.pt)); store.set("dl3-sugo", r); addXP(40); checkAch(); sfx("end"); confetti(); cxBgm("fest");
  const mx = (f) => Math.max(...P.map(f)), aw = P.map((p) => { const a = []; if (p.pt === mx((x) => x.pt)) a.push("安心大将"); if (p.ok && p.ok === mx((x) => x.ok)) a.push(`見抜き賞　${p.ok}問`); if (p.so && p.so === mx((x) => x.so)) a.push("相談上手賞"); if (p.ko && p.ko === mx((x) => x.ko)) a.push("やさしい声賞"); if (p.pos >= SG_N - 1) a.push("ゴール"); if (!a.length) a.push("がんばったで賞"); return a; });
  const od = P.map((_, i) => i).sort((a, b) => P[b].pt - P[a].pt), rk = (i) => 1 + P.filter((x) => x.pt > P[i].pt).length, tk = shuffle([...SUGO.talk]).slice(0, 3); SG.t = -1;
  $("sgIn").innerHTML = `<div class="sg-en"><small>町の一年、おしまい</small><h2>${P.every((_, i) => rk(i) === 1) ? "みんなで、いちばん" : rk(od[1]) === 1 ? `${od.filter((i) => rk(i) === 1).length}人で、いちばん` : `安心大将は、${esc(sgName(P[od[0]]))}`}</h2><div class="sg-pd">${od.map((i) => `<div class="r${rk(i)}" style="--c:${SG_COL[i]};--w:${(4 - rk(i)) * 0.25}s"><div class="sg-fc" aria-hidden="true">${cxFace(P[i].k, "smile")}</div><div class="sg-bx"><b>${rk(i)}位</b><strong>${esc(sgName(P[i]))}</strong><em>安心 ${P[i].pt}</em>${aw[i].slice(0, 3).map((x) => `<small>${x}</small>`).join("")}</div></div>`).join("")}</div><section><h3>遊んだあとに、話してみよう</h3><ol>${tk.map((t) => `<li>${esc(t)}</li>`).join("")}</ol></section><div class="bx-btns"><button type="button" class="bx-go" id="sgN">もう一度、同じ顔ぶれで</button><button type="button" class="bx-go sub" id="sgB2">入口へ</button></div></div>`;
  $("sgN").onclick = () => { SG = { ps: P.map((p) => ({ k: p.k, cpu: p.cpu, pos: 0, pt: 5, ca: 1, ok: 0, so: 0, ko: 0 })), t: 0, rd: 1, used: {} }; sgBoard(); }; $("sgB2").onclick = sgMenu; $("sg").scrollTop = 0; $("sgN").focus({ preventScroll: true });
}
/* ===== こころの航海：相手の言葉が、心の海の天気になる ===== */
const KOKO = (window.DL && window.DL.kokoro) || null, KK_F = ["ase", "kow", "ure", "sab", "enr"], KK_MAX = 6;
let KK = null;
const kkRec = () => { const r = store.get("dl3-kokoro", null) || {}; return { done: r.done || {}, st: r.st || {}, n: r.n || 0 }; };
const KK_IC = {
  ase: `<path d="M6 17h24a6 6 0 1 0-6-6M6 25h34a7 7 0 1 1-7 7M6 33h18a5 5 0 1 1-5 5" fill="none" stroke="#1F8A7B" stroke-width="4" stroke-linecap="round"/>`,
  kow: `<path d="M14 27a9 9 0 0 1 1-18 12 12 0 0 1 22 4 7 7 0 0 1-2 14z" fill="#59607E"/><path d="M27 22l-9 13h7l-4 10 12-15h-7l5-8z" fill="#F2B705"/>`,
  ure: `<circle cx="24" cy="20" r="9" fill="#F2A900"/><path d="M24 3v4M10 7l3 4M38 7l-3 4M5 20h4M39 20h4" stroke="#F2A900" stroke-width="4" stroke-linecap="round"/><path d="M7 36q8-6 17 0t17 0M12 44q6-4 12 0t12 0" fill="none" stroke="#E07A2F" stroke-width="4" stroke-linecap="round"/>`,
  sab: `<path d="M12 23a8 8 0 0 1 1-16 11 11 0 0 1 21 3 7 7 0 0 1-1 13z" fill="#A9B7C6"/><path d="M5 30h30M13 37h30M7 44h24" stroke="#7F92A6" stroke-width="4" stroke-linecap="round"/>`,
  enr: `<path d="M5 13q6-7 13 0t13 0 12 0M5 35q6-7 13 0t13 0 12 0" fill="none" stroke="#2C74B8" stroke-width="4" stroke-linecap="round"/><path d="M8 24h28m-8-7l9 7-9 7" fill="none" stroke="#123A66" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`
};
const kkIc = (f) => `<svg viewBox="0 0 48 48" aria-hidden="true">${KK_IC[f]}</svg>`;
const KK_RK = ["座礁", "ゆれながら入港", "なぎの入港"];
/* ---- 海の絵（1枚のキャンバスに、空・灯台・舟・波・天気をかく） ---- */
const kkImg = {};
function kkFace(k, m) {
  const id = k + m; if (!kkImg[id]) { const im = new Image(); im.onload = () => { if (KK && !btAnim()) kkDraw(0); }; im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(cxFace(k, m).replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="240" ')); kkImg[id] = im; } return kkImg[id];
}
const kkHex = (h) => h[0] === "r" ? h.match(/\d+/g).map(Number) : [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)), kkMix = (a, b, t) => { const x = kkHex(a), y = kkHex(b); return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`; };
const KK_P0 = { dark: 0, sw: 0.25, wind: 0, bolt: 0, fog: 0, sun: 0, tide: 0, wreck: 0, pr: 0, dawn: 0 };
function kkSea(o) { KK = Object.assign({ P: { ...KK_P0 }, T: { ...KK_P0 }, sky: KOKO.v[0].sky, who: "yui", mood: "normal", y: 0, ty: 0, t0: 0, dead: false }, o); }
function kkStart() {
  const c = $("kkC"); if (!c) return; const g = KK; g.c = c; g.x = c.getContext("2d"); kkLay(); g.y = g.ty; let last = 0;
  kkDraw(0); if (!btAnim()) return;
  const f = (t) => { if (g.dead || KK !== g || !$("kkC")) return; if (!document.hidden) { const dt = Math.min(0.25, last ? (t - last) / 1000 : 0.016); last = t; for (const k in g.P) g.P[k] += (g.T[k] - g.P[k]) * Math.min(1, dt * 1.9); g.y += (g.ty - g.y) * Math.min(1, dt * 5); g.t0 += dt; kkDraw(g.t0); } requestAnimationFrame(f); }; requestAnimationFrame(f);
}
function kkSet(o) { if (!KK) return; Object.assign(KK.T, o); kkLay(); if (!btAnim()) { Object.assign(KK.P, KK.T); KK.y = KK.ty; kkDraw(0); } }
function kkLay() {
  const g = KK, s = $("kkS"), c = $("kkC"); if (!g || !s || !c || !g.x) return; const W = $("kk").clientWidth, H = $("kk").clientHeight, d = Math.min(1.5, window.devicePixelRatio || 1); if (c.width !== Math.round(W * d) || c.height !== Math.round(H * d)) { c.width = Math.round(W * d); c.height = Math.round(H * d); } g.W = W; g.H = H; g.d = d;
  const r = s.getBoundingClientRect(); g.ty = r.bottom - Math.min(34, r.height * 0.16); g.sz = Math.max(0.62, Math.min(1.25, r.height / 230)); if (!btAnim()) { g.y = g.ty; }
}
function kkDraw(t) {
  const { x, W, H, d, P, sky, y: by, sz } = KK; if (!x || !W) return; x.setTransform(d, 0, 0, d, 0, 0); const hz = by - 62 * sz, A = 3 + P.sw * 15, dk = P.dark * 0.72;
  const c0 = kkMix(sky[0], "#0C1224", dk), c1 = kkMix(sky[1], "#39435E", dk); let G = x.createLinearGradient(0, 0, 0, hz); G.addColorStop(0, c0); G.addColorStop(1, c1); x.fillStyle = G; x.fillRect(0, 0, W, H);
  const lum = kkHex(sky[0]).reduce((a, b) => a + b); if (lum < 200) for (let i = 0; i < 46; i++) { x.globalAlpha = (0.35 + 0.35 * Math.sin(t * 1.3 + i * 2.1)) * (1 - P.dark) * (1 - P.dawn); x.fillStyle = "#FFF"; x.beginPath(); x.arc((i * 197.3) % W, (i * 83.7) % Math.max(40, hz - 20), 1 + (i % 3) * 0.5, 0, 7); x.fill(); } x.globalAlpha = 1;
  /* 夜明けの光 */
  if (P.dawn > 0.02) { G = x.createRadialGradient(W * 0.72, hz, 10, W * 0.72, hz, Math.max(W, 420) * 0.8); G.addColorStop(0, `rgba(255,238,184,${0.95 * P.dawn})`); G.addColorStop(0.35, `rgba(255,190,120,${0.55 * P.dawn})`); G.addColorStop(1, "rgba(255,190,120,0)"); x.fillStyle = G; x.fillRect(0, 0, W, hz + 4); }
  /* 雲 */
  for (let i = 0; i < 7; i++) { const cw = 120 + (i % 3) * 50, cx = ((i * 241 + t * (6 + P.wind * 60 + i)) % (W + cw * 2)) - cw, cy = 60 + ((i * 67) % Math.max(60, hz * 0.55)); x.globalAlpha = 0.16 + P.dark * 0.5; x.fillStyle = P.dark > 0.3 ? "#1B2338" : "#FFF"; x.beginPath(); x.ellipse(cx, cy, cw * 0.6, 17, 0, 0, 7); x.ellipse(cx - cw * 0.2, cy - 12, cw * 0.26, 20, 0, 0, 7); x.ellipse(cx + cw * 0.17, cy - 9, cw * 0.22, 16, 0, 0, 7); x.fill(); } x.globalAlpha = 1;
  /* 蜃気楼：にせの金の島 */
  if (P.sun > 0.02) { const ix = W * 0.2, iy = hz + 2; G = x.createRadialGradient(ix, iy - 40, 5, ix, iy - 40, 190); G.addColorStop(0, `rgba(255,236,150,${0.95 * P.sun})`); G.addColorStop(1, "rgba(255,210,90,0)"); x.fillStyle = G; x.fillRect(0, iy - 240, W, 246); x.globalAlpha = 0.85 * P.sun; for (let r = 0; r < 14; r++) { const o = Math.sin(t * 2.4 + r * 0.8) * 4, hh = 5; x.save(); x.beginPath(); x.rect(0, iy - (r + 1) * hh, W, hh); x.clip(); x.translate(o, 0); x.fillStyle = "#E9A91C"; x.beginPath(); x.moveTo(ix - 78, iy); x.quadraticCurveTo(ix - 40, iy - 30, ix - 26, iy - 34); x.lineTo(ix - 26, iy - 60); x.lineTo(ix - 14, iy - 70); x.lineTo(ix - 2, iy - 60); x.lineTo(ix - 2, iy - 44); x.lineTo(ix + 12, iy - 66); x.lineTo(ix + 26, iy - 44); x.lineTo(ix + 26, iy - 30); x.quadraticCurveTo(ix + 50, iy - 24, ix + 80, iy); x.fill(); x.restore(); } x.globalAlpha = 1; }
  /* 灯台のある港 */
  const ls = 0.34 + P.pr * 0.8, lx = W * (0.87 - P.pr * 0.1), ly = hz + 4, bl = Math.sin(t * 0.55) * 0.5; x.save(); x.translate(lx, ly); x.scale(ls, ls);
  x.save(); x.translate(0, -118); x.rotate(Math.PI + bl * 0.6 - 0.06); G = x.createLinearGradient(0, 0, 420, 0); G.addColorStop(0, `rgba(255,244,190,${0.5 + P.dark * 0.25})`); G.addColorStop(1, "rgba(255,244,190,0)"); x.fillStyle = G; x.beginPath(); x.moveTo(0, -5); x.lineTo(420, -52); x.lineTo(420, 52); x.lineTo(0, 5); x.fill(); x.restore();
  x.fillStyle = kkMix("#4F6B57", "#1D2A34", dk); x.beginPath(); x.moveTo(-120, 0); x.quadraticCurveTo(-60, -40, 0, -36); x.quadraticCurveTo(90, -46, 170, 0); x.fill(); x.fillStyle = "#F7F1E1"; x.beginPath(); x.moveTo(-15, -30); x.lineTo(-10, -106); x.lineTo(10, -106); x.lineTo(15, -30); x.fill(); x.fillStyle = "#E4572E"; x.fillRect(-13, -58, 26, 13); x.fillRect(-11, -88, 22, 13); x.fillStyle = "#FFE9A0"; x.fillRect(-8, -124, 16, 18); x.fillStyle = "#A8391B"; x.beginPath(); x.moveTo(-13, -124); x.lineTo(0, -140); x.lineTo(13, -124); x.fill();
  [[52, "#F0DFC0", "#A8553A"], [84, "#DDE6EA", "#40618A"], [116, "#F0DFC0", "#5E7A50"]].forEach(([hx, a, b]) => { x.fillStyle = a; x.fillRect(hx - 12, -44, 26, 24); x.fillStyle = b; x.beginPath(); x.moveTo(hx - 17, -43); x.lineTo(hx + 1, -58); x.lineTo(hx + 19, -43); x.fill(); x.fillStyle = "#FFD36B"; x.fillRect(hx - 3, -36, 8, 8); }); x.restore();
  /* いなずま（画面全体は光らせない） */
  if (P.bolt > 0.2) { const ph = t % 3.2, on = t === 0 || ph < 0.5; if (on) { const s = Math.floor(t / 3.2), bx = W * (0.18 + ((s * 0.37) % 0.55)); x.globalAlpha = t === 0 ? 0.9 : Math.min(1, (0.5 - ph) * 3) * P.bolt; x.strokeStyle = "#FFE27A"; x.lineWidth = 5; x.lineJoin = "round"; x.beginPath(); x.moveTo(bx, 20); for (let i = 1; i < 7; i++) x.lineTo(bx + ((i * 53 + s * 31) % 60) - 30, 20 + ((hz - 20) * i) / 6); x.stroke(); x.globalAlpha = 1; } }
  const wy = (X, k) => Math.sin(X * 0.011 + t * (0.8 + k * 0.16) + k * 1.7) * A + Math.sin(X * 0.024 - t * (0.9 + P.wind) + k) * A * 0.42;
  const wave = (k) => { const b = hz + [0, 26, 66, 118, 190][k] * sz; x.fillStyle = kkMix(kkMix(sky[2], "#0A1A30", 0.1 + k * 0.13), "#0B1830", dk * 0.8); x.beginPath(); x.moveTo(0, H); for (let X = 0; X <= W + 12; X += 12) x.lineTo(X, b + wy(X, k) * (0.35 + k * 0.25)); x.lineTo(W, H); x.fill(); x.strokeStyle = `rgba(255,255,255,${0.16 + P.sw * 0.3})`; x.lineWidth = 2; x.beginPath(); for (let X = 0; X <= W + 12; X += 12) { const Y = b + wy(X, k) * (0.35 + k * 0.25); X ? x.lineTo(X, Y) : x.moveTo(X, Y); } x.stroke(); };
  wave(0); wave(1);
  /* 舟 */
  const bx = W * 0.5 + (P.tide * Math.sin(t * 0.5 + 0.8) * W * 0.13) + P.wreck * 20, bb = hz + 40 * sz + wy(bx, 1) * 0.8 * (1 - P.wreck), tl = (Math.sin(t * 1.4) * (0.02 + P.sw * 0.13) - P.wind * 0.1) * (1 - P.wreck) + P.wreck * 0.42;
  if (P.wreck > 0.05) { x.globalAlpha = P.wreck; x.fillStyle = "#2A3140"; x.beginPath(); x.moveTo(bx - 150 * sz, bb + 66 * sz); x.lineTo(bx - 104 * sz, bb - 20 * sz); x.lineTo(bx - 70 * sz, bb + 18 * sz); x.lineTo(bx - 20 * sz, bb - 6 * sz); x.lineTo(bx + 60 * sz, bb + 30 * sz); x.lineTo(bx + 106 * sz, bb - 30 * sz); x.lineTo(bx + 160 * sz, bb + 66 * sz); x.fill(); x.globalAlpha = 1; }
  x.save(); x.translate(bx, bb); x.rotate(tl); x.scale(sz, sz); x.fillStyle = "#6B4A32"; x.fillRect(26, -132, 6, 130); const fl = 1 + P.wind * 0.3; x.fillStyle = "#F7F1E1"; x.beginPath(); x.moveTo(36, -126); x.quadraticCurveTo(36 + 66 * fl, -84, 36 + 56 * fl, -30); x.lineTo(36, -30); x.fill(); x.fillStyle = "#E4572E"; x.beginPath(); x.moveTo(26, -132); x.lineTo(2, -124 + Math.sin(t * 5) * 3); x.lineTo(26, -114); x.fill(); x.fillStyle = "#E4572E"; x.fillRect(36, -64, 56 * fl, 9);
  const im = kkFace(KK.who, KK.mood); if (im.complete && im.naturalWidth) x.drawImage(im, -66, -100, 84, 101); x.fillStyle = "#A8391B"; x.beginPath(); x.moveTo(-88, -14); x.lineTo(98, -14); x.quadraticCurveTo(82, 30, 52, 32); x.lineTo(-52, 32); x.quadraticCurveTo(-80, 26, -88, -14); x.fill(); x.fillStyle = "#F7F1E1"; x.fillRect(-86, -14, 182, 8); x.restore();
  wave(2); wave(3); wave(4);
  /* 潮：横に流れるすじ */
  if (P.tide > 0.03) { x.strokeStyle = `rgba(190,232,255,${0.6 * P.tide})`; x.lineWidth = 4; x.lineCap = "round"; for (let i = 0; i < 9; i++) { const X = ((i * 173 + t * 120) % (W + 160)) - 80, Y = hz + 60 * sz + (i % 4) * 26; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + 30, Y - 9, X + 60, Y); x.lineTo(X + 50, Y - 8); x.moveTo(X + 60, Y); x.lineTo(X + 49, Y + 7); x.stroke(); } }
  if (P.wind > 0.03) { x.strokeStyle = `rgba(235,255,250,${0.62 * P.wind})`; x.lineWidth = 3; x.lineCap = "round"; for (let i = 0; i < 16; i++) { const X = W + 120 - ((i * 211 + t * (420 + (i % 5) * 60)) % (W + 260)), Y = 70 + ((i * 59) % Math.max(80, by - 80)); x.beginPath(); x.moveTo(X, Y); x.lineTo(X + 70 + (i % 3) * 30, Y - 5); x.stroke(); } }
  if (P.bolt > 0.03) { x.strokeStyle = `rgba(190,210,240,${0.42 * P.bolt})`; x.lineWidth = 2; x.beginPath(); for (let i = 0; i < 70; i++) { const X = (i * 97.3 + t * 40) % W, Y = (i * 61.7 + t * 520) % H; x.moveTo(X, Y); x.lineTo(X - 4, Y + 15); } x.stroke(); }
  if (P.fog > 0.03) for (let i = 0; i < 9; i++) { const X = ((i * 157 + t * (9 + i)) % (W + 400)) - 200, Y = hz - 90 + ((i * 47) % 190); G = x.createRadialGradient(X, Y, 10, X, Y, 190); G.addColorStop(0, `rgba(232,236,240,${0.62 * P.fog})`); G.addColorStop(1, "rgba(232,236,240,0)"); x.fillStyle = G; x.fillRect(X - 190, Y - 190, 380, 380); }
}
/* ---- 画面 ---- */
function openKk() {
  closeKk(true); if (!KOKO || !TOWN) return;
  document.body.insertAdjacentHTML("beforeend", `<div class="cx kk" id="kk" role="dialog" aria-modal="true" aria-label="こころの航海"><canvas id="kkC" aria-hidden="true"></canvas><div class="cx-in" id="kkIn"></div></div>`);
  document.addEventListener("keydown", kkKey); window.addEventListener("resize", kkRs); $("kk").addEventListener("scroll", kkRs, { passive: true }); document.body.classList.add("bx-lock"); kkMenu();
}
const kkRs = () => { kkLay(); if (KK && !btAnim()) kkDraw(0); };
function kkStop() { if (KK) { KK.dead = true; clearTimeout(KK.tm); } }
function closeKk(silent) {
  if (!$("kk")) return; kkStop(); KK = null; cxBgm(); document.removeEventListener("keydown", kkKey); window.removeEventListener("resize", kkRs); $("kk").remove(); document.body.classList.remove("bx-lock");
  if (!silent && location.hash === "#kokoro") { history.replaceState(null, "", "#home"); showView("home"); }
}
function kkKey(e) { if (e.key === "Escape") { if (KK && KK.v) kkMenu(); else closeKk(); } }
function kkMenu() {
  kkStop(); cxBgm("calm"); const r = kkRec(), dn = Object.keys(r.done).length, nx = Math.max(0, KOKO.v.findIndex((v) => !(v.k in r.done)));
  kkSea({ who: KOKO.v[nx].k, sky: KOKO.v[nx].sky }); KK.T.pr = KK.P.pr = dn / 6 * 0.7;
  $("kkIn").innerHTML = `<div class="kk-mn"><button class="cx-x" type="button" id="kkX" aria-label="閉じる">×</button><header><h2>こころの<br>航海</h2></header><div class="kk-sc" id="kkS"></div><div class="kk-pp"><p class="ld">人をだます言葉は、心の海の天気を変える。<b>「いま、あせっているな」と気づけたら、天気は少しおさまる。</b>気持ちに名前をつけて、6人の舟を港まで送ろう。</p><div class="kk-vs">${KOKO.v.map((v, i) => `<button type="button" data-v="${i}" style="--a:${v.sky[0]};--b:${v.sky[1]};--c:${v.sky[2]}"><span class="fc" aria-hidden="true">${cxFace(v.k, v.k in r.done ? "smile" : "normal")}</span><span class="tx"><small>${esc(TOWN.cast[v.k].n)}の海</small><b>${esc(v.n)}</b><em>${v.k in r.done ? KK_RK[r.done[v.k]] : "まだ船出していない"}</em></span></button>`).join("")}</div>${kkMap(r)}</div></div>`;
  $("kkX").onclick = () => closeKk(); $("kkIn").querySelectorAll("[data-v]").forEach((b) => (b.onclick = () => kkGo(+b.dataset.v))); $("kk").scrollTop = 0; kkStart(); $("kkX").focus({ preventScroll: true });
}
/* 自分の天気図：気づけた割合と、ゆれやすい気持ち */
const kkWeak = (r) => { const a = KK_F.filter((f) => (r.st[f] || [0, 0])[1] >= 4).map((f) => [f, r.st[f][0] / r.st[f][1]]).sort((x, y) => x[1] - y[1]); return a.length >= 3 ? a : null; };
function kkMap(r) {
  const w = kkWeak(r); if (!w) return `<section class="kk-mp"><h3>あなたの天気図</h3><p>2〜3回航海すると、自分がどの気持ちでゆれやすいかが、ここに出ます。</p></section>`;
  const f = w[0][0], W = KOKO.w[f], full = w[0][1] >= 0.999; return `<section class="kk-mp"><h3>あなたの天気図</h3><ul>${KK_F.map((k) => { const s = r.st[k] || [0, 0], p = s[1] ? Math.round((s[0] / s[1]) * 100) : 0; return `<li class="${!full && k === f ? "wk" : ""}"><span aria-hidden="true">${kkIc(k)}</span><b>${KOKO.w[k].n}</b><i aria-hidden="true"><u style="width:${p}%"></u></i><em>${s[1] ? p + "%" : "—"}</em></li>`; }).join("")}</ul><small>気づいて、うまく返せた割合（この遊びの中だけの記録です）</small>${full ? `<p class="om"><b>どの天気でも、まっすぐ進めている。</b>つかれた日や、ひとりの夜は、だれでもゆれやすい。そのことだけ、おぼえておこう。</p>` : `<p class="om">いまゆれやすいのは<b>「${W.n}」</b><strong>${W.o}</strong>${W.h}</p>`}</section>`;
}
function kkGo(i) {
  kkStop(); const v = KOKO.v[i]; kkSea({ v, vi: i, who: v.k, sky: v.sky, s: 0, sh: 1, br: 1, log: [] }); cxBgm("calm");
  $("kkIn").innerHTML = `<div class="kk-st"><div class="kk-hd"><button class="cx-x" type="button" id="kkX" aria-label="海図にもどる">×</button><div class="rt" id="kkR"></div><div class="yu" id="kkY"></div></div><div class="kk-bb" id="kkB"></div><div class="kk-sc" id="kkS"><div class="tt" id="kkT" aria-hidden="true"></div></div><div class="kk-pn" id="kkP"></div></div>`; $("kkX").onclick = kkMenu; $("kk").scrollTop = 0;
  $("kkB").innerHTML = `<div class="kk-in"><small>${esc(TOWN.cast[v.k].n)}の海</small><h2>${esc(v.n)}</h2></div>`; $("kkP").innerHTML = `<p>${esc(TOWN.cast[v.k].n)}（${esc(TOWN.cast[v.k].r)}）のもとに、<b>${esc(v.by)}</b>から連絡が来た。心の舟が、岸をはなれる。</p><button type="button" class="bx-go" id="kkN">船出する</button>`; kkHud(); kkStart(); kkBtn(kkLine);
}
function kkBtn(f) { const b = $("kkN"); b.onclick = f; b.focus({ preventScroll: true }); kkLay(); if (!btAnim()) kkDraw(0); }
function kkHud() {
  const g = KK; $("kkR").innerHTML = `<span class="sr">港まで、${5 - g.s}つ</span>${[0, 1, 2, 3, 4].map((i) => `<i class="${i < g.s ? "on" : i === g.s ? "now" : ""}"></i>`).join("")}<svg viewBox="0 0 20 30" aria-hidden="true"><path d="M7 28l1-18h4l1 18z" fill="#F7F1E1"/><path d="M6 10h8V5l-4-4-4 4z" fill="#E4572E"/></svg>`;
  $("kkY").innerHTML = `<span>舟のゆれ</span><div role="img" aria-label="${KK_MAX}のうち${g.sh}">${Array.from({ length: KK_MAX }, (_, i) => `<i class="${i < g.sh ? "on" : ""}"></i>`).join("")}</div>`; $("kkY").classList.toggle("hi", g.sh >= 4);
}
function kkShake(n) { const g = KK; g.sh = Math.max(0, Math.min(KK_MAX, g.sh + n)); kkHud(); if (n > 0 && btAnim()) { const s = $("kkY"); s.classList.remove("jo"); void s.offsetWidth; s.classList.add("jo"); } }
const kkSw = () => 0.12 + (KK.sh / KK_MAX) * 0.88;
function kkLine() {
  const g = KK, L = g.v.l[g.s]; kkHud(); g.mood = g.sh >= 4 ? "sad" : "normal"; $("kkT").innerHTML = "";
  $("kkB").innerHTML = `<div class="sy"><small>${esc(g.v.by)}</small><p>${esc(L[0])}</p></div>`;
  $("kkP").innerHTML = `<h3>いま、${esc(TOWN.cast[g.v.k].n)}の心で動いた気持ちは？</h3><div class="kk-fs">${KK_F.map((f) => `<button type="button" data-f="${f}">${kkIc(f)}<b>${KOKO.w[f].n}</b><small>${KOKO.w[f].d}</small></button>`).join("")}</div>${g.br && g.sh ? `<button type="button" class="kk-br" id="kkBr">深呼吸する（1回だけ、ゆれが1へる）</button>` : ""}`;
  kkSet({ dark: 0.55, wind: 0, bolt: 0, fog: 0, sun: 0, tide: 0, sw: kkSw(), pr: g.s / 5 * 0.8 }); sfx("ok"); $("kkP").querySelectorAll("[data-f]").forEach((b) => (b.onclick = () => kkName(b.dataset.f))); if ($("kkBr")) $("kkBr").onclick = kkBreath; $("kk").scrollTop = 0; $("kkP").querySelector("[data-f]").focus({ preventScroll: true });
}
function kkBreath() {
  const g = KK; g.br = 0; $("kkBr").remove(); const T = $("kkT"), an = btAnim(); const fin = () => { if (KK !== g || g.dead) return; kkShake(-1); kkSet({ sw: kkSw() }); T.innerHTML = ""; $("kkP").querySelectorAll("[data-f]").forEach((b) => (b.disabled = false)); $("kkP").insertAdjacentHTML("beforeend", `<p class="nt" role="status">ふう。舟のゆれが、少しおさまった。</p>`); kkRs(); $("kkP").querySelector("[data-f]").focus({ preventScroll: true }); };
  if (!an) return fin(); $("kkP").querySelectorAll("[data-f]").forEach((b) => (b.disabled = true)); T.innerHTML = `<div class="br"><span>すって</span></div>`; kkSet({ sw: 0.1 }); g.tm = setTimeout(() => { if (KK !== g) return; T.innerHTML = `<div class="br ot"><span>はいて</span></div>`; g.tm = setTimeout(fin, 2600); }, 2200);
}
function kkName(f) {
  const g = KK, L = g.v.l[g.s], ok = L[1].split(",").includes(f), k = ok ? f : L[1].split(",")[0], W = KOKO.w[k], r = kkRec(), key = { ase: "wind", kow: "bolt", ure: "sun", sab: "fog", enr: "tide" }[k]; g.f = k; g.nm = ok;
  const s = (r.st[k] = r.st[k] || [0, 0]); s[1]++; if (ok) s[0]++; store.set("dl3-kokoro", r); kkShake(ok ? -1 : g.sh < KK_MAX - 1 ? 1 : 0); g.mood = ok ? "normal" : "shock"; sfx(ok ? "crit" : "stop"); if (!ok) cxBgm("tense");
  $("kkT").innerHTML = `<div class="nm">${W.t}</div>`; kkSet({ [key]: ok ? 0.75 : 1, dark: k === "ure" ? 0.05 : ok ? 0.35 : 0.8, sw: kkSw() });
  $("kkP").innerHTML = `<p class="fb ${ok ? "ok" : "ng"}" role="status"><b>${ok ? `気づけた。これは「${W.n}」` : `動いていたのは「${W.n}」`}</b>${esc(L[2])}</p><h3>どう返す？</h3><div class="cx-cs">${shuffle([0, 1, 2]).map((i) => `<button type="button" data-a="${i}">${esc(L[3][i][0])}</button>`).join("")}</div>`;
  $("kkP").querySelectorAll("[data-a]").forEach((b) => (b.onclick = () => kkAns(+b.dataset.a))); $("kk").scrollTop = 0; kkRs(); $("kkP").querySelector("[data-a]").focus({ preventScroll: true });
}
function kkAns(i) {
  const g = KK, L = g.v.l[g.s], a = L[3][i], r = kkRec(), s = (r.st[g.f] = r.st[g.f] || [0, 0]); s[1]++; if (a[1] === 2) s[0]++; store.set("dl3-kokoro", r); g.log.push([g.f, g.nm && a[1] === 2 ? 1 : 0]);
  const last = g.s === 4, wr = (last && a[1] === 0); kkShake(wr ? KK_MAX : [3, 1, 0][a[1]]); const dead = g.sh >= KK_MAX; sfx(a[1] === 2 ? "crit" : a[1] ? "ok" : "stop"); g.mood = dead ? "shock" : a[1] === 2 ? "smile" : "normal"; cxBgm(dead || g.sh >= 4 ? "tense" : "calm"); $("kkT").innerHTML = "";
  if (a[1] === 2) kkSet({ dark: 0, wind: 0, bolt: 0, fog: 0, sun: 0, tide: 0, sw: kkSw(), pr: (g.s + 1) / 5 * 0.8 }); else kkSet({ dark: dead ? 1 : 0.5, sw: kkSw() });
  $("kkB").innerHTML = `<div class="me"><small>${esc(TOWN.cast[g.v.k].n)}</small><p>${esc(a[0])}</p></div><div class="sy"><small>${esc(g.v.by)}</small><p>${esc(a[2])}</p></div>`;
  $("kkP").innerHTML = `<p role="status"><b>${dead ? "舟が、岩のほうへ流されていく……。" : ["舟が大きくゆれた。言われるままにすると、相手はもう一歩ふみこんでくる。", "少しゆれた。あいまいに返すと、相手はまだ押してくる。", "まっすぐ進んだ。はっきり伝えると、天気が晴れていく。"][a[1]]}</b></p><button type="button" class="bx-go" id="kkN">${dead ? "つづける" : last ? "港へ" : "先へ進む"}</button>`; $("kk").scrollTop = 0;
  kkBtn(() => { if (dead) return kkEnd(false); g.s++; if (g.s >= 5) return kkEnd(true); kkLine(); });
}
function kkEnd(ok) {
  const g = KK, v = g.v, r = kkRec(), rk = ok ? (g.sh <= 1 ? 2 : 1) : 0, nw = !(v.k in r.done); r.n++; r.done[v.k] = Math.max(rk, r.done[v.k] || 0); store.set("dl3-kokoro", r); addXP(ok ? 30 : 15); checkAch(); g.s = 5; g.mood = ok ? "smile" : "sad"; kkSet(ok ? { ...KK_P0, sw: 0.12, pr: 1, dawn: 1 } : { ...KK_P0, dark: 0.85, sw: 0.4, wreck: 1, fog: 0.25, pr: g.T.pr }); sfx(ok ? "end" : "stop"); if (rk === 2) confetti(); cxBgm(ok ? "calm" : "night");
  const ms = KK_F.filter((f) => g.log.some(([k, o]) => k === f && !o)), nx = KOKO.v.findIndex((x) => !(x.k in r.done)); g.end = true;
  $("kkIn").innerHTML = `<div class="kk-st kk-en"><div class="kk-in"><small>${esc(v.n)}</small><h2>${KK_RK[rk]}</h2></div><div class="kk-sc" id="kkS"></div><div class="kk-pn"><p class="sto">${esc(ok ? v.ok : v.ng)}</p>${ok ? "" : `<p class="fb ng"><b>座礁しても、終わりではない</b>${esc(v.tip)}</p>`}<h3>航海日誌</h3><div class="kk-lg">${g.log.map(([f, o], i) => `<div class="${o ? "o" : "x"}">${kkIc(f)}<b>${KOKO.w[f].n}</b><small>${o ? "越えた" : "ゆれた"}</small></div>`).join("")}</div>${ms.length ? `<p class="om"><b>「${KOKO.w[ms[0]].n}」のおまもり</b><strong>${KOKO.w[ms[0]].o}</strong>${KOKO.w[ms[0]].h}</p>` : `<p class="om"><strong>5つの天気を、ぜんぶ越えた。</strong>気持ちが動くのは、弱いからではない。気づけたことが、舵になる。</p>`}<div class="bx-btns">${nx >= 0 ? `<button type="button" class="bx-go" id="kkN">${esc(TOWN.cast[KOKO.v[nx].k].n)}の海へ</button>` : ""}<button type="button" class="bx-go${nx >= 0 ? " sub" : ""}" id="kkA">もう一度、この海を</button><button type="button" class="bx-go sub" id="kkM">海図と天気図へ</button></div></div></div>`;
  $("kk").scrollTop = 0; if ($("kkN")) $("kkN").onclick = () => kkGo(nx); $("kkA").onclick = () => kkGo(g.vi); $("kkM").onclick = kkMenu; ($("kkN") || $("kkA")).focus({ preventScroll: true }); kkRs(); g.y = g.ty;
}
/* ===== 今日のメニュー：一度遊んだ人に、今日やることをホームのいちばん上でまとめて見せる ===== */
/* ===== 季節の注意報：月ごとに、いま気をつけたい手口を出す ===== */
const SEASON = {
  1: ["成人式と新年", "成人式のあとの同窓会、お年玉の使い道、振袖の前払いに注意。", ["dousoukai", "otoshidama", "furisode", "kubari"]],
  2: ["受験と卒業", "合格を急ぐ気持ち、卒業旅行、入学前のSNSにつけこむ話が増えます。", ["kyozai", "koukuuken", "rental", "kyokasho"]],
  3: ["新生活の準備", "部屋探し、引っ越し、入学前のSNS。新しい生活の前は、ねらわれやすい時期です。", ["chintai", "kaishu", "kyokasho", "gakuwari"]],
  4: ["新学期・新入生", "サークル勧誘、入学の日の勧誘、先輩を名のるアカウントに注意。", ["circle", "gakuwari", "kyokasho", "baito"]],
  5: ["連休と旅行", "旅行の予約、ホテルを名のるメッセージ、格安航空券に注意。", ["hotel", "koukuuken", "rental", "wifi"]],
  6: ["ボーナスと副業", "「スキマ時間でかせげる」の誘いや、投資の話が増える時期です。", ["side", "task", "invest", "shoken"]],
  7: ["夏休みのはじまり", "高額バイトや海外バイト、SNSで知り合った人に注意。", ["yami", "kaigai", "offapp", "shashin"]],
  8: ["夏休み", "時間がある夏休みは、ゲームやSNS、くじの課金が増えます。", ["oripa", "jewel", "aiapp", "kakin"]],
  9: ["台風と防災", "災害のあとは、修理や防災グッズの訪問販売、募金詐欺が増えます。", ["hoken", "bousai", "tenken", "bokin"]],
  10: ["推し活とイベント", "ライブやイベントのチケット、グッズの抽選、ライブ配信の通販に注意。", ["ticket", "chusen", "livecom", "ouen"]],
  11: ["年末の買い物", "セールの時期は、偽の通販サイトや不在通知のSMSが増えます。", ["nisetsuhan", "phishing", "etc", "teiki"]],
  12: ["年末年始", "帰省の時期は、家族をねらう電話や、お金配りの話に注意。", ["oreore", "kazokuline", "kubari", "cardtel"]]
};
function seasonHTML() {
  const m = new Date().getMonth() + 1, s = SEASON[m];
  if (!s) return "";
  const list = s[2].map(byId).filter(Boolean);
  if (!list.length) return "";
  return `<section class="season" aria-label="季節の注意報">
    <div class="ss-h"><span class="ss-badge">${m}月の注意報</span><div><h2>${esc(s[0])}</h2><p>${esc(s[1])}</p></div></div>
    <div class="ss-list">${list.map((sc) => {
      const done = (((progress[sc.id] || {}).ends) || []).length > 0;
      return `<a class="ss-item${done ? " done" : ""}" href="#${sc.id}"><small>${esc(sc.tag)}${done ? "　✓体験ずみ" : ""}</small><b>${esc(sc.title)}</b></a>`;
    }).join("")}</div></section>`;
}
function dashHTML(t) {
  if (!t.gotEnds) return "";
  const lv = lvInfo();
  const tiles = [];
  if ([11, 0].includes(new Date().getMonth())) tiles.push({ href: "#wrap", ic: '<path d="M5 20V10M10 20V4M15 20v-7M20 20V8"/>', h: "見抜きの1年", b: `${wrapYear()}年のふりかえり`, s: "スライドで見る" });
  /* 今日の1話 */
  const mid = "mix-" + todaySeed(), msc = byId(mid);
  if (msc) {
    const done = !!(progress[mid] && (progress[mid].ends || []).length);
    tiles.push({ href: "#" + mid, ic: '<path d="M4 5h16v11H9l-5 4z"/>', h: "今日の1話", b: msc.tag, s: done ? "体験ずみ。また明日" : "日付で決まる、今日だけの話", done });
  }
  /* 今日のチャレンジ */
  const d = (store.get("dl3-daily", {}) || {})[dayKey(new Date())];
  tiles.push({ href: "#challenge", ic: '<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>', h: "今日のチャレンジ", b: d !== undefined ? `${d} / 10 問` : "10問・約3分", s: d !== undefined ? "挑戦ずみ" : "まだ挑戦していません", done: d !== undefined });
  /* つづき：コースの次か、まだ遊んでいない話 */
  const c = COURSES.find((x) => x.id === prefs.course);
  const cnx = c && courseOf(c).find((s) => !cleared(s.id));
  const nx = cnx || nextUnplayed();
  if (nx) tiles.push({ href: "#" + nx.id, ic: '<path d="M7 4.5v15l13-7.5z"/>', h: cnx ? `つづき：${c.n}` : "つづき：まだの話", b: nx.tag, s: `約${nx.mins}分` });
  /* 苦手克服：いちばん見逃しの多い系統 */
  const stat = {};
  SCENARIOS.forEach((sc) => Object.entries(sc.signs).forEach(([k, sg]) => {
    const st = ((progress[sc.id] || {}).signs || {})[k];
    if (!st) return;
    const s = (stat[sg.cat] ||= { met: 0, caught: 0 }); s.met++; if (st === "caught") s.caught++;
  }));
  const weak = Object.entries(stat).filter(([, s]) => s.met >= 2).sort((a, b) => a[1].caught / a[1].met - b[1].caught / b[1].met)[0];
  if (weak && weak[1].caught / weak[1].met < 0.9) {
    const rec = SCENARIOS.find((sc) => Object.entries(sc.signs).some(([k, sg]) => sg.cat === weak[0] && ((progress[sc.id] || {}).signs || {})[k] !== "caught"));
    if (rec) tiles.push({ href: "#" + rec.id, ic: '<path d="M12 3l9 16H3z"/><path d="M12 10v4M12 17v.5"/>', h: "苦手克服", b: `「${CATS[weak[0]].n}」を練習`, s: `見抜き率 ${Math.round(weak[1].caught / weak[1].met * 100)}%` });
  }
  /* 検定 */
  const ex = store.get("dl3-exam", null);
  tiles.push({ href: "#challenge", ic: '<circle cx="12" cy="9" r="5"/><path d="M8.5 13l-2 8 5.5-3 5.5 3-2-8"/>', h: "見抜き検定", b: ex ? `最高：${ex.grade}` : "まだ受けていません", s: ex ? `${ex.score}点。級を上げよう` : "3話で級が決まる", exam: true });
  return `<section class="dash" aria-label="今日のメニュー">
    <div class="dash-h"><div><span class="eyebrow">TODAY</span><h2>今日のメニュー</h2></div>
      <div class="dash-me"><span>Lv.${lv.lv}　${esc(lv.title)}</span>${streak() >= 2 ? `<b>${streak()}日つづけて体験中</b>` : ""}</div></div>
    <div class="dash-grid">${tiles.map((x) => `<a class="dtile${x.done ? " done" : ""}${x.exam ? " exam" : ""}" href="${x.href}"${x.exam ? ' data-exam="1"' : ""}>
      <span class="dt-ic" aria-hidden="true">${svgI(x.ic)}</span><small>${esc(x.h)}</small><b>${esc(x.b)}</b><span>${esc(x.s)}</span>${x.done ? `<i class="dt-ok" aria-label="済み">✓</i>` : ""}</a>`).join("")}</div>
  </section>`;
}
function todayChHTML() {
  const d = (store.get("dl3-daily", {}) || {})[dayKey(new Date())];
  return `<a class="today-ch" href="#challenge" id="todayCh"><span class="tc-ic" aria-hidden="true">${svgI('<path d="M13 3L5 14h6l-1 7 8-11h-6z"/>')}</span>
    <span class="tc-tx"><small>今日のチャレンジ（10問・日替わり）</small><b>${d !== undefined ? `今日の記録 ${d} / 10　もう一度は「エンドレス」で` : "まだ挑戦していません。3分で挑戦"}</b></span><span class="tc-go" aria-hidden="true">→</span></a>`;
}

/* ===== ことば辞典（相談先ページ） ===== */
function wordsHTML() {
  const W = window.DL.words || [];
  if (!W.length) return "";
  return `<section class="sec" aria-label="知っておきたいことば"><div class="sec-h"><h2>知っておきたいことば</h2><p>ストーリーに出てくる制度や手口の名前を、やさしく説明します。正確な条件は、各機関のサイトや188で確認してください。</p></div>
    <div class="words">${W.map((x) => `<details class="word"><summary><b>${esc(x.w)}</b>${x.r ? `<small>${esc(x.r)}</small>` : ""}</summary><p>${esc(x.d)}</p></details>`).join("")}</div></section>`;
}

/* ===== スクリーンモード：教室で、大きな画面に1通ずつ映して考える ===== */
let PR = null;
function openPresent() {
  CH = { mode: "present", r: rng(Math.floor(Math.random() * 1e9)), pools: chPools(), used: new Set() };
  PR = { i: 0, total: 10, cur: chDraw(CH.r), shown: false };
  let el = $("present");
  if (!el) { el = document.createElement("div"); el.id = "present"; el.className = "present"; el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "スクリーンモード"); document.body.appendChild(el); }
  el.hidden = false;
  try { if (el.requestFullscreen) el.requestFullscreen().catch(() => {}); } catch (e) {}
  renderPresent();
}
function closePresent() {
  const el = $("present"); if (el) el.hidden = true;
  try { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); } catch (e) {}
  CH = null; PR = null;
}
function renderPresent() {
  const el = $("present"), it = PR.cur;
  el.innerHTML = `<div class="pr-top"><span class="pr-brand">${mascot("sm")}だまされ体験ラボ</span><span class="pr-n">${PR.i + 1} / ${PR.total}</span><button class="pr-close" type="button" id="prClose">終了する</button></div>
    <div class="pr-body">
      <div class="pr-msg"><div class="pr-from"><span aria-hidden="true">${SCENE_ICON[it.type] || SCENE_ICON.dm}</span><b>${esc(it.from)}</b><span>${esc(it.app)}</span></div><p>${esc(it.text)}</p></div>
      ${PR.shown ? `<div class="pr-ans ${it.bad ? "bad" : "good"}"><b>${it.bad ? "あやしい" : "だいじょうぶ"}</b>${it.bad && it.head ? `<span>${esc(it.head)}</span>` : ""}<p>${esc(it.why || "")}</p></div>`
        : `<p class="pr-q">このメッセージ、あやしいと思う人？　だいじょうぶだと思う人？</p>`}
    </div>
    <div class="pr-foot">${PR.shown ? `<button class="btn primary pr-btn" type="button" id="prNext">${PR.i + 1 >= PR.total ? "おしまい" : "次のメッセージ"}</button>` : `<button class="btn primary pr-btn" type="button" id="prShow">答えを見る</button>`}</div>`;
  $("prClose").onclick = closePresent;
  if ($("prShow")) $("prShow").onclick = () => { PR.shown = true; renderPresent(); };
  if ($("prNext")) $("prNext").onclick = () => {
    if (PR.i + 1 >= PR.total) { el.innerHTML = `<div class="pr-top"><span class="pr-brand">${mascot("sm")}だまされ体験ラボ</span><button class="pr-close" type="button" id="prClose">終了する</button></div>
      <div class="pr-body pr-end"><b>おつかれさまでした</b><p>今日のポイント：「急かす」「先にお金」「個人情報」「秘密にさせる」が出てきたら、いったん止まって、だれかに相談。</p><p class="pr-tel"><span>188</span>消費者ホットライン　<span>#9110</span>警察相談専用電話</p></div>`;
      $("prClose").onclick = closePresent; return; }
    PR.i++; PR.cur = chDraw(CH.r); PR.shown = false; renderPresent();
  };
  const b = $("prShow") || $("prNext"); if (b) b.focus({ preventScroll: true });
}
document.addEventListener("keydown", (e) => {
  if (!PR || !$("present") || $("present").hidden) return;
  if (e.key === "Escape") closePresent();
  if (e.key === "ArrowRight" || e.key === " ") { const b = $("prShow") || $("prNext"); if (b) { e.preventDefault(); b.click(); } }
});

/* ===== 設定 ===== */
document.querySelectorAll(".seg button").forEach((b) => (b.onclick = () => {
  prefs.tempo = b.dataset.t; savePrefs();
  document.querySelectorAll(".seg button").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.t === prefs.tempo)));
}));
function applyFs() {
  document.documentElement.dataset.fs = prefs.fs === "l" ? "l" : "m";
  $("fsBtn").setAttribute("aria-pressed", String(prefs.fs === "l"));
}
$("fsBtn").onclick = () => { prefs.fs = prefs.fs === "l" ? "m" : "l"; savePrefs(); applyFs(); };
/* 表示の明るさ：自動（端末に合わせる）→ ライト → ダーク */
const THEMES = { auto: "自動", light: "ライト", dark: "ダーク", contrast: "くっきり" };
function applyTheme(init) {
  const t = prefs.theme in THEMES ? prefs.theme : "auto";
  if (t === "auto") { if (!init) document.documentElement.removeAttribute("data-theme"); }
  else document.documentElement.dataset.theme = t;
  $("themeLab").textContent = THEMES[t];
}
$("themeBtn").onclick = () => {
  const order = ["auto", "light", "dark", "contrast"];
  prefs.theme = order[(order.indexOf(prefs.theme in THEMES ? prefs.theme : "auto") + 1) % order.length];
  savePrefs(); applyTheme(false);
};
applyTheme(true);
function applySound() { $("soundBtn").setAttribute("aria-pressed", String(!!prefs.sound)); $("soundBtn").textContent = prefs.sound ? "効果音：オン" : "効果音：オフ"; }
$("soundBtn").onclick = () => { prefs.sound = !prefs.sound; savePrefs(); applySound(); sfx("ok"); };
applySound();
/* やさしい表示：文字と選択肢を大きく、小さな行動と自由入力をかくして、大きな選択肢だけで進める */
function applyEasy() {
  document.documentElement.dataset.easy = prefs.easy ? "1" : "0";
  document.querySelectorAll("[data-easybtn], #easyBtn").forEach((b) => { b.setAttribute("aria-pressed", String(!!prefs.easy)); b.textContent = prefs.easy ? "やさしい表示：オン" : "やさしい表示：オフ"; });
}
function toggleEasy() { prefs.easy = !prefs.easy; savePrefs(); applyEasy(); toast(prefs.easy ? "やさしい表示にしました" : "ふつうの表示にもどしました"); }
$("easyBtn").onclick = toggleEasy;
applyEasy();
/* 読み上げ：相手のメッセージを声で読む。相手ごとに声の高さを変える（ブラウザの音声合成を使い、どこにも送らない） */
const CAN_VOICE = "speechSynthesis" in window && typeof SpeechSynthesisUtterance === "function";
let jaVoice = null;
function pickVoice() { if (!CAN_VOICE) return; jaVoice = speechSynthesis.getVoices().find((v) => /^ja/i.test(v.lang)) || null; }
if (CAN_VOICE) { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; }
function speak(text, h, kind) {
  if (!prefs.voice || !CAN_VOICE || !text) return;
  const u = new SpeechSynthesisUtterance(text.replace(/https?:\/\/\S+/g, "（リンク）").replace(/[😀-🙏✨🙇🙏☺️😊😳]/gu, ""));
  u.lang = "ja-JP"; if (jaVoice) u.voice = jaVoice;
  u.rate = prefs.easy ? 0.9 : 1.05;
  u.pitch = kind === "narr" ? 1 : 0.65 + (((h || 0) * 7) % 360) / 360 * 0.9;
  u.volume = kind === "narr" ? 0.85 : 1;
  speechSynthesis.speak(u);
}
function hush() { if (CAN_VOICE) speechSynthesis.cancel(); }
function applyVoice() {
  document.querySelectorAll("[data-voicebtn], #voiceBtn").forEach((b) => {
    b.hidden = !CAN_VOICE;
    b.setAttribute("aria-pressed", String(!!prefs.voice)); b.textContent = prefs.voice ? "読み上げ：オン" : "読み上げ：オフ";
  });
}
function toggleVoice() {
  prefs.voice = !prefs.voice; savePrefs(); applyVoice();
  if (prefs.voice) speak("読み上げをオンにしました。相手のメッセージを声で読みます。", 0, "narr"); else hush();
}
if ($("voiceBtn")) $("voiceBtn").onclick = toggleVoice;
applyVoice();
/* 選択肢は A〜F のキーでもえらべる（入力欄に書いているときはのぞく） */
document.addEventListener("keydown", (e) => {
  if (document.body.dataset.view !== "play" || e.ctrlKey || e.metaKey || e.altKey) return;
  if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (!$("overlay").hidden || !$("result").hidden) return;
  const i = "abcdefghij".indexOf(e.key.toLowerCase());
  if (i < 0 || e.key.length !== 1) return;
  const b = [...$("composer").querySelectorAll("button[id^='ch-']")].filter((x) => !x.disabled)[i];
  if (b) { e.preventDefault(); b.click(); }
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (!$("result").hidden) closeResult();
  else if (!$("overlay").hidden && S && S.closeStop) S.closeStop();
});
window.addEventListener("hashchange", route);

if (ORG.name) { $("footOrg").hidden = false; $("footOrg").innerHTML = orgBadge(); }
if (store.get("dl3-ach", null) === null) store.set("dl3-ach", achievements().filter((a) => a.got).map((a) => a.id));
renderLvPill();
applyFs();
route();
})();
