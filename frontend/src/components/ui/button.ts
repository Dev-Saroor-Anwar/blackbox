const BASE =
  "inline-flex min-h-11 cursor-pointer items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors disabled:cursor-default disabled:opacity-60";

/** Classes for buttons and for links that look like buttons. */
export const button = {
  primary: `${BASE} bg-brand text-white hover:bg-brand-dark`,
  secondary: `${BASE} border border-grid bg-sheet hover:bg-paper`,
};
