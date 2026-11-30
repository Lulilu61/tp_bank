import { HttpErrorResponse } from '@angular/common/http';
import type { ApiError } from './models/api-error';

function isApiError(value: unknown): value is ApiError {
  return (
    typeof value === 'object' &&
    value !== null &&
    'message' in value &&
    typeof value.message === 'string'
  );
}

// Turns any error into a message we can show to the user
export function apiErrorMessage(error: unknown): string {
  if (error instanceof HttpErrorResponse) {
    if (error.status === 0) {
      return 'The bank cannot be reached. Check your connection and try again.';
    }
    if (isApiError(error.error)) {
      return error.error.message;
    }
  }
  return 'Something went wrong. Try again.';
}