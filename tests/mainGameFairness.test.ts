import assert from 'node:assert/strict';
import test from 'node:test';
import { SONG_LIBRARY, songsInTheme, songsNearTheme } from '../src/data/songs.ts';
import { ALBUM_SLOTS, BUDGET_SLOTS, DRAFT_SLOTS, EP_SLOTS } from '../src/data/slots.ts';
import { budgetCap, getSongBudgetPrice, INITIAL_BUDGET } from '../src/lib/budgetEngine.ts';
import { generateCandidatePool } from '../src/lib/candidateSelector.ts';
import { generateEraSequence } from '../src/lib/eraSequence.ts';
import { CATEGORIES, categoryPool } from '../src/lib/firstWeek/categories.ts';
import { drawSurpriseSong } from '../src/lib/surpriseSong.ts';
import type { ChallengeTheme, DraftSlot, Song } from '../src/types/draft.ts';

function pool(slot: DraftSlot, era: Song['year'] | string, seed: string, picks: Song[], theme: ChallengeTheme, extra: { budgetRemaining?: number; avoidSongIds?: string[]; rerollIndex?: number } = {}) {
  return generateCandidatePool({
    slotId: slot.id, era: era as never, seed, rerollIndex: 0,
    draftedSongIds: picks.map((song) => song.id), draftedArtists: picks.map((song) => song.artist),
    recentlyShownSongIds: [], recentlyShownArtists: [], theme, ...extra,
  }, 5);
}

const themed = (theme: ChallengeTheme) => new Set((categoryPool(theme, SONG_LIBRARY) ?? songsInTheme(SONG_LIBRARY, theme)).map((song) => song.id));

test('a category only offers its own songs, never the same song twice', () => {
  for (const { id: theme } of CATEGORIES) {
    if (theme === 'standard') continue;
    const allowed = themed(theme);
    const near = new Set(songsNearTheme(SONG_LIBRARY, theme).map((song) => song.id));
    for (const slots of [DRAFT_SLOTS, EP_SLOTS, ALBUM_SLOTS]) {
      if (theme === 'era-90s' && slots === ALBUM_SLOTS) continue; // not offered: too few songs
      for (let game = 0; game < 6; game += 1) {
        const seed = `THEME-${game}`;
        const eras = generateEraSequence(slots, seed);
        const picks: Song[] = [];
        slots.forEach((slot, round) => {
          const offered = pool(slot, eras[round], seed, picks, theme);
          assert.equal(new Set(offered.map((song) => song.id)).size, 5, `${theme} round ${round + 1} has five songs`);
          const left = [...allowed].filter((id) => !picks.some((pick) => pick.id === id)).length;
          assert.ok(offered.filter((song) => allowed.has(song.id)).length >= Math.min(5, left), `${theme} round ${round + 1} shows its own songs before any others`);
          for (const song of offered) {
            assert.ok(!picks.some((pick) => pick.id === song.id), `${theme}: ${song.title} was already picked`);
            assert.ok(allowed.has(song.id) || (left < 5 && near.has(song.id)), `${theme}: ${song.title} (${song.year}) doesn't belong`);
          }
          picks.push(offered[game % 5]);
          // A rival takes one too.
          if (slots === DRAFT_SLOTS) picks.push(offered[(game + 1) % 5]);
        });
      }
    }
  }
});

test('a budget album can always be finished, whatever you buy', () => {
  for (const { id: theme } of CATEGORIES) {
    for (let game = 0; game < 40; game += 1) {
      const seed = `BUDGET-${game}`;
      const eras = generateEraSequence(BUDGET_SLOTS, seed);
      const picks: Song[] = [];
      let left = INITIAL_BUDGET;
      BUDGET_SLOTS.forEach((slot, round) => {
        const cap = budgetCap(left, BUDGET_SLOTS.length - round - 1);
        const offered = pool(slot, eras[round], seed, picks, theme, { budgetRemaining: cap });
        const payable = offered.filter((song) => getSongBudgetPrice(song) <= cap);
        assert.ok(payable.length >= 2, `${theme} ${seed} round ${round + 1}: ${payable.length} payable of ${offered.length} with $${left}`);
        assert.ok(offered.every((song) => !picks.some((pick) => pick.id === song.id)));
        // Always buy the dearest one allowed: the hardest way to play it.
        const pick = [...payable].sort((a, b) => getSongBudgetPrice(b) - getSongBudgetPrice(a))[0];
        left -= getSongBudgetPrice(pick);
        picks.push(pick);
      });
      assert.ok(left >= 0);
    }
  }
});

