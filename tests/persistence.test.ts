import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import test from "node:test";
import { createClient } from "@supabase/supabase-js";
import { repositoryActions } from "@/data/repositoryActions";
import { createDataSourceController } from "@/data/source";
import type { Database } from "@/data/source/db.types";
import { createSupabaseSource } from "@/data/source/supabase";
import type { Txn } from "@/types";

// 이 파일은 별도 테스트 프로세스에서 한국 시간 기준으로 실행한다.
process.env.TZ = "Asia/Seoul";

type Row = { id: string; user_id: string } & Record<string, unknown>;

const createdAt = "2026-11-29T15:00:00.000Z";

function createPersistenceFixture(
  pageSize = 1000,
  beforeResponse?: (table: string, method: string) => Promise<void>,
) {
  const requests: string[] = [];
  let failOffset: number | undefined;
  let failBatchDelete: number | undefined;
  let batchDeletes = 0;
  let hasCounterpartyColumn = true;
  const tables: Record<string, Row[]> = {};
  let sessionUser: string | null = null;

  const client = createClient<Database>("https://dayflow-test.invalid", "test-key", {
    accessToken: async () => sessionUser,
    global: {
      fetch: async (input, init) => {
        const request = new Request(input, init);
        const url = new URL(request.url);
        const table = url.pathname.replace(/^\/rest\/v1\//, "");
        requests.push(`${request.method} ${table}`);
        const rows = (tables[table] ??= []);
        assert.ok(sessionUser);
        assert.equal(request.headers.get("authorization"), `Bearer ${sessionUser}`);

        const idFilter = url.searchParams.get("id");
        const batchIds = idFilter?.startsWith("in.(") ? idFilter.slice(4, -1).split(",") : undefined;
        const selected = (row: Row) => row.user_id === sessionUser &&
          (url.searchParams.get("date") == null || url.searchParams.get("date") === `eq.${row.date}`) &&
          (batchIds ? batchIds.includes(row.id) : idFilter == null || idFilter === `eq.${row.id}`);
        const join = (row: Row) => table === "transactions" || table === "subscriptions"
          ? {
              ...row,
              ...(table === "transactions" ? {
                accounts: tables.accounts?.find(({ id }) => id === row.account_id) ?? null,
                ...(hasCounterpartyColumn ? { counterparty: row.counterparty ?? null } : {}),
              } : {}),
              categories: tables.categories?.find(({ id }) => id === row.category_id) ?? null,
            }
          : row;

        switch (request.method) {
          case "GET": {
            assert.equal(url.searchParams.get("user_id"), `eq.${sessionUser}`);
            if (table === "categories" && url.searchParams.has("name")) {
              const match = rows.find((row) => selected(row) &&
                url.searchParams.get("kind") === `eq.${row.kind}` &&
                url.searchParams.get("name") === `eq.${row.name}`);
              assert.ok(match);
              return Response.json(match);
            }
            const all = rows.filter(selected);
            const offset = Number(url.searchParams.get("offset"));
            if (offset === failOffset) return Response.json({ message: "page failed" }, { status: 400 });
            const page = all.slice(offset, offset + pageSize).map(join);
            await beforeResponse?.(table, request.method);
            const count = request.headers.get("prefer")?.includes("count=exact") ? all.length : "*";
            return Response.json(page, {
              headers: { "content-range": `${page.length ? offset + "-" + (offset + page.length - 1) : "*"}/${count}` },
            });
          }
          case "POST": {
            const body = (await request.json()) as (Omit<Row, "id"> & { id?: string }) | Row[];
            if (table === "transactions" && !hasCounterpartyColumn &&
                ((Array.isArray(body) ? body : [body]).some((row) => "counterparty" in row) ||
                 url.searchParams.get("columns")?.includes('"counterparty"'))) {
              return Response.json({ code: "PGRST204", message: "missing counterparty column" }, { status: 400 });
            }
            if (Array.isArray(body)) {
              assert.equal(table, "transactions");
              assert.ok(!request.headers.get("prefer")?.includes("resolution="));
              for (const row of body) assert.equal(row.user_id, sessionUser);
              if (body.some(({ id }) => rows.some((row) => row.id === id))) {
                return Response.json({ code: "23505", message: "duplicate transaction" }, { status: 409 });
              }
              rows.push(...body.map((row) => ({ created_at: createdAt, ...row })));
              await beforeResponse?.(table, request.method);
              return new Response(null, { status: 201 });
            }
            assert.equal(body.user_id, sessionUser);
            assert.equal(request.headers.get("accept"), "application/vnd.pgrst.object+json");
            if (table === "categories" && rows.some((row) => row.user_id === sessionUser &&
                row.kind === body.kind && row.name === body.name)) {
              return Response.json({ code: "23505", message: "duplicate category" }, { status: 409 });
            }
            let id = body.id;
            if (table === "daily_logs") {
              assert.equal(url.searchParams.get("on_conflict"), "user_id,date");
              id = rows.find((r) => r.user_id === sessionUser && r.date === body.date)?.id;
            }
            id ??= randomUUID();
            const index = rows.findIndex((row) => row.id === id);
            const prior = rows[index];
            if (prior) {
              assert.equal(prior.user_id, sessionUser);
              assert.match(request.headers.get("prefer") ?? "", /resolution=merge-duplicates/);
            }
            const row = { created_at: createdAt, ...prior, ...body, id, user_id: sessionUser };
            if (index < 0) rows.push(row);
            else rows[index] = row;
            return Response.json(join(row), { status: 201 });
          }
          case "DELETE":
            assert.equal(url.searchParams.get("user_id"), `eq.${sessionUser}`);
            assert.ok(url.searchParams.get(table === "daily_logs" ? "date" : "id"));
            if (batchIds) {
              assert.ok(batchIds.length <= 100);
              if (++batchDeletes === failBatchDelete) {
                return Response.json({ message: "delete failed" }, { status: 400 });
              }
            }
            tables[table] = rows.filter((row) => !selected(row));
            return new Response(null, { status: 204 });
          default:
            assert.fail(`Unexpected ${request.method} ${table}`);
        }
      },
    },
  });
  const source = createDataSourceController((userId, assertActive) =>
    createSupabaseSource(client, userId, assertActive),
  );

  async function signIn(userId: string) {
    sessionUser = userId;
    source.configureDataSource({ mode: "live", userId });
    await source.getReadyPromise();
    return source.getDataSource();
  }

  function signOut() {
    sessionUser = null;
    source.configureDataSource({ mode: "live", userId: null });
    assert.throws(source.getDataSource, /not ready/);
  }

  async function reload(userId: string) {
    signOut();
    return signIn(userId);
  }

  return {
    tables, requests, signIn, signOut, reload,
    failPage: (offset: number) => { failOffset = offset; },
    failDeleteBatch: (batch: number) => { failBatchDelete = batch; },
    useLegacyTransactionSchema: () => { hasCounterpartyColumn = false; },
  };
}

function importedTxn(index: number): Txn {
  return {
    id: randomUUID(), date: "2026-12-05", time: "09:00",
    label: `가져온 거래 ${index}`, cat: "카페", note: "우리은행", type: "out", amount: -(1000 + index),
  };
}

test("transaction counterparty survives re-login and unrelated edits and can be cleared", async () => {
  const { tables, signIn, reload } = createPersistenceFixture();
  const userId = randomUUID();
  const { transactions } = await signIn(userId);
  const saved = await transactions.upsert({ ...importedTxn(1), counterparty: "  거래처 A  " });
  assert.equal(saved.counterparty, "거래처 A");
  assert.equal(tables.transactions[0].counterparty, "거래처 A");

  const current = (await reload(userId)).transactions;
  const [stored] = current.store.getSnapshot();
  assert.equal(stored.counterparty, "거래처 A");
  const actions = repositoryActions(current, () => true, true);
  await actions.upsert({ ...stored, counterparty: undefined, label: "수정된 거래" });
  assert.equal(current.store.getSnapshot()[0].counterparty, "거래처 A");
  await actions.upsert({ ...stored, counterparty: "거래처 B" });
  assert.equal(current.store.getSnapshot()[0].counterparty, "거래처 B");
  await actions.upsert({ ...stored, counterparty: "  " });
  assert.equal(tables.transactions[0].counterparty, null);
  assert.equal((await reload(userId)).transactions.store.getSnapshot()[0].counterparty, undefined);
});

test("empty counterparty can be saved and imported before the migration", async () => {
  const { tables, signIn, reload, useLegacyTransactionSchema } = createPersistenceFixture();
  useLegacyTransactionSchema();
  const userId = randomUUID();
  const { transactions } = await signIn(userId);
  const saved = await transactions.upsert({ ...importedTxn(1), counterparty: "" });
  await transactions.upsert({ ...saved, counterparty: "  " });
  await transactions.importMany([{ ...importedTxn(2), counterparty: "" }, importedTxn(3)]);
  assert.equal(tables.transactions.length, 3);
  assert.ok(tables.transactions.every((row) => !("counterparty" in row)));
  assert.ok((await reload(userId)).transactions.store.getSnapshot().every((row) => row.counterparty === undefined));
});

test("demo transactions preserve counterparty on import and update and clear blank values", async () => {
  const source = createDataSourceController();
  source.configureDataSource({ mode: "mock", userId: null });
  await source.getReadyPromise();
  const { transactions } = source.getDataSource();
  const [saved] = await transactions.importMany([{ ...importedTxn(1), counterparty: "  거래처 A  " }]);
  assert.equal(saved.counterparty, "거래처 A");
  const edited = await transactions.upsert({ ...saved, counterparty: undefined, label: "수정된 거래" });
  assert.equal(edited.counterparty, "거래처 A");
  const cleared = await transactions.upsert({ ...edited, counterparty: "" });
  assert.equal(cleared.counterparty, undefined);
});

test("bulk import makes one insert, restores on re-login, and undoes only imported IDs", async () => {
  const { tables, requests, signIn, reload, failDeleteBatch } = createPersistenceFixture();
  const userId = randomUUID();
  const { transactions } = await signIn(userId);
  const existing = await transactions.upsert(importedTxn(0));
  requests.length = 0;
  const items = Array.from({ length: 210 }, (_, index) => importedTxn(index + 1));
  items[0].counterparty = "  거래 상대  ";
  const saved = await transactions.importMany(items);
  assert.deepEqual(requests, ["POST transactions"]);
  assert.equal(saved.length, items.length);
  assert.equal(saved[0].memo, "우리은행");
  assert.equal(saved[0].cat, "카페");
  assert.equal(saved[0].counterparty, "거래 상대");
  assert.equal(tables.transactions.length, 211);
  assert.deepEqual(transactions.store.getSnapshot(), [existing, ...saved]);

  const reloaded = (await reload(userId)).transactions;
  assert.deepEqual(reloaded.store.getSnapshot(), [existing, ...saved]);
  requests.length = 0;
  failDeleteBatch(2);
  await assert.rejects(reloaded.undoImport(saved), { message: "delete failed" });
  assert.deepEqual(reloaded.store.getSnapshot(), [existing, ...saved.slice(100)]);
  await reloaded.undoImport(saved);
  assert.deepEqual(requests, Array.from({ length: 5 }, () => "DELETE transactions"));
  assert.deepEqual((await reload(userId)).transactions.store.getSnapshot(), [existing]);
});

test("a duplicate ID rejects an entire bulk insert without overwriting", async () => {
  const { tables, signIn } = createPersistenceFixture();
  const { transactions } = await signIn(randomUUID());
  const existing = await transactions.upsert(importedTxn(0));
  await assert.rejects(
    transactions.importMany([importedTxn(1), { ...existing, label: "overwrite" }]),
    { code: "23505" },
  );
  assert.equal(tables.transactions.length, 1);
  assert.equal(tables.transactions[0].description, existing.label);
  assert.deepEqual(transactions.store.getSnapshot(), [existing]);
});

test("late imports cannot publish or be undone by a superseded repository", async () => {
  let release!: () => void;
  let started!: () => void;
  const paused = new Promise<void>((resolve) => { release = resolve; });
  const writing = new Promise<void>((resolve) => { started = resolve; });
  const { signIn, reload } = createPersistenceFixture(1000, async (table, method) => {
    if (table === "transactions" && method === "POST") {
      started();
      await paused;
    }
  });
  const user = randomUUID();
  const { transactions } = await signIn(user);
  const items = [importedTxn(1)];
  const result = assert.rejects(transactions.importMany(items), /superseded/);
  await writing;
  const other = (await reload(randomUUID())).transactions;
  release();
  await result;
  await assert.rejects(transactions.undoImport(items), /superseded/);
  assert.deepEqual(transactions.store.getSnapshot(), []);
  assert.deepEqual(other.store.getSnapshot(), []);
  assert.equal((await reload(user)).transactions.store.getSnapshot()[0].id, items[0].id);
});

test("demo import keeps existing rows on conflict and rejects use after a mode change", async () => {
  const source = createDataSourceController();
  source.configureDataSource({ mode: "mock", userId: null });
  await source.getReadyPromise();
  const { transactions } = source.getDataSource();
  const seedIds = transactions.store.getSnapshot().map(({ id }) => id);
  const item = importedTxn(1);
  await assert.rejects(transactions.importMany(Array(501).fill(item)), /500건/);
  await assert.rejects(transactions.undoImport([{ ...item, id: 1 }]), /ID가 올바르지/);
  const saved = await transactions.importMany([item]);
  await assert.rejects(transactions.importMany([{ ...item, label: "overwrite" }]), /이미 저장된/);
  assert.equal(transactions.store.getSnapshot().find(({ id }) => id === item.id)?.label, item.label);
  await transactions.undoImport(saved);
  assert.deepEqual(new Set(transactions.store.getSnapshot().map(({ id }) => id)), new Set(seedIds));
  source.configureDataSource({ mode: "live", userId: "mock-user" });
  await assert.rejects(transactions.importMany([item]), /superseded/);
  await assert.rejects(transactions.undoImport(saved), /superseded/);
});

test("live transaction add, edit, and delete survive re-login", async () => {
  const { tables, signIn, reload } = createPersistenceFixture();
  const userId = randomUUID();
  const source = await signIn(userId);
  const saved = await source.transactions.upsert({
    label: "출근길 커피",
    date: "2026-12-01",
    time: "08:30",
    type: "out",
    amount: -4800,
    cat: "카페",
    note: "영수증 보관",
  });
  assert.ok(saved.id);
  assert.equal(tables.transactions[0].occurred_at, "2026-11-30T23:30:00.000Z");
  assert.equal(tables.transactions[0].amount, 4800);
  assert.equal(tables.categories[0].name, "카페");

  const reloaded = await reload(userId);
  assert.notEqual(reloaded.transactions, source.transactions);
  assert.deepEqual(reloaded.transactions.store.getSnapshot(), [saved]);

  const edited = await reloaded.transactions.upsert({
    ...saved,
    label: "커피와 샌드위치",
    amount: -8300,
    cat: "식비",
  });
  assert.equal(edited.id, saved.id);
  assert.equal(edited.amount, -8300);
  assert.equal(edited.cat, "식비");

  const beforeDelete = await reload(userId);
  assert.deepEqual(beforeDelete.transactions.store.getSnapshot(), [edited]);
  await beforeDelete.transactions.remove(saved.id);
  assert.deepEqual((await reload(userId)).transactions.store.getSnapshot(), []);
});

test("editing an existing transaction preserves its account and saves the updated memo", async () => {
  const { tables, signIn, reload } = createPersistenceFixture();
  const userId = randomUUID();
  const accountId = randomUUID();
  tables.accounts = [{ id: accountId, user_id: userId, name: "신한카드" }];
  tables.transactions = [{
    id: randomUUID(),
    user_id: userId,
    occurred_at: "2026-12-01T03:30:00.000Z",
    description: "점심",
    amount: 9200,
    kind: "expense",
    account_id: accountId,
    memo: "이전 메모",
  }];

  const { transactions } = await signIn(userId);
  const [existing] = transactions.store.getSnapshot();
  assert.equal(existing.pay, "신한카드");
  // 거래 상세의 메모 편집은 저장 당시의 note와 새 memo를 함께 보낸다.
  await transactions.upsert({ ...existing, memo: "새 메모" });

  const [edited] = (await reload(userId)).transactions.store.getSnapshot();
  assert.equal(tables.transactions[0].account_id, accountId);
  assert.equal(edited.pay, "신한카드");
  assert.equal(edited.memo, "새 메모");
  assert.equal(edited.note, "새 메모");
});

test("live event details, all-day edits, and deletion survive re-login", async () => {
  const { tables, signIn, reload } = createPersistenceFixture();
  const userId = randomUUID();
  const source = await signIn(userId);
  const saved = await source.events.upsert({
    title: "팀 회의",
    date: "2026-12-01",
    startTime: "08:30",
    endTime: "09:30",
    cat: "업무",
    color: "var(--red)",
    place: "회의실 A",
    memo: "안건 준비",
    alarm: 30,
    repeat: "매주",
  });
  assert.ok(saved.id);
  assert.equal(tables.calendar_events[0].starts_at, "2026-11-30T23:30:00.000Z");
  assert.equal(tables.calendar_events[0].ends_at, "2026-12-01T00:30:00.000Z");
  assert.equal(saved.alarm, 30);
  assert.equal(saved.repeat, "매주");
  assert.equal(saved.place, "회의실 A");
  assert.equal(saved.memo, "안건 준비");

  const reloaded = await reload(userId);
  assert.notEqual(reloaded.events, source.events);
  assert.deepEqual(reloaded.events.store.getSnapshot(), [saved]);

  const edited = await reloaded.events.upsert({
    ...saved,
    title: "워크숍",
    allDay: true,
    alarm: null,
    repeat: "none",
  });
  assert.equal(edited.id, saved.id);
  assert.equal(edited.allDay, true);
  assert.equal(edited.startTime, undefined);
  assert.equal(edited.endTime, undefined);
  assert.equal(edited.alarm, null);
  assert.equal(edited.repeat, undefined);

  const beforeDelete = await reload(userId);
  assert.deepEqual(beforeDelete.events.store.getSnapshot(), [edited]);
  await beforeDelete.events.remove(saved.id);
  assert.deepEqual((await reload(userId)).events.store.getSnapshot(), []);
});

test("메모, 스티커, 체크리스트의 UUID는 재로그인 후에도 수정과 삭제에 그대로 쓰인다", async () => {
  const { signIn, reload } = createPersistenceFixture();
  const user = randomUUID();
  const source = await signIn(user);
  const memo = await source.memos.upsert({ title: "제목" });
  const sticky = await source.stickyNotes.upsert({ text: "장보기" });
  const task = await source.checklist.upsert({ text: "퇴근" });
  for (const item of [memo, sticky, task]) assert.equal(typeof item.id, "string");

  const editing = await reload(user);
  await editing.memos.upsert({ ...memo, title: "수정" });
  await editing.stickyNotes.upsert({ ...sticky, text: "약속" });
  await editing.checklist.upsert({ ...task, done: true });
  const saved = await reload(user);
  assert.deepEqual(saved.memos.store.getSnapshot().map((m) => [m.id, m.title]), [[memo.id, "수정"]]);
  assert.deepEqual(saved.stickyNotes.store.getSnapshot().map((s) => [s.id, s.text]), [[sticky.id, "약속"]]);
  assert.deepEqual(saved.checklist.store.getSnapshot().map((t) => [t.id, t.done]), [[task.id, true]]);
  await saved.memos.remove(memo.id);
  await saved.stickyNotes.remove(sticky.id);
  await saved.checklist.remove(task.id);
  const empty = await reload(user);
  for (const repo of [empty.memos, empty.stickyNotes, empty.checklist]) {
    assert.deepEqual(repo.store.getSnapshot(), []);
  }
});

test("서버가 두 행씩만 반환해도 전체 거래를 복원하고 다음 페이지 오류 시 기존 목록을 유지한다", async () => {
  const { tables, signIn, failPage } = createPersistenceFixture(2);
  const userId = randomUUID();
  tables.transactions = Array.from({ length: 5 }, (_, i) => ({
    id: randomUUID(), user_id: userId, description: `거래 ${i}`,
    occurred_at: createdAt, kind: "expense", amount: 100 + i,
  }));
  const { transactions } = await signIn(userId);
  const before = transactions.store.getSnapshot();
  assert.deepEqual(before.map((row) => row.id), tables.transactions.map((row) => row.id));
  assert.equal(before.reduce((sum, row) => sum + row.amount, 0), -510);
  failPage(2);
  await assert.rejects(transactions.init(), { message: "page failed" });
  assert.equal(transactions.store.getStatus(), "error");
  assert.equal(transactions.store.getSnapshot(), before);
});

test("구독 분류와 결제일을 재로그인 후 복원하고 일시정지·수정·삭제를 반영한다", async () => {
  const { signIn, reload, tables } = createPersistenceFixture();
  const user = randomUUID();
  const first = await signIn(user);
  const saved = await first.subscriptions.upsert({
    name: "음악", price: 9000, cat: "문화", cycle: "월", day: 31, status: "active",
  });
  assert.equal(saved.day, 31);
  assert.equal(saved.cat, "문화");
  const second = await reload(user);
  assert.deepEqual(second.subscriptions.store.getSnapshot(), [saved]);
  const paused = await second.subscriptions.upsert({
    ...saved, status: "paused", price: 96000, cycle: "년", day: 7, next: "05.07",
  });
  assert.equal(paused.next, "05.07");
  assert.equal(paused.status, "paused");
  assert.equal(tables.categories.length, 1);
  const third = await reload(user);
  assert.deepEqual(third.subscriptions.store.getSnapshot(), [paused]);
  await third.subscriptions.remove(saved.id);
  assert.deepEqual((await reload(user)).subscriptions.store.getSnapshot(), []);
});

test("고정 정보와 같은 날짜의 일일 기록을 계정별로 분리하고 삭제 후 복원하지 않는다", async () => {
  const { signIn, reload, tables } = createPersistenceFixture();
  const user = randomUUID();
  const first = await signIn(user);
  const date = "2026-12-15";
  const pin = await first.pinnedInfo.upsert({ label: "연락처", value: "개인", isSecret: true });
  const entry = await first.dailyLog.upsert({ date, mood: "happy", oneLine: "오늘" });
  const other = await reload(randomUUID());
  assert.deepEqual(other.pinnedInfo.store.getSnapshot(), []);
  assert.deepEqual(other.dailyLog.store.getSnapshot(), []);
  await other.dailyLog.upsert({ date, oneLine: "별도 기록" });
  const second = await reload(user);
  assert.deepEqual(second.pinnedInfo.store.getSnapshot(), [pin]);
  assert.deepEqual(second.dailyLog.store.getSnapshot(), [entry]);
  await second.dailyLog.upsert({ ...entry, oneLine: "수정" });
  assert.equal(tables.daily_logs.length, 2);
  const third = await reload(user);
  assert.equal(third.dailyLog.store.getSnapshot()[0].oneLine, "수정");
  await third.dailyLog.remove(date);
  await third.pinnedInfo.remove(pin.id);
  const last = await reload(user);
  assert.deepEqual(last.pinnedInfo.store.getSnapshot(), []);
  assert.deepEqual(last.dailyLog.store.getSnapshot(), []);
  assert.equal(tables.daily_logs[0].one_line, "별도 기록");
});

test("다른 탭이 같은 분류를 먼저 만들면 기존 분류의 색상과 순서를 유지하고 거래를 저장한다", async () => {
  const { tables, signIn, reload } = createPersistenceFixture();
  const userId = randomUUID();
  const source = await signIn(userId);
  const category = {
    id: randomUUID(), user_id: userId, name: "문화", kind: "expense", position: 8, color: "#456789",
  };
  tables.categories.push({ ...category });
  const saved = await source.transactions.upsert({
    type: "out", amount: -5000, label: "전시", cat: category.name, date: "2026-12-15",
  });
  assert.deepEqual(tables.categories, [category]);
  assert.equal(tables.transactions[0].category_id, category.id);
  assert.deepEqual((await reload(userId)).transactions.store.getSnapshot(), [saved]);
});

test("저장보다 늦게 도착한 이전 거래 목록이 새 거래를 지우지 않는다", async () => {
  let wait = false;
  let resume!: () => void;
  let started!: () => void;
  const paused = new Promise<void>((resolve) => { resume = resolve; });
  const reading = new Promise<void>((resolve) => { started = resolve; });
  const { signIn } = createPersistenceFixture(1000, async (table) => {
    if (wait && table === "transactions") {
      started();
      await paused;
    }
  });
  const { transactions } = await signIn(randomUUID());
  wait = true;
  const previous = transactions.init();
  await reading;
  const saved = await transactions.upsert({
    label: "추가 기록", type: "out", amount: -800, date: "2026-12-15",
  });
  resume();
  await previous;
  assert.deepEqual(transactions.store.getSnapshot(), [saved]);
  assert.equal(transactions.store.getStatus(), "success");
});

test("거래 2,500건을 읽은 뒤 생성·수정·삭제는 목록 재조회 없이 응답만 반영한다", async () => {
  const { tables, requests, signIn } = createPersistenceFixture();
  const userId = randomUUID();
  tables.transactions = Array.from({ length: 2500 }, (_, i) => ({
    id: randomUUID(), user_id: userId, description: `거래 ${i}`,
    occurred_at: createdAt, kind: "expense", amount: 100,
  }));
  const { transactions } = await signIn(userId);
  assert.equal(requests.filter((r) => r === "GET transactions").length, 3);
  assert.equal(requests.filter((r) => r === "GET categories").length, 1);
  requests.length = 0;
  const actions = repositoryActions(transactions, () => true, true);
  const added = await actions.upsert({ type: "out", amount: -50, label: "새 거래", date: "2026-12-02" });
  assert.equal(transactions.store.getSnapshot()[0], added);
  const changed = await actions.upsert({ ...added, date: "2026-11-28", amount: -60 });
  assert.equal(transactions.store.getSnapshot().at(-1), changed);
  await actions.remove(added.id);
  assert.equal(transactions.store.getSnapshot().length, 2500);
  assert.deepEqual(requests, ["POST transactions", "POST transactions", "DELETE transactions"]);
});

test("분류 조회가 끝나기 전에 거래와 메모를 병렬로 요청한다", async () => {
  const started = new Set<string>();
  let release!: () => void;
  const hold = new Promise<void>((resolve) => { release = resolve; });
  const { signIn } = createPersistenceFixture(1000, async (table) => {
    started.add(table);
    if (table === "categories") await hold;
  });
  const ready = signIn(randomUUID());
  await new Promise<void>((resolve) => setImmediate(resolve));
  const concurrent = ["categories", "transactions", "notes"].every((table) => started.has(table));
  release();
  await ready;
  assert.ok(concurrent);
});

test("연간 2월 29일을 기존 컬럼에 한 번만 저장하고 재로그인 후에도 보존한다", async () => {
  const { signIn, reload, tables, requests } = createPersistenceFixture();
  const user = randomUUID();
  const { subscriptions } = await signIn(user);
  await subscriptions.upsert({
    name: "연 구독", price: 9000, cycle: "년", status: "active", next: "02.29", day: 29,
  });
  assert.equal(requests.filter((r) => r === "POST subscriptions").length, 1);
  assert.equal(tables.subscriptions[0].next_billing_at, "2000-02-29");
  assert.equal("billing_day" in tables.subscriptions[0], false);
  const second = await reload(user);
  const [saved] = second.subscriptions.store.getSnapshot();
  assert.equal(saved.next, "02.29");
  await second.subscriptions.upsert({ ...saved, status: "paused" });
  assert.equal(tables.subscriptions.length, 1);
  assert.equal(tables.subscriptions[0].next_billing_at, "2000-02-29");
});
