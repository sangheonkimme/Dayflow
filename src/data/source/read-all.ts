// PostgREST가 요청한 limit보다 적게 반환해도 전체 건수까지 읽는다.
// 정렬 값이 같은 행은 id로 순서를 고정한다.
type Page<Row> = {
  data: Row[] | null;
  error: Error | null;
  count: number | null;
};

export async function readAll<Row extends { id: string }>(
  query: {
    range(from: number, to: number): PromiseLike<Page<Row>>;
    abortSignal(signal: AbortSignal): unknown;
  },
  assertActive?: () => void,
  signal?: AbortSignal,
): Promise<Row[]> {
  if (signal) query.abortSignal(signal);
  const rows: Row[] = [];
  const ids = new Set<string>();
  const size = 1000;
  let total: number | null = null;
  let hasMore: boolean;
  do {
    const { data, count, error } = await query.range(rows.length, rows.length + size - 1);
    assertActive?.();
    if (error) throw error;
    if (rows.length === 0) total = count;
    if (!data || count !== total || (!data.length && total !== null && rows.length < total)) {
      throw new Error("기록 목록이 변경됐어요. 다시 불러와 주세요.");
    }
    for (const row of data) {
      if (ids.has(row.id)) throw new Error("중복된 기록이 있어요. 다시 불러와 주세요.");
      ids.add(row.id);
      rows.push(row);
    }
    hasMore = total === null ? data.length === size : rows.length < total;
  } while (hasMore);
  return rows;
}
