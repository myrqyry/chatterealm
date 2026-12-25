// Count real map draws, not the time since the page loaded.
export function createFrameRateSampler(report: (fps: number) => void) {
  let start: number | undefined;
  let frames = 0;
  let previous: number | undefined;
  return (time: number) => {
    // Ignore suspension gaps instead of averaging a hidden tab into the HUD.
    if (start === undefined || previous === undefined || time - previous > 1000 || time < previous) {
      start = time;
      previous = time;
      frames = 0;
      return;
    }
    previous = time;
    frames += 1;
    const elapsed = time - start;
    if (elapsed >= 1000) {
      report(Math.round(1000 * frames / elapsed));
      start = time;
      frames = 0;
    }
  };
}
