import type { NextConfig } from "next";

// 테스트 서버(npm run dev:e2e)만 E2E=1 로 켜진다 — 로컬 Docker 테스트 DB를 보고, 빌드 폴더도 따로 써서
// 켜 둔 개발 서버(3000, .next)와 부딪히지 않는다. 배포·평소 개발에는 E2E가 없어 아래 운영 값 그대로다.
const isE2E = process.env.E2E === "1";

const nextConfig: NextConfig = {
  ...(isE2E ? { distDir: ".next-e2e" } : {}),
  devIndicators: false,
  // 개발 서버를 같은 와이파이의 휴대폰에서 열어볼 때(http://맥IP:3000) 개발용 파일 요청이 막히지 않게 허용 — 개발 모드에서만 쓰인다
  allowedDevOrigins: ["192.168.*.*"],
  serverExternalPackages: ["solapi"],
  env: {
    NEXT_PUBLIC_PORTONE_STORE_ID: "store-7c632ee3-f3ec-47d9-9c8c-bb3f28b36924",
    NEXT_PUBLIC_PORTONE_CHANNEL_KEY: "channel-key-7c495eb2-40e6-4994-8896-ebe4d5d3fee7",
    NEXT_PUBLIC_SUPABASE_URL: isE2E ? process.env.NEXT_PUBLIC_SUPABASE_URL! : "https://ziqatrvwyfvoscfmaaoi.supabase.co",
    NEXT_PUBLIC_SUPABASE_ANON_KEY: isE2E ? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! : "sb_publishable_di62Rtm8LjKeDaOYZpXolQ_kiOrKf8K",
    NEXT_PUBLIC_SITE_URL: isE2E ? "http://localhost:3100" : "https://www.flo-aide.com",
  },
  experimental: {
    reactCompiler: true,
  },
  images: {
    // 사진 변환(/_next/image)은 Cloudflare Worker CPU를 써서 끈다 — 사진은 원래 주소(Supabase·public)에서 바로 받는다.
    // 대신 업로드할 때 크기를 줄이고(상품 1200px·로고 512px WebP) 목록용 작은 사진(_thumb)을 함께 만든다 (src/lib/imageThumb.ts)
    unoptimized: true,
    remotePatterns: [
      { protocol: "https", hostname: "*.supabase.co" },
      ...(isE2E ? [{ protocol: "http" as const, hostname: "127.0.0.1" }] : []),
    ],
  },
};

export default nextConfig;
