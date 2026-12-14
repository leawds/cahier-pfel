import type { Metadata } from "next";
import { StudyAssistant } from "@/components/study-assistant";
import { getCurrentUser } from "@/lib/access";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Cahier · Plateforme pédagogique", template: "%s · Cahier" },
  description: "Les cours, les supports et les échanges réunis dans un espace de travail.",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  return <html lang="fr">
    <body>
      {user?.role === "STUDENT" ? <StudyAssistant key={user.id}>{children}</StudyAssistant> : children}
    </body>
  </html>;
}

