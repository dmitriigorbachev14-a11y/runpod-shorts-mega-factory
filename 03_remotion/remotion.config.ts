/**
 * Конфиг фабрики. Работает и локально, и на RunPod.
 * Все значения можно переопределить переменными окружения.
 *
 * Примечание: в Node API конфиг не применяется — параметры передаются в вызовы.
 */
import { Config } from "@remotion/cli/config";
import os from "node:os";

const cpus = os.cpus().length || 4;
const envConc = process.env.REMOTION_CONCURRENCY;

// Concurrency: на RunPod считаем от nproc, но не упираемся в память.
Config.setConcurrency(envConc ? Number(envConc) : Math.max(1, Math.min(16, Math.floor(cpus * 0.75))));

Config.setRspack(true);
Config.setEntryPoint("src/index.ts");

// Кадры и кодирование по умолчанию (финальную упаковку делает FFmpeg в render_runpod.sh)
Config.setVideoImageFormat("jpeg");
Config.setJpegQuality(92);
Config.setStillImageFormat("jpeg");
Config.setCodec("h264");
Config.setCrf(18);
Config.setX264Preset("veryfast");
Config.setPixelFormat("yuv420p");
Config.setColorSpace("bt709");
Config.setAudioBitrate("192k");
Config.setEnforceAudioTrack(true);

// Никаких жёстких таймаутов: тяжёлый кадр (4K-видео + шрифты) может собираться минутами.
Config.setDelayRenderTimeoutInMilliseconds(Number(process.env.REMOTION_FRAME_TIMEOUT_MS ?? 10 * 60 * 1000));
Config.setBufferStateDelayInMilliseconds(Number(process.env.REMOTION_BUFFER_DELAY_MS ?? 30 * 1000));

// GPU: angle даёт аппаратное ускорение в headless Chromium на RunPod.
Config.setChromiumOpenGlRenderer((process.env.REMOTION_GL as "angle" | "swangle" | "egl" | "swiftshader") ?? "angle");
Config.setChromiumHeadlessMode(true);

// Кэш: бандл и видео-кэш живут между рендерами, это главный выигрыш на облаке.
Config.setCachingEnabled(true);
Config.setOffthreadVideoCacheSizeInBytes(Number(process.env.REMOTION_VIDEO_CACHE_MB ?? 4096) * 1024 * 1024);

if (process.env.REMOTION_BROWSER_EXECUTABLE) {
  Config.setBrowserExecutable(process.env.REMOTION_BROWSER_EXECUTABLE);
}

Config.setOverwriteOutput(true);
Config.setDefaultPremountInSeconds(2);
