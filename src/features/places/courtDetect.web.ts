/*
 * Court detection on the website (twin of courtDetect.ts): a browser cannot watch courts, closed or open, so every
 * switch stays off here and nothing is watched. The iPhone app's Settings → Privacy center → Court detection holds them.
 */
export const COURT_DETECT_ON = false;
export type CourtDetectPrefs = { lightUp: boolean; logSessions: boolean };
export type DetectMode = 'pocket' | 'open' | 'off';
export const LOG_AFTER_MIN = 20;
export const LIGHT_AFTER_MIN = 2;
const OFF: CourtDetectPrefs = { lightUp: false, logSessions: false };
export const readCourtDetect = async (): Promise<CourtDetectPrefs> => OFF;
export const saveCourtDetect = async (_next: CourtDetectPrefs): Promise<void> => undefined;
export const onCourtDetectChange = (_l: (p: CourtDetectPrefs) => void): (() => void) => () => undefined;
export const pocketAvailable = () => false;
export const onCourtEvent = async (_kind: 'enter' | 'exit', _courtId: string, _name?: string, _opts: { log?: boolean } = {}) => undefined;
export const syncCourtRegions = async (): Promise<DetectMode> => 'off';
export const detectMode = async (): Promise<DetectMode> => 'off';
export const stopCourtDetect = async (): Promise<void> => undefined;
export const askCourtAlerts = async (): Promise<void> => undefined;
export const askCourtLocation = async (): Promise<DetectMode | 'denied'> => 'denied';
export function useCourtDetect(_signedIn: boolean) { /* nothing to watch in a browser */ }
