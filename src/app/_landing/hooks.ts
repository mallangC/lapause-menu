"use client";

import { useEffect, useRef, useState } from "react";

// 새 랜딩 애니메이션 훅 — NewLanding·Story 가 같이 쓴다

/** 화면에 들어오면 true (한 번만) */
// opts.rootMargin: 화면 아래쪽을 덜 쳐서 더 올라와야 보인 걸로 / opts.afterScroll: 한 번이라도 스크롤한 뒤에만 (큰 화면에서 첫 화면을 읽는 중에 시작되지 않게)
// opts.repeat: 화면 밖으로 완전히 나가면 false 로 돌려서, 다시 들어올 때마다 처음부터 재생
export function useInView<E extends Element>(threshold = 0.35, opts: { rootMargin?: string; afterScroll?: boolean; repeat?: boolean } = {}) {
  const ref = useRef<E>(null);
  const [seen, setSeen] = useState(false);
  const { rootMargin = "0px", afterScroll = false, repeat = false } = opts;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let inView = false;
    const scrolled = () => !afterScroll || window.scrollY > 40;
    const check = () => {
      if (inView && scrolled()) {
        setSeen(true);
        if (repeat) return;
        io.disconnect();
        window.removeEventListener("scroll", check);
      }
    };
    const io = new IntersectionObserver(
      ([e]) => {
        inView = e.isIntersecting;
        check();
      },
      { threshold, rootMargin },
    );
    io.observe(el);
    // 완전히 벗어나면 되돌림 (repeat 일 때만)
    const out = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) setSeen(false);
    });
    if (repeat) out.observe(el);
    if (afterScroll) window.addEventListener("scroll", check, { passive: true });
    return () => {
      io.disconnect();
      out.disconnect();
      window.removeEventListener("scroll", check);
    };
  }, [threshold, rootMargin, afterScroll, repeat]);
  return [ref, seen] as const;
}

/** 시각 목록대로 단계를 올린다 (움직임 줄이기면 바로 끝 단계). start 가 false 로 돌아가면 처음 단계로 */
export function usePhases(start: boolean, times: number[]) {
  const [phase, setPhase] = useState(0);
  const key = times.join(",");
  useEffect(() => {
    if (!start) {
      setPhase(0);
      return;
    }
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setPhase(times.length);
      return;
    }
    const timers = times.map((ms, i) => setTimeout(() => setPhase(i + 1), ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, key]);
  return phase;
}
