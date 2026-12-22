# TrackDraft automated QA coverage

This coverage targets the original QA gaps without changing application code, CI, or package scripts.

## Commands

```sh
npm test
npm run lint
bash scripts/build-static.sh && npm run test:e2e
```

`test:e2e` plays the static build in phone-sized Chrome; see `scripts/phone-play-steps.mjs`.

## Coverage map

| Gap | Automated assertion |
| --- | --- |
| Full mode flows | Draft 7, EP 7, and Album 14 advance through every rendered lock action, preserve candidate counts, reach review, and render the seven-category scorecard. Unit coverage also exercises all configured 6/7/12/13/14-track templates. |
| Token policy | Standard candidate counts are checked in every mode; Hardcore browser flow verifies classified targets and exactly one remaining reroll token. Seeded rerolls are reproducible but distinct. |
| Provider degradation | Expired OAuth payloads are recognized as expired, live cookies supply tokens, 401/403/429/503/network failures map to explicit recovery states, and missing credentials remain `not-configured`. |
| AI fallback | The critic endpoint returns a deterministic-source result with three reviews and all seven transparent categories when no Gemini key is configured. |
| Challenge/share | Challenge seeds and era sequences remain deterministic across rounds; URL shares round-trip opponent context; malformed challenge/share requests return validation errors; guest share persistence is non-fatal. |
| Keyboard/accessibility/mobile | Modal role and `aria-modal`, focus-trap wrap, Escape restoration, progressbar values, input labels, 390×844 viewport, and horizontal-overflow checks run against the rendered app. |

## Deliberate boundary

Unit tests use Node's built-in test runner, matching the repository's existing scripts.
