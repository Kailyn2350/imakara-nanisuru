/** 아직 완성되지 않은 기능은 기본으로 숨긴다. .env에 VITE_... = true를 넣으면 표시된다. */
export const SHOW_AD_SLOT = import.meta.env.VITE_SHOW_AD_SLOT === 'true';
// 유료 버전은 '준비 중'으로 솔직하게 보여 주고 관심 클릭 수를 센다 (끄려면 VITE_SHOW_PRO_PREVIEW=false)
export const SHOW_PRO_PREVIEW = import.meta.env.VITE_SHOW_PRO_PREVIEW !== 'false';
