/** Finds the score in an answer. */

const opening = /^\s*(`{3,}(?=[^`]*$)|~{3,})/;

function closes(line: string, fence: string): boolean {
  const text = line.trim();
  return text.length >= fence.length && text === fence.charAt(0).repeat(text.length);
}

/**
 * The content of the last fenced code block of a Markdown text, or null when there is none. As in
 * CommonMark, a block that is never closed runs to the end. A fence may be indented by any amount,
 * because it can stand in a list.
 */
export function lastFencedBlock(markdown: string): string | null {
  let fence: string | undefined;
  let block: string[] | null = null;
  for (const line of markdown.split(/\r?\n/)) {
    if (fence === undefined) {
      fence = opening.exec(line)?.[1];
      if (fence !== undefined) block = [];
    } else if (closes(line, fence)) fence = undefined;
    else block?.push(line);
  }
  return block && block.join('\n');
}
