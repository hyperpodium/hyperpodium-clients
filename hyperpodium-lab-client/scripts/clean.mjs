// Removes the previous build so a deleted source file never ships from a stale dist/.
import { rmSync } from "node:fs";

rmSync(new URL("../dist", import.meta.url), { recursive: true, force: true });
