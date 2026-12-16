/** "1 day", "3 days": enough for English and German. */
export const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Slovak and Czech have three forms: 1 karta, 2 to 4 karty, 5 and more (and 0) kariet. */
export const slavic = (n: number, one: string, few: string, many: string) =>
  `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;
