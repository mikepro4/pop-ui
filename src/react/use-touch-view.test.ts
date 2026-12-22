// The touch view, driven by real touch pointers in React 19 over a small DOM.
import { dom, drawAt, gesture, pointer, watchWindowListeners } from './dom.test-helper.ts';
import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import { act, createElement, useRef } from 'react';
import { createRoot } from 'react-dom/client';
import { useTouchView, type TouchViewOptions } from './use-touch-view.ts';
import { usePointerDrag } from './use-pointer-drag.ts';

type View = { zoom: number; x: number; y: number };
type Heard = {
  zoom: [number, { x: number; y: number }][];
  pan: [number, number][];
  start: number;
  end: number;
  long: { x: number; y: number }[];
  double: { x: number; y: number }[];
  drag: { start: number; cancel: number };
  renders: number;
  view: View;
};

/** A view that maps a point p of the picture to p × zoom + (x, y) in the area: what a consumer would keep. */
function mount(options: TouchViewOptions = {}) {
  const heard: Heard = { zoom: [], pan: [], start: 0, end: 0, long: [], double: [], drag: { start: 0, cancel: 0 }, renders: 0, view: { zoom: 1, x: 0, y: 0 } };
  function Probe() {
    heard.renders += 1;
    const area = useRef<HTMLDivElement>(null);
    const drag = usePointerDrag<HTMLDivElement>({
      onStart: () => void (heard.drag.start += 1),
      onMove: () => {},
      onCancel: () => void (heard.drag.cancel += 1),
    });
    useTouchView(
      area,
      {
        start: () => void (heard.start += 1),
        end: () => void (heard.end += 1),
        zoom: (factor, at) => {
          heard.zoom.push([factor, at]);
          const v = heard.view;
          heard.view = { zoom: v.zoom * factor, x: at.x - factor * (at.x - v.x), y: at.y - factor * (at.y - v.y) };
        },
        pan: (dx, dy) => {
          heard.pan.push([dx, dy]);
          heard.view = { ...heard.view, x: heard.view.x + dx, y: heard.view.y + dy };
        },
        longPress: (at) => void heard.long.push(at),
        doubleTap: (at) => void heard.double.push(at),
      },
      options,
    );
    return createElement(
      'div',
      { ref: area, 'data-part': 'area', style: { touchAction: 'none' } },
      createElement('div', { ref: drag.ref, 'data-part': 'thing', style: { touchAction: 'none' } }),
    );
  }
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(createElement(Probe)));
  const area = host.querySelector('[data-part="area"]') as HTMLElement;
  const thing = host.querySelector('[data-part="thing"]') as HTMLElement;
  drawAt(area, 1, 800, 600);
  return {
    heard,
    area,
    thing,
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

const finger = (pointerId: number, y = 200) => ({ pointerType: 'touch', pointerId, y });
const near = (a: number, b: number): boolean => Math.abs(a - b) < 1e-6;
const product = (heard: Heard): number => heard.zoom.reduce((p, [f]) => p * f, 1);
/** Where the picture's point p is in the area now. */
const placeOf = (view: View, p: number): number => p * view.zoom + view.x;

test('two fingers moving apart from 100 px to 300 px zoom by 3 about their middle, which stays put', () => {
  const t = mount();
  act(() => {
    pointer(t.area, 'pointerdown', 350, finger(1));
    pointer(t.area, 'pointerdown', 450, finger(2));
  });
  assert.equal(t.heard.start, 1);
  // The picture's point under the middle (400) before the pinch.
  const under = (400 - t.heard.view.x) / t.heard.view.zoom;
  act(() => {
    for (let step = 1; step <= 10; step += 1) {
      pointer(t.area, 'pointermove', 350 - step * 10, finger(1));
      pointer(t.area, 'pointermove', 450 + step * 10, finger(2));
    }
  });
  assert.ok(near(product(t.heard), 3));
  assert.ok(Math.abs(placeOf(t.heard.view, under) - 400) < 1, 'the point under the fingers stays within 1 px');
  act(() => {
    pointer(t.area, 'pointerup', 250, finger(1));
    pointer(t.area, 'pointerup', 550, finger(2));
  });
  assert.equal(t.heard.end, 1);
  t.unmount();
});

test('two fingers moving together by 40 px pan (40, 0) with a zoom of 1; a pinch that also travels keeps its point', () => {
  const t = mount();
  act(() => {
    pointer(t.area, 'pointerdown', 300, finger(1));
    pointer(t.area, 'pointerdown', 400, finger(2));
    pointer(t.area, 'pointermove', 340, finger(1));
    pointer(t.area, 'pointermove', 440, finger(2));
  });
  const pan = t.heard.pan.reduce((sum, [dx, dy]) => [sum[0]! + dx, sum[1]! + dy], [0, 0]);
  assert.deepEqual(pan, [40, 0]);
  assert.ok(near(product(t.heard), 1));
  act(() => {
    pointer(t.area, 'pointerup', 340, finger(1));
    pointer(t.area, 'pointerup', 440, finger(2));
  });

  // Fingers that spread and travel and turn at once: the picture's point first under their middle follows it.
  const u = mount();
  act(() => {
    pointer(u.area, 'pointerdown', 200, finger(1, 300));
    pointer(u.area, 'pointerdown', 300, finger(2, 300));
  });
  const under = { x: (250 - u.heard.view.x) / u.heard.view.zoom, y: (300 - u.heard.view.y) / u.heard.view.zoom };
  act(() => {
    pointer(u.area, 'pointermove', 260, finger(1, 240));
    pointer(u.area, 'pointermove', 420, finger(2, 400));
  });
  const v = u.heard.view;
  assert.ok(Math.abs(under.x * v.zoom + v.x - 340) < 1);
  assert.ok(Math.abs(under.y * v.zoom + v.y - 320) < 1);
  t.unmount();
  u.unmount();
});

test('a turn of the two fingers alone gives neither zoom nor pan', () => {
  const t = mount();
  act(() => {
    pointer(t.area, 'pointerdown', 300, finger(1, 300));
    pointer(t.area, 'pointerdown', 400, finger(2, 300));
    // Turned a quarter about their middle (350, 300): the distance and the middle stay.
    pointer(t.area, 'pointermove', 350, finger(1, 250));
    pointer(t.area, 'pointermove', 350, finger(2, 350));
  });
  assert.ok(near(product(t.heard), 1));
  assert.ok(near(t.heard.view.x, 0) && near(t.heard.view.y, 0));
  t.unmount();
});

test('the area’s own pixels: a pinch inside an area drawn at a quarter of its size reports its own travel', () => {
  const t = mount();
  drawAt(t.area, 0.25, 800, 600);
  act(() => {
    pointer(t.area, 'pointerdown', 100, finger(1));
    pointer(t.area, 'pointerdown', 150, finger(2));
    pointer(t.area, 'pointermove', 110, finger(1));
    pointer(t.area, 'pointermove', 160, finger(2));
  });
  assert.deepEqual(t.heard.pan.reduce((sum, [dx]) => sum + dx, 0), 40);
  t.unmount();
});

test('a second finger during a one-finger drag calls start() once and the drag is cancelled', async () => {
  const t = mount();
  await act(async () => {
    pointer(t.thing, 'pointerdown', 300, finger(1));
    pointer(t.thing, 'pointermove', 330, finger(1));
    await new Promise((done) => dom.requestAnimationFrame(() => done(undefined)));
  });
  assert.equal(t.heard.drag.start, 1);
  act(() => pointer(t.area, 'pointerdown', 500, finger(2)));
  assert.equal(t.heard.start, 1);
  assert.equal(t.heard.drag.cancel, 1, 'the thing is put back');
  act(() => pointer(t.area, 'pointerdown', 600, finger(3)));
  assert.equal(t.heard.start, 1, 'a third finger starts nothing more');
  act(() => {
    pointer(t.area, 'pointerup', 500, finger(2));
    pointer(t.area, 'pointerup', 600, finger(3));
  });
  assert.equal(t.heard.end, 1);
  act(() => pointer(t.thing, 'pointermove', 360, finger(1)));
  assert.equal(t.heard.drag.start, 1, 'the finger that remains does not start a drag');
  act(() => pointer(t.thing, 'pointerup', 360, finger(1)));
  assert.deepEqual([t.heard.double.length, t.heard.long.length], [0, 0], 'nor a tap');
  t.unmount();
});

test('two taps within 300 ms call doubleTap; a single tap, or two with a long wait between, do not', async () => {
  const t = mount();
  act(() => {
    pointer(t.area, 'pointerdown', 300, finger(1));
    pointer(t.area, 'pointerup', 302, finger(1));
    pointer(t.area, 'pointerdown', 300, finger(4));
    pointer(t.area, 'pointerup', 301, finger(4));
  });
  assert.deepEqual(t.heard.double, [{ x: 300, y: 200 }]);
  act(() => {
    pointer(t.area, 'pointerdown', 300, finger(5));
    pointer(t.area, 'pointerup', 300, finger(5));
  });
  await new Promise((done) => setTimeout(done, 320));
  act(() => {
    pointer(t.area, 'pointerdown', 300, finger(6));
    pointer(t.area, 'pointerup', 300, finger(6));
  });
  assert.equal(t.heard.double.length, 1, '320 ms apart');
  act(() => {
    pointer(t.area, 'pointerdown', 300, finger(7));
    pointer(t.area, 'pointermove', 320, finger(7));
    pointer(t.area, 'pointerup', 320, finger(7));
  });
  assert.equal(t.heard.double.length, 1, 'a tap that travelled is no tap');
  act(() => {
    pointer(t.area, 'pointerdown', 300, finger(8));
    pointer(t.area, 'pointerup', 300, finger(8));
    pointer(t.area, 'pointerdown', 330, finger(9));
    pointer(t.area, 'pointerup', 330, finger(9));
  });
  assert.equal(t.heard.double.length, 1, 'two taps 30 px apart are two taps');
  t.unmount();
});

test('a double tap counts from the first tap’s release to the second tap’s press', () => {
  // The events' time is the test's own: each event is stamped with performance.now() as it is made, and the test
  // moves that clock by exactly the time it names, however busy the machine is.
  const real = performance.now;
  let at = 1000;
  performance.now = () => at;
  try {
    const t = mount();
    act(() => {
      pointer(t.area, 'pointerdown', 300, finger(1));
      pointer(t.area, 'pointerup', 300, finger(1));
    });
    at += 200;
    act(() => pointer(t.area, 'pointerdown', 302, finger(2)));
    at += 150;
    act(() => pointer(t.area, 'pointerup', 302, finger(2)));
    assert.equal(t.heard.double.length, 1, 'pressed 200 ms after the release, lifted 350 ms after it');

    act(() => {
      pointer(t.area, 'pointerdown', 300, finger(3));
      pointer(t.area, 'pointerup', 300, finger(3));
    });
    at += 320;
    act(() => {
      pointer(t.area, 'pointerdown', 300, finger(4));
      pointer(t.area, 'pointerup', 300, finger(4));
    });
    assert.equal(t.heard.double.length, 1, 'pressed 320 ms after the release');
    // At the edge: pressed 299 ms after a release is the second of two; 300 ms after is not.
    act(() => {
      pointer(t.area, 'pointerdown', 300, finger(5));
      pointer(t.area, 'pointerup', 300, finger(5));
    });
    at += 299;
    act(() => {
      pointer(t.area, 'pointerdown', 300, finger(6));
      pointer(t.area, 'pointerup', 300, finger(6));
    });
    assert.equal(t.heard.double.length, 2, 'pressed 299 ms after the release');
    at += 1000;
    act(() => {
      pointer(t.area, 'pointerdown', 300, finger(7));
      pointer(t.area, 'pointerup', 300, finger(7));
    });
    at += 300;
    act(() => {
      pointer(t.area, 'pointerdown', 300, finger(8));
      pointer(t.area, 'pointerup', 300, finger(8));
    });
    assert.equal(t.heard.double.length, 2, 'pressed 300 ms after the release');
    t.unmount();
  } finally {
    performance.now = real;
  }
});

test('a pen, even two of them, is ignored', () => {
  const t = mount();
  const pen = (pointerId: number) => ({ pointerType: 'pen', pointerId, y: 200 });
  act(() => {
    pointer(t.area, 'pointerdown', 300, pen(1));
    pointer(t.area, 'pointerdown', 400, pen(2));
    pointer(t.area, 'pointermove', 450, pen(2));
    pointer(t.area, 'pointerup', 450, pen(2));
    pointer(t.area, 'pointerup', 300, pen(1));
    pointer(t.area, 'pointerdown', 300, pen(3));
    pointer(t.area, 'pointerup', 300, pen(3));
    pointer(t.area, 'pointerdown', 300, pen(4));
    pointer(t.area, 'pointerup', 300, pen(4));
  });
  assert.deepEqual([t.heard.start, t.heard.zoom.length, t.heard.pan.length, t.heard.double.length], [0, 0, 0, 0]);
  t.unmount();
});

test('after a finished pinch and a finished tap nothing is left on the window', () => {
  const watch = watchWindowListeners();
  try {
    const t = mount();
    act(() => {
      pointer(t.area, 'pointerdown', 300, finger(1));
      pointer(t.area, 'pointerdown', 400, finger(2));
      pointer(t.area, 'pointermove', 450, finger(2));
      pointer(t.area, 'pointerup', 450, finger(2));
      pointer(t.area, 'pointerup', 300, finger(1));
    });
    assert.equal(t.heard.end, 1);
    assert.equal(watch.live(), 0);
    act(() => {
      pointer(t.area, 'pointerdown', 300, finger(3));
      pointer(t.area, 'pointercancel', 300, finger(3));
    });
    assert.equal(watch.live(), 0);
    t.unmount();
  } finally {
    watch.stop();
  }
});

test('a long press calls longPress after 450 ms with one still finger, and the click after it is stopped', () => {
  mock.timers.enable({ apis: ['setTimeout'] });
  try {
    const t = mount();
    act(() => pointer(t.area, 'pointerdown', 300, finger(1)));
    mock.timers.tick(449);
    assert.equal(t.heard.long.length, 0);
    mock.timers.tick(1);
    assert.deepEqual(t.heard.long, [{ x: 300, y: 200 }]);
    act(() => pointer(t.area, 'pointerup', 300, finger(1)));
    let clicks = 0;
    t.area.addEventListener('click', () => void (clicks += 1));
    t.area.dispatchEvent(new dom.MouseEvent('click', { bubbles: true, detail: 1 }));
    assert.equal(clicks, 0);
    assert.equal(t.heard.double.length, 0);

    act(() => pointer(t.area, 'pointerdown', 300, finger(2)));
    act(() => pointer(t.area, 'pointermove', 309, finger(2)));
    mock.timers.tick(1000);
    act(() => pointer(t.area, 'pointerup', 309, finger(2)));
    assert.equal(t.heard.long.length, 1, 'travel stops it');
    t.unmount();
  } finally {
    mock.timers.reset();
  }
});

test('a touch at 10 px from the screen’s edge, a mouse and a pen call nothing; disabled calls nothing', () => {
  const t = mount();
  act(() => {
    pointer(t.area, 'pointerdown', 10, finger(1));
    pointer(t.area, 'pointerdown', 400, finger(2));
    pointer(t.area, 'pointermove', 450, finger(2));
    pointer(t.area, 'pointerup', 450, finger(2));
    pointer(t.area, 'pointerup', 10, finger(1));
    pointer(t.area, 'pointerdown', dom.innerWidth - 8, finger(3));
    pointer(t.area, 'pointerdown', 400, finger(4));
    pointer(t.area, 'pointerup', 400, finger(4));
    pointer(t.area, 'pointerup', dom.innerWidth - 8, finger(3));
    pointer(t.area, 'pointerdown', 300, { pointerId: 9 });
    pointer(t.area, 'pointerdown', 400, { pointerId: 10, pointerType: 'pen' });
  });
  assert.deepEqual([t.heard.start, t.heard.zoom.length, t.heard.pan.length], [0, 0, 0]);
  t.unmount();

  const off = mount({ disabled: true });
  act(() => {
    pointer(off.area, 'pointerdown', 300, finger(1));
    pointer(off.area, 'pointerdown', 400, finger(2));
    pointer(off.area, 'pointermove', 450, finger(2));
  });
  assert.deepEqual([off.heard.start, off.heard.zoom.length], [0, 0]);
  off.unmount();
});

test('Safari’s pinch events on the area are kept from zooming the page', () => {
  const t = mount();
  assert.equal(gesture(t.area, 'gesturestart', 1).defaultPrevented, true);
  assert.equal(gesture(t.area, 'gesturechange', 1.2).defaultPrevented, true);
  t.unmount();
});

test('no render per move, nothing on the window at rest, and an unmount mid-pinch leaves no listener and commits nothing', () => {
  const watch = watchWindowListeners();
  try {
    const t = mount();
    const renders = t.heard.renders;
    assert.equal(watch.live(), 0);
    act(() => {
      pointer(t.area, 'pointerdown', 300, finger(1));
      pointer(t.area, 'pointerdown', 400, finger(2));
      for (let x = 0; x < 30; x += 1) pointer(t.area, 'pointermove', 400 + x, finger(2));
    });
    assert.equal(t.heard.renders, renders, 'no render');
    assert.ok(t.heard.zoom.length > 20);
    assert.ok(watch.live() > 0);
    t.unmount();
    assert.equal(watch.live(), 0);
    assert.equal(t.heard.end, 0, 'nothing committed');
  } finally {
    watch.stop();
  }
});
