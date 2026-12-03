import type { ReviewTaskStatus } from "../../database/models/review-task.model.js";

export interface ListReviewsQuery {
  status?: ReviewTaskStatus;
  limit: number;
  offset: number;
}
