/** Read-aloud helpers (src/components/ListenMode.tsx; same as the website). Pure and client-safe. */

/** Long paragraphs are spoken in sentence-sized pieces: some browsers cut a single utterance off
 * after about 15 seconds. */
export function speechChunks(paragraph: string, max = 220): string[] {
  const sentences = paragraph.replace(/\s+/g, " ").trim().match(/[^.!?]+[.!?]+["')\]]*\s*|[^.!?]+$/g) ?? [];
  const out: string[] = [];
  let current = "";
  for (const raw of sentences) {
    const sentence = raw.trim();
    if (!sentence) continue;
    if (sentence.length > max) {
      if (current) { out.push(current); current = ""; }
      for (let i = 0; i < sentence.length; i += max) out.push(sentence.slice(i, i + max));
    } else if ((current + " " + sentence).trim().length > max) {
      out.push(current);
      current = sentence;
    } else current = (current + " " + sentence).trim();
  }
  if (current) out.push(current);
  return out;
}


/** What a paragraph sounds like: markdown marks and scene breaks are not read out. */
export function spokenText(paragraph: string): string {
  const text = paragraph.trim();
  if (text === '---') return '';
  return text.replace(/^##\s+/, '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\*([^*]+)\*/g, '$1');
}
