"use client";

import { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, CircularProgress } from "@mui/material";
import {
  apiFetch,
  errorMessage,
  formatMoney,
  readableStatus,
} from "@/lib/api";
import { ErrorState, LoadingState, PageHeading } from "./dashboard";
import { useOrganizationId } from "./workspace-shell";
import styles from "./finance-pages.module.css";

interface Match {
  id: string;
  invoiceId: string;
  bankTransactionId: string;
  allocatedMinor: string | number;
  score: string | number;
  matchType: string;
  reasonCodes: string[];
  status: string;
}

interface ReconciliationRun {
  id: string;
  status: string;
  bankImportId: string | null;
  candidatesCreated: number;
  errorMessage: string | null;
  createdAt: string;
  matches: Match[];
}

export function Reconciliation() {
  const { organizationId, preview, ready, hasOrganizations, loadError } =
    useOrganizationId();
  const queryClient = useQueryClient();
  const [runId, setRunId] = useState("");
  const [bankImportId, setBankImportId] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (preview) {
      setBankImportId("");
      setRunId("preview-run");
      return;
    }
    if (!organizationId) {
      setBankImportId("");
      setRunId("");
      return;
    }
    setBankImportId(
      window.localStorage.getItem(
        `ledgerai.lastBankImport.${organizationId}`,
      ) ?? "",
    );
    setRunId(
      window.localStorage.getItem(
        `ledgerai.lastReconciliationRun.${organizationId}`,
      ) ?? "",
    );
  }, [organizationId, preview]);

  const runQuery = useQuery({
    queryKey: ["reconciliation", organizationId, runId],
    queryFn: () =>
      apiFetch<{ reconciliation_run: ReconciliationRun }>(
        `/reconciliations/${encodeURIComponent(runId)}`,
      ),
    enabled: Boolean(runId && organizationId),
    refetchInterval: (query) => {
      const status = query.state.data?.reconciliation_run.status;
      return status === "QUEUED" || status === "RUNNING" ? 2_000 : false;
    },
  });

  const startMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ run_id: string; status: string }>("/reconciliations", {
        method: "POST",
        body: JSON.stringify(
          bankImportId ? { bank_import_id: bankImportId } : {},
        ),
      }),
    onSuccess: async ({ run_id }) => {
        window.localStorage.setItem(
          `ledgerai.lastReconciliationRun.${organizationId}`,
          run_id,
        );
      setRunId(run_id);
      setActionError(null);
      await queryClient.invalidateQueries({
        queryKey: ["reconciliation", organizationId],
      });
    },
  });

  const matchMutation = useMutation({
    mutationFn: ({ id, action }: { id: string; action: "confirm" | "reject" }) =>
      apiFetch(`/reconciliation-matches/${id}/${action}`, {
        method: "POST",
      }),
    onSuccess: async () => {
      setActionError(null);
      await queryClient.invalidateQueries({
        queryKey: ["reconciliation", organizationId, runId],
      });
    },
    onError: (error) => setActionError(errorMessage(error)),
  });

  const run = runQuery.data?.reconciliation_run;
  const isRunning = run?.status === "QUEUED" || run?.status === "RUNNING";

  return (
    <div className={styles.page}>
      <PageHeading
        eyebrow="CASH MOVEMENT / MATCHING"
        title="Reconciliation"
        description="Compare validated invoices with imported bank transactions. Suggestions are explainable and require human confirmation."
        action={
          <Button
            variant="contained"
            disabled={preview || !organizationId || startMutation.isPending}
            onClick={() => startMutation.mutate()}
          >
            {startMutation.isPending ? "Starting…" : "Run reconciliation"}
          </Button>
        }
      />

      <section className={styles.panel}>
        <div className={styles.panelHeader}>
          <h2>Run scope</h2>
          {bankImportId ? (
            <span className={styles.pill}>Latest statement selected</span>
          ) : (
            <span className={styles.pill}>All available transactions</span>
          )}
        </div>
        <div className={styles.panelBody}>
          <p className={styles.helper}>
            {bankImportId
              ? `The latest bank import (${bankImportId.slice(0, 8).toUpperCase()}) will be used.`
              : "No bank import has been selected; the API will compare against all eligible transactions."}
          </p>
          {preview && (
            <Alert severity="info" sx={{ mt: 1 }}>
              This run is illustrative. New runs and match decisions are disabled in preview.
            </Alert>
          )}
          {startMutation.isError && (
            <Alert severity="error" sx={{ mt: 1 }}>
              {errorMessage(startMutation.error)}
            </Alert>
          )}
        </div>
      </section>

      {loadError ? (
        <ErrorState message={loadError} />
      ) : !ready ? (
        <LoadingState />
      ) : !hasOrganizations ? (
        <Alert severity="info">Create a workspace before reconciling records.</Alert>
      ) : runQuery.isError ? (
        <Alert severity="error" sx={{ mb: 2 }}>
          {errorMessage(runQuery.error)}
          {!preview && (
            <Button
              size="small"
              onClick={() => {
                window.localStorage.removeItem(
                  `ledgerai.lastReconciliationRun.${organizationId}`,
                );
                setRunId("");
              }}
            >
              Clear saved run
            </Button>
          )}
        </Alert>
      ) : runQuery.isPending ? (
        <LoadingState />
      ) : run ? (
        <>
          {actionError && (
            <Alert severity="error" sx={{ mb: 2 }}>
              {actionError}
            </Alert>
          )}
          <section className={styles.panel} aria-label="Reconciliation run">
            <div className={styles.panelHeader}>
              <div>
                <h2>Latest run</h2>
                <p className={styles.helper}>Run {run.id}</p>
              </div>
              <span className={styles.pill}>
                {isRunning && <CircularProgress size={12} sx={{ mr: 0.75 }} />}
                {readableStatus(run.status)}
              </span>
            </div>
            {run.errorMessage && (
              <Alert severity="error" sx={{ m: 2 }}>
                {run.errorMessage}
              </Alert>
            )}
            <div className={styles.panelBody}>
              <div className={styles.summaryGrid}>
                <Summary label="Candidates created" value={run.candidatesCreated} />
                <Summary label="Matches returned" value={run.matches.length} />
                <Summary
                  label="Awaiting decision"
                  value={run.matches.filter((match) => match.status === "SUGGESTED").length}
                />
                <Summary
                  label="Confirmed"
                  value={run.matches.filter((match) => match.status === "CONFIRMED").length}
                />
              </div>
            </div>
            {run.matches.length ? (
              <div className={styles.matchList}>
                {run.matches.map((match) => (
                  <article key={match.id} className={styles.match}>
                    <div className={styles.matchColumn}>
                      <span>Invoice reference</span>
                      <strong>{match.invoiceId}</strong>
                      <small className={styles.subtle}>
                        Allocation {formatMoney(match.allocatedMinor)}
                      </small>
                    </div>
                    <div className={styles.matchColumn}>
                      <span>Bank transaction · {match.matchType.toLowerCase()}</span>
                      <strong>{match.bankTransactionId}</strong>
                      <small className={styles.subtle}>
                        Match score {Math.round(Number(match.score) * 100)}%
                      </small>
                      <div className={styles.reasonList}>
                        {match.reasonCodes.map((code) => (
                          <span className={styles.reason} key={code}>
                            {readableStatus(code)}
                          </span>
                        ))}
                      </div>
                    </div>
                    <div className={styles.matchActions}>
                      <span className={styles.pill}>{readableStatus(match.status)}</span>
                      {match.status === "SUGGESTED" && (
                        <div className={styles.formActions} style={{ marginTop: 8 }}>
                          <Button
                            size="small"
                            variant="contained"
                            disabled={preview || matchMutation.isPending}
                            onClick={() =>
                              matchMutation.mutate({ id: match.id, action: "confirm" })
                            }
                          >
                            Confirm
                          </Button>
                          <Button
                            size="small"
                            color="error"
                            disabled={preview || matchMutation.isPending}
                            onClick={() =>
                              matchMutation.mutate({ id: match.id, action: "reject" })
                            }
                          >
                            Reject
                          </Button>
                        </div>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className={styles.empty}>
                <h3>No match candidates</h3>
                <p>Run a reconciliation after validated invoices and statement transactions are available.</p>
              </div>
            )}
          </section>
        </>
      ) : null}
    </div>
  );
}

function Summary({ label, value }: { label: string; value: number }) {
  return (
    <div className={styles.summaryItem}>
      <span>{label}</span>
      <strong>{value.toLocaleString("en-IN")}</strong>
    </div>
  );
}
