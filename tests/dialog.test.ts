import assert from "node:assert/strict";
import test from "node:test";
import { activateDialog } from "@/hooks/useDialog";

function dialogFixture() {
  class Element {
    constructor(readonly children: Element[] = []) {}
    tabIndex = 0;
    isConnected = true;
    ownerDocument = document;
    contains(other: Element | null): boolean {
      return this === other || this.children.some((child) => child.contains(other));
    }
    focus() { document.activeElement = this; }
    querySelectorAll() { return this.children; }
    matches() { return false; }
    closest() { return null; }
    getClientRects() { return [{}]; }
  }

  const document = Object.assign(new EventTarget(), {
    activeElement: null as Element | null,
    defaultView: { HTMLElement: Element, getComputedStyle: () => ({ visibility: "visible" }) },
  });
  const target = (element: Element) => element as unknown as HTMLDivElement;
  function press(key: string, shiftKey = false, isComposing = false) {
    const event = Object.assign(new Event("keydown", { cancelable: true }), {
      key, shiftKey, isComposing,
    });
    document.dispatchEvent(event);
    return event.defaultPrevented;
  }
  return { Element, document, target, press };
}

test("중첩 모달에서는 Esc가 가장 앞쪽 모달만 닫고 포커스를 아래 모달로 돌려준다", () => {
  const { Element, document, target, press } = dialogFixture();
  const opener = new Element();
  const innerOpener = new Element();
  const outer = new Element([innerOpener]);
  const inner = new Element([new Element()]);
  const closed: string[] = [];
  const closeOuter = activateDialog(target(outer), target(opener), () => {
    closed.push("outer");
    closeOuter();
  });
  innerOpener.focus();
  const closeInner = activateDialog(target(inner), target(innerOpener), () => {
    closed.push("inner");
    closeInner();
  });

  assert.equal(press("Escape", false, true), false);
  assert.deepEqual(closed, []);
  assert.equal(press("Escape"), true);
  assert.deepEqual(closed, ["inner"]);
  assert.equal(document.activeElement, innerOpener);
  assert.equal(press("Escape"), true);
  assert.deepEqual(closed, ["inner", "outer"]);
  assert.equal(document.activeElement, opener);
});

test("중첩 모달에서 Tab과 Shift+Tab을 뒤쪽 모달이 가로채지 않는다", () => {
  const { Element, document, target, press } = dialogFixture();
  const opener = new Element();
  const outerButton = new Element();
  const outer = new Element([outerButton]);
  const first = new Element();
  const last = new Element();
  const inner = new Element([first, last]);
  const closeOuter = activateDialog(target(outer), target(opener), () => {});
  const closeInner = activateDialog(target(inner), target(outerButton), () => {});

  first.focus();
  assert.equal(press("Tab"), false);
  assert.equal(document.activeElement, first);
  assert.equal(press("Tab", true), true);
  assert.equal(document.activeElement, last);
  assert.equal(press("Tab"), true);
  assert.equal(document.activeElement, first);

  closeOuter();
  assert.equal(document.activeElement, first);
  assert.equal(press("Tab", true), true);
  assert.equal(document.activeElement, last);
  closeInner();
  assert.equal(document.activeElement, opener);
});

test("부모와 자식 모달이 같이 마운트되면 DOM 안쪽 모달이 우선한다", () => {
  const { Element, document, target, press } = dialogFixture();
  const innerOpener = new Element();
  const innerButton = new Element();
  const inner = new Element([innerButton]);
  const outer = new Element([innerOpener, inner]);
  const closeInner = activateDialog(target(inner), target(innerOpener), () => closeInner());
  const closeOuter = activateDialog(target(outer), null, () => assert.fail("부모 모달이 먼저 닫혔다"));

  assert.equal(document.activeElement, innerButton);
  assert.equal(press("Escape"), true);
  assert.equal(document.activeElement, innerOpener);
  closeOuter();
});
