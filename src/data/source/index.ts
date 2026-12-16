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
) => Promise<DataSource>;

interface SourceAttempt {
  source?: DataSource;
  ready?: Promise<void>;
  failed?: boolean;
  invalidated?: boolean;
}

export function createDataSourceController(createLiveSource?: LiveSourceFactory) {
  let configuration: ConfigureOptions = { mode: "live", userId: null };
  let attempt: SourceAttempt = {};

  function resetDataSource(): void {
    const { source } = attempt;
    attempt = {};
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
    return true;
  }

  function getDataSource(): DataSource {
    if (!attempt.source) throw new Error("Data source is not ready");
    return attempt.source;
  }

  function getReadyPromise(): Promise<void> {
    if (attempt.ready) return attempt.ready;

    const current = attempt;
    const { mode, userId } = configuration;
    const assertActive = () => {
      if (current !== attempt || current.invalidated) {
        throw new Error("Data source was superseded");
      }
    };

    current.ready = Promise.resolve()
      .then(async () => {
        assertActive();
        let source: DataSource;
        if (mode === "live" && createLiveSource) {
          if (!userId) throw new Error("Live data requires an authenticated user");
          source = await createLiveSource(userId, assertActive);
        } else {
          source = createMockSource({ seed: mode === "mock" });
        }

        assertActive();
        await Promise.all(Object.values(source).map((repository) => repository.init()));
        assertActive();
        current.source = source;
      })
      .catch((error: unknown) => {
        current.failed = true;
        throw error;
      });

    return current.ready;
  }

  function retryDataSource(): Promise<void> {
    if (attempt.failed) attempt = {};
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
    ? (userId, assertActive) => {
        if (!supabase) throw new Error("Supabase client is unavailable");
        return createSupabaseSource(supabase, userId, assertActive);
      }
    : undefined,
);

export type { DataSource, Repository } from "@/data/source/types";
