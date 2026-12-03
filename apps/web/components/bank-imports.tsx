"use client";

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, CircularProgress } from "@mui/material";
import {
  apiFetch,
  errorMessage,
  formatDate,
} from "@/lib/api";
import { LoadingState, PageHeading } from "./dashboard";
import { useOrganizationId } from "./workspace-shell";
import styles from "./finance-pages.module.css";

interface RowError {
  rowNumber: number;
  code: string;
  message: string;
}

interface BankImportResult {
  import_id: string;
  filename?: string;
  status: string;
  total_rows: number;
  imported_count: number;
  skipped_count: number;
  invalid_count: number;
  row_errors: RowError[];
}

interface BankImportRecord {
  id: string;
  filename: string;
  status: string;
  totalRows: number;
  importedCount: number;
  skippedCount: number;
  invalidCount: number;
  rowErrors: RowError[];
  createdAt: string;
}

export function BankImports() {
  const { organizationId, preview, ready, hasOrganizations, loadError } =
    useOrganizationId();
  const queryClient = useQueryClient();
  const inputRef = useRef<HTMLInputElement>(null);
  const [lastImportId, setLastImportId] = useState("");

  useEffect(() => {
    if (preview) {
      setLastImportId("preview-import");
      return;
    }
    if (!organizationId) {
      setLastImportId("");
      return;
    }
    setLastImportId(
      window.localStorage.getItem(`ledgerai.lastBankImport.${organizationId}`) ??
        "",
    );
  }, [organizationId, preview]);

  const importQuery = useQuery({
    queryKey: ["bank-import", organizationId, lastImportId],
    queryFn: () =>
      apiFetch<{ bank_import: BankImportRecord }>(
        `/bank-imports/${encodeURIComponent(lastImportId)}`,
      ),
    enabled: Boolean(lastImportId && organizationId),
  });

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const data = new FormData();
      data.set("file", file);
      return apiFetch<BankImportResult>("/bank-imports", {
        method: "POST",
        body: data,
      });
    },
    onSuccess: async (result) => {
      window.localStorage.setItem(
        `ledgerai.lastBankImport.${organizationId}`,
        result.import_id,
      );
      setLastImportId(result.import_id);
      await queryClient.invalidateQueries({
        queryKey: ["bank-import", organizationId],
      });
    },
  });

  const chooseFile = (file?: File) => {
    if (!file) return;
    uploadMutation.mutate(file);
    if (inputRef.current) inputRef.current.value = "";
  };

  const summary = uploadMutation.data
    ? {
        filename: undefined,
        status: uploadMutation.data.status,
        totalRows: uploadMutation.data.total_rows,
        importedCount: uploadMutation.data.imported_count,
        skippedCount: uploadMutation.data.skipped_count,
        invalidCount: uploadMutation.data.invalid_count,
        rowErrors: uploadMutation.data.row_errors,
        createdAt: undefined,
      }
    : importQuery.data?.bank_import;

  return (
    <div className={styles.page}>
      <PageHeading
        eyebrow="CASH MOVEMENT / IMPORT"
        title="Bank imports"
        description="Import a CSV statement. Duplicate transactions are skipped and invalid rows are reported before reconciliation."
      />

      <section className={styles.panel} aria-label="Import a bank statement">
        <div className={styles.panelHeader}>
          <h2>Statement file</h2>
        </div>
        <div className={styles.panelBody}>
          <div className={styles.formActions}>
            <Button
              component="label"
              variant="contained"
              disabled={preview || uploadMutation.isPending || !organizationId}
            >
              {uploadMutation.isPending ? (
                <>
                  <CircularProgress size={16} color="inherit" sx={{ mr: 1 }} />
                  Importing…
                </>
              ) : (
                "Choose CSV"
              )}
              {!preview && (
                <input
                  ref={inputRef}
                  hidden
                  type="file"
                  accept=".csv,text/csv"
                  aria-label="Choose bank statement CSV"
                  onChange={(event) => chooseFile(event.target.files?.[0])}
                />
              )}
            </Button>
            <p className={styles.helper}>
              CSV columns: transaction date, amount, currency, description;
              counterparty and reference are optional.
            </p>
          </div>
          {preview && (
            <Alert severity="info" sx={{ mt: 2 }}>
              Sample preview is read-only. Sign in to import a statement.
            </Alert>
          )}
          {uploadMutation.isError && (
            <Alert severity="error" sx={{ mt: 2 }}>
              {errorMessage(uploadMutation.error)}
            </Alert>
          )}
          {loadError && <Alert severity="error" sx={{ mt: 2 }}>{loadError}</Alert>}
          {!ready && !loadError && <LoadingState compact />}
          {ready && !hasOrganizations && (
            <Alert severity="info" sx={{ mt: 2 }}>
              Create a workspace before importing statements.
            </Alert>
          )}
        </div>
      </section>

      {importQuery.isError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          Could not reload the latest import: {errorMessage(importQuery.error)}
        </Alert>
      )}
      {importQuery.isPending && lastImportId && !uploadMutation.data && (
        <LoadingState compact />
      )}
      {summary && (
        <section className={styles.panel} aria-label="Latest bank import result">
          <div className={styles.panelHeader}>
            <h2>Latest import</h2>
            <span className={styles.pill}>
              {summary.status.toLowerCase().replaceAll("_", " ")}
            </span>
          </div>
          <div className={styles.panelBody}>
            <div className={styles.summaryGrid}>
              <Summary label="Rows in file" value={summary.totalRows} />
              <Summary label="Imported" value={summary.importedCount} />
              <Summary label="Duplicates skipped" value={summary.skippedCount} />
              <Summary label="Invalid rows" value={summary.invalidCount} />
            </div>
            <p className={styles.helper}>
              {summary.filename || "Import reference"} ·{" "}
              {summary.createdAt ? formatDate(summary.createdAt) : "Just now"}
            </p>
            {summary.rowErrors.length > 0 && (
              <ul className={styles.rowErrors}>
                {summary.rowErrors.map((rowError) => (
                  <li key={`${rowError.rowNumber}-${rowError.code}`}>
                    Row {rowError.rowNumber}: {rowError.message} ({rowError.code})
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
      {!summary && ready && hasOrganizations && !preview && (
        <section className={styles.panel}>
          <div className={styles.empty}>
            <h3>No statement imported in this browser</h3>
            <p>Choose a CSV above; the latest import reference is kept in this browser.</p>
          </div>
        </section>
      )}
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
