"use client";
import { createContext, useContext } from "react";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export const Membership = createContext<string | null>(null);
export function HeroAction() {
  const email = useContext(Membership);
  return (
    <Link className="btn primary" href={email === "" ? "/join" : "/dashboard"}>
      {email === "" ? "Join the Community" : "My dashboard"} <ArrowUpRight />
    </Link>
  );
}
