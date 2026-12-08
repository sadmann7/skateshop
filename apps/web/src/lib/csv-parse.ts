const delimiters = [",", ";", "\t"];

/** Picks the separator Excel's `sep=` line names, or the comma, semicolon or tab the first record uses most outside quotes, and returns the text after any `sep=` line. */
export function detectDelimiter(text: string) {
  const input = text.startsWith("\ufeff") ? text.slice(1) : text;
  const sep = /^sep=(.)\r?\n/i.exec(input);
  if (sep?.[1]) {
    return { delimiter: sep[1], body: input.slice(sep[0].length) };
  }

  const counts = new Map(delimiters.map((delimiter) => [delimiter, 0]));
  let isQuoted = false;
  let isFieldStart = true;
  for (const char of input) {
    if (char === '"' && (isQuoted || isFieldStart)) {
      isQuoted = !isQuoted;
    } else if (!isQuoted && (char === "\n" || char === "\r")) {
      break;
    } else if (!isQuoted && counts.has(char)) {
      counts.set(char, (counts.get(char) ?? 0) + 1);
      isFieldStart = true;
      continue;
    }
    isFieldStart = false;
  }
  const [delimiter = ","] = [...counts]
    .filter(([, count]) => count > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([char]) => char);
  return { delimiter, body: input };
}

/** Splits CSV text into records numbered as a spreadsheet numbers its rows, following RFC 4180 quoting, skipping blank records. */
export function parseCsv(text: string, delimiter = ",") {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let isQuoted = false;
  const input = text.startsWith("﻿") ? text.slice(1) : text;

  for (let index = 0; index < input.length; index += 1) {
    const char = input[index];
    if (isQuoted) {
      if (char === '"' && input[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') {
        isQuoted = false;
      } else {
        field += char;
      }
    } else if (char === '"' && field === "") {
      isQuoted = true;
    } else if (char === delimiter) {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && input[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows
    .map((cells, index) => ({ row: index + 1, cells }))
    .filter(({ cells }) => cells.some((cell) => cell.trim() !== ""));
}
