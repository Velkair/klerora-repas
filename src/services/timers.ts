// Détection des minuteurs dans le texte des étapes (mode cuisine).

/** Durées repérées dans une étape (« 20 min », « 1 h 30 », « 2 à 3 min »…), en secondes. */
export function findTimers(step: string): { label: string; seconds: number }[] {
  const out: { label: string; seconds: number }[] = [];
  const re = /(\d+)\s*h(?:\s*(\d+))?|(\d+)(?:\s*(?:à|-)\s*(\d+))?\s*min/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(step))) {
    let sec = 0;
    if (m[1]) sec = Number(m[1]) * 3600 + Number(m[2] ?? 0) * 60;
    else sec = Number(m[4] ?? m[3]) * 60;
    if (sec >= 60 && sec <= 6 * 3600) out.push({ label: m[0].replace(/\s+/g, ' ').trim(), seconds: sec });
  }
  return out.filter((t, i, a) => a.findIndex((x) => x.seconds === t.seconds) === i).slice(0, 3);
}
