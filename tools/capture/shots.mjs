// Fixed, reproducible camera positions for before / after comparisons.
// Free shots:   lat/lon + height above the terrain (or roof), heading (deg clockwise from north), pitch, fov.
// Player shots: drop the player there and use the real follow camera.
export const SHOTS = [
  { id: '01-jaffa-street',      lat: 31.7832247, lon: 35.2177684, h: 1.7, heading: 124, pitch: 4,  fov: 62 },
  { id: '02-jaffa-west',        lat: 31.7832247, lon: 35.2177684, h: 1.7, heading: 304, pitch: 4,  fov: 62 },
  { id: '03-mahane-yehuda',     lat: 31.7841813, lon: 35.2124212, h: 1.7, heading: 359, pitch: 1,  fov: 62 },
  { id: '04-etz-haim',          lat: 31.784122,  lon: 35.2130172, h: 1.7, heading: 345, pitch: 1,  fov: 62 },
  { id: '05-old-city-alley',    lat: 31.7779,    lon: 35.2307,    h: 1.7, heading: 90,  pitch: 3,  fov: 62, snap: true },
  { id: '06-jaffa-gate-walls',  lat: 31.77695,   lon: 35.22685,   h: 6,   heading: 60,  pitch: 2,  fov: 58 },
  { id: '07-western-wall',      lat: 31.7766,    lon: 35.2336,    h: 5,   heading: 70,  pitch: 3,  fov: 62 },
  { id: '08-katamon-homes',     lat: 31.7670444, lon: 35.210148,  h: 1.7, heading: 206, pitch: 5,  fov: 62 },
  { id: '09-rooftops-centre',   lat: 31.7826,    lon: 35.2160,    h: 32,  heading: 115, pitch: -12, fov: 60 },
  { id: '10-rooftops-oldcity',  lat: 31.7772,    lon: 35.2290,    h: 26,  heading: 80,  pitch: -10, fov: 60 },
  { id: '11-aerial-city',       lat: 31.7790,    lon: 35.2150,    h: 190, heading: 95,  pitch: -18, fov: 60 },
  { id: '12-aerial-oldcity',    lat: 31.7722,    lon: 35.2372,    h: 150, heading: 335, pitch: -20, fov: 60 },
  { id: '13-sun-backlit',       lat: 31.7832247, lon: 35.2177684, h: 14,  heading: 250, pitch: 2,  fov: 62 },
  { id: '14-player-jaffa',      lat: 31.7832247, lon: 35.2177684, player: true, heading: 124 },
  { id: '15-player-close',      lat: 31.7832247, lon: 35.2177684, player: true, heading: 124, zoom: 2.6, orbit: 150, pitchRad: 0.05 },
  { id: '19-road-kings',        lat: 31.7746,    lon: 35.2222,    h: 1.8, heading: 20,  pitch: 1,  fov: 62 },
  { id: '16-jaffa-night',       lat: 31.7832247, lon: 35.2177684, h: 1.7, heading: 124, pitch: 4,  fov: 62, night: 1 },
  { id: '17-aerial-night',      lat: 31.7722,    lon: 35.2372,    h: 150, heading: 335, pitch: -20, fov: 60, night: 1 },
  { id: '18-market-night',      lat: 31.7841813, lon: 35.2124212, h: 1.7, heading: 359, pitch: 1,  fov: 62, night: 1 },
];
