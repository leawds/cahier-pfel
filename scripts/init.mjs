import { randomBytes } from "node:crypto";
import { writeFileSync } from "node:fs";
try {
  writeFileSync(".env.local","BETTER_AUTH_URL=http://127.0.0.1:3072\nBETTER_AUTH_SECRET="+randomBytes(32).toString("hex")+"\n",{flag:"wx"});
  console.log("Configuration locale créée.");
} catch (error) {
  if (error.code!=="EEXIST") throw error;
  console.log("Configuration locale déjà présente.");
}
