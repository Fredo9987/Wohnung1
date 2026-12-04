/**
 * Kurzes Haptik-Feedback. Android: Vibration-API. iPhone (Safari ab iOS 18): Umschalter-Trick –
 * ein unsichtbarer <input type="checkbox" switch> erzeugt beim Umschalten ein leichtes Klicken.
 */
let label: HTMLLabelElement | null = null;
let last = 0;

export function haptic(kind: 'light' | 'medium' | 'heavy' = 'light') {
  const now = performance.now();
  if (now - last < 60) return; // nicht „schnarren“
  last = now;
  try {
    if (typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'heavy' ? 25 : kind === 'medium' ? 15 : 8);
      return;
    }
    if (!label) {
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.id = 'wp-haptic';
      input.style.cssText = 'position:fixed;left:-100px;top:-100px;opacity:0;pointer-events:none';
      label = document.createElement('label');
      label.htmlFor = 'wp-haptic';
      label.style.cssText = 'position:fixed;left:-100px;top:-100px;opacity:0;pointer-events:none';
      document.body.append(input, label);
    }
    label.click();
  } catch {
    /* ohne Haptik */
  }
}
