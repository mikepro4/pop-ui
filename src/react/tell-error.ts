/** An error of the application's, met where throwing it would stop more than it broke: said where the page's errors are. */
export function tellError(error: unknown, view: Window | null | undefined): void {
  if (view?.reportError) view.reportError(error);
  else
    queueMicrotask(() => {
      throw error;
    });
}
