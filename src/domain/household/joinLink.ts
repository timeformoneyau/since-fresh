/**
 * The link and message that invite someone to a household. Pure.
 *
 * The link (since://join?code=…) opens the Join screen with the code filled
 * in; joining still takes a tap there. Many messaging apps don't make a
 * since:// link tappable, so the message also carries the code, and the Join
 * screen takes the whole message pasted in.
 */

/** As the server makes them: no I, L, O, 0 or 1. */
const CHAR = '[A-HJKMNP-Z2-9]';

export const joinLink = (code: string): string => `since://join?code=${code}`;

export function joinMessage(code: string): string {
  return `Join my household on Since.\n\nOpen this link on your phone:\n${joinLink(code)}\n\n` +
    `Or, in Since, go to Account, then Join a household, and enter ${code} (or paste this whole message).`;
}

/** The code in a since://join link, or null for any other link. */
export function codeFromLink(url: string | null): string | null {
  if (!url || !/^since(?:-preview)?:\/\/\/?join\b/i.test(url)) return null;
  return codeIn(url);
}

/** What the code box should hold after typing or pasting `text`. */
export function codeFromInput(text: string): string {
  return (text.length > 9 ? codeIn(text) ?? text.trim().slice(0, 9) : text).toUpperCase();
}

function codeIn(text: string): string | null {
  const m = new RegExp(`code=(${CHAR}{4})-?(${CHAR}{4})(?!\\w)`, 'i').exec(text) ??
    new RegExp(`(?<!\\w)(${CHAR}{4})-(${CHAR}{4})(?!\\w)`, 'i').exec(text);
  return m ? `${m[1]}-${m[2]}`.toUpperCase() : null;
}
