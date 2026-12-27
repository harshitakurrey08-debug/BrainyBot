import { Toaster as SonnerToaster } from "sonner";
import { useAppearance } from "../../hooks/useAppearance";

export function Toaster() {
  const { activeTheme } = useAppearance();

  return (
    <SonnerToaster
      position="bottom-right"
      theme={activeTheme.mode}
      toastOptions={{
        style: {
          background: "var(--bb-surface)",
          color: "var(--bb-text)",
          border: "1px solid var(--bb-border-strong)",
          borderRadius: "var(--bb-radius)",
          fontFamily: "var(--bb-font-body)",
          boxShadow: "var(--bb-shadow-md)",
        },
      }}
    />
  );
}
