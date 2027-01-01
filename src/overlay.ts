// Entry point of overlay.html, the page an address from Streamer Mode opens in OBS: nothing but the
// timers the address asks for.

import { Streamer } from './streamer/shared';
import { streamerSource } from './streamer/source';

Streamer.boot(streamerSource(() => Date.now()));
