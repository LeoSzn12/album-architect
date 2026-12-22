/** The steps phone-play.mjs runs: both games, start to finish. */
export default async function steps({ origin, phone, shot, step, check, pickCards }) {
  await step('artist mode vs computer', async () => {
    const { page, context, errors, lookups } = await phone();
    await page.goto(`${origin}/artist/`);
    await page.getByRole('button', { name: /^Draft / }).waitFor();
    await shot(page, 'artist-setup');
    await shot(page, 'artist-setup-full', true);
    await page.getByRole('button', { name: /^Draft / }).click();
    for (let round = 0; round < 7; round += 1) {
      await pickCards(page).first().waitFor();
      await page.waitForTimeout(800);
      if (round < 2) await shot(page, `artist-round-${round + 1}`);
      if (round === 1) await shot(page, 'artist-round-2-full', true);
      await pickCards(page).first().click();
    }
    await page.getByRole('button', { name: 'Drop the album' }).waitFor();
    await shot(page, 'artist-lead');
    await page.getByRole('button', { name: 'Drop the album' }).click();
    await page.getByRole('button', { name: 'Challenge a friend' }).waitFor();
    await page.waitForTimeout(500);
    await shot(page, 'artist-results');
    await shot(page, 'artist-results-full', true);
    console.log('lookups', JSON.stringify(lookups));
    check(errors.length === 0, `artist mode: no page errors ${errors.join(' | ')}`);
    await context.close();
  });
  await step('main game', async () => {
    const { page, context, errors } = await phone();
    await page.goto(`${origin}/`);
    const start = page.getByRole('button', { name: /^Draft an? .*album/ }).first();
    await start.waitFor();
    await shot(page, 'main-home');
    await shot(page, 'main-home-full', true);
    const pick = page.getByRole('button', { name: 'Pick', exact: true });
    for (let i = 0; i < 40 && !(await pick.count()); i += 1) { await start.click({ timeout: 1500 }).catch(() => {}); await page.waitForTimeout(250); }
    for (let round = 0; round < 7; round += 1) {
      await pick.first().waitFor();
      if (round < 2) { await shot(page, `main-round-${round + 1}`); await shot(page, `main-round-${round + 1}-full`, true); }
      await pick.first().click();
      await page.waitForTimeout(700);
    }
    await shot(page, 'main-ready');
    await page.getByRole('button', { name: /Release it/ }).first().click();
    await page.getByText(/units in week one/i).first().waitFor();
    await page.waitForTimeout(2500);
    await shot(page, 'main-results');
    await shot(page, 'main-results-full', true);
    check(errors.length === 0, `main game: no page errors ${errors.join(' | ')}`);
    await context.close();
  });
}
