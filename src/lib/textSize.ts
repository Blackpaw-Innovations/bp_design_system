/**
 * Text size (register row 22, 7 Dec 2026): Standard / Large / Larger, saved per device, applied to <html data-text-size>.
 * Every size in @blackpaw/ui is rem, so guardrails.css scales them all from the root (100% / 115% / 130%).
 * With no saved choice the step nearest the phone's own text size is used: iOS Safari exposes it through the
 * `-apple-system-body` font (17 px at the default size); other browsers already pass theirs through the root percent.
 */
export type TextSize = 'standard' | 'large' | 'larger'
export const TEXT_SIZES: readonly TextSize[] = ['standard', 'large', 'larger']
export const TEXT_SIZE_KEY = 'bp.textSize'

/** Step nearest the phone's text size, from iOS's body font (px). Default 17 px → standard. */
export function textSizeFromPhone(bodyPx: number | null | undefined): TextSize {
  if (!bodyPx) return 'standard'
  const r = bodyPx / 17
  return r >= 1.22 ? 'larger' : r >= 1.07 ? 'large' : 'standard'
}

function phoneBodyPx(): number | null {
  if (typeof document === 'undefined' || typeof CSS === 'undefined' || !CSS.supports('font', '-apple-system-body')) return null
  const probe = document.createElement('span')
  probe.style.font = '-apple-system-body'
  probe.style.position = 'absolute'
  probe.style.visibility = 'hidden'
  document.documentElement.appendChild(probe)
  const px = parseFloat(getComputedStyle(probe).fontSize)
  probe.remove()
  return Number.isFinite(px) ? px : null
}

export function getSavedTextSize(): TextSize | null {
  try {
    const v = localStorage.getItem(TEXT_SIZE_KEY)
    return TEXT_SIZES.includes(v as TextSize) ? (v as TextSize) : null
  } catch { return null }
}

/** The size in force: the saved choice, else the phone's. */
export function getTextSize(): TextSize {
  return getSavedTextSize() ?? textSizeFromPhone(phoneBodyPx())
}

/** Puts the size on <html>. Call before first paint (see TEXT_SIZE_BOOT_SCRIPT) and after a change. */
export function applyTextSize(size: TextSize = getTextSize()): TextSize {
  if (typeof document !== 'undefined') document.documentElement.setAttribute('data-text-size', size)
  return size
}

/** Saves the choice on this device and applies it at once. */
export function setTextSize(size: TextSize): void {
  try { localStorage.setItem(TEXT_SIZE_KEY, size) } catch { /* private mode: still applies for this visit */ }
  applyTextSize(size)
}

/**
 * Script body for index.html <head>, so the first paint is already the right size (no jump). Ship it as a same-origin
 * file with a plain <script src> (not deferred): Hakiqa sites send script-src 'self', which blocks inline scripts.
 * Same logic as getTextSize(); keep the two in step.
 */
export const TEXT_SIZE_BOOT_SCRIPT = `(function(){try{var k='${TEXT_SIZE_KEY}',v=localStorage.getItem(k),d=document.documentElement;if(v!=='standard'&&v!=='large'&&v!=='larger'){v='standard';if(window.CSS&&CSS.supports('font','-apple-system-body')){var s=document.createElement('span');s.style.font='-apple-system-body';s.style.position='absolute';s.style.visibility='hidden';d.appendChild(s);var r=parseFloat(getComputedStyle(s).fontSize)/17;s.remove();v=r>=1.22?'larger':r>=1.07?'large':'standard'}}d.setAttribute('data-text-size',v)}catch(e){}})();`
