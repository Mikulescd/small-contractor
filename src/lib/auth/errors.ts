/** Turn Supabase auth errors into messages a roofer would understand. */
export function friendlyAuthError(error: { message?: string; code?: string } | null | undefined): string {
  const code = error?.code ?? "";
  const message = (error?.message ?? "").toLowerCase();

  if (code === "invalid_credentials" || message.includes("invalid login credentials")) {
    return "Email or password is incorrect.";
  }
  if (code === "user_already_exists" || code === "email_exists" || message.includes("already registered")) {
    return "An account with this email already exists. Try logging in.";
  }
  if (code === "email_not_confirmed" || message.includes("email not confirmed")) {
    return "Please confirm your email first. Check your inbox for the link.";
  }
  // Before weak_password: its message also says "password should be".
  if (code === "same_password") {
    return "That's already your password. Choose a different one.";
  }
  if (code === "weak_password" || message.includes("password should be")) {
    return "That password is too weak. Use at least 8 characters.";
  }
  if (code === "over_request_rate_limit" || code === "over_email_send_rate_limit" || message.includes("rate limit")) {
    return "Too many attempts. Please wait a minute and try again.";
  }
  return "Something went wrong. Please try again.";
}
