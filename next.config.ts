import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The ffmpeg binary isn't imported as code, so tell the bundler to ship it with the video route
  outputFileTracingIncludes: {
    "/api/recipes/import/video/[id]": ["./node_modules/ffmpeg-static/ffmpeg"],
  },
};

export default nextConfig;
