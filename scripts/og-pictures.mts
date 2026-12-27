/**
 * Draws the pictures that links preview with, one for the front page and one
 * per artist, into public/og. Only words, numbers and the game's own sleeves.
 * Run again after a record or an artist changes, and commit the pictures.
 *
 *   node --experimental-strip-types scripts/og-pictures.mts
 */
import fs from 'node:fs';
import { chromium } from 'playwright';
import { ARTIST_CATALOGS } from '../src/data/artistCatalogs.ts';
import { FIRST_WEEK_RECORDS } from '../src/data/firstWeekRecords.ts';
import { units } from '../src/lib/biddingWar/challenge.ts';
import { lookAt, sleeveMarkup } from '../src/lib/sleeveArt.ts';

fs.mkdirSync('public/og', { recursive: true });
const sleeve = (at: number, style: string) => `<svg viewBox="0 0 100 100" style="position:absolute;border-radius:14px;box-shadow:0 20px 50px #000a;${style}">${sleeveMarkup(lookAt(at))}</svg>`;
const page = (body: string) => `<!doctype html><body style="margin:0;width:1200px;height:630px;overflow:hidden;position:relative;background:#08080c;color:#fff;font:900 40px/1 Geist,Inter,system-ui,-apple-system,sans-serif;letter-spacing:-.03em">${body}</body>`;
const foot = '<div style="position:absolute;left:64px;bottom:52px;font-size:36px;color:#d4d4d8;letter-spacing:-.01em">You get $20 and the same songs.</div>';

const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
const draw = async (name: string, body: string) => {
  await tab.setContent(page(body));
  await tab.screenshot({ path: `public/og/${name}.png` });
};
for (const [index, { id, name }] of ARTIST_CATALOGS.entries()) {
  const { album, year, units: sold } = FIRST_WEEK_RECORDS[id];
  await draw(id, `
    ${sleeve(index * 5 + 1, 'width:250px;right:190px;top:330px;transform:rotate(-9deg)')}${sleeve(index * 5 + 3, 'width:300px;right:-40px;top:250px;transform:rotate(8deg)')}
    <div style="position:absolute;left:64px;top:60px;font-size:${name.length > 11 ? 70 : 84}px;white-space:nowrap">Can you outsell ${name}?</div>
    <div style="position:absolute;left:56px;top:200px;font-size:230px;color:#fcd34d;letter-spacing:-.05em">${units(sold)}</div>
    <div style="position:absolute;left:64px;top:425px;font-size:${album.length > 16 ? 34 : 40}px;color:#fcd34d">${album}, ${year}</div>${foot}`);
}
await draw('outsell', `
  <div style="position:absolute;left:64px;top:70px;font-size:138px;line-height:.92">Who can you<br><span style="color:#fcd34d">outsell?</span></div>
  ${sleeve(1, 'width:270px;right:330px;top:340px;transform:rotate(-10deg)')}${sleeve(4, 'width:300px;right:140px;top:330px;transform:rotate(3deg)')}${sleeve(8, 'width:310px;right:-60px;top:250px;transform:rotate(12deg)')}
  <div style="position:absolute;left:64px;top:372px;font-size:50px;line-height:1.25;color:#fff">Drake 1.04M<br>Eminem 1.76M<br><span style="color:#fb7185">You, with $20: ?</span></div>`);
await browser.close();
