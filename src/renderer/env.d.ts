/// <reference types="vite/client" />

import type { JTACSimAPI } from '../shared/ipc';

declare global {
  interface Window {
    api: JTACSimAPI;
  }
}
