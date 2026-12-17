import { t } from './i18n';
import type { LocationState } from '../types/place';

const EARTH_RADIUS_METERS = 6371000;
const WALKING_METERS_PER_MINUTE = 80;

export type LocationErrorCode = 'PERMISSION_DENIED' | 'POSITION_UNAVAILABLE' | 'TIMEOUT' | 'UNSUPPORTED';

export interface LocationResult {
  ok: true;
  location: LocationState;
}

export interface LocationError {
  ok: false;
  code: LocationErrorCode;
}

/**
 * Capacitor 전환 시 이 함수 내부만 @capacitor/geolocation으로 교체하면
 * 앱 전체의 위치 조회 인터페이스를 그대로 유지할 수 있습니다.
 */
export function getCurrentLocation(timeoutMs = 8000): Promise<LocationResult | LocationError> {
  return new Promise((resolve) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      resolve({ ok: false, code: 'UNSUPPORTED' });
      return;
    }

    navigator.geolocation.getCurrentPosition(
      (position) => {
        resolve({
          ok: true,
          location: {
            lat: position.coords.latitude,
            lng: position.coords.longitude,
            label: t('location.current'),
            source: 'gps',
          },
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          resolve({ ok: false, code: 'PERMISSION_DENIED' });
        } else if (err.code === err.TIMEOUT) {
          resolve({ ok: false, code: 'TIMEOUT' });
        } else {
          resolve({ ok: false, code: 'POSITION_UNAVAILABLE' });
        }
      },
      {
        enableHighAccuracy: false,
        timeout: timeoutMs,
        maximumAge: 60_000,
      }
    );
  });
}

/**
 * 두 좌표 간 직선 거리를 미터(m) 단위로 계산 (Haversine formula)
 */
export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);

  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(EARTH_RADIUS_METERS * c);
}

/**
 * 분속 80m 기준 도보 예상 시간 계산 (최소 1분)
 */
export function estimateWalkingMinutes(distanceMeters: number): number {
  return Math.max(1, Math.ceil(distanceMeters / WALKING_METERS_PER_MINUTE));
}

export function formatDistance(distanceMeters: number): string {
  if (distanceMeters < 1000) {
    return `${distanceMeters}m`;
  }
  return `${(distanceMeters / 1000).toFixed(1)}km`;
}

export function buildGoogleMapsUrl(lat: number, lng: number): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;
}
