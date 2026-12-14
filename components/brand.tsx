import { BookOpen } from "lucide-react";
import Link from "next/link";
export function Brand() {
  return <Link className="brand" href="/" aria-label="Cahier, accueil"><span className="brand-icon"><BookOpen size={20} strokeWidth={1.8}/></span><span>Cahier<span className="brand-period">.</span></span></Link>;
}
