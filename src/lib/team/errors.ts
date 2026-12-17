/** Messages for errors raised by the invitation functions and guards (see migration 0008). */
export function inviteErrorMessage(error: { code?: string; message?: string } | null | undefined): string {
  switch (error?.code) {
    case "IV404":
      return "This invite isn't valid anymore. Ask for a new link.";
    case "IV410":
      return "This invite has expired. Ask for a new link.";
    case "IV403":
      return "This invite is for a different email address. Log in with the invited email.";
    case "IV409":
      return error.message?.includes("this company")
        ? "That person is already on your team."
        : "This email already belongs to another company.";
    case "23505":
      return "That email already has an open invite. Use “New link” on it below.";
    case "42501":
      return "You don't have permission to do that.";
    default:
      return "Something went wrong. Please try again.";
  }
}
