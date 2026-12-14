import Link from "next/link";
import { Brand } from "@/components/brand";
export default function NotFound(){return <main className="wrap public-section"><Brand/><h1 style={{marginTop:40}}>Page indisponible.</h1><p className="lede">Cette page n’existe pas ou ton compte n’y a pas accès.</p><Link className="primary-link section-link" href="/">Revenir à l’accueil</Link></main>;}