test('new songs really are new, and a friend sees the same ones', () => {
  for (let game = 0; game < 30; game += 1) {
    const seed = `REDEAL-${game}`;
    const eras = generateEraSequence(DRAFT_SLOTS, seed);
    const first = pool(DRAFT_SLOTS[1], eras[1], seed, [], 'standard');
    assert.deepEqual(first.map((song) => song.id), pool(DRAFT_SLOTS[1], eras[1], seed, [], 'standard').map((song) => song.id));
    const shown = first.map((song) => song.id);
    const again = pool(DRAFT_SLOTS[1], eras[1], seed, [], 'standard', { rerollIndex: 1, avoidSongIds: shown });
    assert.equal(again.length, 5);
    assert.ok(again.every((song) => !shown.includes(song.id)), `${seed} repeats a song`);
  }
});

test('the surprise song fits the category and the money, and is never already taken', () => {
  for (const { id: theme } of CATEGORIES) {
    const allowed = theme === 'standard' ? null : themed(theme);
    for (let game = 0; game < 20; game += 1) {
      const taken = SONG_LIBRARY.slice(game, game + 20).map((song) => song.id);
      const ask = { slotId: DRAFT_SLOTS[game % 7].id, theme, seed: `S-${game}`, takenSongIds: taken, draftedArtists: [] };
      const song = drawSurpriseSong(ask);
      assert.ok(song);
      assert.ok(!taken.includes(song.id));
      assert.ok(!allowed || allowed.has(song.id), `${theme}: ${song.title}`);
      assert.equal(drawSurpriseSong(ask)?.id, song.id);
      const cheap = drawSurpriseSong({ ...ask, maxPrice: 1 });
      assert.ok(cheap && getSongBudgetPrice(cheap) <= 1, 'there is always a surprise the player can pay for');
    }
  }
});

test('budget games don\'t all end on the same bargain, and no song is in nearly every game', () => {
  const last = new Map<string, number>();
  const games = 60;
  for (let game = 0; game < games; game += 1) {
    const seed = `BARGAIN-${game}`;
    const eras = generateEraSequence(BUDGET_SLOTS, seed);
    const picks: Song[] = [];
    let left = INITIAL_BUDGET;
    BUDGET_SLOTS.forEach((slot, round) => {
      const cap = budgetCap(left, BUDGET_SLOTS.length - round - 1);
      const payable = pool(slot, eras[round], seed, picks, 'standard', { budgetRemaining: cap }).filter((song) => getSongBudgetPrice(song) <= cap);
      if (round === BUDGET_SLOTS.length - 1) for (const song of payable) last.set(song.id, (last.get(song.id) ?? 0) + 1);
      const pick = [...payable].sort((a, b) => getSongBudgetPrice(b) - getSongBudgetPrice(a))[0];
      left -= getSongBudgetPrice(pick);
      picks.push(pick);
    });
  }
  assert.ok(Math.max(...last.values()) <= games * 0.6, `one song closes ${Math.max(...last.values())} of ${games} games`);
  DRAFT_SLOTS.forEach((slot, round) => {
    const shown = new Map<string, number>();
    for (let game = 0; game < games; game += 1) {
      const seed = `VARIETY-${game}`;
      for (const song of pool(slot, generateEraSequence(DRAFT_SLOTS, seed)[round], seed, [], 'standard')) shown.set(song.id, (shown.get(song.id) ?? 0) + 1);
    }
    const most = Math.max(...shown.values());
    assert.ok(most <= games * 0.75, `${slot.name}: one song is offered in ${most} of ${games} games`);
  });
});
