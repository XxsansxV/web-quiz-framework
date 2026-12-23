/** checks if candidate and secret are equal after normalizing them via NFC.
 *  doesn't fold cases or trim any whitespace, empty secrets fail closed.
 *  This is not timing resistant.
 */
export function verifyQuizPassword(candidate: string, secret: string): boolean {
  if (secret === "") return false;
  return candidate.normalize("NFC") === secret.normalize("NFC");
}
