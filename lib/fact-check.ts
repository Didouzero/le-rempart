/** Comptes rendus officiels : le « n° 40 » y ressort souvent en « n o 40 ». */
export function fixOcrNumero(text: string): string {
  return text.replace(/\bn\s+o\s+(?=\d)/gi, "n° ");
}
