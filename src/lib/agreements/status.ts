import type { AgreementStatus } from "./queries";

export const STATUS_LABELS: Record<AgreementStatus, string> = {
  waiting_rep: "Waiting for the rep to sign",
  waiting_owner: "Waiting for an owner to sign",
  signed: "Signed",
  declined: "Declined",
  cancelled: "Cancelled",
};

/** How the rep signed, as written in the signing record and on the agreement page. */
export const METHOD_LABELS: Record<"app" | "text" | "email", string> = {
  app: "in the app",
  text: "by text message link",
  email: "by email link",
};
