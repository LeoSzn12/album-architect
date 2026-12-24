/** Scratch: plays the same artist draft many times and says what holds up the last button. */
function clip() {
  const rate = 8000;
  const samples = rate * 30;
  const file = Buffer.alloc(44 + samples, 128);
  file.write('RIFF', 0); file.writeUInt32LE(36 + samples, 4); file.write('WAVEfmt ', 8);
  file.writeUInt32LE(16, 16); file.writeUInt16LE(1, 20); file.writeUInt16LE(1, 22);
  file.writeUInt32LE(rate, 24); file.writeUInt32LE(rate, 28); file.writeUInt16LE(1, 32); file.writeUInt16LE(8, 34);
  file.write('data', 36); file.writeUInt32LE(samples, 40);
  for (let at = 0; at < samples; at += 1) file[44 + at] = 128 + Math.round(20 * Math.sin((2 * Math.PI * 220 * at) / rate));
  return file;
}


export default async function repeat({ origin, phone, step, check }) {
  const SOUND = clip();
  const one = (n) => step(`drop ${n}`, async () => {
    const { page, context, errors } = await phone({ motion: 'no-preference' });
    await page.route('https://covers.test/clip.m4a', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: SOUND }));
    page.on('console', (m) => { if (m.type() === 'error') console.log(`drop ${n} console: ${m.text().slice(0, 200)}`); });
    const grab = page.getByRole('button', { name: /^Grab it/ }).and(page.locator(':enabled'));
    const cards = page.getByRole('button', { name: /^Pick .* for \$/ }).and(page.locator(':enabled'));
    await page.goto(`${origin}/artist/`);
    await page.getByRole('button', { name: 'Drake', exact: true }).click();
    await page.getByRole('button', { name: 'Draft Drake' }).click();
    const lead = page.getByRole('button', { name: 'Drop the album' });
    const began = Date.now();
    let turns = 0;
    while (!(await lead.count()) && Date.now() - began < 120_000) {
      if (await grab.count()) { if (turns++ % 3 !== 2) await grab.click({ timeout: 1000 }).catch(() => {}); }
      else if (await cards.count()) await cards.first().click({ timeout: 1000 }).catch(() => {});
      await page.waitForTimeout(300);
    }
    try {
      const w = await page.evaluate(() => innerWidth); check(w === page.viewportSize().width, `drop ${n}: last screen fits (${w})`);
      await lead.and(page.locator(':enabled')).click({ timeout: 8000 });
      await page.getByRole('button', { name: /Challenge|Send|Share/ }).first().waitFor();
      check(true, `drop ${n}: worked`);
    } catch (error) {
      console.log(`drop ${n} LOG ${String(error.message).replace(/\s+/g, ' ').slice(0, 3000)}`);
      console.log(`drop ${n} PAGE ${await page.evaluate(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent === 'Drop the album'); const r = b?.getBoundingClientRect(); const at = r && document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return JSON.stringify({ disabled: b?.disabled, r, scroll: scrollY, inner: innerHeight, at: at?.outerHTML.slice(0, 300), chosen: document.querySelector('input[name=lead-single]:checked')?.ariaLabel, body: document.body.innerText.slice(0, 500) }); })}`);
      throw error;
    }
    check(errors.length === 0, `drop ${n}: no page errors ${errors.join('|')}`);
    await context.close();
  });
  for (let round = 0; round < 3; round += 1) await Promise.all(Array.from({ length: 8 }, (_, i) => one(round * 8 + i)));
}
