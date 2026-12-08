import { Component, type ReactNode } from "react";
import { useProgress } from "@react-three/drei";

const loadingStyle = {
  position: "absolute" as const,
  left: 12,
  top: 12,
  padding: "4px 10px",
  borderRadius: 999,
  background: "rgba(24, 30, 26, 0.72)",
  color: "#f4f6f1",
  fontSize: 12,
  letterSpacing: "0.04em",
  pointerEvents: "none" as const,
};

const errorStyle = {
  display: "flex",
  flexDirection: "column" as const,
  alignItems: "center",
  justifyContent: "center",
  gap: 12,
  height: "100%",
  padding: 24,
  textAlign: "center" as const,
  color: "#3a4038",
};

/** Bottom-left pill shown while GLBs stream in. */
export function SceneLoading() {
  const active = useProgress((state) => state.active);
  const progress = useProgress((state) => state.progress);
  if (!active) {
    return null;
  }
  return (
    <output style={loadingStyle} aria-live="polite">
      Memuat pratinjau… {Math.round(progress)}%
    </output>
  );
}

interface SceneGuardProps {
  readonly children: ReactNode;
}
interface SceneGuardState {
  readonly failed: boolean;
}

/**
 * Catches WebGL/context-creation failures and any error thrown while the
 * scene renders, and offers a retry instead of a blank page.
 */
export class SceneGuard extends Component<SceneGuardProps, SceneGuardState> {
  override state: SceneGuardState = { failed: false };

  static getDerivedStateFromError(): SceneGuardState {
    return { failed: true };
  }

  override render() {
    if (this.state.failed) {
      return (
        <div style={errorStyle} role="alert">
          <p>Pratinjau 3D gagal dimuat.</p>
          <p>Periksa dukungan WebGL di peramban Anda, lalu muat ulang.</p>
          <button type="button" onClick={() => this.setState({ failed: false })}>
            Coba lagi
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
