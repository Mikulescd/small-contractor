import { LogOutIcon } from "lucide-react";

import { signOut } from "@/app/actions/auth";
import { Button } from "@/components/ui/button";

export function SignOutButton({ size = "default" }: { size?: "default" | "touch" }) {
  return (
    <form action={signOut}>
      <Button type="submit" variant="outline" size={size} className="w-full">
        <LogOutIcon aria-hidden />
        Log out
      </Button>
    </form>
  );
}
