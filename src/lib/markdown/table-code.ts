import type { InlineCode, Root } from "mdast";
import type { Plugin } from "unified";
import { visit } from "unist-util-visit";

function codePipes(source: string): number[] {
  const offsets: number[] = [];
  for (const line of source.matchAll(/[^\r\n]+/g)) {
    if (!line[0].includes("|") || !line[0].includes("`")) continue;
    const runs = [...line[0].matchAll(/`+/g)];
    const next = new Map<number, number>();
    const closing: (number | undefined)[] = [];
    for (let index = runs.length - 1; index >= 0; index--) {
      const run = runs[index];
      let before = run.index - 1;
      while (line[0][before] === "\\") before--;
      closing[index] = next.get(run[0].length - (run.index - before - 1) % 2);
      next.set(runs[index][0].length, index);
    }
    for (let index = 0; index < runs.length; index++) {
      const opening = runs[index];
      const end = closing[index];
      if (end === undefined) continue;
      const start = opening.index + opening[0].length;
      const value = line[0].slice(start, runs[end].index);
      for (const pipe of value.matchAll(/\\[\s\S]|\|/g)) {
        if (pipe[0] === "|") offsets.push(line.index + start + pipe.index);
      }
      index = end;
    }
  }
  return offsets;
}

function replacePipes(source: string, offsets: number[], replacement: string): string {
  const parts: string[] = [];
  let start = 0;
  for (const offset of offsets) {
    parts.push(source.slice(start, offset), replacement);
    start = offset + 1;
  }
  parts.push(source.slice(start));
  return parts.join("");
}

export const remarkTableCode: Plugin<[], Root> = function () {
  const parse = this.parser!;
  this.parser = (source, file) => {
    const offsets = codePipes(source);
    if (!offsets.length) return parse(source, file);

    // Mask with one character so provisional table/code positions stay in the original source.
    const tree = parse(replacePipes(source, offsets, "\uE000"), file);
    const protectedOffsets: number[] = [];
    let index = 0;
    visit(tree, "table", (table) => {
      visit(table, "inlineCode", (code: InlineCode) => {
        const start = code.position!.start.offset!;
        const end = code.position!.end.offset!;
        while (index < offsets.length && offsets[index] < start) index++;
        while (index < offsets.length && offsets[index] < end) protectedOffsets.push(offsets[index++]);
      });
    });
    // Only confirmed table code gets GFM escapes; stored/raw Markdown stays untouched.
    return parse(protectedOffsets.length ? replacePipes(source, protectedOffsets, "\\|") : source, file);
  };
};
