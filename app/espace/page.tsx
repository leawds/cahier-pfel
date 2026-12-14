import { redirect } from "next/navigation";
import { requireUser } from "@/lib/access";
import { homeFor } from "@/components/shell";
export default async function Page(){const user=await requireUser();redirect(homeFor[user.role]);}
