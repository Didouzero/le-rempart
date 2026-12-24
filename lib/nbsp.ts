/** « 800 000 », « 19 700 € », « 40 % » : espaces insécables, pour qu'un nombre ne soit jamais coupé en fin de ligne. */
export function keepNumbers(text: string): string {
  return text
    .replace(/(?<![\d,.])\d{1,3}(?: \d{3})+(?!\d)/g, (n) => n.replace(/ /g, "\u00a0"))
    .replace(/(\d) (?=[€%])/g, "$1\u00a0");
}
