/** Plays whole bidding war matches in the phone-sized browser, in real time. */
export default async function bidSteps({ origin, phone, shot, step, check, preview }) {
  const bidOn = (page) => page.getByRole('button', { name: /^Bid \$\d+$/ });
  const board = (page) => page.getByRole('button', { name: /^Put up / }).and(page.locator(':enabled'));
  const placing = (page) => page.getByRole('heading', { name: /where does it go/i });
  const again = (page) => page.getByRole('button', { name: 'Run it back' });

  /** Plays to the result. cap is the most it bids on any song. */
  async function playMatch(page, name, { cap = 8, friends = 0 } = {}) {
    const began = Date.now();
    const seen = new Set();
    const once = async (label, full = false) => { if (!seen.has(label)) { seen.add(label); await shot(page, `${name}-${label}`, full); } };
    let turns = 0;
    let bids = 0;
    while (Date.now() - began < 420_000) {
      if (await again(page).count()) break;
      if (await page.getByText('SOLD', { exact: true }).count()) await once('sold');
      if (await page.getByRole('heading', { name: 'Track by track' }).count()) { await page.waitForTimeout(3800); await once('reveal'); }
      else if (await placing(page).count()) {
        await once('place');
        await page.locator('section button').first().click({ timeout: 1500 }).catch(() => {});
      } else if (await board(page).count()) {
        turns += 1;
        await once(turns > 2 ? 'board-later' : 'board');
        const list = board(page);
        await list.nth(turns % (await list.count())).click({ timeout: 1500 }).catch(() => {});
      } else if (friends) {
        const pads = page.getByRole('button', { name: /: bid \$\d+$/ }).and(page.locator(':enabled'));
        const count = await pads.count();
        if (count) {
          const text = (await pads.first().getAttribute('aria-label', { timeout: 500 }).catch(() => '')) ?? '';
          if (Number(text.split('$')[1] ?? 99) <= 3 + (turns % 5)) { await pads.nth(bids % count).click({ timeout: 500 }).catch(() => {}); bids += 1; if (bids > 2) await once('lot'); }
          else await page.getByRole('button', { name: /: pass$/ }).first().click({ timeout: 500 }).catch(() => {});
        }
      } else if (await bidOn(page).count()) {
        const price = Number(((await bidOn(page).textContent({ timeout: 500 }).catch(() => '')) ?? '').replace(/\D/g, '') || 99);
        if (bids > 1) await once('lot');
        if (price <= cap) { await bidOn(page).click({ timeout: 500 }).catch(() => {}); bids += 1; }
        else await page.getByRole('button', { name: 'Pass', exact: true }).click({ timeout: 500 }).catch(() => {});
      }
      await page.waitForTimeout(120);
    }
    check((await again(page).count()) === 1, `${name}: the match reaches a result`);
    const seconds = Math.round((Date.now() - began) / 1000);
    check(seconds < 420, `${name}: ${seconds} seconds, ${bids} bids from us`);
    await shot(page, `${name}-result`, true);
  }

  const start = async (page, url) => {
    await page.goto(url);
    const go = page.getByRole('button', { name: 'Start the bidding' });
    await go.waitFor();
    return go;
  };
  const finish = async ({ context, errors }, name) => { check(errors.length === 0, `${name}: no page errors ${errors.join(' | ')}`); await context.close(); };

  await Promise.all([
    step('bidding war against the computer', async () => {
      const p = await phone({ motion: 'no-preference' });
      const go = await start(p.page, `${origin}/bid/`);
      await shot(p.page, 'bid-setup', true);
      await p.page.getByRole('button', { name: 'Drake' }).click();
      await go.click();
      await playMatch(p.page, 'bid-cpu');
      await p.page.getByPlaceholder('Your name').fill('Maya');
      await p.page.getByRole('button', { name: 'Challenge a friend' }).click();
      await p.page.getByText('Copied').waitFor();
      const link = ((await p.page.evaluate(() => window.__copied ?? '')).match(/https?:\/\/\S+/) ?? [''])[0];
      const friend = await phone({ width: 375, height: 640 });
      await friend.page.goto(link);
      await friend.page.getByRole('heading', { name: 'Beat Maya' }).waitFor();
      await shot(friend.page, 'bid-challenge');
      await friend.page.getByRole('button', { name: 'Start the bidding' }).click();
      await playMatch(friend.page, 'bid-friend', { cap: 7 });
      check(/Maya/.test((await friend.page.getByRole('status').allTextContents()).join(' ')), 'bidding war challenge: the result names the friend to beat');
      await finish(friend, 'bidding war challenge');
      await again(p.page).click();
      await board(p.page).or(bidOn(p.page)).first().waitFor();
      await finish(p, 'bidding war');
    }),
    step('bidding war with four friends', async () => {
      const p = await phone({ width: 360, height: 640 });
      const go = await start(p.page, `${origin}/bid/`);
      await p.page.getByRole('button', { name: /Friends, one phone/ }).click();
      await p.page.getByRole('button', { name: '+ Player' }).click();
      await p.page.getByRole('button', { name: '+ Player' }).click();
      for (const [index, name] of ['Maya', 'Dev', 'Sam', 'Jo'].entries()) await p.page.getByPlaceholder(`Player ${index + 1}`).fill(name);
      await shot(p.page, 'bid-friends-setup', true);
      await go.click();
      await playMatch(p.page, 'bid-friends', { friends: 4 });
      await finish(p, 'bidding war with friends');
    }),
    step('bidding war is kept through a reload and Back', async () => {
      const p = await phone({ motion: 'no-preference' });
      const { page } = p;
      const go = await start(page, `${origin}/bid/`);
      await page.getByRole('button', { name: /Friends, one phone/ }).click();
      await go.click();
      // One sale with the speaker tapped all the way through: the clock must still run out.
      await board(page).first().click();
      const began = Date.now();
      while (!(await page.getByText('SOLD', { exact: true }).count()) && Date.now() - began < 9000) {
        await page.getByRole('button', { name: /^Turn sound/ }).click({ timeout: 500 }).catch(() => {});
        await page.waitForTimeout(400);
      }
      check(Date.now() - began < 6500, `bidding war: tapping the speaker doesn't stop the clock (${Date.now() - began} ms)`);
      await board(page).or(placing(page)).first().waitFor();
      if (await placing(page).count()) await page.locator('section button').first().click();
      await board(page).first().waitFor();
      const money = () => page.getByRole('list', { name: 'Money and albums' }).innerText();
      const before = await money();
      await page.reload();
      await page.getByRole('button', { name: /Continue .* 1 of 10 sold/ }).waitFor();
      await shot(page, 'bid-continue');
      await page.getByRole('button', { name: /Continue/ }).click();
      await board(page).first().waitFor();
      check((await money()) === before, 'bidding war: a reload keeps the money and the albums');
      await page.goBack();
      await page.getByRole('button', { name: /Continue/ }).click();
      await board(page).first().waitFor();
      check((await money()) === before, 'bidding war: Back keeps the match');
      await finish(p, 'bidding war kept');
    }),
    ...(preview
      ? [step('bidding war preview file', async () => {
          const p = await phone();
          const go = await start(p.page, `${origin}/bid-preview/`);
          await go.click();
          await playMatch(p.page, 'bid-preview', { cap: 6 });
          await finish(p, 'bidding war preview');

          // The preview is opened inside a locked-down frame: no storage, no address.
          const boxed = await phone();
          await boxed.page.goto(`${origin}/terms/`);
          const html = await (await boxed.page.request.get(`${origin}/bid-preview/`)).text();
          await boxed.page.evaluate((source) => {
            document.body.innerHTML = '';
            const frame = document.createElement('iframe');
            frame.setAttribute('sandbox', 'allow-scripts');
            frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0';
            frame.srcdoc = source;
            document.body.append(frame);
          }, html);
          const inside = boxed.page.frameLocator('iframe');
          await inside.getByRole('button', { name: 'Start the bidding' }).click();
          await inside.getByRole('button', { name: /^Put up / }).first().click();
          await inside.getByText('SOLD', { exact: true }).waitFor({ timeout: 40000 });
          check(true, 'bidding war preview: plays inside a locked-down frame');
          await finish(boxed, 'bidding war preview in a frame');
        })]
      : []),
  ]);
}
