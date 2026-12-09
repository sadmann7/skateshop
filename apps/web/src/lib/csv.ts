export type CsvValue = string | number | null | undefined;

const formulaStart = /^'*[=+\-@\t\r]/;

/** Escapes one CSV field, and keeps spreadsheets from running text that starts like a formula, with a quote the product import strips back off. */
export function toCsvField(value: CsvValue) {
  if (value === null || value === undefined) return "";
  const text =
    typeof value === "string" && formulaStart.test(value)
      ? `'${value}`
      : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

export function toCsvRow(values: CsvValue[]) {
  return `${values.map(toCsvField).join(",")}\r\n`;
}

/** Streams a header row and then each batch of rows as UTF-8 CSV, with a byte order mark so Excel reads accents. */
export function createCsvStream(
  header: string[],
  batches: AsyncIterable<CsvValue[][]>,
) {
  const encoder = new TextEncoder();
  const iterator = batches[Symbol.asyncIterator]();
  return new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(encoder.encode(`﻿${toCsvRow(header)}`));
    },
    async pull(controller) {
      const { done, value } = await iterator.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value.map(toCsvRow).join("")));
    },
    async cancel() {
      await iterator.return?.();
    },
  });
}

export function getCsvResponse(
  stream: ReadableStream<Uint8Array>,
  filename: string,
) {
  return new Response(stream, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export async function* mapBatches<T, U>(
  batches: AsyncIterable<T[]>,
  map: (item: T) => U[],
) {
  for await (const batch of batches) yield batch.flatMap(map);
}
