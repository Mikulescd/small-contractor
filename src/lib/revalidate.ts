import "server-only";

import { revalidatePath } from "next/cache";

/**
 * Call after any data change. Data shows up on several pages (a job appears on its contact's
 * page; a contact's name appears on job pages), and Next.js keeps visited pages around for
 * instant back/forward navigation, so we drop every cached page rather than guess which ones.
 */
export function revalidateApp() {
  revalidatePath("/", "layout");
}
