import type { AgreementStatus } from "./queries";

export const STATUS_LABELS: Record<AgreementStatus, string> = {
  waiting_rep: "Waiting for the rep to sign",
  waiting_owner: "Waiting for an owner to sign",
  signed: "Signed",
  declined: "Declined",
  cancelled: "Cancelled",
};
