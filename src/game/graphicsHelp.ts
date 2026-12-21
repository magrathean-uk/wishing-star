import titleURL from './three/textures/title.webp?url';

// The standalone demo has no classic artwork. Keep its retry action available
// even when the browser could not fetch the 3D code itself.
export function graphicsHelp(reason: 'webgl' | 'download'): void {
  const el = document.createElement('main');
  el.id = 'graphics-help';
  el.style.cssText =
    'height:100dvh;background:radial-gradient(ellipse at top,#284761,#0e192a 80%);color:#fff1d0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:clamp(6px,2vh,19px);text-align:center;padding:0 7%;box-sizing:border-box;';
  const title = document.createElement('img');
  title.src = titleURL;
  title.alt = 'Amelia and the Wishing Star';
  title.style.cssText = 'width:min(82vw,52vh,450px);object-fit:contain';
  const heading = document.createElement('h1');
  heading.style.cssText = 'font:600 clamp(23px,4vh,38px) Fredoka,sans-serif;margin:0';
  heading.textContent = reason === 'webgl' ? 'The island needs WebGL 2' : 'The island could not load';
  const advice = document.createElement('p');
  advice.style.cssText = 'font:700 clamp(16px,2.7vh,23px)/1.45 Nunito,sans-serif;max-width:32em;margin:0';
  advice.textContent =
    reason === 'download'
      ? 'Check your connection, then try again.'
      : 'Try turning on graphics acceleration in your browser, or open the game in another browser that supports WebGL 2.';
  const button = document.createElement('button');
  button.textContent = 'Try again';
  button.style.cssText =
    'border-radius:14px;border:3px solid #edb448;background:#fff0c8;color:#382613;font:600 21px Fredoka,sans-serif;padding:10px 38px;cursor:pointer;';
  button.addEventListener('click', () => window.location.reload());
  el.append(title, heading, advice, button);
  document.getElementById('game')!.append(el);
  button.focus();
}
