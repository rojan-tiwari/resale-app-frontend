/**
 * The text of an element the way a reader meets it: the text nodes in order, each trimmed, joined by one space. `textContent` alone glues the
 * text of neighbouring elements together ("Electronics40"), which is not what is on screen, where each sits in its own box.
 */
export function words(element: Element | null | undefined): string {
  if (!element) {
    return '';
  }
  const walker = element.ownerDocument.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const parts: string[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const part = node.textContent?.replace(/\s+/g, ' ').trim();
    if (part) {
      parts.push(part);
    }
  }
  return parts.join(' ');
}
