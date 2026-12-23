import type { Metadata } from "next";
import { SetupView } from "@/components/projects/SetupView";

export const metadata: Metadata = { title: "Setup" };

export default function SetupPage() {
  return <SetupView />;
}
