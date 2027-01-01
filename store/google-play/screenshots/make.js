// Google Play's phone pictures: node store/google-play/screenshots/make.js <folder of plain pictures from from-log.py>
// The App Store pictures' look, without a phone drawn around the page (Google asks for no devices) and with the words in
// the top fifth (its limit). 1440 x 2560, the 9:16 shape it wants.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const from = process.argv[2]; const fonts = path.join(__dirname, '../../../public/fonts/');
const b = (p, m) => `data:${m};base64,` + fs.readFileSync(p).toString('base64');
const SETS = [
  ['1-find-a-hit', 'open-hit', 'Find someone', 'to hit with.', 'Open hits near you. Tap “I’m in.”', '#faf8f1', '#cfdcc0', '#3f7249'],
  ['2-courts-near-you', 'map', 'See which courts', 'are busy.', 'And who’s playing, if they’re friends.', '#eef4e6', '#b9d3a0', '#3b7034'],
  ['3-schedule-a-hit', 'schedule', 'Set up a hit', 'in a minute.', 'Pick a court, a time and who can join.', '#eaf1fb', '#b4cdec', '#27609f'],
  ['4-players-near-you', 'players', 'See who’s', 'up to hit.', 'A green ring means they’re ready to play.', '#eef4e6', '#b9d3a0', '#3b7034'],
  ['5-head-to-head', 'head-to-head', 'Know your record.', 'Ask for a rematch.', 'Against everyone you play.', '#f8e9df', '#eab79b', '#a34a2c'],
  ['6-messages', 'messages', 'Say when.', 'Go play.', 'Message players and your groups.', '#eef2fa', '#a9bfdc', '#2a4a80'],
  ['7-discussions', 'discussions', 'Ask people who', 'actually play.', 'Gear, technique, strategy and rules.', '#eaf1fb', '#b4cdec', '#27609f'],
  ['8-pick-your-court', 'new-york', 'Pick your', 'court.', 'Seven looks. This one is New York.', '#faf8f1', '#cfdcc0', '#3f7249'],
];
(async () => {
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1440, height: 2560 } });
  for (const [name, file, h1, h2, sub, c1, c2, accent] of SETS) {
    await pg.setContent(`<style>
@font-face{font-family:I;font-weight:500;src:url(${b(fonts + 'inter-500Medium.woff2', 'font/woff2')})}@font-face{font-family:I;font-weight:600;src:url(${b(fonts + 'inter-600SemiBold.woff2', 'font/woff2')})}
*{margin:0;box-sizing:border-box}body{width:1440px;height:2560px;position:relative;overflow:hidden;font-family:I;text-align:center;background:linear-gradient(180deg,${c1} 20%,${c2});color:#1d2822}
h1{position:absolute;top:72px;left:0;right:0;font:600 126px/130px I;letter-spacing:-6px}h1 b{font-weight:600;color:${accent}}
p{position:absolute;top:358px;left:0;right:0;font:500 48px/60px I;opacity:.78;letter-spacing:-.4px}
.p{position:absolute;left:144px;width:1152px;top:466px;height:2048px;border-radius:64px;overflow:hidden;box-shadow:0 20px 80px #0004}.p img{width:1152px;display:block}</style>
<h1>${h1}<br><b>${h2}</b></h1><p>${sub}</p><div class=p><img src="${b(path.join(from, file + '.webp'), 'image/webp')}"></div>`);
    await pg.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
    await pg.screenshot({ path: path.join(__dirname, name + '.png') });
  }
  await br.close();
})();
