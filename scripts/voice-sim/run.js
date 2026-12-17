/**
 * The voice conversation end to end, in a browser, with a fake recognizer that behaves like iPhone:
 * one recognizer at a time, and start() hangs after an <audio> element played. Runs several conversations in a row,
 * opens and closes the window, and checks the time lands in the time and the name keeps only the task.
 * Run: npx expo export -p web --output-dir /tmp/web && (cd /tmp/web && python3 -m http.server 8765) & node scripts/voice-sim/run.js
 */
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:8765/';
const fake = require('fs').readFileSync(require('path').join(__dirname, 'fake-speech.js'), 'utf8');
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 393, height: 852 }, timezoneId: 'Asia/Jerusalem', locale: 'he-IL' });
  await ctx.addInitScript(fake);
  const p = await ctx.newPage();
  const errs = []; p.on('pageerror', (e) => errs.push(e.message));
  await p.goto(URL);
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Jerusalem' });
  await p.evaluate(() => { localStorage.clear(); localStorage.setItem('tachlit/welcome/done', '1'); localStorage.setItem('tachlit/state/v1', JSON.stringify({ onboarded: true, preset: 'all', tasks: [] })); });
  await p.reload(); await p.waitForTimeout(7000);
  const skip = p.getByText('לדלג'); if (await skip.count()) { await skip.first().click({ force: true }); await p.waitForTimeout(1200); }
  const body = () => p.evaluate(() => document.body.innerText);
  let fails = 0;
  const ok = (cond, what) => { console.log(`${cond ? '✓' : '✗'} ${what}`); if (!cond) fails++; };
  const plus = async () => { await p.getByLabel('להוסיף משהו').first().click({ force: true }); await p.waitForTimeout(900); };
  const say = async (text) => {
    for (let i = 0; i < 40; i++) { if (await p.evaluate((t) => window.__say(t), text)) return true; await p.waitForTimeout(200); }
    console.log('   mic state:', await p.evaluate(() => window.__micState()), JSON.stringify((await p.evaluate(() => window.__log)).slice(-8)));
    return false;
  };
  const waitFor = async (needle, ms = 9000) => { for (let i = 0; i < ms / 200; i++) { if ((await body()).includes(needle)) return true; await p.waitForTimeout(200); } return false; };
  const closeBubble = async () => { await p.getByLabel('סגירה').last().click({ force: true }); await p.waitForTimeout(700); };

  // The talk: [first sentence, [question text expected, answer]...], final toast
  const talks = [
    ['מחר ללכת לקניות', [['באיזו שעה?', 'בשש בערב'], ['להזכיר לך מראש?', 'לא']], 'נכנס למשימות, מחר ב-18:00', 'ללכת לקניות'],
    ['תזכיר לי מחר בשמונה וחצי בבוקר להתקשר לרופא', [], 'נכנס למשימות, מחר ב-08:30', 'להתקשר לרופא'],
    ['לקנות מתנה לאמא', [['מתי תרצה לבצע את זה?', 'מחר'], ['באיזו שעה?', 'בערב'], ['באיזו שעה בערב?', 'שמונה'], ['להזכיר לך מראש?', 'רבע שעה לפני']], 'נכנס למשימות, מחר ב-20:00', 'לקנות מתנה לאמא'],
    ['לשלם חשבון חשמל היום ב-17:30', [], 'נכנס למשימות, היום ב-17:30', 'לשלם חשבון חשמל'],
    ['לזרוק את הזבל מחר ב-9', [['בבוקר או בערב?', 'בערב'], ['להזכיר לך מראש?', 'לא צריך']], 'נכנס למשימות, מחר ב-21:00', 'לזרוק את הזבל'],
    ['לסדר את הארון', [['מתי תרצה לבצע את זה?', 'בלי תאריך']], 'נכנס לאיסוף, בלי תאריך', 'לסדר את הארון'],
  ];
  let round = 0;
  for (const [first, qa, toast, title] of talks) {
    round++;
    console.log(`— round ${round}: "${first}"`);
    await plus();
    ok(await say(first), `mic hears the first sentence`);
    for (const [q, a] of qa) {
      ok(await waitFor(q), `asks "${q}"`);
      await p.waitForTimeout(400);
      ok(await say(a), `mic hears the answer "${a}"`);
    }
    ok(await waitFor(toast), `saved: ${toast}`);
    await p.waitForTimeout(1500);
    if (/מחר/.test(toast)) { await p.getByText(String(new Date(Date.now() + 864e5).toLocaleDateString('en-US', { timeZone: 'Asia/Jerusalem', day: 'numeric' })), { exact: true }).first().click({ force: true }); await p.waitForTimeout(800); }
    if (!/איסוף/.test(toast)) ok((await body()).includes(title), `title on screen: ${title}`);
    if (/מחר/.test(toast)) { await p.getByText(String(new Date().toLocaleDateString('en-US', { timeZone: 'Asia/Jerusalem', day: 'numeric' })), { exact: true }).first().click({ force: true }); await p.waitForTimeout(800); }
    if (round === 2) { // open and close without saying a thing, then go on
      await plus(); await closeBubble(); console.log('   (opened and closed)');
      await plus(); await closeBubble();
    }
  }
  // A recognizer that hangs on its own is replaced by the watchdog
  await p.evaluate(() => { window.__hangNext = true; });
  await plus();
  ok(await say('לקנות חלב היום ב-19:15'), 'stuck mic recovers by itself');
  ok(await waitFor('נכנס למשימות, היום ב-19:15'), 'stuck mic: saved');
  await p.waitForTimeout(1500);
  // One more after all of that, with a time
  await plus();
  ok(await say('לקבוע תור לספר מחרתיים בארבע'), 'last round: mic hears');
  { const g = await waitFor('נכנס ליומן'); ok(g, 'last round: event saved'); if (!g) { await p.screenshot({ path: 'voice-sim-last.png' }); console.log((await body()).slice(0, 300).replace(/\n/g, ' | ')); } }
  console.log((await p.evaluate(() => window.__log)).filter((l) => /HANG|audio-element/.test(l)).slice(0, 5));
  console.log('page errors:', errs);
  console.log(fails ? `${fails} FAILED` : 'ALL GOOD');
  await b.close();
  process.exit(fails ? 1 : 0);
})();
