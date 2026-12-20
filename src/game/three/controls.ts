// Small brass and enamel signs for the seven tablet shortcuts. These load
// with the opening scene, before the first frame of the inventory atlas.
import './controls.css';

const enamel = (drawing: string) =>
  'data:image/svg+xml,' +
  encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="72" height="72">
    <defs>
      <linearGradient id="gold" x2=".28" y2="1">
        <stop stop-color="#fffade"/><stop stop-color="#ffcf60" offset=".5"/><stop stop-color="#cf7624" offset="1"/>
      </linearGradient>
      <linearGradient id="red" x2="0" y2="1">
        <stop stop-color="#ee6858"/><stop stop-color="#982737" offset=".81"/><stop stop-color="#69172c" offset="1"/>
      </linearGradient>
    </defs>
    <g stroke="#fff1bc" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="url(#gold)">${drawing}</g>
  </svg>`);

const wish = '<path d="M24 3 30 16 44 18 34 28 36 43 24 36 12 43 14 28 4 18 18 16Z"/>';

export const shortcuts: Record<string, string> = {
  KeyE: enamel(`
    <path d="M16 14V9Q16 5 20 5H28Q32 5 32 9V14" fill="none" stroke-width="3.3"/>
    <rect x="5" y="12" width="38" height="30" rx="7" fill="#923e22"/>
    <path fill="#d57630" d="M6 13Q24 8 42 13L43 23Q24 33 5 23Z"/>
    <path d="M11 13V40M37 13V40" stroke="#582319" opacity=".56" stroke-width="3"/>
    <rect x="20" y="22" width="8" height="11" rx="2"/>
    <circle fill="#462818" stroke="none" cx="24" cy="28" r="1.5"/>`),
  KeyQ: enamel(
    wish +
      `
    <path d="M24 24V3L30 16ZM24 24 44 18 34 28ZM24 24 36 43 24 36ZM24 24 14 28 12 43Z" fill="#b46218" opacity=".6" stroke="none"/>
    <path d="M24 9 26 22 38 24 26 26 24 37 22 26 10 24 22 22Z" fill="#fffbd3" stroke="none"/>`,
  ),
  KeyK: enamel(`
    <path fill="#fff1cf" d="M12 7H39V42H12Q6 42 6 37V12Q6 7 12 7Z"/>
    <path fill="url(#red)" d="M12 5H39V35H12Q7 35 6 39V11Q6 5 12 5Z"/>
    <path d="M13 6V34M15 38H39" stroke="#cf872f"/>
    <path d="M26 37V45L30 42 34 45V37" fill="#bd2437" stroke="#782433" stroke-width="1.4"/>
    <g transform="translate(15 9) scale(.45)">${wish}</g>`),
  KeyM: enamel(`
    <path d="M4 10 18 5 30 10 44 5V37L30 42 18 37 4 42Z" fill="#ffdb89"/>
    <path d="M18 5 30 10V42L18 37Z" fill="#dd9a4b"/>
    <path d="M6 13 Q16 7 20 20T42 31" stroke="#328bad" stroke-width="4" fill="none"/>
    <path d="M9 32Q16 18 20 26T35 15" stroke="#744325" stroke-dasharray="2 4" stroke-width="2.5" fill="none"/>
    <path d="M32 13L39 20M32 20L39 13" stroke="#b62322" stroke-width="3"/>`),
  KeyH: enamel(`
    <circle cx="24" cy="8" r="5" fill="none" stroke-width="2.4"/>
    <path d="M11 16H37L34 36H14Z" fill="#ef971a"/>
    <path d="M8 16Q14 9 24 9T40 16Z M14 36H34L39 41Q24 45 9 41Z"/>
    <path d="M24 16 27 24 34 26 27 28 24 36 21 28 14 26 21 24Z" fill="#fffbd3"/>
    <path d="M8 24H4M9 30 5 33M40 24H44M39 30 43 33" fill="none"/>`),
  KeyG: enamel(`
    <path d="M16 12 39 5V32Q39 38 32 39C21 41 21 30 30 28L35 27V15L20 20V37Q20 42 12 43C2 44 2 34 11 32L16 31Z"/>
    <path d="M8 7 10 13 15 15 10 16 8 22 6 16 1 15 6 13Z" fill="#ffef91" stroke="none"/>`),
  KeyP: enamel(`
    <rect x="9" y="7" width="11" height="34" rx="3.5"/>
    <rect x="28" y="7" width="11" height="34" rx="3.5"/>
    <path d="M13 11V28M32 11V28" stroke-width="2.5"/>`),
};
