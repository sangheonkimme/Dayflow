export type SaveStatus = "idle" | "saving" | "saved" | "error";

/** 같은 레코드의 변경을 순서대로 저장하고 실패한 값을 재시도에 남긴다. */
export function createSaveQueue<Patch extends object>(
  persist: (patch: Patch) => Promise<void>,
  setStatus: (status: SaveStatus) => void,
) {
  let pending: Patch | undefined;
  let writing: Promise<boolean> | undefined;

  function flush(): Promise<boolean> {
    if (writing) return writing;
    if (!pending) return Promise.resolve(true);

    setStatus("saving");
    writing = Promise.resolve().then(async () => {
      while (pending) {
        const patch = pending;
        pending = undefined;
        try {
          await persist(patch);
        } catch {
          pending = Object.assign({}, patch, pending);
          writing = undefined;
          setStatus("error");
          return false;
        }
      }
      writing = undefined;
      setStatus("saved");
      return true;
    });
    return writing;
  }

  return {
    flush,
    isWriting: () => Boolean(writing),
    save(patch: Patch) {
      pending = Object.assign({}, pending, patch);
      return flush();
    },
  };
}
