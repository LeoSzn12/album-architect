import fs from 'node:fs';
import path from 'node:path';

/** Plays whole bidding war matches in the phone-sized browser, in real time. */

/** A quiet real sound file, so a song's clip can play without asking a music store. */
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

/** covers, clips: whether the build shows real covers and plays song clips. */
export default async function bidSteps({ origin, phone, shot, step, check, covers, clips, preview }) {
  const SOUND = clip();
  const withClips = (page) => page.route('https://covers.test/clip.m4a', (route) => route.fulfill({ status: 200, contentType: 'audio/wav', body: SOUND }));
  const bidOn = (page) => page.getByRole('button', { name: /^Bid \$\d+$/ });
  const again = (page) => page.getByRole('button', { name: 'Run it back' });
  const next = (page) => page.getByRole('button', { name: 'Next song' });
  const drop = (page) => page.getByRole('button', { name: 'Drop the first song' });

  /** Plays to the result. cap is the most it bids on any song. */
  async function playMatch(page, name, { cap = 5, friends = 0 } = {}) {
    const began = Date.now();
    const seen = new Set();
    const once = async (label, full = false) => { if (!seen.has(label)) { seen.add(label); await shot(page, `${name}-${label}`, full); } };
    let songs = 0;
    let bids = 0;
    let onSold = false;
    // How many songs away the gold record was when last seen: a match ends early for someone who spends it all.
    let ahead = 0;
    while (Date.now() - began < 420_000) {
      if (await again(page).count()) break;
      if (await next(page).count()) {
        if (!onSold) { onSold = true; songs += 1; await page.waitForTimeout(700); await once(songs > 3 ? 'sold-later' : 'sold'); if (await page.getByText(/ is out$|^Not in the best 5$/).count()) await once('swap'); if (songs > 9) await once('late'); }
      } else if (await page.getByRole('heading', { name: 'First week sales' }).count()) {
        await page.waitForTimeout(1800); await once('reveal');
        await page.waitForTimeout(4500); await once('reveal-later');
      } else {
        onSold = false;
        const dots = (await page.getByRole('img', { name: /^Song \d+\/\d+/ }).getAttribute('aria-label', { timeout: 500 }).catch(() => null)) ?? null;
        if (dots) ahead = Number(dots.match(/Gold record in (\d+)/)?.[1] ?? 0);
        // The worth shows a few seconds in, and the gold record once a match.
        if (await page.getByText(/^(🏆 )?\+\d|^Too small$/).count()) { await page.waitForTimeout(450); await once('worth'); }
        if (await page.getByText('Gold record. Sells double').count()) await once('gold');
        const name0 = await page.getByLabel(/^Name so far/).count();
        if (!name0 && songs === 0) { await page.waitForTimeout(700); await once('song-blank'); }
        if (friends) {
          if (!seen.has('pads')) { seen.add('pads'); const last = await page.getByRole('button', { name: /^Jo: / }).boundingBox().catch(() => null); check(last === null || last.y + last.height <= page.viewportSize().height, `${name}: every pad is on the screen (${Math.round(last ? last.y + last.height : 0)}px)`); }
          const pads = page.getByRole('button', { name: /: bid \$\d+$/ }).and(page.locator(':enabled'));
          const count = await pads.count();
          const text = count ? (await pads.first().getAttribute('aria-label', { timeout: 500 }).catch(() => '')) ?? '' : '';
          if (count && Number(text.split('$')[1] ?? 99) <= 1 + ((songs * 3) % 5)) { await pads.nth(bids % count).click({ timeout: 500 }).catch(() => {}); bids += 1; if (bids > 2) await once('song'); }
        } else if (await bidOn(page).and(page.locator(':enabled')).count()) {
          const price = Number(((await bidOn(page).textContent({ timeout: 500 }).catch(() => '')) ?? '').replace(/\D/g, '') || 99);
          if (price > 2) await once('song');
          if (price <= cap) { await bidOn(page).click({ timeout: 500 }).catch(() => {}); bids += 1; }
          else await page.getByRole('button', { name: 'Skip', exact: true }).click({ timeout: 500 }).catch(() => {});
        }
      }
      await page.waitForTimeout(150);
    }
    check((await again(page).count()) === 1, `${name}: the match reaches a result`);
    check(seen.has('worth'), `${name}: songs show what they're worth`);
    // With friends somebody always has money left, so there the gold record has to come up.
    check(seen.has('gold') || (!friends && ahead > 0), `${name}: the gold record ${seen.has('gold') ? 'comes up' : `was still ${ahead} away when the money ran out`}`);
    const seconds = Math.round((Date.now() - began) / 1000);
    check(seconds < 420, `${name}: ${seconds} seconds, ${bids} bids from us, ${songs} songs heard`);
    await page.waitForTimeout(1500);
    await shot(page, `${name}-result`, true);
  }

  const open = async (page, url) => {
    await page.goto(url);
    await page.getByRole('heading', { name: /Who can you/ }).waitFor();
  };
  const pick = async (page, artist = 'Drake') => {
    await page.getByRole('group', { name: 'Pick an artist to start' }).getByRole('button', { name: new RegExp(artist) }).click();
    await drop(page).waitFor();
  };
  const finish = async ({ context, errors }, name) => { check(errors.length === 0, `${name}: no page errors ${errors.join(' | ')}`); await context.close(); };

  await Promise.all([
    step('bidding war against the computer', async () => {
      const p = await phone({ motion: 'no-preference' });
      await withClips(p.page);
      await open(p.page, `${origin}/`);
      await shot(p.page, 'bid-setup', true);
      await pick(p.page);
      await shot(p.page, 'bid-intro');
      // The picture is drawn as soon as the match ends, so listen for it before that.
      await p.page.evaluate(() => {
        const draw = HTMLCanvasElement.prototype.toBlob;
        HTMLCanvasElement.prototype.toBlob = function (...args) { window.__card = this.toDataURL('image/jpeg', 0.6); return draw.apply(this, args); };
      });
      await drop(p.page).click();
      await playMatch(p.page, 'bid-cpu');
      if (clips) {
        await p.page.getByRole('button', { name: /^Play / }).first().click();
        await p.page.getByRole('button', { name: /^Stop / }).waitFor();
      } else {
        const links = await p.page.getByRole('link', { name: /^Hear .* on Apple Music$/ }).evaluateAll((list) => list.map((link) => link.href));
        check(links.length === 5 && links.every((href) => href.startsWith('https://music.apple.com/')), `bidding war: each song links out to be heard (${links.length})`);
      }
      await p.page.getByPlaceholder('Your name').fill('Maya');
      await p.page.getByRole('button', { name: /^Dare a friend/ }).click();
      await p.page.getByText('Copied').waitFor();
      const card = await p.page.evaluate(() => window.__card ?? '');
      check(card.length > 20_000, 'bidding war challenge: a picture of the result goes with the link');
      fs.writeFileSync(path.join(process.argv[3] ?? 'shots', '00-bid-card.jpg'), Buffer.from(card.split(',')[1] ?? '', 'base64'));
      const link = ((await p.page.evaluate(() => window.__copied ?? '')).match(/https?:\/\/\S+/) ?? [''])[0];
      const friend = await phone({ width: 375, height: 640 });
      check(new URL(link).pathname.endsWith('/outsell/drake/'), 'bidding war challenge: the link is to the artist, so it previews with their name');
      await friend.page.goto(link);
      await friend.page.getByRole('heading', { name: 'Beat Maya' }).waitFor();
      await shot(friend.page, 'bid-challenge');
      await drop(friend.page).click();
      await playMatch(friend.page, 'bid-friend', { cap: 8 });
      check(/Maya/.test((await friend.page.getByRole('status').allTextContents()).join(' ')), 'bidding war challenge: the result names the friend to beat');
      check((await friend.page.getByRole('list', { name: 'Everyone who played these songs' }).getByRole('listitem').count()) === 2, 'bidding war challenge: a table of everyone who played');
      await friend.page.getByPlaceholder('Your name').fill('Leo');
      await friend.page.getByRole('button', { name: /^Send (it back to )?Maya/ }).click();
      await friend.page.getByText('Copied').waitFor();
      const answer = await friend.page.evaluate(() => window.__copied ?? '');
      const reply = await phone();
      await reply.page.goto((answer.match(/https?:\/\/\S+/) ?? [''])[0]);
      await reply.page.getByRole('heading', { name: 'Beat Leo' }).waitFor();
      check((await reply.page.getByText(/^2 played/).count()) === 1, 'bidding war reply: the link that comes back carries both results');
      await shot(reply.page, 'bid-reply');
      await finish(reply, 'bidding war reply');
      await finish(friend, 'bidding war challenge');
      // The rules show once: another go starts at the first song.
      await again(p.page).click();
      await bidOn(p.page).first().waitFor();
      await finish(p, 'bidding war');
    }),
    ...(clips ? [] : [step('artist mode without clips', async () => {
      // Sound on, and still no round by ear: the hand shows at once, every round.
      const p = await phone({ motion: 'no-preference' });
      const { page } = p;
      const cards = page.getByRole('button', { name: /^Pick .* for \$/ });
      await page.goto(`${origin}/artist/`);
      await page.getByRole('button', { name: 'Drake', exact: true }).click();
      await page.getByRole('button', { name: 'Draft Drake' }).click();
      for (let round = 0; round < 7; round += 1) {
        await cards.and(page.locator(':enabled')).first().waitFor();
        if (round === 1) {
          check((await page.getByRole('region', { name: 'Mystery song' }).count()) === 0 && (await page.getByText('You heard it').count()) === 0, 'artist without clips: no song plays with its name hidden');
          check((await page.getByRole('button', { name: /preview/i }).count()) === 0 && (await page.locator('main img').count()) === 0, 'artist without clips: no play buttons and no cover pictures');
          await shot(page, 'artist-sleeves');
        }
        await cards.and(page.locator(':enabled')).first().click();
        await page.waitForTimeout(900);
      }
      await page.getByRole('button', { name: 'Drop the album' }).waitFor();
      check((await page.getByRole('link', { name: /^Hear .* on Apple Music$/ }).count()) === 7, 'artist without clips: each song on the album links out to be heard');
      await finish(p, 'artist mode without clips');
    })]),
    ...(!clips ? [] : [step('bidding war by ear', async () => {
      // A song bought before its name shows, with its clip playing.
      const p = await phone({ motion: 'no-preference' });
      const { page } = p;
      await withClips(page);
      await open(page, `${origin}/`);
      await page.getByRole('button', { name: 'Easy' }).click();
      await pick(page, 'SZA');
      await drop(page).click();
      await bidOn(page).and(page.locator(':enabled')).click();
      check((await page.getByLabel('Name hidden').count()) === 1, 'bidding war by ear: the first bid can come before the name');
      check((await page.locator('main img').count()) === 0, 'bidding war by ear: no cover on the page while the name is hidden');
      // The computer may answer any bid, so buy by ear with two friends: there nobody else taps.
      const duo = await phone({ motion: 'no-preference' });
      await withClips(duo.page);
      await open(duo.page, `${origin}/`);
      await duo.page.getByRole('button', { name: 'Friends' }).click();
      await pick(duo.page, 'SZA');
      await drop(duo.page).click();
      // On a busy machine the first clip can start too late, and the game then plays its own beat and calls it a blind buy.
      // So give it three songs: clips that never play still fail here.
      let heard = 0;
      for (let song = 0; song < 3 && !heard; song += 1) {
        if (song) await next(duo.page).click();
        await duo.page.getByRole('button', { name: /: bid \$1$/ }).and(duo.page.locator(':enabled')).first().click();
        check((await duo.page.getByLabel('Name hidden').count()) === 1, 'bidding war by ear with friends: the bid came before the name');
        await next(duo.page).waitFor({ timeout: 30_000 });
        heard = await duo.page.getByText('By ear').count();
      }
      await duo.page.waitForTimeout(500);
      if (covers) check((await next(duo.page).locator('img').count()) === 1, 'bidding war by ear: the cover shows with the name');
      await shot(duo.page, 'bid-by-ear');
      await finish(duo, 'bidding war by ear with friends');
      check(heard > 0, 'bidding war by ear: a clip played and the song counts as bought by ear');
      await finish(p, 'bidding war by ear');
    })]),
    ...(!clips ? [] : [step('artist mode by ear', async () => {
      const p = await phone({ motion: 'no-preference' });
      const { page } = p;
      await withClips(page);
      const mystery = page.getByRole('region', { name: 'Mystery song' });
      const grab = page.getByRole('button', { name: /^Grab it/ }).and(page.locator(':enabled'));
      const cards = page.getByRole('button', { name: /^Pick .* for \$/ });
      const seeAll = page.getByRole('button', { name: 'See all songs' });
      await page.goto(`${origin}/artist/`);
      await page.getByRole('button', { name: 'Drake', exact: true }).click();
      await page.getByRole('button', { name: 'Draft Drake' }).click();
      await grab.waitFor();
      check((await mystery.locator('img').count()) === 0 && (await cards.count()) === 0, 'artist by ear: no cover and no hand while the name is hidden');
      await shot(page, 'ear-blank');
      await grab.click();
      await page.getByText('Yours for $1').waitFor();
      await page.waitForTimeout(700);
      await shot(page, 'ear-grabbed');
      await page.getByText('$21', { exact: true }).waitFor();
      check(true, 'artist by ear: a song grabbed by ear costs $1');
      // Let the second one go: the hand shows, with that song first and named.
      await seeAll.and(page.locator(':enabled')).click();
      await cards.first().waitFor();
      check((await page.getByText('You heard it').count()) === 1, 'artist by ear: the song that played is marked in the hand');
      await shot(page, 'ear-hand', true);
      await page.reload();
      await page.getByRole('button', { name: /Continue/ }).click();
      await cards.first().waitFor();
      check((await mystery.count()) === 0, 'artist by ear: a reload never plays a named song as a mystery again');
      await cards.and(page.locator(':enabled')).first().click();
      // The clock runs out by itself.
      await grab.waitFor();
      await shot(page, 'ear-round-3');
      check(((await grab.boundingBox())?.y ?? 9999) < 780, 'artist by ear: the button stays on the screen in later rounds');
      await cards.first().waitFor({ timeout: 12_000 });
      check(true, 'artist by ear: when the time is up, the hand shows');
      await cards.and(page.locator(':enabled')).first().click();
      const lead = page.getByRole('button', { name: 'Drop the album' });
      const began = Date.now();
      while (!(await lead.count()) && Date.now() - began < 90_000) {
        if (await grab.count()) await grab.click({ timeout: 1000 }).catch(() => {});
        await page.waitForTimeout(300);
      }
      // A long title must be cut short, not make the screen wider than the phone.
      const title = page.getByRole('group', { name: 'Lead single' }).locator('label .truncate').first();
      await title.waitFor();
      await title.evaluate((node) => { node.textContent = 'Pound Cake / Paris Morton Music 2 and then some'; });
      await shot(page, 'ear-lead');
      await lead.and(page.locator(':enabled')).click();
      await page.getByText('Hits sell first').waitFor();
      await page.waitForTimeout(900);
      await shot(page, 'week-friday');
      await page.waitForTimeout(2200);
      await shot(page, 'week-tuesday');
      await page.getByRole('button', { name: 'Skip', exact: true }).waitFor({ state: 'detached' });
      check(true, 'artist mode: the week runs from Friday to Thursday and lands');
      await page.waitForTimeout(1200);
      await shot(page, 'ear-results', true);
      // Sound off: the draft works the way it did before.
      await page.goto(`${origin}/artist/`);
      await page.getByRole('button', { name: 'Turn sound effects off' }).click();
      await page.getByRole('button', { name: /^Draft / }).click();
      await cards.first().waitFor();
      check((await mystery.count()) === 0, 'artist by ear: with the sound off, the hand shows at once');
      await finish(p, 'artist mode by ear');
    })]),
    step('artist mode, a song with no clip', async () => {
      // No clip plays here, so the hand comes straight away and nothing says it was heard.
      const p = await phone();
      await p.page.goto(`${origin}/artist/`);
      await p.page.getByRole('button', { name: 'Drake', exact: true }).click();
      await p.page.getByRole('button', { name: 'Draft Drake' }).click();
      await p.page.getByRole('button', { name: /^Pick .* for \$/ }).first().waitFor();
      check((await p.page.getByText('You heard it').count()) === 0, "artist by ear: a song that couldn't play isn't marked as heard");
      await finish(p, 'artist mode, a song with no clip');
    }),
    ...(!clips ? [] : [step('artist mode by ear with friends', async () => {
      const p = await phone({ width: 360, height: 640, motion: 'no-preference' });
      const { page } = p;
      await withClips(page);
      await page.goto(`${origin}/artist/#party`);
      await page.getByPlaceholder('Player 1').fill('Maya');
      await page.getByPlaceholder('Player 2').fill('Dev');
      await page.getByRole('button', { name: /^Draft / }).click();
      await page.getByRole('button', { name: /Maya/ }).click();
      const grab = page.getByRole('button', { name: /^Grab it/ }).and(page.locator(':enabled'));
      await grab.waitFor();
      const box = await grab.boundingBox();
      check(box !== null && box.y + box.height <= 640, 'artist by ear: the button is on the screen of a small phone');
      await shot(page, 'ear-party');
      await grab.click();
      await page.getByRole('button', { name: /Dev/ }).waitFor();
      await shot(page, 'ear-party-pass');
      check(true, 'artist by ear with friends: a grab passes the phone on');
      await finish(p, 'artist mode by ear with friends');
    })]),
    ...(fs.existsSync(path.join(process.argv[2] ?? 'out', 'artist-preview')) ? [step('artist mode preview file', async () => {
      const boxed = await phone();
      await boxed.page.goto(`${origin}/terms/`);
      const html = await (await boxed.page.request.get(`${origin}/artist-preview/`)).text();
      await boxed.page.evaluate((source) => {
        document.body.innerHTML = '';
        const frame = document.createElement('iframe');
        frame.setAttribute('sandbox', 'allow-scripts');
        frame.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;border:0';
        frame.srcdoc = source;
        document.body.append(frame);
      }, html);
      const inside = boxed.page.frameLocator('iframe');
      await inside.getByRole('button', { name: /^Draft / }).click();
      if (clips) {
        await inside.getByRole('button', { name: /^Grab it/ }).click();
        await inside.getByText('Yours for $1').waitFor();
      } else await inside.getByRole('button', { name: /^Pick .* for \$/ }).first().waitFor();
      check(true, 'artist mode preview: plays inside a locked-down frame');
      await finish(boxed, 'artist mode preview in a frame');
    })] : []),
    step('bidding war menu', async () => {
      const p = await phone({ motion: 'no-preference' });
      const { page } = p;
      const menu = page.getByRole('navigation', { name: 'More games' });
      const back = page.getByRole('link', { name: /Outsell|First Week/ }).first();
      const title = page.getByRole('heading', { name: /Who can you/ });
      await open(page, `${origin}/`);
      await menu.getByRole('link', { name: 'Artist draft' }).click();
      await page.getByRole('heading', { name: /One artist/ }).waitFor();
      await shot(page, 'bid-menu-artist');
      await back.click();
      await title.waitFor();
      await menu.getByRole('link', { name: 'Daily artist' }).click();
      await page.getByRole('button', { name: /^Pick .* for \$/ }).first().waitFor();
      await shot(page, 'bid-menu-daily');
      await page.getByRole('button', { name: /^Home/ }).click();
      await back.click();
      await title.waitFor();
      await menu.getByRole('link', { name: 'Pass the phone' }).click();
      await page.getByPlaceholder('Player 1').waitFor();
      await shot(page, 'bid-menu-party');
      await page.goBack();
      await title.waitFor();
      await menu.getByRole('link', { name: 'Album draft' }).click();
      await page.getByRole('heading', { name: /See how it sells/ }).waitFor();
      await shot(page, 'bid-menu-album');
      await back.click();
      await title.waitFor();
      check(true, 'bidding war menu: every game opens and leads back');
      await finish(p, 'bidding war menu');
    }),
    step('daily', async () => {
      const p = await phone({ motion: 'no-preference' });
      const { page } = p;
      await open(page, `${origin}/`);
      const tile = page.getByRole('button', { name: /^Daily #\d+/ });
      await tile.click();
      await drop(page).click();
      await playMatch(page, 'daily');
      const songs = clips
        ? await page.getByRole('button', { name: /^Play ./ }).evaluateAll((list) => list.map((button) => button.getAttribute('aria-label')?.slice(5)).filter(Boolean))
        : await page.getByRole('link', { name: /^Hear .* on Apple Music$/ }).evaluateAll((list) => list.map((link) => link.getAttribute('aria-label').slice(5, -15)));
      await page.getByRole('button', { name: /^Share daily #/ }).click();
      await page.getByText('Copied').waitFor();
      const text = await page.evaluate(() => window.__copied ?? '');
      check(/^Outsell #\d+ · .+\n.+ vs .+\n/.test(text) && songs.length > 0 && songs.every((title) => !text.includes(title)), `daily: the result names no songs\n${text}`);
      await page.getByRole('button', { name: 'Change artist' }).click();
      await tile.getByText(/You did/).waitFor();
      await shot(page, 'daily-done');
      await finish(p, 'daily');
    }),
    step('old and new addresses', async () => {
      const p = await phone();
      const { page } = p;
      await page.goto(`${origin}/?seed=QA-OLD&mode=draft&diff=standard&era=all&beat=300000&by=Leo`);
      await page.getByText(/Beat Leo/).first().waitFor();
      check(new URL(page.url()).pathname.endsWith('/album/'), 'addresses: a challenge sent before the move still opens the album draft');
      await open(page, `${origin}/bid/`);
      await page.goto(`${origin}/outsell/sza/`);
      await page.getByRole('heading', { name: 'Can you outsell SZA?' }).waitFor();
      await shot(page, 'outsell-artist');
      await page.getByRole('button', { name: 'Pick another artist' }).click();
      await page.getByRole('heading', { name: /Who can you/ }).waitFor();
      check(true, 'addresses: the first Outsell address and the artist pages open');
      await finish(p, 'addresses');
    }),
    step('bidding war with four friends', async () => {
      const p = await phone({ width: 360, height: 640 });
      await open(p.page, `${origin}/`);
      await p.page.getByRole('button', { name: /Friends/ }).click();
      await p.page.getByRole('button', { name: '+ Player' }).click();
      await p.page.getByRole('button', { name: '+ Player' }).click();
      for (const [index, name] of ['Maya', 'Dev', 'Sam', 'Jo'].entries()) await p.page.getByPlaceholder(`Player ${index + 1}`).fill(name);
      await shot(p.page, 'bid-friends-setup', true);
      await pick(p.page, 'Beyonc');
      await drop(p.page).click();
      await playMatch(p.page, 'bid-friends', { friends: 4 });
      await finish(p, 'bidding war with friends');
    }),
    step('bidding war is kept through a reload and Back', async () => {
      const p = await phone({ motion: 'no-preference' });
      const { page } = p;
      await open(page, `${origin}/`);
      await pick(page);
      await drop(page).click();
      // One sale with the speaker tapped all the way through: the clock must still run out.
      await bidOn(page).and(page.locator(':enabled')).waitFor();
      const began = Date.now();
      await page.getByRole('button', { name: 'Skip', exact: true }).click();
      while (!(await next(page).count()) && Date.now() - began < 9000) {
        await page.getByRole('button', { name: /^Turn sound/ }).click({ timeout: 500 }).catch(() => {});
        await page.waitForTimeout(200);
      }
      check(Date.now() - began < 5000, `bidding war: tapping the speaker doesn't stop the clock (${Date.now() - began} ms)`);
      await next(page).click();
      await bidOn(page).first().waitFor();
      const money = () => page.getByRole('list', { name: 'Money and albums' }).innerText();
      const before = await money();
      await page.reload();
      await page.getByRole('button', { name: /Continue .* 1 of 12/ }).waitFor();
      await shot(page, 'bid-continue');
      await page.getByRole('button', { name: /Continue/ }).click();
      await bidOn(page).first().waitFor();
      check((await money()) === before, 'bidding war: a reload keeps the money and the albums');
      await page.goBack();
      await page.getByRole('button', { name: /Continue/ }).click();
      await bidOn(page).first().waitFor();
      check((await money()) === before, 'bidding war: Back keeps the match');
      await finish(p, 'bidding war kept');
    }),
    ...(preview
      ? [step('bidding war preview file', async () => {
          const p = await phone();
          await open(p.page, `${origin}/bid-preview/`);
          await pick(p.page);
          await drop(p.page).click();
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
          await inside.getByRole('button', { name: /Drake/ }).click();
          await inside.getByRole('button', { name: 'Drop the first song' }).click();
          await inside.getByRole('button', { name: 'Next song' }).waitFor({ timeout: 40000 });
          check(true, 'bidding war preview: plays inside a locked-down frame');
          await finish(boxed, 'bidding war preview in a frame');
        })]
      : []),
  ]);
}
