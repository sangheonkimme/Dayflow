import { redirect } from "next/navigation";

// 가계부는 거래 화면으로 합쳐졌다 (docs/redesign-2026-12.md §5.1 · §5.3).
export default function Page() {
  redirect("/dashboard/txns");
}
