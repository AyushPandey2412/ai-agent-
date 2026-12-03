"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Button } from "@mui/material";
import {
  apiFetch,
  errorMessage,
  type Invoice,
} from "@/lib/api";
import { ErrorState, InvoiceTable, LoadingState, PageHeading } from "./dashboard";
import { useOrganizationId } from "./workspace-shell";
import styles from "./records.module.css";

interface InvoiceResponse {
  invoices: Invoice[];
  pagination: { total: number; limit: number; offset: number };
}

const PAGE_SIZE = 20;

export function InvoiceList() {
  const { organizationId, ready, hasOrganizations, loadError } =
    useOrganizationId();
  const [offset, setOffset] = useState(0);
  const invoicesQuery = useQuery({
    queryKey: ["invoices", organizationId, offset],
    queryFn: () =>
      apiFetch<InvoiceResponse>(
        `/invoices?limit=${PAGE_SIZE}&offset=${offset}`,
      ),
    enabled: Boolean(organizationId),
  });

  return (
    <div className={styles.page}>
      <PageHeading
        eyebrow="RECORDS / INVOICES"
        title="Invoices"
        description="Review extracted invoice values and their validation state."
      />
      {loadError ? (
        <ErrorState message={loadError} />
      ) : !ready ? (
        <LoadingState />
      ) : !hasOrganizations ? (
        <ErrorState message="Create a workspace from the overview before viewing invoices." />
      ) : invoicesQuery.isError ? (
        <ErrorState message={errorMessage(invoicesQuery.error)} />
      ) : invoicesQuery.isPending ? (
        <LoadingState />
      ) : (
        <section className={styles.panel} aria-label="Invoices">
          {invoicesQuery.data.invoices.length ? (
            <>
              <InvoiceTable invoices={invoicesQuery.data.invoices} />
              <div className={styles.pager}>
                <span>
                  {invoicesQuery.data.pagination.total === 0
                    ? "No records"
                    : `${offset + 1}–${Math.min(
                        offset + invoicesQuery.data.invoices.length,
                        invoicesQuery.data.pagination.total,
                      )} of ${invoicesQuery.data.pagination.total}`}
                </span>
                <Button
                  size="small"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
                >
                  Previous
                </Button>
                <Button
                  size="small"
                  disabled={
                    offset + PAGE_SIZE >= invoicesQuery.data.pagination.total
                  }
                  onClick={() => setOffset(offset + PAGE_SIZE)}
                >
                  Next
                </Button>
              </div>
            </>
          ) : (
            <div className={styles.empty}>
              <h2>No invoices to show</h2>
              <p>Invoices appear here after a document has been processed.</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
