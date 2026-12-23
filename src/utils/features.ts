/** 아직 완성되지 않은 기능은 기본으로 숨긴다. .env에 VITE_... = true를 넣으면 표시된다. */
export const SHOW_AD_SLOT = import.meta.env.VITE_SHOW_AD_SLOT === 'true';
// AI 추천을 무료로 열어 둔 동안은 유료 버전 안내를 숨긴다 (다시 켜려면 VITE_SHOW_PRO_PREVIEW=true)
export const SHOW_PRO_PREVIEW = import.meta.env.VITE_SHOW_PRO_PREVIEW === 'true';
