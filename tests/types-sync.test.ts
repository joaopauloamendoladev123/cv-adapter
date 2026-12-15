// Garante (em tempo de compilação) que server/.../app.d.ts acompanha src/server/handler.ts.
import { expect, it } from "vitest";
import type { Deps as Declared } from "../server/supabase/functions/api/app";
import type { Deps as Real } from "../src/server/handler";

const a: Declared = null as unknown as Real;
const b: Real = null as unknown as Declared;
it("tipos do servidor em sincronia", () => expect([a, b]).toHaveLength(2));
