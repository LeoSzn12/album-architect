/** The published game has no server behind it, so anything that needs one is left out. */
export const IS_STATIC_SITE = process.env.NEXT_PUBLIC_STATIC_SITE === '1';
