/** Espace fine / espace avant : ; ! ? (français). Pas avant , . */
export function fixFrenchPunctuation(text: string): string {
  return text
    .replace(/(\S):/g, "$1 :")
    .replace(/(\S);/g, "$1 ;")
    .replace(/(\S)([!?])/g, "$1 $2")
    .replace(/([:;!?])(\S)/g, "$1 $2")
    .replace(/ +([,.])/g, "$1")
    .replace(/ : {2,}/g, " : ")
    .replace(/ {2,}/g, " ")
    .replace(/ *\n {2,}/g, "\n")
    .trim();
}
