import { useEffect, useState } from "react";

function localDay() {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

/** 자정 타이머가 절전 중 멈춰도 화면 복귀 시 현지 날짜를 다시 확인한다. */
export function useToday() {
  const [today, setToday] = useState(localDay);
  useEffect(() => {
    let timer: number;
    const refresh = () => {
      window.clearTimeout(timer);
      const day = localDay();
      setToday((prev) => prev.getTime() === day.getTime() ? prev : day);
      const tomorrow = new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1);
      timer = window.setTimeout(refresh, tomorrow.getTime() - Date.now());
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("pageshow", refresh);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("pageshow", refresh);
    };
  }, []);
  return today;
}
