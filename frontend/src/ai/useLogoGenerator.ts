import { useCallback, useEffect, useRef, useState } from "react";
import { requestLogo, type LogoClientOptions } from "./client";
import { generateDemoLogo } from "./demo";
import { DEFAULT_LOGO_STYLE, type LogoErrorCode, type LogoStyle } from "./types";

export type LogoGeneratorStatus = "idle" | "loading" | "ready" | "error";

export interface LogoGeneratorState {
  readonly status: LogoGeneratorStatus;
  /** Data URL of the artwork, ready to be applied as a decal. */
  readonly image: string | null;
  /** True when the artwork comes from the local demo generator. */
  readonly demo: boolean;
  /** Why the fallback was used, null when the service answered. */
  readonly error: LogoErrorCode | null;
  readonly message: string | null;
  /** Provider that produced the artwork, null for the demo logo. */
  readonly provider: string | null;
  readonly transparent: boolean;
}

export interface LogoGeneratorApi extends LogoGeneratorState {
  generate(prompt: string, style?: LogoStyle): Promise<void>;
  reset(): void;
}

export interface UseLogoGeneratorOptions {
  /** Transport settings, forwarded to the client. */
  readonly client?: LogoClientOptions;
  /** Called when the local demo generator takes over. */
  readonly onFallback?: (error: LogoErrorCode, message: string) => void;
}

const INITIAL_STATE: LogoGeneratorState = {
  status: "idle",
  image: null,
  demo: false,
  error: null,
  message: null,
  provider: null,
  transparent: false,
};

/**
 * Generates logos through the AI endpoint and falls back to the local demo
 * generator whenever the service cannot answer.
 */
export function useLogoGenerator(
  options: UseLogoGeneratorOptions = {},
): LogoGeneratorApi {
  const [state, setState] = useState<LogoGeneratorState>(INITIAL_STATE);
  const optionsRef = useRef(options);
  const requestIdRef = useRef(0);
  const controllerRef = useRef<AbortController | null>(null);

  useEffect(() => {
    optionsRef.current = options;
  }, [options]);

  const generate = useCallback(
    async (prompt: string, style: LogoStyle = DEFAULT_LOGO_STYLE) => {
      requestIdRef.current += 1;
      const requestId = requestIdRef.current;

      controllerRef.current?.abort();
      const controller = new AbortController();
      controllerRef.current = controller;

      setState({ ...INITIAL_STATE, status: "loading" });

      const result = await requestLogo(
        { prompt, style },
        { ...optionsRef.current.client, signal: controller.signal },
      );

      if (requestIdRef.current !== requestId) {
        return;
      }

      if (result.ok) {
        setState({
          status: "ready",
          image: result.image,
          demo: false,
          error: null,
          message: null,
          provider: result.provider,
          transparent: result.transparent,
        });
        return;
      }

      try {
        setState({
          status: "ready",
          image: generateDemoLogo(prompt, style),
          demo: true,
          error: result.error,
          message: result.message,
          provider: null,
          transparent: true,
        });
        optionsRef.current.onFallback?.(result.error, result.message);
      } catch {
        setState({
          status: "error",
          image: null,
          demo: false,
          error: "unknown",
          message: "Logo demo tidak dapat dibuat.",
          provider: null,
          transparent: false,
        });
      }
    },
    [],
  );

  const reset = useCallback(() => {
    requestIdRef.current += 1;
    controllerRef.current?.abort();
    controllerRef.current = null;
    setState(INITIAL_STATE);
  }, []);

  return { ...state, generate, reset };
}
