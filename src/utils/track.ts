/** 버튼 클릭 수만 센다 (누가 눌렀는지는 보내지 않는다). 실패해도 화면에는 영향 없음. */
export function trackEvent(name: string): void {
  try {
    const body = JSON.stringify({ name });
    if (navigator.sendBeacon) {
      navigator.sendBeacon('/api/event', new Blob([body], { type: 'application/json' }));
    } else {
      void fetch('/api/event', { method: 'POST', body, keepalive: true });
    }
  } catch {
    // 집계 실패는 무시
  }
}
