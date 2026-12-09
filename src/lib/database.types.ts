// PLACEHOLDER — replace by running:
//   supabase gen types typescript --local > src/lib/database.types.ts
// (requires `supabase start`, i.e. Docker running). Done in the database step.

export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: Record<never, never>;
    Views: Record<never, never>;
    Functions: Record<never, never>;
    Enums: Record<never, never>;
    CompositeTypes: Record<never, never>;
  };
};
