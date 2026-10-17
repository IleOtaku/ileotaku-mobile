import { DeviceEventEmitter } from 'react-native';
export const WORLDS_VISIBILITY = 'ileotaku:worlds-visibility';
let open = false;
export const getWorldsOpen = () => open;
export function setWorldsOpen(value: boolean) { open = value; DeviceEventEmitter.emit(WORLDS_VISIBILITY, value); }
