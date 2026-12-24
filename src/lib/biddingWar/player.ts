/** Small things kept on this device: your name, shared by all three games, and whether you know Outsell's rules yet. */
const NAME = 'first-week-name-v1';
const NAME_MAX = 24;
const PLAYED = 'first-week-bid-played-v1';

const read = (key: string) => {
  try {
    return localStorage.getItem(key) ?? '';
  } catch {
    return '';
  }
};
const write = (key: string, value: string) => {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Private mode or full storage: it's asked again next time.
  }
};

/** The album draft's save, where the name used to live, and the name it starts with. */
const OLD_SAVE = 'album-architect-draft-v1';
const UNNAMED = 'Executive Architect';

export function loadName(): string {
  const own = read(NAME);
  if (own) return own.slice(0, NAME_MAX);
  try {
    const old = JSON.parse(read(OLD_SAVE) || 'null')?.state?.playerAlias;
    return typeof old === 'string' && old !== UNNAMED ? old.slice(0, NAME_MAX) : '';
  } catch {
    return '';
  }
}
export const saveName = (name: string) => write(NAME, name.trim().slice(0, NAME_MAX));
/** True once a match has been finished here. */
export const knowsRules = () => read(PLAYED) === '1';
export const learnedRules = () => write(PLAYED, '1');
