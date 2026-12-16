import { ButtonLink } from "@/components/button-link";


export default function NotFound() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">Not found</h1>
      <p className="text-muted-foreground">This page doesn&apos;t exist, or you don&apos;t have access to it.</p>
      <ButtonLink size="touch" href="/jobs">
        Go to Jobs
      </ButtonLink>
    </main>
  );
}
