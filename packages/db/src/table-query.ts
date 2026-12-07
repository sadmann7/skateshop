export interface TableSort<TColumnId extends string> {
  id: TColumnId;
  desc: boolean;
}

export interface TablePageInput<TColumnId extends string> {
  page?: number;
  perPage?: number;
  sorting?: TableSort<TColumnId>[];
}

const maxPerPage = 100;
const maxPage = 1_000_000;

export function escapeLike(value: string) {
  return value
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_");
}

export function getTablePaging(
  input: Pick<TablePageInput<string>, "page" | "perPage">,
  defaultPerPage: number,
) {
  const page =
    typeof input.page === "number" &&
    Number.isFinite(input.page) &&
    input.page >= 1
      ? Math.min(Math.floor(input.page), maxPage)
      : 1;
  const perPage =
    typeof input.perPage === "number" && Number.isFinite(input.perPage)
      ? Math.min(maxPerPage, Math.max(1, Math.floor(input.perPage)))
      : defaultPerPage;
  return { page, perPage };
}

export function clampTablePage(page: number, perPage: number, total: number) {
  return Math.min(page, Math.max(1, Math.ceil(total / perPage)));
}

export function getKnownSorting<TColumnId extends string>(
  sorting: TableSort<string>[] | undefined,
  columnIds: readonly TColumnId[],
) {
  const seen = new Set<string>();
  return (sorting ?? []).filter((item): item is TableSort<TColumnId> => {
    if (!columnIds.includes(item.id as TColumnId) || seen.has(item.id)) {
      return false;
    }
    seen.add(item.id);
    return true;
  });
}
