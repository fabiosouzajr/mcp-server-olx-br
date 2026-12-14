import { z } from 'zod';

export type Result<T, E = Error> = { success: true; data: T } | { success: false; error: E };

export type Brand<T, K> = T & { readonly __brand: K };

export interface MCPTool<TArgs = unknown, TResult = unknown> {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: z.ZodSchema<TArgs>;
  execute(args: TArgs, signal?: AbortSignal): Promise<Result<TResult>>;
}

export interface ScraperConfig {
  readonly baseUrl: string;
  readonly timeout: number;
  readonly retries: number;
  readonly userAgent?: string | undefined;
  readonly headless?: boolean | undefined;
}

export const createResult = <T>(data: T): Result<T> => ({
  success: true,
  data,
});

export const createError = <T>(error: Error | string): Result<T> => ({
  success: false,
  error: error instanceof Error ? error : new Error(error),
});

export const isSuccess = <T, E>(result: Result<T, E>): result is { success: true; data: T } =>
  result.success;

export const isError = <T, E>(result: Result<T, E>): result is { success: false; error: E } =>
  !result.success;
