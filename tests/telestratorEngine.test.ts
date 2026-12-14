import { describe, it, expect, vi, beforeEach } from 'vitest';
import { TelestratorEngine } from '../src/engine/telestratorEngine';

describe('TelestratorEngine', () => {
  let ctxMock: any;

  beforeEach(() => {
    ctxMock = {
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      fill: vi.fn(),
      arc: vi.fn(),
      closePath: vi.fn(),
      createRadialGradient: vi.fn().mockReturnValue({
        addColorStop: vi.fn()
      }),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      roundRect: vi.fn(),
      measureText: vi.fn().mockReturnValue({ width: 50 }),
      fillText: vi.fn(),
      setLineDash: vi.fn()
    };
  });

  it('Element creation and type validation', () => {
    TelestratorEngine.renderElements(ctxMock, [
      { id: '1', type: 'freehand', points: [{x:0, y:0}, {x:1, y:1}], color: 'red', strokeWidth: 2, opacity: 1, timestamp: 0 }
    ], 800, 600);
    
    expect(ctxMock.save).toHaveBeenCalled();
    expect(ctxMock.stroke).toHaveBeenCalled();
    expect(ctxMock.restore).toHaveBeenCalled();
  });

  it('Distance calculation between points', () => {
    TelestratorEngine.renderElements(ctxMock, [
      { id: '2', type: 'distance', points: [{x:0, y:0}, {x:1, y:1}], color: 'red', strokeWidth: 2, opacity: 1, timestamp: 0, distanceMeters: 10.5 }
    ], 800, 600);
    
    expect(ctxMock.fillText).toHaveBeenCalledWith('10.5 m', expect.any(Number), expect.any(Number));
  });

  it('Color parsing and alpha handling', () => {
    TelestratorEngine.renderElements(ctxMock, [
      { id: '3', type: 'arrow', points: [{x:0, y:0}, {x:1, y:1}], color: '#FF0000', strokeWidth: 2, opacity: 0.5, timestamp: 0 }
    ], 800, 600);
    
    expect(ctxMock.strokeStyle).toBe('#FF0000');
    expect(ctxMock.globalAlpha).toBe(0.5);
  });
});
