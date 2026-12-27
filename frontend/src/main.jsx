import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/index.css";
import App from "./App";
import { AppearanceProvider } from "./context/AppearanceContext";
import { AuthProvider } from "./context/AuthContext";
import { Toaster } from "./components/ui/Toaster";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <AppearanceProvider>
      <AuthProvider>
        <App />
        <Toaster />
      </AuthProvider>
    </AppearanceProvider>
  </StrictMode>
);
