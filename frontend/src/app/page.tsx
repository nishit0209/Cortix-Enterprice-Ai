import type { Metadata } from "next";
import { LandingPage } from "@/components/landing/landing-page";

export const metadata: Metadata = {
  title: { absolute: "Cortix Enterprise AI — Ask your data anything" },
  description:
    "Cortix connects, cleans and governs company data, then lets anyone ask questions in plain language, predict outcomes with no-code ML and search documents with page citations — in one privacy-first platform.",
};

/** Public landing page. The "Log in to dashboard" buttons go to /login, which forwards signed-in users to their workspace. */
export default function Home() {
  return <LandingPage />;
}
