import { redirect } from "next/navigation";
import { DEFAULT_AFTER_AUTH } from "@/lib/auth/flow";

// 온보딩(용도·월급일·관심 카테고리) 화면은 고른 값을 저장하거나 쓰는 곳이 없어 내렸다.
// 가입 후에는 바로 대시보드로 간다. 예전 주소로 들어와도 대시보드로 보낸다.
export default function OnboardingPage() {
  redirect(DEFAULT_AFTER_AUTH);
}
