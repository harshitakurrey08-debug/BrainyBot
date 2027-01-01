import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { useAuth } from "../hooks/useAuth";
import { BrandLogo } from "../components/brand/BrandLogo";
import { Card } from "../components/ui/Card";
import { Button } from "../components/ui/Button";
import { FormField, Input } from "../components/ui/Input";

export default function Login({ creating = false }) {
  const { login, register, authError, setAuthError } = useAuth();
  const navigate = useNavigate();
  const { state } = useLocation();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    setError("");
    setAuthError("");
    try {
      if (creating) {
        const password = fields.password;
        if (Array.from(password).length < 15 || new TextEncoder().encode(password).length > 72) {
          setError("Use at least 15 characters and at most 72 UTF-8 bytes.");
          return;
        }
        await register(fields);
        toast.success("Account created. Log in to continue.");
        navigate("/login", { replace: true, state });
      } else {
        await login(fields);

      }
    } catch (err) {
      const data = err.response?.data;
      setError(data?.error || data?.message || "Unable to continue. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="bb-ambient-banner min-h-dvh grid place-items-center p-4">
      <Card elevated className="w-full max-w-md p-6 sm:p-9">
        <Link to="/"><BrandLogo showTagline /></Link>
        <h1 className="mt-7 mb-5 text-2xl font-bold">{creating ? "Create your account" : "Welcome back"}</h1>
        <form onSubmit={submit} className="grid gap-4">
          {creating && <FormField label="Name" htmlFor="name">
            <Input id="name" name="name" autoComplete="name" minLength={2} maxLength={100} required />
          </FormField>}
          <FormField label="Email" htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="email" maxLength={254} required />
          </FormField>
          <FormField label="Password" htmlFor="password" hint={creating ? "At least 15 characters, up to 72 UTF-8 bytes. Some characters use multiple bytes." : undefined}>
            <Input id="password" name="password" type="password" autoComplete={creating ? "new-password" : "current-password"} maxLength={creating ? undefined : 128} required />
          </FormField>
          {(error || authError) && <p role="alert" className="text-sm text-(--bb-error)">{error || authError}</p>}
          <Button type="submit" loading={busy}>{creating ? "Create account" : "Log in"}</Button>
        </form>
        <p className="mt-6 text-sm text-muted">
          {creating ? "Already have an account? " : "New to BrainyBot? "}
          <Link className="text-ink underline" state={state} to={creating ? "/login" : "/register"}>{creating ? "Log in" : "Create account"}</Link>
        </p>
      </Card>
    </main>
  );
}
