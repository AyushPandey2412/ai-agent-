"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { Alert, Button, CircularProgress, TextField } from "@mui/material";
import { useForm } from "react-hook-form";
import { z } from "zod";
import styles from "./login.module.css";

const credentialsSchema = z.object({
  email: z.string().trim().email("Enter a valid email address"),
  password: z.string().min(8, "Use at least 8 characters"),
});

type Credentials = z.infer<typeof credentialsSchema>;

export default function LoginPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "register">("login");
  const [requestError, setRequestError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<Credentials>({
    resolver: zodResolver(credentialsSchema),
    defaultValues: { email: "", password: "" },
  });

  const onSubmit = handleSubmit(async (credentials) => {
    setRequestError(null);
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(credentials),
      });
      const body: unknown = await response.json();

      if (!response.ok) {
        const message =
          typeof body === "object" &&
          body !== null &&
          "message" in body &&
          typeof body.message === "string"
            ? body.message
            : "Unable to sign in. Please try again.";
        setRequestError(message);
        return;
      }

      router.replace("/app");
      router.refresh();
    } catch {
      setRequestError("Could not reach LedgerAI. Check that the API is running.");
    }
  });

  return (
    <main className={styles.page}>
      <section className={styles.story} aria-label="About LedgerAI">
        <a className={styles.wordmark} href="/" aria-label="LedgerAI home">
          <span className={styles.mark} aria-hidden="true">
            L
          </span>
          LedgerAI
        </a>
        <div className={styles.storyCopy}>
          <p className={styles.kicker}>FINANCE OPERATIONS</p>
          <h1>From document to decision, with a clear trail.</h1>
          <p>
            Bring invoice capture, review and reconciliation into one
            accountable workflow.
          </p>
        </div>
        <p className={styles.storyFoot}>Records stay yours. Decisions stay human.</p>
      </section>

      <section className={styles.formSide}>
        <div className={styles.mobileBrand}>
          <span className={styles.mark} aria-hidden="true">
            L
          </span>
          LedgerAI
        </div>
        <div className={styles.formWrap}>
          <div className={styles.formHeading}>
            <p className={styles.kicker}>YOUR WORKSPACE</p>
            <h2>{mode === "login" ? "Welcome back" : "Create your account"}</h2>
            <p>
              {mode === "login"
                ? "Sign in to pick up where your finance team left off."
                : "Create an account to set up your LedgerAI workspace."}
            </p>
          </div>

          <form onSubmit={onSubmit} className={styles.form} noValidate>
            {requestError && (
              <Alert severity="error" role="alert">
                {requestError}
              </Alert>
            )}
            <TextField
              label="Work email"
              type="email"
              autoComplete="email"
              fullWidth
              {...register("email")}
              error={Boolean(errors.email)}
              helperText={errors.email?.message}
            />
            <TextField
              label="Password"
              type="password"
              autoComplete={mode === "login" ? "current-password" : "new-password"}
              fullWidth
              {...register("password")}
              error={Boolean(errors.password)}
              helperText={errors.password?.message}
            />
            <Button
              type="submit"
              variant="contained"
              size="large"
              disabled={isSubmitting}
              fullWidth
            >
              {isSubmitting ? (
                <CircularProgress size={20} color="inherit" />
              ) : mode === "login" ? (
                "Sign in"
              ) : (
                "Create account"
              )}
            </Button>
          </form>

          <p className={styles.switchMode}>
            {mode === "login" ? "New to LedgerAI?" : "Already have an account?"}{" "}
            <button
              type="button"
              onClick={() => {
                setRequestError(null);
                setMode(mode === "login" ? "register" : "login");
              }}
            >
              {mode === "login" ? "Create an account" : "Sign in"}
            </button>
          </p>
          {process.env.NODE_ENV !== "production" && (
            <div className={styles.previewEntry}>
              <span>Just looking around?</span>
              <Button
                component="a"
                href="/api/auth/preview"
                variant="outlined"
                fullWidth
              >
                Open sample UI preview
              </Button>
              <small>Uses sample records. Changes are disabled.</small>
            </div>
          )}
        </div>
        <p className={styles.legal}>Secure access to your organization’s records.</p>
      </section>
    </main>
  );
}
