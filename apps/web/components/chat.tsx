"use client";

import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import { Alert, Button, CircularProgress, TextField } from "@mui/material";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { apiFetch, errorMessage } from "@/lib/api";
import { LoadingState, PageHeading } from "./dashboard";
import { useOrganizationId } from "./workspace-shell";
import styles from "./finance-pages.module.css";

const questionSchema = z.object({
  question: z
    .string()
    .trim()
    .min(3, "Ask a little more so LedgerAI can find the right records.")
    .max(1000, "Keep your question under 1,000 characters."),
});

type QuestionForm = z.infer<typeof questionSchema>;

interface Citation {
  invoice_id: string;
  excerpt: string;
}

interface Answer {
  answer: string;
  category: string;
  citations: Citation[];
}

interface Message extends Answer {
  id: string;
  question: string;
}

export function Chat() {
  const { organizationId, preview, ready, hasOrganizations, loadError } =
    useOrganizationId();
  const [messages, setMessages] = useState<Message[]>([]);
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<QuestionForm>({
    resolver: zodResolver(questionSchema),
    defaultValues: { question: "" },
  });

  const askMutation = useMutation({
    mutationFn: (question: string) =>
      apiFetch<Answer>("/chat/ask", {
        method: "POST",
        body: JSON.stringify({ question }),
      }),
    onSuccess: (answer, question) => {
      setMessages((current) => [
        ...current,
        { ...answer, id: crypto.randomUUID(), question },
      ]);
      reset();
    },
  });

  const submit = handleSubmit(({ question }) => askMutation.mutate(question));

  return (
    <div className={styles.page}>
      <PageHeading
        eyebrow="WORKSPACE INTELLIGENCE / RAG"
        title="Ask LedgerAI"
        description="Ask a question about your invoice records. Answers are grounded in workspace data and include source citations."
        action={
          messages.length > 0 ? (
            <Button
              variant="text"
              onClick={() => {
                setMessages([]);
                askMutation.reset();
              }}
            >
              Clear conversation
            </Button>
          ) : undefined
        }
      />

      {loadError ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {loadError}
        </Alert>
      ) : !ready ? (
        <LoadingState />
      ) : !hasOrganizations ? (
        <Alert severity="info" sx={{ mb: 2 }}>
          Create a workspace before asking about its records.
        </Alert>
      ) : null}

      {askMutation.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {errorMessage(askMutation.error)}
        </Alert>
      )}

      <section className={`${styles.panel} ${styles.chatPanel}`}>
        <div
          className={styles.chatMessages}
          aria-live="polite"
          aria-label="Conversation"
        >
          {messages.length === 0 ? (
            <div className={styles.chatWelcome}>
              Ask about invoices, vendors, due dates or review status. LedgerAI
              will show the records used to form its answer.
              {preview && (
                <p className={styles.helper}>
                  Preview answers use illustrative sample data.
                </p>
              )}
            </div>
          ) : (
            messages.map((message) => (
              <div key={message.id}>
                <article className={`${styles.message} ${styles.messageUser}`}>
                  <span className={styles.messageLabel}>You</span>
                  {message.question}
                </article>
                <article className={styles.message} style={{ marginTop: 10 }}>
                  <span className={styles.messageLabel}>
                    LedgerAI · {message.category}
                  </span>
                  {message.answer}
                  {message.citations.length > 0 && (
                    <div className={styles.citations}>
                      {message.citations.map((citation, index) => (
                        <div
                          className={styles.citation}
                          key={`${citation.invoice_id}-${index}`}
                        >
                          <strong>Invoice {citation.invoice_id}</strong>:{" "}
                          {citation.excerpt}
                        </div>
                      ))}
                    </div>
                  )}
                </article>
              </div>
            ))
          )}
          {askMutation.isPending && (
            <div className={styles.message} role="status">
              <CircularProgress size={14} sx={{ mr: 1 }} />
              Searching workspace records…
            </div>
          )}
        </div>
        <form className={styles.chatForm} onSubmit={submit}>
          <TextField
            label="Ask about your workspace"
            placeholder="Which invoices are due this month?"
            multiline
            minRows={2}
            maxRows={5}
            fullWidth
            disabled={!ready || !hasOrganizations || askMutation.isPending}
            {...register("question")}
            error={Boolean(errors.question)}
            helperText={errors.question?.message ?? "Do not include passwords or sensitive credentials."}
          />
          <Button
            type="submit"
            variant="contained"
            disabled={
              !ready ||
              !hasOrganizations ||
              askMutation.isPending
            }
          >
            {askMutation.isPending ? "Asking…" : "Ask"}
          </Button>
        </form>
        {preview && (
          <Alert severity="info" square>
            Preview mode does not send questions to the live service.
          </Alert>
        )}
      </section>
    </div>
  );
}
