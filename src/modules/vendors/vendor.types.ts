export interface CreateVendorInput {
  name: string;
  gstin?: string;
  address?: string;
}

export interface ListVendorsQuery {
  limit: number;
  offset: number;
}
