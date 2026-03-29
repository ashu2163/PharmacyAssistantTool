import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Avoid bundler issues with the OpenAI SDK in App Router.
  serverExternalPackages: ["openai"],
};

export default nextConfig;
