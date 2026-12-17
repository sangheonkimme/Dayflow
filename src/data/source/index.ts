import { createMockSource } from "@/data/source/mock";
import { createSupabaseSource } from "@/data/source/supabase";
import type { DataSource } from "@/data/source/types";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import type { DataMode } from "@/store/dataMode";

export interface ConfigureOptions {
  mode: DataMode;
  userId: string | null;
}

type LiveSourceFactory = (
  userId: string,
  assertActive: () => void,
  signal: AbortSignal,
) => Promise<DataSource>;

interface SourceAttempt {
  source?: DataSource;
  ready?: Promise<void>;
  controller?: AbortController;
  failed?: boolean;
  invalidated?: boolean;
}

const supersededError = () => new Error("Data source was superseded");

export function createDataSourceController(
  createLiveSource?: LiveSourceFactory,
  startupTimeoutMs = 30_000,
) {
  let configuration: ConfigureOptions = { mode: "live", userId: null };
  let attempt: SourceAttempt = {};

  function resetDataSource(): void {
    const { source, controller } = attempt;
    attempt = {};
    controller?.abort(supersededError());
    if (source) {
      for (const repository of Object.values(source)) repository.store.reset();
    }
  }

  function configureDataSource(next: ConfigureOptions): boolean {
    if (
      !attempt.invalidated &&
      next.mode === configuration.mode &&
      next.userId === configuration.userId
    ) {
      return false;
    }

    configuration = { ...next };
    resetDataSource();
    return true;
  }

  function invalidateLiveSession(userId: string | null): boolean {
    if (
      configuration.mode !== "live" ||
      configuration.userId === userId ||
      attempt.invalidated
    ) {
      return false;
    }
    // Stop requests immediately. Clear snapshots when the dashboard reconciles the session.
    attempt.invalidated = true;
    attempt.controller?.abort(supersededError());
    return true;
  }

  function getDataSource(): DataSource {
    if (!attempt.source) throw new Error("Data source is not ready");
    return attempt.source;
  }

  function getReadyPromise(): Promise<void> {
    if (attempt.invalidated) return Promise.reject(supersededError());
    if (attempt.ready) return attempt.ready;

    const current = attempt;
    const controller = new AbortController();
    current.controller = controller;
    const { signal } = controller;
    const { mode, userId } = configuration;
    const assertActive = () => {
      if (current !== attempt || current.invalidated) {
        throw supersededError();
      }
      signal.throwIfAborted();
    };

    const cancelled = new Promise<never>((_, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), { once: true });
    });
    const timer = setTimeout(() => {
      controller.abort(new Error("Data source initialization timed out"));
    }, startupTimeoutMs);
    const initialize = async () => {
      assertActive();
      let source: DataSource;
      if (mode === "live" && createLiveSource) {
        if (!userId) throw new Error("Live data requires an authenticated user");
        source = await createLiveSource(userId, assertActive, signal);
      } else {
        source = createMockSource({ seed: mode === "mock", assertActive });
      }

      assertActive();
      await Promise.all(Object.values(source).map((repository) => repository.init()));
      assertActive();
      current.source = source;
    };
    current.ready = Promise.race([Promise.resolve().then(initialize), cancelled])
      .catch((error: unknown) => {
        current.failed = true;
        controller.abort(error);
        throw error;
      })
      .finally(() => clearTimeout(timer));

    return current.ready;
  }

  function retryDataSource(): Promise<void> {
    if (attempt.failed && !attempt.invalidated) attempt = {};
    return getReadyPromise();
  }

  function isCurrentRepository(repository: object): boolean {
    return !attempt.invalidated && Object.values(attempt.source ?? {}).includes(repository);
  }

  function isDataSourceReady({ mode, userId }: ConfigureOptions): boolean {
    return (
      attempt.source !== undefined &&
      !attempt.invalidated &&
      configuration.mode === mode &&
      configuration.userId === userId
    );
  }

  return {
    configureDataSource,
    invalidateLiveSession,
    resetDataSource,
    getDataSource,
    getReadyPromise,
    retryDataSource,
    isCurrentRepository,
    isDataSourceReady,
    getCurrentMode: () => configuration.mode,
  };
}

export const {
  configureDataSource,
  invalidateLiveSession,
  resetDataSource,
  getDataSource,
  getReadyPromise,
  retryDataSource,
  isCurrentRepository,
  isDataSourceReady,
  getCurrentMode,
} = createDataSourceController(
  isSupabaseConfigured || process.env.NODE_ENV === "production"
    ? (userId, assertActive, signal) => {
        if (!supabase) throw new Error("Supabase client is unavailable");
        return createSupabaseSource(supabase, userId, assertActive, signal);
      }
    : undefined,
);

export type { DataSource, Repository } from "@/data/source/types";
