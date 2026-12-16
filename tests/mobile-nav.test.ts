import assert from "node:assert/strict";
import test from "node:test";
import {
  mobileBackHref,
  mobileLocation,
  mobileMemoHref,
  mobileMemoListHref,
  mobileRouteHref,
  type MobileRoute,
  type MobileTab,
} from "../src/screens/mobile/navigation";

function readRoute(href: string) {
  const url = new URL(href, "https://dayflow.test");
  return mobileLocation(url.pathname, url.searchParams);
}

test("mobile dashboard URLs select the requested tab after reload", () => {
  const tabs: [string, MobileTab][] = [
    ["/dashboard", "home"],
    ["/dashboard/txns", "ledger"],
    ["/dashboard/calendar", "calendar"],
    ["/dashboard/memo", "memo"],
  ];

  for (const [href, tab] of tabs) {
    assert.deepEqual(readRoute(href), { tab, stackTop: undefined });
    assert.equal(mobileRouteHref(tab, "home"), href);
  }
  assert.equal(readRoute("/dashboard/ledger").tab, "ledger");
});

test("mobile dashboard URLs open menu screens and handle legacy tool links", () => {
  const screens: [string, MobileRoute][] = [
    ["/dashboard/subs", "subs"],
    ["/dashboard/settings", "profile"],
    ["/dashboard/settings?tab=appearance", "theme"],
    ["/dashboard/salary", "salary"],
    ["/dashboard/loan", "loan"],
  ];

  for (const [href, screen] of screens) {
    assert.equal(readRoute(href).stackTop, screen);
    assert.equal(mobileRouteHref(screen, "home"), href);
  }
  assert.equal(readRoute("/dashboard/cash").stackTop, "loan");
});

test("menu links retain the selected tab and direct links have an in-app back target", () => {
  const menuHref = mobileRouteHref("menu", "calendar");
  assert.equal(menuHref, "/dashboard/calendar?mobile=menu");
  assert.deepEqual(readRoute(menuHref), { tab: "calendar", stackTop: "menu" });
  assert.equal(mobileBackHref("calendar", "menu"), "/dashboard/calendar");
  assert.equal(mobileBackHref("home", "subs"), "/dashboard?mobile=menu");
});

test("memo links keep live UUIDs, demo IDs and unrelated return parameters", () => {
  const liveId = "fbb0d67a-bef6-44d2-887d-14e43e7a2cb9";
  for (const id of [liveId, 14]) {
    const url = new URL(mobileMemoHref(id), "https://dayflow.test");
    assert.equal(url.pathname, "/dashboard/memo");
    assert.equal(url.searchParams.get("id"), String(id));
    assert.equal(readRoute(url.href).memoId, String(id));
  }
  assert.equal(readRoute(`/dashboard/calendar?id=${liveId}`).memoId, undefined);
  assert.equal(
    mobileMemoListHref(`?id=${liveId}&upgraded=1`, "#list"),
    "/dashboard/memo?upgraded=1#list",
  );
});
