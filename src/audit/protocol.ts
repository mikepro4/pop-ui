// What the audit asks of Chrome, and no more: each method of its protocol (https://chromedevtools.github.io/devtools-protocol)
// that is used here, with what it is asked and what it gives.

type None = Record<never, never>;
/** A thing in the page, held by Chrome under a name. */
export type Held = { type: string; subtype?: string; value?: unknown; objectId?: string; description?: string };
type Outcome = { result: Held; exceptionDetails?: { text: string; exception?: { description?: string } } };
export type Clip = { x: number; y: number; width: number; height: number; scale: number };
/** One thing as assistive technology is told of it. */
export type Heard = {
  nodeId: string;
  ignored: boolean;
  role?: { value: string };
  name?: { value: string };
  properties?: readonly { name: string; value: { value?: unknown } }[];
  backendDOMNodeId?: number;
};

/** A page, a frame of another site in one, a worker, a tab: whatever Chrome holds by itself. */
export type Target = { targetId: string; type: string; browserContextId: string };

type Protocol = {
  'Browser.getVersion': [None, { product: string }];
  'Browser.close': [None, None];
  'Browser.setDownloadBehavior': [{ behavior: 'deny'; browserContextId: string }, None];
  'Target.createBrowserContext': [{ disposeOnDetach: boolean }, { browserContextId: string }];
  'Target.disposeBrowserContext': [{ browserContextId: string }, None];
  'Target.createTarget': [{ url: string; browserContextId: string; width: number; height: number }, { targetId: string }];
  'Target.attachToTarget': [{ targetId: string; flatten: true }, { sessionId: string }];
  'Target.setAutoAttach': [{ autoAttach: true; waitForDebuggerOnStart: true; flatten: true; filter?: readonly { type: string }[] }, None];
  'Target.closeTarget': [{ targetId: string }, None];
  'Page.enable': [None, None];
  'Page.navigate': [{ url: string }, { frameId: string; errorText?: string }];
  'Page.addScriptToEvaluateOnNewDocument': [{ source: string }, None];
  'Page.createIsolatedWorld': [{ frameId: string; worldName: string }, { executionContextId: number }];
  'Page.setInterceptFileChooserDialog': [{ enabled: boolean }, None];
  'Page.handleJavaScriptDialog': [{ accept: boolean }, None];
  'Page.captureScreenshot': [{ format: 'png' | 'webp'; quality?: number; clip?: Clip; optimizeForSpeed?: boolean; captureBeyondViewport?: boolean }, { data: string }];
  'Network.enable': [None, None];
  'Network.setCookie': [{ url: string; name: string; value: string }, { success: boolean }];
  'Runtime.enable': [None, None];
  'Runtime.runIfWaitingForDebugger': [None, None];
  'Runtime.evaluate': [{ expression: string; contextId?: number; awaitPromise?: boolean; returnByValue?: boolean }, Outcome];
  'Runtime.callFunctionOn': [{ functionDeclaration: string; objectId: string; arguments?: readonly { value: unknown }[]; returnByValue?: boolean }, Outcome];
  'Runtime.releaseObjectGroup': [{ objectGroup: string }, None];
  'DOM.enable': [None, None];
  'DOM.resolveNode': [{ backendNodeId: number; executionContextId: number; objectGroup: string }, { object: Held }];
  'DOM.describeNode': [{ objectId: string }, { node: { backendNodeId: number } }];
  'Accessibility.enable': [None, None];
  'Accessibility.disable': [None, None];
  'Accessibility.getFullAXTree': [None, { nodes: readonly Heard[] }];
  'Accessibility.getPartialAXTree': [{ objectId: string; fetchRelatives: boolean }, { nodes: readonly Heard[] }];
  'Emulation.setDeviceMetricsOverride': [{ width: number; height: number; deviceScaleFactor: number; mobile: false }, None];
  'Emulation.setTouchEmulationEnabled': [{ enabled: boolean; maxTouchPoints: number }, None];
  'Emulation.setEmulatedMedia': [{ features: readonly { name: string; value: string }[] }, None];
  'Emulation.setUserAgentOverride': [{ userAgent: string; platform?: string; userAgentMetadata?: { platform: string; platformVersion: string; architecture: string; model: string; mobile: boolean } }, None];
  'Emulation.setFocusEmulationEnabled': [{ enabled: boolean }, None];
  'Input.dispatchKeyEvent': [{ type: 'rawKeyDown' | 'keyUp'; key: string; code: string; windowsVirtualKeyCode: number; modifiers?: number }, None];
  'Input.dispatchMouseEvent': [{ type: 'mousePressed' | 'mouseReleased' | 'mouseMoved'; x: number; y: number; button?: 'left' | 'none'; buttons?: number; clickCount?: number } | { type: 'mouseWheel'; x: number; y: number; deltaX: number; deltaY: number }, None];
  'Input.dispatchTouchEvent': [{ type: 'touchStart' | 'touchEnd'; touchPoints: readonly { x: number; y: number }[] }, None];
};

export type Method = keyof Protocol;
export type Asks<M extends Method> = Protocol[M][0];
export type Gives<M extends Method> = Protocol[M][1];

/** What a page tells of itself, unasked; and Chrome, of what a page has brought: a frame of another site, a worker, a tab. */
export type Told = {
  method: string;
  params: { requestId?: string; type?: string; frameId?: string; response?: { status: number }; frame?: { id: string; url: string; unreachableUrl?: string }; sessionId?: string; targetInfo?: Target };
};
