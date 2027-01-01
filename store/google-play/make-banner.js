// The wide banner at the top of the Google Play page (1024 x 500): node store/google-play/make-banner.js
// The blue court from Schedule a hit, lying down, with a player on one side and a place for you on the other.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const root = path.join(__dirname, '../..');
const b = (p, m) => `data:${m};base64,` + fs.readFileSync(path.join(root, p)).toString('base64');
(async () => {
  const br = await chromium.launch(); const pg = await br.newPage({ viewport: { width: 1024, height: 500 } });
  await pg.setContent(`<style>
@font-face{font-family:I;font-weight:600;src:url(${b('public/fonts/inter-600SemiBold.woff2', 'font/woff2')})}
*{margin:0;box-sizing:border-box}body{width:1024px;height:500px;position:relative;overflow:hidden;font-family:I;text-align:center;background:#1d3f5c}
.court{position:absolute;left:512px;top:250px;width:862px;height:1061px;transform:translate(-50%,-50%) rotate(90deg);transform-origin:center}
.soft{position:absolute;inset:0;background:radial-gradient(ellipse 46% 62% at 50% 50%,#0b1d2ce6 0,#0b1d2ca6 55%,#0b1d2c26 100%)}
.mark{position:absolute;left:0;right:0;top:86px;padding-left:74px}.mark img{height:104px}
p{position:absolute;left:0;right:0;top:238px;font:600 34px/40px I;letter-spacing:-.4px;color:#fdf9f1}
.who{position:absolute;top:196px;width:108px;height:108px;border-radius:54px;font:600 34px/102px I}
.you{right:112px;border:3px dashed #fdf9f1;color:#fdf9f1;font-size:28px;background:#fdf9f11f}.sam{left:112px;background:#e9e2ee;color:#1d2822;border:3px solid #fff}
</style><img class=court src="${b('assets/courts/stage/hard.webp', 'image/webp')}"><div class=soft></div>
<div class="who sam">SO</div><div class="who you">You?</div>
<div class=mark><img src="${b('assets/brand/wordmark-cream.png', 'image/png')}"></div><p>Find someone to hit with</p>`);
  await pg.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await pg.screenshot({ path: path.join(__dirname, 'feature-graphic-1024x500.png') }); await br.close();
})();
