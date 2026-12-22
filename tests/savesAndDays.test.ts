import assert from 'node:assert/strict';
import test from 'node:test';
import { SONG_LIBRARY } from '../src/data/songs.ts';
import { DRAFT_SLOTS } from '../src/data/slots.ts';
import { parseChallengeInvite } from '../src/lib/challengeInvite.ts';
import { calculateDailyStreak, currentStreak, dailySeedDate, getDailySeed, getDailyTheme } from '../src/lib/dailyDrop.ts';
import { repairSave } from '../src/lib/saveRepair.ts';

const track = (at: number) => ({ song: SONG_LIBRARY[at], slot: DRAFT_SLOTS[at], roundDrafted: at + 1, isWildcard: false });
const save = () => ({
  gameMode: 'draft', difficulty: 'standard', currentRoundIndex: 2, draftedTracks: [track(0), track(1)], opponentDraftedTracks: [track(2)],
  candidateHistory: [{ roundIndex: 0, slotId: 'x', assignedEra: 'all', pools: [[SONG_LIBRARY[0]]] }], eraSequence: ['all'],
  evaluationResult: null, monopolyReport: {}, energyMetrics: {}, budgetRemaining: 15, releaseSeed: 'A', dailyStreak: 4, playerAlias: 'Sam', pastDrafts: [{ id: '1' }],
});

test('a healthy save comes back whole', () => {
  assert.deepEqual(repairSave(save()), save());
});

test('a damaged save costs the draft at most, never the streak or history', () => {
  const broken: Record<string, unknown>[] = [
    { ...save(), draftedTracks: null },
    { ...save(), draftedTracks: [{ song: null }] },
    { ...save(), currentRoundIndex: 5 },
    { ...save(), currentRoundIndex: 'two' },
    { ...save(), candidateHistory: [{ roundIndex: 0, pools: [[null]] }] },
    { ...save(), evaluationResult: { overallScore: 9 } },
    { ...save(), gameMode: 'banana' },
  ];
  for (const value of broken) {
    const fixed = repairSave(value);
    assert.equal(fixed.draftedTracks, undefined);
    assert.equal(fixed.currentRoundIndex, undefined);
    assert.equal(fixed.dailyStreak, 4);
    assert.equal(fixed.playerAlias, 'Sam');
    assert.deepEqual(fixed.pastDrafts, [{ id: '1' }]);
  }
  for (const junk of [null, undefined, 'x', 3, []]) assert.deepEqual(repairSave(junk), {});
  assert.equal('hacked' in repairSave({ ...save(), hacked: 1 }), false);
});

test('the daily drop follows the player\'s own calendar day', () => {
  const lateEvening = new Date(2026, 11, 22, 23, 30);
  const nextMorning = new Date(2026, 11, 23, 0, 30);
  assert.equal(getDailySeed(lateEvening), 'DAILY-2026-12-22');
  assert.equal(getDailySeed(nextMorning), 'DAILY-2026-12-23');
  assert.equal(dailySeedDate('DAILY-2026-12-22')?.getDate(), 22);
  assert.equal(dailySeedDate('NEON-1'), null);
  // A bare daily code plays the category of its own day, in every time zone.
  assert.equal(parseChallengeInvite('?seed=DAILY-2026-12-22')?.theme, getDailyTheme(lateEvening).theme);
});

test('the streak shown ends after a missed day', () => {
  const today = new Date(2026, 0, 1, 9);
  assert.equal(currentStreak('DAILY-2026-01-01', 5, today), 5);
  assert.equal(currentStreak('DAILY-2025-12-31', 5, today), 5);
  assert.equal(currentStreak('DAILY-2025-12-30', 5, today), 0);
  assert.equal(currentStreak(null, 0, today), 0);
  // Saves from before the switch to local days can be a day ahead.
  assert.equal(currentStreak('DAILY-2026-01-02', 5, today), 5);
});

test("a friend's older daily link never resets the streak", () => {
  assert.equal(calculateDailyStreak('DAILY-2026-12-22', 7, 'DAILY-2026-12-21').newStreak, 7);
  assert.equal(calculateDailyStreak('DAILY-2026-12-22', 7, 'DAILY-2026-12-23').newStreak, 8);
  assert.equal(calculateDailyStreak('DAILY-2026-12-20', 7, 'DAILY-2026-12-22').newStreak, 1);
});
