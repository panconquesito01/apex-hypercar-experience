// Chrome con la GPU dedicada (Windows ignora powerPreference en portátiles híbridos).
import { chromium } from '@playwright/test';
export const GPU_ARGS = ['--force_high_performance_gpu', '--use-angle=d3d11', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required', '--mute-audio'];
export const launch = (o = {}) => chromium.launch({ channel: 'chrome', headless: true, args: GPU_ARGS, ...o });
export const BASE = process.env.APEX_URL ?? 'http://127.0.0.1:5273';
