/** The steps phone-play.mjs runs: every way to play, start to finish, on phone-sized screens. */
export default async function steps({ origin, phone, shot, step, check, pickCards }) {
  const SAVE = 'album-architect-draft-v1';
  const copied = (page) => page.evaluate(() => window.__copied ?? '');
  const linkIn = (text) => (text.match(/https?:\/\/\S+/) ?? [''])[0].replace(/^https?:\/\/[^/]+(\/album-architect)?/, origin);
  /** The main game's save, once its batched write has landed. */
  const saved = async (page) => { await page.waitForTimeout(600); return page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? '{}').state, SAVE); };
  const pick = (page) => page.getByRole('article').getByRole('button', { name: /^Pick / }).and(page.locator(':enabled'));
  const done = async ({ context, errors }, name) => { check(errors.length === 0, `${name}: no page errors ${errors.join(' | ')}`); await context.close(); };
  /** The page is ready once its buttons answer, not only when they show. */
  const tapUntil = async (page, button, next) => {
    for (let i = 0; i < 40 && !(await next.count()); i += 1) { await button.click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(250); }
    await next.first().waitFor();
  };
  const finishMain = async (page, from, to, choose = () => 0) => {
    for (let round = from; round < to; round += 1) {
      await pick(page).first().waitFor();
      await pick(page).nth(Math.min(choose(round), (await pick(page).count()) - 1)).click();
      await page.waitForTimeout(450);
    }
  };
  const release = async (page) => {
    await page.getByRole('button', { name: /Release it/ }).click();
    await page.getByText(/units in week one/i).first().waitFor();
  };
  const draftArtist = async (page, from = 0, look = null) => {
    for (let round = from; round < 7; round += 1) {
      await pickCards(page).first().waitFor();
      await page.waitForTimeout(500);
      if (look) await look(round);
      await pickCards(page).first().click();
    }
  };
  const dropArtist = async (page) => {
    // With nobody drafted as lead single, the player picks one before the album can drop.
    const picked = page.getByRole('radio', { checked: true });
    if (!(await picked.count())) await page.getByRole('radio').first().check({ force: true });
    await page.getByRole('button', { name: 'Drop the album' }).click();
    await page.getByRole('button', { name: /Challenge a friend|Send my score back/ }).waitFor();
  };

  const all = [
    ['artist mode vs computer', async () => {
      const p = await phone(); const { page } = p;
      await page.goto(`${origin}/artist/`);
      const start = page.getByRole('button', { name: /^Draft / });
      await start.waitFor();
      await shot(page, 'artist-setup');
      await tapUntil(page, start, pickCards(page));
      await shot(page, 'artist-round-1');
      await pickCards(page).first().click();
      await page.waitForTimeout(700);
      await pickCards(page).first().waitFor();
      await shot(page, 'artist-round-2', true);
      const before = await pickCards(page).evaluateAll((cards) => cards.map((card) => card.getAttribute('aria-label')));
      await page.reload();
      await tapUntil(page, page.getByRole('button', { name: /Continue/ }), pickCards(page));
      const after = await pickCards(page).evaluateAll((cards) => cards.map((card) => card.getAttribute('aria-label')));
      check(JSON.stringify(before) === JSON.stringify(after), 'artist: a reload brings back the same hand');
      await page.goBack();
      await page.getByRole('button', { name: /Continue/ }).waitFor();
      await shot(page, 'artist-continue');
      await page.getByRole('button', { name: /Today's artist/ }).click();
      await page.getByRole('button', { name: 'Keep it' }).waitFor();
      await shot(page, 'artist-replace');
      await page.getByRole('button', { name: 'Keep it' }).click();
      await tapUntil(page, page.getByRole('button', { name: /Continue/ }), pickCards(page));
      await page.getByRole('button', { name: /^Wildcard: pick/ }).click();
      await page.getByPlaceholder('Search songs, albums, features').fill('a');
      await shot(page, 'artist-wildcard');
      await page.getByRole('button', { name: /^Wildcard: pick/ }).click();
      await draftArtist(page, 1);
      await page.getByRole('button', { name: 'Drop the album' }).waitFor();
      await shot(page, 'artist-lead');
      await dropArtist(page);
      await page.waitForTimeout(2500);
      await shot(page, 'artist-results', true);
      await page.getByRole('button', { name: 'Challenge a friend' }).click();
      await page.getByText('Copied').first().waitFor();
      const link = linkIn(await copied(page));
      check(link.includes('/artist/'), `artist: the challenge text has a link (${link.slice(0, 60)})`);
      await done(p, 'artist mode');

      const friend = await phone();
      await friend.page.goto(link);
      await tapUntil(friend.page, friend.page.getByRole('button', { name: 'Start the draft' }), pickCards(friend.page));
      await draftArtist(friend.page);
      await friend.page.getByRole('button', { name: 'Drop the album' }).waitFor();
      await dropArtist(friend.page);
      await friend.page.waitForTimeout(2000);
      await shot(friend.page, 'artist-challenge-results');
      await done(friend, 'artist challenge');
    }],
    ['pass the phone', async () => {
      const p = await phone({ width: 360, height: 740 }); const { page } = p;
      await page.goto(`${origin}/artist/`);
      const party = page.getByRole('button', { name: /Pass the phone/ });
      await tapUntil(page, party, page.getByPlaceholder('Player 1'));
      await page.getByPlaceholder('Player 1').fill('Maya');
      await page.getByPlaceholder('Player 2').fill('Dev');
      await shot(page, 'party-setup', true);
      await page.getByRole('button', { name: /^Draft / }).click();
      for (let turn = 0; turn < 14; turn += 1) {
        const ready = page.getByRole('button', { name: /show my hand/ });
        await ready.or(pickCards(page).first()).first().waitFor();
        if (turn === 1) await shot(page, 'party-handoff');
        if (await ready.count()) await ready.click();
        await pickCards(page).first().waitFor();
        await page.waitForTimeout(500);
        if (turn === 2) await shot(page, 'party-hand');
        await pickCards(page).first().click();
        await page.waitForTimeout(350);
      }
      const flip = page.getByRole('button', { name: /Flip$/ });
      await flip.first().waitFor();
      while (await flip.count()) { await flip.first().click(); await page.waitForTimeout(150); }
      await shot(page, 'party-drop');
      await page.getByRole('button', { name: 'Drop the albums' }).click();
      await page.getByRole('button', { name: 'Share the results' }).waitFor();
      await page.waitForTimeout(2500);
      await shot(page, 'party-results', true);
      await page.getByRole('button', { name: 'Share the results' }).click();
      await page.getByText('Copied').first().waitFor();
      check(/Maya|Dev/.test(await copied(page)), 'party: the shared text names the players');
      await done(p, 'pass the phone');
    }],
    ['daily artist and bad links', async () => {
      const p = await phone(); const { page } = p;
      await page.goto(`${origin}/artist/?c=not-a-real-challenge`);
      await page.getByRole('button', { name: /^Draft / }).waitFor();
      await tapUntil(page, page.getByRole('button', { name: /Today's artist/ }), pickCards(page));
      await draftArtist(page);
      await page.getByRole('button', { name: 'Drop the album' }).waitFor();
      await dropArtist(page);
      await done(p, 'daily artist');
    }],
    ['main game', async () => {
      const p = await phone(); const { page } = p;
      await page.goto(`${origin}/album/`);
      const start = page.getByRole('button', { name: /^Draft an? .*album/ }).first();
      await start.waitFor();
      await shot(page, 'main-home');
      await shot(page, 'main-home-full', true);
      await tapUntil(page, start, pick(page));
      await shot(page, 'main-round-1');
      const cards = await page.getByRole('article').evaluateAll((list) => list.map((card) => card.getBoundingClientRect().bottom));
      const menuTop = await page.getByRole('navigation', { name: 'Mobile Navigation Dock' }).evaluate((nav) => nav.getBoundingClientRect().top);
      check(cards.length === 5 && Math.max(...cards) <= menuTop, `main: all five songs fit above the menu (${Math.round(Math.max(...cards))}px of ${Math.round(menuTop)})`);
      // A fast double tap is one pick, not two.
      const first = await pick(page).first().boundingBox();
      await page.touchscreen.tap(first.x + 20, first.y + 20);
      await page.touchscreen.tap(first.x + 20, first.y + 20);
      check((await saved(page)).currentRoundIndex === 1, 'main: a double tap picks once');
      await shot(page, 'main-round-2');
      const pool = (await saved(page)).candidateHistory.at(-1).pools.at(-1).map((song) => song.id);
      await page.reload();
      await pick(page).first().waitFor();
      check(JSON.stringify(pool) === JSON.stringify((await saved(page)).candidateHistory.at(-1).pools.at(-1).map((song) => song.id)), 'main: a reload keeps the same songs');
      await page.getByRole('button', { name: 'First Week home' }).click();
      const go = page.getByRole('button', { name: /Continue your album/ });
      await go.waitFor();
      await shot(page, 'main-continue');
      await page.getByRole('button', { name: /^Draft an? .*album/ }).first().click();
      await page.getByRole('button', { name: 'Keep my album' }).click();
      await go.click();
      await pick(page).first().waitFor();
      await page.getByRole('button', { name: /^New songs\. / }).click();
      await page.waitForTimeout(400);
      const swapped = (await saved(page)).candidateHistory.at(-1).pools.at(-1).map((song) => song.id);
      check(swapped.every((id) => !pool.includes(id)), 'main: New songs deals five different songs');
      await page.getByRole('button', { name: /^Surprise song/ }).click();
      await page.getByRole('button', { name: 'Pick it' }).waitFor();
      await shot(page, 'main-surprise');
      await page.getByRole('button', { name: 'Pick it' }).click();
      await page.waitForTimeout(500);
      check((await saved(page)).currentRoundIndex === 2, 'main: the surprise song can be picked');
      check(await page.getByRole('button', { name: /^Surprise song/ }).count() === 0, 'main: one surprise per album');
      await page.getByRole('button', { name: 'Undo' }).click();
      await page.waitForTimeout(400);
      check((await saved(page)).currentRoundIndex === 1, 'main: undo goes back one round');
      await finishMain(page, 1, 7);
      await page.getByRole('button', { name: /Release it/ }).waitFor();
      await shot(page, 'main-ready');
      await page.getByRole('button', { name: 'Change the order' }).click();
      await page.getByRole('button', { name: /^Move .* down$/ }).first().click();
      await shot(page, 'main-tracklist');
      await page.getByRole('button', { name: 'Done' }).click();
      await release(page);
      await page.waitForTimeout(2500);
      await shot(page, 'main-results', true);
      const albums = (await saved(page)).draftedTracks.map((track) => track.song.id);
      check(new Set(albums).size === 7, 'main: seven different songs');
      await page.getByRole('button', { name: /Challenge/ }).first().click();
      await page.getByRole('button', { name: 'Copy text' }).waitFor();
      await shot(page, 'main-challenge');
      await page.getByRole('button', { name: 'Copy text' }).click();
      await page.getByText('Copied').first().waitFor();
      const link = linkIn(await copied(page));
      const firstPool = (await saved(page)).candidateHistory[0].pools[0].map((song) => song.id);
      await done(p, 'main game');

      const friend = await phone();
      await friend.page.goto(`${origin}/album/`);
      await tapUntil(friend.page, friend.page.getByRole('button', { name: /^Draft an? .*album/ }).first(), pick(friend.page));
      await finishMain(friend.page, 0, 2);
      await saved(friend.page);
      await friend.page.goto(link);
      await friend.page.getByRole('button', { name: 'Play the challenge' }).waitFor();
      await shot(friend.page, 'main-challenge-prompt');
      check((await saved(friend.page)).currentRoundIndex === 2, 'challenge link: a draft in progress is kept until they choose');
      await friend.page.getByRole('button', { name: 'Play the challenge' }).click();
      await friend.page.getByText(/^Beat /).first().waitFor();
      check(JSON.stringify(firstPool) === JSON.stringify((await saved(friend.page)).candidateHistory[0].pools[0].map((song) => song.id)), 'challenge link: the friend gets the same songs');
      await finishMain(friend.page, 0, 7, (round) => round % 5);
      await release(friend.page);
      await friend.page.waitForTimeout(1500);
      await shot(friend.page, 'main-challenge-results');
      await done(friend, 'main challenge');
    }],
    ['every format, small phone', async () => {
      const p = await phone({ width: 360, height: 740 }); const { page } = p;
      const played = { ep: ['genre-country', 7], album: ['genre-edm', 14], budget: ['era-90s', 5] };
      for (const [mode, [theme, count]] of Object.entries(played)) {
        await page.goto(`${origin}/album/?seed=QA-${mode.toUpperCase()}&mode=${mode}&diff=standard&era=all&theme=${theme}`);
        await pick(page).first().waitFor();
        await page.waitForTimeout(1200);
        await shot(page, `${mode}-${theme}`);
        await finishMain(page, 0, count, (round) => (round * 2) % 5);
        await release(page);
        const state = await saved(page);
        check(Number.isFinite(state.evaluationResult?.overallScore) && state.draftedTracks.length === count, `${mode}: finished with a score`);
        if (mode === 'budget') check(state.budgetRemaining >= 0, `budget: never overspent ($${state.budgetRemaining} left)`);
      }
      await done(p, 'every format');
    }],
    ['daily drop, menu and pages', async () => {
      const p = await phone(); const { page } = p;
      await page.goto(`${origin}/album/`);
      await tapUntil(page, page.getByRole('button', { name: /Play Today/ }), pick(page));
      await shot(page, 'daily-round-1');
      await finishMain(page, 0, 7);
      await release(page);
      check((await saved(page)).dailyStreak === 1, 'daily: the streak starts');
      await page.getByRole('button', { name: 'Open Menu' }).click();
      await shot(page, 'menu');
      await page.getByRole('button', { name: /How to Play/ }).click();
      await page.getByRole('heading', { name: 'How to play' }).waitFor();
      await shot(page, 'how-to-play', true);
      await page.getByRole('button', { name: 'Open Menu' }).click();
      await page.getByRole('button', { name: /Change format/ }).click();
      await page.getByRole('heading', { name: 'New album' }).waitFor();
      await shot(page, 'format');
      await page.getByRole('button', { name: /^\$15 Budget/ }).click();
      await page.getByRole('button', { name: 'Start', exact: true }).click();
      await pick(page).first().waitFor();
      await shot(page, 'format-budget');
      check((await saved(page)).gameMode === 'budget', 'format: the new album uses the chosen format');
      for (const where of ['privacy', 'terms', 'share', 'nowhere']) {
        await page.goto(`${origin}/${where}/`);
        await page.waitForTimeout(300);
        check((await page.locator('body').innerText()).trim().length > 40, `/${where}/ shows something`);
      }
      await done(p, 'daily drop and pages');
    }],
    ['damaged saves', async () => {
      const p = await phone(); const { page } = p;
      await page.goto(`${origin}/album/`);
      const saves = ['{"state":{"draftedTracks":null,"currentRoundIndex":3,"dailyStreak":4},"version":7}', '{"state":{"candidateHistory":[{"roundIndex":0,"pools":[[null]]}]},"version":7}', 'not json', '{"state":null,"version":7}', '{"state":{"evaluationResult":{"overallScore":9}},"version":1}'];
      for (const [at, value] of saves.entries()) {
        await page.evaluate(([key, text]) => { localStorage.setItem(key, text); localStorage.setItem('first-week-artist-draft-v1', text); }, [SAVE, value]);
        await page.goto(`${origin}/terms/`);
        await page.evaluate(([key, text]) => { localStorage.setItem(key, text); }, [SAVE, value]);
        await page.goto(`${origin}/album/`);
        await tapUntil(page, page.getByRole('button', { name: /^Draft an? .*album/ }).first(), pick(page));
        await page.goto(`${origin}/artist/`);
        await page.getByRole('button', { name: /^Draft / }).waitFor();
        check(true, `damaged save ${at + 1}: both games open`);
      }
      await done(p, 'damaged saves');
    }],
  ];
  // Each way to play has a browser profile of its own, so they can run side by side.
  const lanes = [[0], [1, 2], [3], [4], [5, 6]];
  await Promise.all(lanes.map(async (lane) => { for (const at of lane) await step(...all[at]); }));
}
