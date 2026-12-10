export interface AppLifecycleCallbacks {
  readonly onSuspend: () => void | Promise<void>;
  readonly onResume: () => void | Promise<void>;
  readonly onUnload: () => void | Promise<void>;
}

export interface LifecycleEventTarget {
  addEventListener(type: string, listener: EventListener): void;
  removeEventListener(type: string, listener: EventListener): void;
}

export interface AppLifecycleOptions {
  readonly windowTarget?: LifecycleEventTarget;
  readonly documentTarget?: LifecycleEventTarget;
  readonly isDocumentHidden?: () => boolean;
}

/** Coordinates Android WebView page events without duplicating resume work. */
export class AppLifecycle {
  private attached = false;
  private suspended = false;
  private resumePromise: Promise<void> | null = null;
  private suspendPromise: Promise<void> | null = null;
  private readonly windowTarget: LifecycleEventTarget | null;
  private readonly documentTarget: LifecycleEventTarget | null;
  private readonly isDocumentHidden: () => boolean;

  constructor(
    private readonly callbacks: AppLifecycleCallbacks,
    options: AppLifecycleOptions = {}
  ) {
    this.windowTarget = options.windowTarget ?? browserWindow();
    this.documentTarget = options.documentTarget ?? browserDocument();
    this.isDocumentHidden = options.isDocumentHidden ?? (() => browserDocumentHidden());
  }

  attach(): void {
    if (this.attached) {
      return;
    }
    this.attached = true;
    this.documentTarget?.addEventListener("visibilitychange", this.handleVisibilityChange);
    this.windowTarget?.addEventListener("pageshow", this.handlePageShow);
    this.windowTarget?.addEventListener("pagehide", this.handlePageHide);
    this.windowTarget?.addEventListener("beforeunload", this.handleBeforeUnload);
  }

  dispose(): void {
    if (!this.attached) {
      return;
    }
    this.attached = false;
    this.documentTarget?.removeEventListener("visibilitychange", this.handleVisibilityChange);
    this.windowTarget?.removeEventListener("pageshow", this.handlePageShow);
    this.windowTarget?.removeEventListener("pagehide", this.handlePageHide);
    this.windowTarget?.removeEventListener("beforeunload", this.handleBeforeUnload);
  }

  async suspend(): Promise<void> {
    if (this.suspended) {
      return this.suspendPromise ?? Promise.resolve();
    }
    this.suspended = true;
    this.suspendPromise = Promise.resolve(this.callbacks.onSuspend());
    try {
      await this.suspendPromise;
    } finally {
      this.suspendPromise = null;
    }
  }

  async resume(): Promise<void> {
    if (!this.suspended) {
      return;
    }
    if (this.resumePromise) {
      return this.resumePromise;
    }
    this.resumePromise = this.resumeOnce();
    try {
      await this.resumePromise;
    } finally {
      this.resumePromise = null;
    }
  }

  get isSuspended(): boolean {
    return this.suspended;
  }

  private async resumeOnce(): Promise<void> {
    await this.suspendPromise;
    await this.callbacks.onResume();
    this.suspended = false;
  }

  private readonly handleVisibilityChange: EventListener = () => {
    if (this.isDocumentHidden()) {
      void this.suspend();
    } else {
      void this.resume();
    }
  };

  private readonly handlePageShow: EventListener = () => {
    void this.resume();
  };

  private readonly handlePageHide: EventListener = () => {
    void this.suspend();
  };

  private readonly handleBeforeUnload: EventListener = () => {
    void this.callbacks.onUnload();
  };
}

function browserWindow(): LifecycleEventTarget | null {
  return typeof window === "undefined" ? null : window;
}

function browserDocument(): LifecycleEventTarget | null {
  return typeof document === "undefined" ? null : document;
}

function browserDocumentHidden(): boolean {
  return typeof document !== "undefined" && document.visibilityState === "hidden";
}
