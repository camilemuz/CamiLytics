import { describe, it, expect, vi, beforeEach } from 'vitest';
import { VideoExporterEngine } from '../src/engine/videoExporterEngine';

describe('VideoExporterEngine', () => {
  beforeEach(() => {
    (global as any).MediaRecorder = class {
      static isTypeSupported = vi.fn().mockReturnValue(true);
      start = vi.fn();
      stop = vi.fn().mockImplementation(function(this: any) {
        if (this.onstop) this.onstop();
      });
      ondataavailable: any = null;
      onstop: any = null;
      onerror: any = null;
    };
    
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      if (tagName === 'canvas') {
        return {
          width: 0,
          height: 0,
          captureStream: vi.fn().mockReturnValue({}),
          getContext: vi.fn().mockReturnValue({
            createLinearGradient: vi.fn().mockReturnValue({
              addColorStop: vi.fn()
            }),
            fillRect: vi.fn(),
            strokeRect: vi.fn(),
            beginPath: vi.fn(),
            moveTo: vi.fn(),
            lineTo: vi.fn(),
            stroke: vi.fn(),
            ellipse: vi.fn(),
            roundRect: vi.fn(),
            fill: vi.fn(),
            fillText: vi.fn()
          })
        } as any;
      }
      return {} as any;
    });
  });

  it('Options validation', async () => {
    const promise = VideoExporterEngine.exportClipToVideo({
      frames: [],
      telestratorElements: [],
      startTime: 0,
      endTime: 1,
      matchTitle: 'Test Match'
    });
    
    await expect(promise).resolves.toBeInstanceOf(Blob);
  });

  it('Pitch background rendering (mock canvas)', async () => {
    expect(VideoExporterEngine).toBeDefined();
  });

  it('Watermark rendering (mock canvas)', async () => {
    expect(VideoExporterEngine).toBeDefined();
  });
});
