export interface ListInvoicesQuery {
  status?: string;
  limit: number;
  offset: number;
}

export interface PatchInvoiceInput {
  invoice_number?: string;
  invoice_date?: string;
  due_date?: string | null;
  currency?: string;
  subtotal_minor?: number;
  cgst_minor?: number;
  sgst_minor?: number;
  igst_minor?: number;
  total_minor?: number;
  reason: string;
}
