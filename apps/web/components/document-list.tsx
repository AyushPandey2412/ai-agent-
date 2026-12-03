"use client";

import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert, Button, CircularProgress } from "@mui/material";
import {
  apiFetch,
  errorMessage,
  formatDate,
  type DocumentRecord,
} from "@/lib/api";
import { ErrorState, LoadingState, PageHeading, Status } from "./dashboard";
import { useOrganizationId } from "./workspace-shell";
import styles from "./records.module.css";

interface DocumentResponse {
  documents: DocumentRecord[];
  pagination: { total: number };
}

export function DocumentList() {
  const { organizationId, ready, hasOrganizations, loadError, preview } =
    useOrganizationId();
  const queryClient = useQueryClient();
  const fileInput = useRef<HTMLInputElement>(null);
  const [uploadMessage, setUploadMessage] = useState<string | null>(null);
  const documentsQuery = useQuery({
    queryKey: ["documents", organizationId],
    queryFn: () =>
      apiFetch<DocumentResponse>("/documents?limit=100&offset=0"),
    enabled: Boolean(organizationId),
  });
  const uploadMutation = useMutation({
    mutationFn: async (file: File) => {
      const formData = new FormData();
      formData.set("file", file);
      return apiFetch<{ document_id: string; status: string }>("/documents", {
        method: "POST",
        body: formData,
      });
    },
    onSuccess: async () => {
      setUploadMessage("Document received. Processing will update its status.");
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["documents", organizationId] }),
        queryClient.invalidateQueries({ queryKey: ["documents", organizationId, "count"] }),
        queryClient.invalidateQueries({ queryKey: ["invoices", organizationId] }),
      ]);
    },
  });

  const chooseFile = (file?: File) => {
    if (!file) return;
    setUploadMessage(null);
    uploadMutation.mutate(file);
    if (fileInput.current) fileInput.current.value = "";
  };

  return (
    <div className={styles.page}>
      <PageHeading
        eyebrow="WORKFLOW / SOURCE FILES"
        title="Documents"
        description="Add a PDF, JPEG or PNG invoice. LedgerAI checks the file and queues it for extraction."
      />
      <section className={styles.uploadPanel} aria-label="Upload an invoice">
        <div className={styles.uploadCopy}>
          <strong>Bring an invoice into the workflow</strong>
          <p>PDF, JPEG or PNG</p>
        </div>
        <div className={styles.uploadControls}>
          <Button
            variant="contained"
            component="label"
            disabled={preview || uploadMutation.isPending}
          >
            {uploadMutation.isPending ? (
              <>
                <CircularProgress size={16} color="inherit" sx={{ mr: 1 }} />
                Uploading…
              </>
            ) : (
              "Choose file"
            )}
            {!preview && (
              <input
                ref={fileInput}
                className={styles.fileInput}
                type="file"
                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                aria-label="Choose invoice document"
                onChange={(event) => chooseFile(event.target.files?.[0])}
              />
            )}
          </Button>
          {preview && (
            <p className={styles.previewNote}>
              Uploads are unavailable in preview mode.
            </p>
          )}
        </div>
      </section>

      <div className={styles.feedback}>
        {uploadMessage && <Alert severity="success">{uploadMessage}</Alert>}
        {uploadMutation.isError && (
          <Alert severity="error">{errorMessage(uploadMutation.error)}</Alert>
        )}
      </div>

      {loadError ? (
        <ErrorState message={loadError} />
      ) : !ready ? (
        <LoadingState />
      ) : !hasOrganizations ? (
        <ErrorState message="Create a workspace from the overview before uploading documents." />
      ) : documentsQuery.isError ? (
        <ErrorState message={errorMessage(documentsQuery.error)} />
      ) : documentsQuery.isPending ? (
        <LoadingState />
      ) : (
        <section className={styles.panel} aria-label="Uploaded documents">
          {documentsQuery.data.documents.length ? (
            <div className={styles.tableWrap}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th scope="col">Source file</th>
                    <th scope="col">Received</th>
                    <th scope="col">Format</th>
                    <th scope="col">Processing state</th>
                  </tr>
                </thead>
                <tbody>
                  {documentsQuery.data.documents.map((document) => (
                    <tr key={document.id}>
                      <td>
                        <span className={styles.strong}>
                          {document.originalFilename}
                        </span>
                        <span className={styles.subtle}>
                          Ref. {document.id.slice(0, 8).toUpperCase()}
                        </span>
                      </td>
                      <td>{formatDate(document.createdAt)}</td>
                      <td>
                        {document.mimeType
                          .replace("application/", "")
                          .replace("image/", "")
                          .toUpperCase()}
                      </td>
                      <td>
                        <Status status={document.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className={styles.empty}>
              <h2>No source files yet</h2>
              <p>Choose an invoice file above to create the first record.</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
