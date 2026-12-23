// The 1080×1350 story card and the layout of its forecast text. Rendering happens on a canvas;
// these functions are pure so the wrapping rules are testable in node.
export const storyCard = {
  width: 1080,
  height: 1350,
  margin: 88,
  smallestFont: 22,
  largestFont: 40,
};

export function wrapLines(text, maxWidth, measure) {
  const lines = [];
  for (const paragraph of text.replace(/\r/g, "").split(/\n/)) {
    if (!paragraph.trim()) {
      // One blank line between paragraphs, however many were written.
      if (lines.length && lines.at(-1) !== "") {
        lines.push("");
      }
      continue;
    }
    let line = "";
    for (const word of paragraph.trim().split(/\s+/)) {
      const candidate = line ? line + " " + word : word;
      if (measure(candidate) <= maxWidth || !line) {
        line = candidate;
      } else {
        lines.push(line);
        line = word;
      }
    }
    lines.push(line);
  }
  return lines;
}

export function layoutStoryCard(lines, { top, lineHeight, paragraphGap }) {
  const blocks = [];
  let y = top;
  let gap = 0;
  for (const line of lines) {
    if (!line) {
      gap = paragraphGap;
      continue;
    }
    blocks.push({ text: line, y: y + gap });
    y += gap + lineHeight;
    gap = 0;
  }
  return { blocks, height: y - top };
}

// The largest font size at which the whole forecast fits between top and bottom.
export function fitStoryText({ text, measure, top, bottom, maxWidth }) {
  for (let fontPx = storyCard.largestFont; fontPx >= storyCard.smallestFont; fontPx -= 2) {
    const lines = wrapLines(text, maxWidth, measure(fontPx));
    const lineHeight = fontPx * 1.45;
    const { blocks, height } = layoutStoryCard(lines, { top, lineHeight, paragraphGap: fontPx * 0.8 });
    if (height <= bottom - top) {
      return { fits: true, fontPx, lineHeight, blocks };
    }
  }
  const lines = wrapLines(text, maxWidth, measure(storyCard.smallestFont));
  const { blocks } = layoutStoryCard(lines, {
    top, lineHeight: storyCard.smallestFont * 1.45, paragraphGap: storyCard.smallestFont * 0.8,
  });
  return { fits: false, fontPx: storyCard.smallestFont, blocks: blocks.slice(0, 1) };
}
