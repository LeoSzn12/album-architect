/** Small things Outsell remembers on this device: your name, and whether you know the rules yet. */
const NAME = 'first-week-name-v1';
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

export const loadName = () => read(NAME).slice(0, 16);
export const saveName = (name: string) => write(NAME, name.trim().slice(0, 16));
/** True once a match has been finished here. */
export const knowsRules = () => read(PLAYED) === '1';
export const learnedRules = () => write(PLAYED, '1');
